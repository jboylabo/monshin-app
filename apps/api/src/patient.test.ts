import { QUESTIONNAIRE_VERSION } from "@monshin/shared"
import { describe, expect, it, vi } from "vitest"
import { createMemoryAccountDirectory } from "./accountDirectory"
import { createApp } from "./app"
import { createMemoryReceptionRepository } from "./receptionRepository"
import { parseGroups } from "./auth"
import { createDynamoPatientRepository } from "./dynamoPatientRepository"
import { createMemoryPatientRepository } from "./patientRepository"
import { createMemoryQuestionnaireRepository } from "./questionnaireRepository"

// すべて架空のデータ
const profile = {
    name: "架空 太郎",
    nameKana: "かくう たろう",
    birthDate: "1990-04-01",
    sex: "male",
    postalCode: "1000001",
    address: "東京都架空区1-2-3",
    phone: "09000000000",
}
const questionnaire = {
    version: QUESTIONNAIRE_VERSION,
    answers: { symptoms: ["fever"], since: "today", medication: "no" },
}

function setup() {
    const patients = createMemoryPatientRepository()
    const questionnaires = createMemoryQuestionnaireRepository()
    const app = createApp({
        patients,
        questionnaires,
        receptions: createMemoryReceptionRepository(),
        accounts: createMemoryAccountDirectory(),
        audit: () => {},
        getUser: (c) => {
            const sub = c.req.header("x-test-user")
            return sub ? { sub, groups: parseGroups(c.req.header("x-test-groups")) } : undefined
        },
    })
    const call = (path: string, sub: string, init: RequestInit = {}, groups = "") =>
        app.request(path, {
            ...init,
            headers: { "x-test-user": sub, "x-test-groups": groups, "content-type": "application/json" },
        })
    return { app, patients, questionnaires, call }
}

describe("parseGroups", () => {
    it.each([
        [["staff", "other"], ["staff", "other"]],
        ["[staff]", ["staff"]],
        ["[other staff]", ["other", "staff"]],
        ["other,staff", ["other", "staff"]],
        ["", []],
        [undefined, []],
        [123, []],
        [[1, "staff"], ["staff"]],
    ])("%j", (claim, expected) => {
        expect(parseGroups(claim)).toEqual(expected)
    })
})

describe("GET /api/me", () => {
    it("ログインしていなければ 401", async () => {
        expect((await setup().app.request("/api/me")).status).toBe(401)
    })

    it("グループがなければ患者で、基本情報は未登録", async () => {
        const { call } = setup()
        expect(await (await call("/api/me", "a")).json()).toEqual({ role: "patient", hasProfile: false })
    })

    it("基本情報を保存すると hasProfile になる", async () => {
        const { call } = setup()
        await call("/api/me/profile", "a", { method: "PUT", body: JSON.stringify(profile) })
        expect(await (await call("/api/me", "a")).json()).toEqual({ role: "patient", hasProfile: true })
    })

    it("staff グループは病院", async () => {
        const { call } = setup()
        expect(await (await call("/api/me", "s", {}, "[staff]")).json()).toMatchObject({ role: "staff" })
    })
})

describe("/api/staff の権限", () => {
    it.each(["", "[patients]", "[staffs]", "[Staff]"])("staff でなければ 403: %j", async (groups) => {
        expect((await setup().call("/api/staff/receptions", "a", {}, groups)).status).toBe(403)
    })

    it("staff は通る(存在しないパスは 404)", async () => {
        expect((await setup().call("/api/staff/unknown", "s", {}, "[staff]")).status).toBe(404)
    })
})

describe("patientId", () => {
    it("基本情報と回答は、ログインの sub ではなく patientId で保存する", async () => {
        const { call, patients, questionnaires } = setup()
        await call("/api/me/profile", "a", { method: "PUT", body: JSON.stringify(profile) })
        await call("/api/me/questionnaires", "a", { method: "POST", body: JSON.stringify(questionnaire) })

        const patientId = await patients.findIdByAccount("a")
        expect(patientId).toBeTruthy()
        expect(patientId).not.toBe("a")
        expect(await patients.getProfile(patientId!)).toMatchObject({ name: profile.name })
        expect(await questionnaires.latest(patientId!)).toBeDefined()
        expect(await questionnaires.latest("a")).toBeUndefined()
    })

    it("読み取りだけでは患者を作らない", async () => {
        const { call, patients } = setup()
        for (const path of ["/api/me", "/api/me/profile", "/api/me/questionnaires/latest"]) await call(path, "a")
        expect(await patients.findIdByAccount("a")).toBeUndefined()
    })

    it("入力が不正なら患者を作らない", async () => {
        const { call, patients } = setup()
        await call("/api/me/profile", "a", { method: "PUT", body: "{}" })
        expect(await patients.findIdByAccount("a")).toBeUndefined()
    })

    it("アカウントごとに別の patientId で、何度呼んでも同じ", async () => {
        const patients = createMemoryPatientRepository()
        const [first, second, other] = await Promise.all([
            patients.ensureIdForAccount("a"),
            patients.ensureIdForAccount("a"),
            patients.ensureIdForAccount("b"),
        ])
        expect(first).toBe(second)
        expect(first).not.toBe(other)
    })
})

describe("DynamoDB の患者の保存", () => {
    const tables = { patients: "patients", accounts: "accounts" }
    type Command = { input: Record<string, unknown> }
    const fake = (...results: (object | Error)[]) => {
        const send = vi.fn(async (_command: Command) => {
            const result = results.shift() ?? {}
            if (result instanceof Error) throw result
            return result
        })
        return { send, patients: createDynamoPatientRepository(tables, { send } as never) }
    }
    const inputs = (send: ReturnType<typeof fake>["send"]) => send.mock.calls.map(([command]) => command.input)

    it("対応表を、強い整合性で読む", async () => {
        const { send, patients } = fake({ Item: { accountSub: "a", patientId: "p1" } })
        expect(await patients.findIdByAccount("a")).toBe("p1")
        expect(inputs(send)[0]).toEqual({ TableName: "accounts", Key: { accountSub: "a" }, ConsistentRead: true })
    })

    it("対応がなければ、上書きしない条件を付けて作る", async () => {
        const { send, patients } = fake({}, {})
        const patientId = await patients.ensureIdForAccount("a")
        expect(inputs(send)[1]).toEqual({
            TableName: "accounts",
            Item: { accountSub: "a", patientId },
            ConditionExpression: "attribute_not_exists(accountSub)",
        })
    })

    it("同時に作られていた場合は、先に作られた ID を返す", async () => {
        const conflict = Object.assign(new Error("exists"), { name: "ConditionalCheckFailedException" })
        const { patients } = fake({}, conflict, { Item: { patientId: "first" } })
        expect(await patients.ensureIdForAccount("a")).toBe("first")
    })

    it("ほかのエラーは、そのまま投げる", async () => {
        const { patients } = fake({}, new Error("boom"))
        await expect(patients.ensureIdForAccount("a")).rejects.toThrow("boom")
    })

    it("基本情報は patientId をキーにする", async () => {
        const { send, patients } = fake({}, { Item: { patientId: "p1", profile } })
        await patients.putProfile("p1", profile as never)
        expect(await patients.getProfile("p1")).toEqual(profile)
        expect(inputs(send)[0]).toEqual({ TableName: "patients", Item: { patientId: "p1", profile } })
        expect(inputs(send)[1]).toMatchObject({ TableName: "patients", Key: { patientId: "p1" } })
    })
})
