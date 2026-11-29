import { DynamoDBClient } from "@aws-sdk/client-dynamodb"
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb"
import type { Reception } from "@monshin/shared"
import type { ReceptionRepository } from "./receptionRepository"

/** パーティションキー patientId、ソートキー createdAt(回答と同じキー) */
export function createDynamoReceptionRepository(
    tableName: string,
    client = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } }),
): ReceptionRepository {
    return {
        async get(patientId, createdAt) {
            const { Item } = await client.send(
                new GetCommand({ TableName: tableName, Key: { patientId, createdAt }, ConsistentRead: true }),
            )
            if (!Item) return undefined
            const { patientId: _, createdAt: __, ...reception } = Item
            return reception as Reception
        },
        async put(patientId, createdAt, reception) {
            await client.send(new PutCommand({ TableName: tableName, Item: { patientId, createdAt, ...reception } }))
        },
    }
}
