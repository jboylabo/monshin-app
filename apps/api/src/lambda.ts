import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda"
import { handle } from "hono/aws-lambda"
import { createApp } from "./app"
import { parseGroups } from "./auth"
import { createCognitoAccountDirectory } from "./cognitoAccountDirectory"
import { createDynamoPatientRepository } from "./dynamoPatientRepository"
import { createDynamoQuestionnaireRepository } from "./dynamoQuestionnaireRepository"
import { createDynamoReceptionRepository } from "./dynamoReceptionRepository"

function env(name: string) {
    const value = process.env[name]
    if (!value) throw new Error(`${name} is not set`)
    return value
}

const app = createApp({
    patients: createDynamoPatientRepository({ patients: env("PATIENT_TABLE_NAME"), accounts: env("ACCOUNT_TABLE_NAME") }),
    questionnaires: createDynamoQuestionnaireRepository(env("QUESTIONNAIRE_TABLE_NAME")),
    receptions: createDynamoReceptionRepository(env("RECEPTION_TABLE_NAME")),
    accounts: createCognitoAccountDirectory(env("USER_POOL_ID")),
    // 操作の記録は CloudWatch Logs に残す
    audit: (entry) => console.log(JSON.stringify({ audit: true, ...entry })),
    // API Gateway が検証した JWT の claims だけを信用する
    getUser: (c) => {
        const event = (c.env as { event?: APIGatewayProxyEventV2WithJWTAuthorizer }).event
        const claims = event?.requestContext.authorizer?.jwt.claims
        const sub = claims?.sub
        return typeof sub === "string" ? { sub, groups: parseGroups(claims?.["cognito:groups"]) } : undefined
    },
})

export const handler = handle(app)
