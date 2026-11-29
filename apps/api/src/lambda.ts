import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda"
import { handle } from "hono/aws-lambda"
import { createApp } from "./app"
import { createDynamoRepository } from "./dynamoRepository"

const tableName = process.env.TABLE_NAME
if (!tableName) throw new Error("TABLE_NAME is not set")

const app = createApp({
    repository: createDynamoRepository(tableName),
    // API Gateway が検証した JWT の sub だけを信用する
    getUserId: (c) => {
        const event = (c.env as { event?: APIGatewayProxyEventV2WithJWTAuthorizer }).event
        const sub = event?.requestContext.authorizer?.jwt.claims.sub
        return typeof sub === "string" ? sub : undefined
    },
})

export const handler = handle(app)
