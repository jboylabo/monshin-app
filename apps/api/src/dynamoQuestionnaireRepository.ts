import { DynamoDBClient } from "@aws-sdk/client-dynamodb"
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb"
import type { Questionnaire } from "@monshin/shared"
import { visitDateOf, type QuestionnaireRepository, type VisitRecord } from "./questionnaireRepository"

// 検索や記録のための項目は、呼び出し元に返さない
const toRecord = ({ visitDate: _, enteredBy: __, ...item }: Record<string, unknown>) => item as VisitRecord
const toQuestionnaire = (item: Record<string, unknown>): Questionnaire => {
    const { patientId: _, ...questionnaire } = toRecord(item)
    return questionnaire
}

/** パーティションキー patientId、ソートキー createdAt。索引 byVisitDate は visitDate と createdAt */
export function createDynamoQuestionnaireRepository(
    tableName: string,
    client = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } }),
): QuestionnaireRepository {
    return {
        async add(patientId, questionnaire, enteredBy) {
            const item = {
                patientId,
                visitDate: visitDateOf(questionnaire.createdAt),
                ...(enteredBy && { enteredBy }),
                ...questionnaire,
            }
            await client.send(new PutCommand({ TableName: tableName, Item: item }))
        },
        async latest(patientId) {
            const { Items } = await client.send(
                new QueryCommand({
                    TableName: tableName,
                    KeyConditionExpression: "patientId = :patientId",
                    ExpressionAttributeValues: { ":patientId": patientId },
                    // ソートキーの新しい順に1件
                    ScanIndexForward: false,
                    Limit: 1,
                    ConsistentRead: true,
                }),
            )
            return Items?.[0] && toQuestionnaire(Items[0])
        },
        async get(patientId, createdAt) {
            const { Item } = await client.send(
                new GetCommand({ TableName: tableName, Key: { patientId, createdAt }, ConsistentRead: true }),
            )
            return Item && toQuestionnaire(Item)
        },
        async listByDate(date) {
            const records: VisitRecord[] = []
            let startKey: Record<string, unknown> | undefined
            do {
                const { Items, LastEvaluatedKey } = await client.send(
                    new QueryCommand({
                        TableName: tableName,
                        IndexName: "byVisitDate",
                        KeyConditionExpression: "visitDate = :visitDate",
                        ExpressionAttributeValues: { ":visitDate": date },
                        ExclusiveStartKey: startKey,
                    }),
                )
                records.push(...(Items ?? []).map(toRecord))
                startKey = LastEvaluatedKey
            } while (startKey)
            return records
        },
    }
}
