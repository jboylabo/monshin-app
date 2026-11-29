import { describe, expect, it, vi } from "vitest"
import { AccountExistsError } from "./accountDirectory"
import { createCognitoAccountDirectory } from "./cognitoAccountDirectory"
import { createDynamoPatientRepository } from "./dynamoPatientRepository"
import { createDynamoQuestionnaireRepository } from "./dynamoQuestionnaireRepository"
import { createDynamoReceptionRepository } from "./dynamoReceptionRepository"

type Command = { input: Record<string, unknown> }
const fake = (...results: (object | Error)[]) => {
    const send = vi.fn(async (_command: Command) => {
        const result = results.shift() ?? {}
        if (result instanceof Error) throw result
        return result
    })
    return { send, client: { send } as never, input: (i = 0) => send.mock.calls[i]?.[0].input }
}
const stored = {
    createdAt: "2026-03-31T15:30:00.000Z",
    version: 1 as const,
    answers: { symptoms: ["fever" as const], since: "today" as const, medication: "no" as const },
}
const item = { patientId: "p", visitDate: "2026-04-01", enteredBy: "s", ...stored }

describe("DynamoDB の回答", () => {
    it("日本時間の日付と、代理入力した人を保存する", async () => {
        const { client, input } = fake()
        await createDynamoQuestionnaireRepository("table", client).add("p", stored, "s")
        expect(input()).toEqual({ TableName: "table", Item: item })
    })

    it("日付の索引を、続きがなくなるまで読む", async () => {
        const { client, input } = fake({ Items: [item], LastEvaluatedKey: { k: 1 } }, { Items: [item] })
        const records = await createDynamoQuestionnaireRepository("table", client).listByDate("2026-04-01")
        expect(records).toEqual([{ patientId: "p", ...stored }, { patientId: "p", ...stored }])
        expect(input()).toMatchObject({
            IndexName: "byVisitDate",
            KeyConditionExpression: "visitDate = :visitDate",
            ExpressionAttributeValues: { ":visitDate": "2026-04-01" },
        })
        expect(input(1)).toMatchObject({ ExclusiveStartKey: { k: 1 } })
    })

    it("キーで1件読み、内部の項目は返さない", async () => {
        const { client, input } = fake({ Item: item })
        expect(await createDynamoQuestionnaireRepository("table", client).get("p", stored.createdAt)).toEqual(stored)
        expect(input()).toMatchObject({ Key: { patientId: "p", createdAt: stored.createdAt } })
    })
})

describe("DynamoDB の受付", () => {
    const reception = { status: "done" as const, memo: "m", updatedBy: "s", updatedAt: stored.createdAt }

    it("patientId と createdAt をキーにして読み書きする", async () => {
        const { client, input } = fake({}, { Item: { patientId: "p", createdAt: stored.createdAt, ...reception } })
        const repository = createDynamoReceptionRepository("table", client)
        await repository.put("p", stored.createdAt, reception)
        expect(await repository.get("p", stored.createdAt)).toEqual(reception)
        expect(input()).toEqual({ TableName: "table", Item: { patientId: "p", createdAt: stored.createdAt, ...reception } })
        expect(input(1)).toMatchObject({ Key: { patientId: "p", createdAt: stored.createdAt } })
    })
})

describe("DynamoDB の対応表", () => {
    it("病院が作ったアカウントは、上書きせずに結び付ける", async () => {
        const { client, input } = fake()
        await createDynamoPatientRepository({ patients: "patients", accounts: "accounts" }, client).linkAccount("a", "p")
        expect(input()).toEqual({
            TableName: "accounts",
            Item: { accountSub: "a", patientId: "p" },
            ConditionExpression: "attribute_not_exists(accountSub)",
        })
    })
})

describe("Cognito のアカウント", () => {
    const created = { User: { Attributes: [{ Name: "sub", Value: "sub-1" }] } }

    it("招待メールを送らない場合は SUPPRESS", async () => {
        const { client, input } = fake(created)
        expect(await createCognitoAccountDirectory("pool", client).createAccount("a@example.com", false)).toBe("sub-1")
        expect(input()).toEqual({
            UserPoolId: "pool",
            Username: "a@example.com",
            UserAttributes: [
                { Name: "email", Value: "a@example.com" },
                { Name: "email_verified", Value: "true" },
            ],
            MessageAction: "SUPPRESS",
        })
    })

    it("招待メールを送る場合は、メールで届ける", async () => {
        const { client, input } = fake(created)
        await createCognitoAccountDirectory("pool", client).createAccount("a@example.com", true)
        expect(input()).toMatchObject({ DesiredDeliveryMediums: ["EMAIL"] })
        expect(input()).not.toHaveProperty("MessageAction")
    })

    it("登録済みは AccountExistsError", async () => {
        const exists = Object.assign(new Error("exists"), { name: "UsernameExistsException" })
        const directory = createCognitoAccountDirectory("pool", fake(exists).client)
        await expect(directory.createAccount("a@example.com", false)).rejects.toBeInstanceOf(AccountExistsError)
    })
})
