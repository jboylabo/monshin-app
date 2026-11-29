import { DynamoDBClient } from "@aws-sdk/client-dynamodb"
import { DynamoDBDocumentClient, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb"
import type { Questionnaire } from "@monshin/shared"
import type { QuestionnaireRepository } from "./questionnaireRepository"

/** パーティションキー userId、ソートキー createdAt */
export function createDynamoQuestionnaireRepository(
    tableName: string,
    client = DynamoDBDocumentClient.from(new DynamoDBClient({})),
): QuestionnaireRepository {
    return {
        async add(userId, questionnaire) {
            await client.send(new PutCommand({ TableName: tableName, Item: { userId, ...questionnaire } }))
        },
        async latest(userId) {
            const { Items } = await client.send(
                new QueryCommand({
                    TableName: tableName,
                    KeyConditionExpression: "userId = :userId",
                    ExpressionAttributeValues: { ":userId": userId },
                    // ソートキーの新しい順に1件
                    ScanIndexForward: false,
                    Limit: 1,
                    ConsistentRead: true,
                }),
            )
            const item = Items?.[0]
            if (!item) return undefined
            const { userId: _, ...questionnaire } = item
            return questionnaire as Questionnaire
        },
    }
}
