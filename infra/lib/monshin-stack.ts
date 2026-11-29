import { fileURLToPath } from "node:url"
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib"
import { HttpApi, HttpMethod } from "aws-cdk-lib/aws-apigatewayv2"
import { HttpUserPoolAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers"
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations"
import { UserPool } from "aws-cdk-lib/aws-cognito"
import { AttributeType, BillingMode, Table } from "aws-cdk-lib/aws-dynamodb"
import { Runtime } from "aws-cdk-lib/aws-lambda"
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs"
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs"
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
        })

        const table = new Table(this, "ProfileTable", {
            partitionKey: { name: "userId", type: AttributeType.STRING },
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
            environment: { TABLE_NAME: table.tableName },
            logGroup: new LogGroup(this, "ApiLogs", { retention: RetentionDays.ONE_WEEK, removalPolicy }),
        })
        // 使う操作だけを許可する
        table.grant(apiFunction, "dynamodb:GetItem", "dynamodb:PutItem")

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
        api.addRoutes({
            path: "/api/me/profile",
            methods: [HttpMethod.GET, HttpMethod.PUT],
            integration: new HttpLambdaIntegration("ApiIntegration", apiFunction),
        })

        new CfnOutput(this, "ApiEndpoint", { value: api.apiEndpoint })
        new CfnOutput(this, "UserPoolId", { value: userPool.userPoolId })
        new CfnOutput(this, "UserPoolClientId", { value: userPoolClient.userPoolClientId })
    }
}
