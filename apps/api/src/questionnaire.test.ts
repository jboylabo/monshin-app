import { QUESTIONNAIRE_VERSION, type Questionnaire } from "@monshin/shared"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createMemoryAccountDirectory } from "./accountDirectory"
import { createApp } from "./app"
import { createMemoryReceptionRepository } from "./receptionRepository"
import { createDynamoQuestionnaireRepository } from "./dynamoQuestionnaireRepository"
import { createMemoryQuestionnaireRepository } from "./questionnaireRepository"
import { createMemoryPatientRepository } from "./patientRepository"

// すべて架空のデータ
const answers: Questionnaire["answers"] = { symptoms: ["fever", "cough"], since: "yesterday", temperature: 37.5, medication: "no" }
const body: Omit<Questionnaire, "createdAt"> = { version: QUESTIONNAIRE_VERSION, answers }

const setup = () =>
    createApp({
        patients: createMemoryPatientRepository(),
        questionnaires: createMemoryQuestionnaireRepository(),
        receptions: createMemoryReceptionRepository(),
        accounts: createMemoryAccountDirectory(),
        audit: () => {},
        getUser: (c) => {
            const sub = c.req.header("x-test-user")
            return sub ? { sub, groups: [] } : undefined
        },
    })
const post = (app: ReturnType<typeof setup>, user: string, input: unknown) =>
    app.request("/api/me/questionnaires", {
        method: "POST",
        headers: { "x-test-user": user, "content-type": "application/json" },
        body: JSON.stringify(input),
    })
const latest = (app: ReturnType<typeof setup>, user: string) =>
    app.request("/api/me/questionnaires/latest", { headers: { "x-test-user": user } })

afterEach(() => vi.useRealTimers())

describe("questionnaire API", () => {
    it("ユーザーが分からなければ 401", async () => {
        expect((await setup().request("/api/me/questionnaires/latest")).status).toBe(401)
    })

    it("回答がなければ 404", async () => {
        expect((await latest(setup(), "a")).status).toBe(404)
    })

    it("保存すると 201 で、作成日時が付く", async () => {
        vi.useFakeTimers({ now: new Date("2026-04-01T00:00:00.000Z") })
        const response = await post(setup(), "a", body)
        expect(response.status).toBe(201)
        expect(await response.json()).toEqual({ ...body, createdAt: "2026-04-01T00:00:00.000Z" })
    })

    it("最新の回答を返す", async () => {
        const app = setup()
        vi.useFakeTimers({ now: new Date("2026-04-01T00:00:00.000Z") })
        await post(app, "a", body)
        vi.setSystemTime(new Date("2026-04-02T00:00:00.000Z"))
        await post(app, "a", { ...body, answers: { ...answers, since: "today" } })
        expect(await (await latest(app, "a")).json()).toMatchObject({
            createdAt: "2026-04-02T00:00:00.000Z",
            answers: { since: "today" },
        })
    })

    it("他のユーザーの回答は見えない", async () => {
        const app = setup()
        await post(app, "a", body)
        expect((await latest(app, "b")).status).toBe(404)
    })

    it("体温は省略できる", async () => {
        const { temperature: _, ...rest } = answers
        expect((await post(setup(), "a", { ...body, answers: rest })).status).toBe(201)
    })

    it.each([
        ["版番号が違う", { ...body, version: 999 }],
        ["症状が空", { ...body, answers: { ...answers, symptoms: [] } }],
        ["症状の重複", { ...body, answers: { ...answers, symptoms: ["fever", "fever"] } }],
        ["定義にない値", { ...body, answers: { ...answers, since: "last_year" } }],
        ["体温が範囲外", { ...body, answers: { ...answers, temperature: 50 } }],
        ["余分な回答", { ...body, answers: { ...answers, memo: "x" } }],
        ["userId の指定", { ...body, userId: "b" }],
        ["createdAt の指定", { ...body, createdAt: "2000-01-01T00:00:00.000Z" }],
    ])("不正な回答は 400: %s", async (_, input) => {
        expect((await post(setup(), "a", input)).status).toBe(400)
    })
})

describe("DynamoDB の問診の保存", () => {
    const stored = { createdAt: "2026-04-01T00:00:00.000Z", ...body }
    const fake = (output: object) => {
        const send = vi.fn(async (_command: { input: Record<string, unknown> }) => output)
        return { send, repository: createDynamoQuestionnaireRepository("table", { send } as never) }
    }

    it("patientId と createdAt をキーにして保存する", async () => {
        const { send, repository } = fake({})
        await repository.add("a", stored)
        expect(send.mock.calls[0]?.[0].input).toEqual({ TableName: "table", Item: { patientId: "a", visitDate: "2026-04-01", ...stored } })
    })

    it("自分の項目を新しい順に1件だけ読み、patientId は返さない", async () => {
        const { send, repository } = fake({ Items: [{ patientId: "a", ...stored }] })
        expect(await repository.latest("a")).toEqual(stored)
        expect(send.mock.calls[0]?.[0].input).toMatchObject({
            TableName: "table",
            KeyConditionExpression: "patientId = :patientId",
            ExpressionAttributeValues: { ":patientId": "a" },
            ScanIndexForward: false,
            Limit: 1,
        })
    })

    it("項目がなければ undefined", async () => {
        expect(await fake({ Items: [] }).repository.latest("a")).toBeUndefined()
    })
})
