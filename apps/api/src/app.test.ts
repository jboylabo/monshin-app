import { calculateAge, profileSchema } from "@monshin/shared"
import { describe, expect, it, vi } from "vitest"
import { createMemoryAccountDirectory } from "./accountDirectory"
import { createApp } from "./app"
import { createMemoryReceptionRepository } from "./receptionRepository"
import { createMemoryQuestionnaireRepository } from "./questionnaireRepository"
import { createMemoryPatientRepository } from "./patientRepository"

// すべて架空のデータ
const input = {
    name: "架空 太郎",
    nameKana: "かくう たろう",
    birthDate: "1990-04-01",
    sex: "male",
    postalCode: "１００－０００１",
    address: "東京都架空区1-2-3",
    phone: "090-0000-0000",
}

// テストでは、ヘッダーでユーザーを切り替える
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
const put = (app: ReturnType<typeof setup>, user: string, body: unknown) =>
    app.request("/api/me/profile", {
        method: "PUT",
        headers: { "x-test-user": user, "content-type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body),
    })
const get = (app: ReturnType<typeof setup>, user: string) =>
    app.request("/api/me/profile", { headers: { "x-test-user": user } })

describe("profile API", () => {
    it("ユーザーが分からなければ 401", async () => {
        expect((await setup().request("/api/me/profile")).status).toBe(401)
    })

    it("未登録は 404", async () => {
        expect((await get(setup(), "a")).status).toBe(404)
    })

    it("保存すると数字に整えて返し、取得できる", async () => {
        const app = setup()
        expect((await put(app, "a", input)).status).toBe(200)
        const response = await get(app, "a")
        expect(response.headers.get("cache-control")).toBe("no-store")
        expect(await response.json()).toMatchObject({
            phone: "09000000000",
            postalCode: "1000001",
            age: expect.any(Number),
        })
    })

    it("他のユーザーのデータは見えない", async () => {
        const app = setup()
        await put(app, "a", input)
        expect((await get(app, "b")).status).toBe(404)
    })

    it.each([
        ["電話番号", { ...input, phone: "12345" }],
        ["存在しない日付", { ...input, birthDate: "2001-02-29" }],
        ["未来の生年月日", { ...input, birthDate: "2999-01-01" }],
        ["漢字のふりがな", { ...input, nameKana: "架空" }],
        ["userId の指定", { ...input, userId: "b" }],
        ["壊れた JSON", "{"],
    ])("不正な入力は 400: %s", async (_, body) => {
        expect((await put(setup(), "a", body)).status).toBe(400)
    })

    it("大きすぎる本文は 413", async () => {
        expect((await put(setup(), "a", { ...input, address: "あ".repeat(10000) })).status).toBe(413)
    })
})

describe("shared", () => {
    it("誕生日の前後で年齢が変わる", () => {
        expect(calculateAge("1990-04-01", "2026-03-31")).toBe(35)
        expect(calculateAge("1990-04-01", "2026-04-01")).toBe(36)
    })

    it("固定電話の10桁も受け付ける", () => {
        expect(profileSchema.parse({ ...input, phone: "(03) 0000-0000" }).phone).toBe("0300000000")
    })
})

describe("Lambda の入口", () => {
    it("JWT の情報がないリクエストは、ヘッダーがあっても 401", async () => {
        vi.stubEnv("PATIENT_TABLE_NAME", "test-patients")
        vi.stubEnv("ACCOUNT_TABLE_NAME", "test-accounts")
        vi.stubEnv("QUESTIONNAIRE_TABLE_NAME", "test-questionnaires")
        vi.stubEnv("RECEPTION_TABLE_NAME", "test-receptions")
        vi.stubEnv("USER_POOL_ID", "test-pool")
        const { handler } = await import("./lambda")
        const event = {
            version: "2.0",
            rawPath: "/api/me/profile",
            rawQueryString: "",
            headers: { "x-test-user": "a" },
            requestContext: { domainName: "example.test", http: { method: "GET", path: "/api/me/profile" } },
            isBase64Encoded: false,
        }
        const result = (await handler(event as never, {} as never)) as { statusCode: number }
        expect(result.statusCode).toBe(401)
    })
})
