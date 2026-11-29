import { fileURLToPath } from "node:url"
import { CfnOutput, Duration, Fn, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib"
import { HttpApi, HttpMethod } from "aws-cdk-lib/aws-apigatewayv2"
import { HttpUserPoolAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers"
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations"
import {
    AllowedMethods,
    CachePolicy,
    Distribution,
    Function as CloudFrontFunction,
    FunctionCode,
    FunctionEventType,
    FunctionRuntime,
    OriginRequestPolicy,
    PriceClass,
    ResponseHeadersPolicy,
    ViewerProtocolPolicy,
} from "aws-cdk-lib/aws-cloudfront"
import { HttpOrigin, S3BucketOrigin } from "aws-cdk-lib/aws-cloudfront-origins"
import { type CfnUserPoolClient, OAuthScope, UserPool } from "aws-cdk-lib/aws-cognito"
import { AttributeType, BillingMode, Table } from "aws-cdk-lib/aws-dynamodb"
import { Runtime } from "aws-cdk-lib/aws-lambda"
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs"
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs"
import { BlockPublicAccess, Bucket } from "aws-cdk-lib/aws-s3"
import type { Construct } from "constructs"

const fromRoot = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url))

export class MonshinStack extends Stack {
    constructor(scope: Construct, id: string, props?: StackProps) {
        super(scope, id, props)

        // 学習用なので、destroy でデータごと削除する。本番では使わない設定
        const removalPolicy = RemovalPolicy.DESTROY

        const userPool = new UserPool(this, "UserPool", {
            selfSignUpEnabled: false,
            signInAliases: { email: true },
            removalPolicy,
        })
        const userPoolClient = userPool.addClient("WebClient", {
            // adminUserPassword は、CLI での動作確認用(AWS の認証情報がないと使えない)
            authFlows: { userSrp: true, adminUserPassword: true },
            // 画面のログインは認可コード + PKCE。ブラウザで使うのでシークレットは持たない
            oAuth: {
                flows: { authorizationCodeGrant: true },
                scopes: [OAuthScope.OPENID],
                callbackUrls: ["http://localhost:5173/auth/callback"],
                logoutUrls: ["http://localhost:5173/"],
            },
            preventUserExistenceErrors: true,
        })
        // Cognito のログイン画面の URL。接頭辞はリージョン内で一意にする(cdk.json の context)
        const authDomain = userPool.addDomain("AuthDomain", {
            cognitoDomain: { domainPrefix: this.node.getContext("authDomainPrefix") },
        })

        // 病院の人のグループ。ユーザーの追加は管理者が行う
        userPool.addGroup("StaffGroup", { groupName: "staff" })

        const patientTable = new Table(this, "PatientTable", {
            partitionKey: { name: "patientId", type: AttributeType.STRING },
            billingMode: BillingMode.PAY_PER_REQUEST,
            removalPolicy,
        })
        // ログインの sub から patientId を引く対応表
        const accountTable = new Table(this, "AccountTable", {
            partitionKey: { name: "accountSub", type: AttributeType.STRING },
            billingMode: BillingMode.PAY_PER_REQUEST,
            removalPolicy,
        })

        // 問診の回答。1人が何件も持つので、作成日時をソートキーにする
        const questionnaireTable = new Table(this, "QuestionnaireTable", {
            partitionKey: { name: "patientId", type: AttributeType.STRING },
            sortKey: { name: "createdAt", type: AttributeType.STRING },
            billingMode: BillingMode.PAY_PER_REQUEST,
            removalPolicy,
        })

        // 受付一覧は、日付の索引から読む
        questionnaireTable.addGlobalSecondaryIndex({
            indexName: "byVisitDate",
            partitionKey: { name: "visitDate", type: AttributeType.STRING },
            sortKey: { name: "createdAt", type: AttributeType.STRING },
        })
        // 受付の状態とメモ。患者の API が返さないように、回答とは別に持つ
        const receptionTable = new Table(this, "ReceptionTable", {
            partitionKey: { name: "patientId", type: AttributeType.STRING },
            sortKey: { name: "createdAt", type: AttributeType.STRING },
            billingMode: BillingMode.PAY_PER_REQUEST,
            removalPolicy,
        })

        const apiFunction = new NodejsFunction(this, "ApiFunction", {
            entry: fromRoot("apps/api/src/lambda.ts"),
            projectRoot: fromRoot(""),
            depsLockFilePath: fromRoot("pnpm-lock.yaml"),
            runtime: Runtime.NODEJS_24_X,
            memorySize: 256,
            timeout: Duration.seconds(10),
            environment: {
                PATIENT_TABLE_NAME: patientTable.tableName,
                ACCOUNT_TABLE_NAME: accountTable.tableName,
                QUESTIONNAIRE_TABLE_NAME: questionnaireTable.tableName,
                RECEPTION_TABLE_NAME: receptionTable.tableName,
                USER_POOL_ID: userPool.userPoolId,
            },
            logGroup: new LogGroup(this, "ApiLogs", { retention: RetentionDays.ONE_WEEK, removalPolicy }),
        })
        // 使う操作だけを許可する
        patientTable.grant(apiFunction, "dynamodb:GetItem", "dynamodb:PutItem")
        accountTable.grant(apiFunction, "dynamodb:GetItem", "dynamodb:PutItem")
        questionnaireTable.grant(apiFunction, "dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:Query")
        receptionTable.grant(apiFunction, "dynamodb:GetItem", "dynamodb:PutItem")
        // 患者の登録で使う。このユーザープールだけに許可する
        userPool.grant(apiFunction, "cognito-idp:AdminCreateUser")

        const api = new HttpApi(this, "HttpApi", {
            createDefaultStage: false,
            defaultAuthorizer: new HttpUserPoolAuthorizer("Authorizer", userPool, {
                userPoolClients: [userPoolClient],
            }),
        })
        api.addStage("DefaultStage", {
            stageName: "$default",
            autoDeploy: true,
            throttle: { rateLimit: 10, burstLimit: 20 },
        })
        const integration = new HttpLambdaIntegration("ApiIntegration", apiFunction)
        api.addRoutes({ path: "/api/me/profile", methods: [HttpMethod.GET, HttpMethod.PUT], integration })
        api.addRoutes({ path: "/api/me", methods: [HttpMethod.GET], integration })
        api.addRoutes({ path: "/api/me/questionnaires", methods: [HttpMethod.POST], integration })
        api.addRoutes({ path: "/api/me/questionnaires/latest", methods: [HttpMethod.GET], integration })
        // staff の確認は、アプリ(Hono)で行う
        api.addRoutes({
            path: "/api/staff/{proxy+}",
            methods: [HttpMethod.GET, HttpMethod.PUT, HttpMethod.POST],
            integration,
        })

        // 画面の静的ファイル。非公開で、CloudFront からだけ読む
        const webBucket = new Bucket(this, "WebBucket", {
            blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
            enforceSSL: true,
            removalPolicy,
        })
        const spaRewrite = new CloudFrontFunction(this, "SpaRewrite", {
            code: FunctionCode.fromFile({ filePath: fromRoot("infra/lib/spa-rewrite.js") }),
            runtime: FunctionRuntime.JS_2_0,
        })
        const distribution = new Distribution(this, "WebDistribution", {
            priceClass: PriceClass.PRICE_CLASS_200,
            defaultBehavior: {
                origin: S3BucketOrigin.withOriginAccessControl(webBucket),
                viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
                responseHeadersPolicy: ResponseHeadersPolicy.SECURITY_HEADERS,
                functionAssociations: [{ function: spaRewrite, eventType: FunctionEventType.VIEWER_REQUEST }],
            },
            additionalBehaviors: {
                // 画面と API を同じドメインにするので、CORS の設定はいらない
                "/api/*": {
                    origin: new HttpOrigin(Fn.select(2, Fn.split("/", api.apiEndpoint))),
                    viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
                    allowedMethods: AllowedMethods.ALLOW_ALL,
                    // 個人情報はキャッシュしない。Authorization ヘッダーは API に転送する
                    cachePolicy: CachePolicy.CACHING_DISABLED,
                    originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
                    responseHeadersPolicy: ResponseHeadersPolicy.SECURITY_HEADERS,
                },
            },
        })
        const webUrl = `https://${distribution.distributionDomainName}`

        // CloudFront の URL は作成後に決まるので、ログインの戻り先を後から追加する(localhost も残す)
        const cfnClient = userPoolClient.node.defaultChild as CfnUserPoolClient
        cfnClient.callbackUrLs = ["http://localhost:5173/auth/callback", `${webUrl}/auth/callback`]
        cfnClient.logoutUrLs = ["http://localhost:5173/", `${webUrl}/`]

        new CfnOutput(this, "WebUrl", { value: webUrl })
        new CfnOutput(this, "WebBucketName", { value: webBucket.bucketName })
        new CfnOutput(this, "DistributionId", { value: distribution.distributionId })
        new CfnOutput(this, "ApiEndpoint", { value: api.apiEndpoint })
        new CfnOutput(this, "AuthDomainUrl", { value: authDomain.baseUrl() })
        new CfnOutput(this, "UserPoolId", { value: userPool.userPoolId })
        new CfnOutput(this, "UserPoolClientId", { value: userPoolClient.userPoolClientId })
    }
}
