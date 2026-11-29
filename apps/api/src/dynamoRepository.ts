import { DynamoDBClient } from "@aws-sdk/client-dynamodb"
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb"
import type { Profile } from "@monshin/shared"
import type { ProfileRepository } from "./repository"

export function createDynamoRepository(
    tableName: string,
    client = DynamoDBDocumentClient.from(new DynamoDBClient({})),
): ProfileRepository {
    return {
        async get(userId) {
            const { Item } = await client.send(new GetCommand({ TableName: tableName, Key: { userId } }))
            return Item?.profile as Profile | undefined
        },
        async put(userId, profile) {
            await client.send(new PutCommand({ TableName: tableName, Item: { userId, profile } }))
        },
    }
}
