import { DynamoDBClient } from "@aws-sdk/client-dynamodb"
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb"
import type { Profile } from "@monshin/shared"
import type { PatientRepository } from "./patientRepository"

/**
 * accounts: パーティションキー accountSub(ログインと患者の対応表)
 * patients: パーティションキー patientId
 * 対応表を別のテーブルにするのは、直後でも強い整合性で読めるようにするため
 */
export function createDynamoPatientRepository(
    tables: { patients: string; accounts: string },
    client = DynamoDBDocumentClient.from(new DynamoDBClient({})),
): PatientRepository {
    const findIdByAccount = async (sub: string) => {
        const { Item } = await client.send(
            new GetCommand({ TableName: tables.accounts, Key: { accountSub: sub }, ConsistentRead: true }),
        )
        return Item?.patientId as string | undefined
    }

    return {
        findIdByAccount,
        async ensureIdForAccount(sub) {
            const existing = await findIdByAccount(sub)
            if (existing) return existing

            const patientId = crypto.randomUUID()
            try {
                await client.send(
                    new PutCommand({
                        TableName: tables.accounts,
                        Item: { accountSub: sub, patientId },
                        ConditionExpression: "attribute_not_exists(accountSub)",
                    }),
                )
                return patientId
            } catch (error) {
                if ((error as Error).name !== "ConditionalCheckFailedException") throw error
                // 同時に作られた場合は、先に作られた方を使う
                const winner = await findIdByAccount(sub)
                if (!winner) throw error
                return winner
            }
        },
        async linkAccount(sub, patientId) {
            await client.send(
                new PutCommand({
                    TableName: tables.accounts,
                    Item: { accountSub: sub, patientId },
                    ConditionExpression: "attribute_not_exists(accountSub)",
                }),
            )
        },
        async getProfile(patientId) {
            const { Item } = await client.send(
                new GetCommand({ TableName: tables.patients, Key: { patientId }, ConsistentRead: true }),
            )
            return Item?.profile as Profile | undefined
        },
        async putProfile(patientId, profile) {
            await client.send(new PutCommand({ TableName: tables.patients, Item: { patientId, profile } }))
        },
    }
}
