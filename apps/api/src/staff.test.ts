import { QUESTIONNAIRE_VERSION, todayInJapan, type PatientDetail, type ReceptionRow } from "@monshin/shared"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createMemoryAccountDirectory } from "./accountDirectory"
import { createApp } from "./app"
import { createMemoryPatientRepository } from "./patientRepository"
import { createMemoryQuestionnaireRepository } from "./questionnaireRepository"
import { createMemoryReceptionRepository } from "./receptionRepository"

// すべて架空のデータ
const profile = {
    name: "架空 花子",
    nameKana: "かくう はなこ",
    birthDate: "1990-04-01",
    sex: "female",
    postalCode: "100-0001",
    address: "東京都架空区1-2-3",
    phone: "090-0000-0000",
}
const questionnaire = {
    version: QUESTIONNAIRE_VERSION,
    answers: { symptoms: ["fever"], since: "today", temperature: 38, medication: "no" },
}

function setup() {
    const patients = createMemoryPatientRepository()
    const audit = vi.fn()
    const app = createApp({
        patients,
        questionnaires: createMemoryQuestionnaireRepository(),
        receptions: createMemoryReceptionRepository(),
        accounts: createMemoryAccountDirectory(),
        audit,
        getUser: (c) => {
            const sub = c.req.header("x-test-user")
            return sub ? { sub, groups: sub.startsWith("staff") ? ["staff"] : [] } : undefined
        },
    })
    const call = (method: string, path: string, body?: unknown, user = "staff-1") =>
        app.request(`/api${path}`, {
            method,
            headers: { "x-test-user": user, "content-type": "application/json" },
            body: body === undefined ? undefined : JSON.stringify(body),
        })
    const register = async (extra: object = {}) =>
        ((await (await call("POST", "/staff/patients", { profile, ...extra })).json()) as { patientId: string }).patientId
    const list = async (date = todayInJapan()) =>
        (await (await call("GET", `/staff/receptions?date=${date}`)).json()) as ReceptionRow[]
    const detail = async (patientId: string) =>
        (await (await call("GET", `/staff/patients/${patientId}`)).json()) as PatientDetail
    return { call, register, list, detail, patients, audit }
}

afterEach(() => vi.useRealTimers())

describe("患者の登録", () => {
    it("201 で patientId を返し、詳細を読める", async () => {
        const { call, detail } = setup()
        const response = await call("POST", "/staff/patients", { profile })
        expect(response.status).toBe(201)
        const { patientId } = (await response.json()) as { patientId: string }
        expect(await detail(patientId)).toMatchObject({
            patientId,
            profile: { name: profile.name, phone: "09000000000", age: expect.any(Number) },
        })
    })

    it("メールアドレスがあれば、アカウントを作って結び付ける", async () => {
        const { register, call, patients } = setup()
        const patientId = await register({ email: "hanako@example.com" })
        const sub = "sub:hanako@example.com"
        expect(await patients.findIdByAccount(sub)).toBe(patientId)
        expect((await call("GET", "/me/profile", undefined, sub)).status).toBe(200)
    })

    it("登録済みのメールアドレスは 409 で、患者を増やさない", async () => {
        const { register, call } = setup()
        await register({ email: "hanako@example.com" })
        expect((await call("POST", "/staff/patients", { profile, email: "hanako@example.com" })).status).toBe(409)
    })

    it.each([
        ["基本情報がない", {}],
        ["メールアドレスの形式", { profile, email: "x" }],
        ["patientId の指定", { profile, patientId: "p" }],
    ])("不正な入力は 400: %s", async (_, body) => {
        expect((await setup().call("POST", "/staff/patients", body)).status).toBe(400)
    })

    it("患者は登録できない", async () => {
        expect((await setup().call("POST", "/staff/patients", { profile }, "a")).status).toBe(403)
    })
})

describe("代理入力と受付一覧", () => {
    it("代理入力した回答が、その日の一覧に出る", async () => {
        const { call, register, list } = setup()
        const patientId = await register()
        expect((await call("POST", `/staff/patients/${patientId}/questionnaires`, questionnaire)).status).toBe(201)
        expect(await list()).toEqual([
            {
                receptionId: expect.any(String),
                patientId,
                createdAt: expect.any(String),
                name: profile.name,
                symptoms: ["fever"],
                temperature: 38,
                status: "waiting",
            },
        ])
    })

    it("日付は日本時間で分ける", async () => {
        const { call, register, list } = setup()
        const patientId = await register()
        // UTC では 3/31、日本時間では 4/1
        vi.useFakeTimers({ now: new Date("2026-03-31T15:30:00.000Z") })
        await call("POST", `/staff/patients/${patientId}/questionnaires`, questionnaire)
        expect(await list("2026-04-01")).toHaveLength(1)
        expect(await list("2026-03-31")).toHaveLength(0)
    })

    it("患者本人の回答も一覧に出る", async () => {
        const { call, list } = setup()
        await call("PUT", "/me/profile", profile, "a")
        await call("POST", "/me/questionnaires", questionnaire, "a")
        expect(await list()).toHaveLength(1)
    })

    it("いない患者への代理入力は 404", async () => {
        expect((await setup().call("POST", "/staff/patients/none/questionnaires", questionnaire)).status).toBe(404)
    })

    it("日付の指定が不正なら 400", async () => {
        expect((await setup().call("GET", "/staff/receptions?date=today")).status).toBe(400)
    })
})

describe("受付とメモ", () => {
    const prepare = async () => {
        const context = setup()
        const patientId = await context.register()
        await context.call("POST", `/staff/patients/${patientId}/questionnaires`, questionnaire)
        const receptionId = (await context.list())[0]!.receptionId
        const path = `/staff/receptions/${encodeURIComponent(receptionId)}`
        return { ...context, patientId, path }
    }

    it("保存すると、詳細と一覧に反映される", async () => {
        const { call, detail, list, patientId, path } = await prepare()
        expect((await call("PUT", path, { status: "received", memo: "架空のメモ" })).status).toBe(200)
        expect((await detail(patientId)).reception).toMatchObject({
            status: "received",
            memo: "架空のメモ",
            updatedBy: "staff-1",
        })
        expect((await list())[0]?.status).toBe("received")
    })

    it.each([
        [{ status: "unknown", memo: "" }],
        [{ status: "done", memo: "あ".repeat(1001) }],
        [{ status: "done", memo: "", updatedBy: "x" }],
    ])("不正な入力は 400", async (body) => {
        const { call, path } = await prepare()
        expect((await call("PUT", path, body)).status).toBe(400)
    })

    it("回答のない受付は 404", async () => {
        const { call } = await prepare()
        expect((await call("PUT", "/staff/receptions/none_x", { status: "done", memo: "" })).status).toBe(404)
    })

    it("患者の API は、メモを返さない", async () => {
        const { call, path, register } = await prepare()
        await call("PUT", path, { status: "done", memo: "ひみつ" })
        await register({ email: "other@example.com" })
        await call("POST", "/me/questionnaires", questionnaire, "a")
        const body = await (await call("GET", "/me/questionnaires/latest", undefined, "a")).text()
        expect(body).not.toContain("ひみつ")
        expect(body).not.toContain("enteredBy")
        expect(body).not.toContain("visitDate")
    })
})

describe("操作の記録", () => {
    it("誰がどの患者に何をしたかを記録し、氏名や内容は含めない", async () => {
        const { register, detail, audit } = setup()
        const patientId = await register()
        await detail(patientId)
        expect(audit).toHaveBeenCalledWith({ staff: "staff-1", action: "patient.read", patientId })
        expect(JSON.stringify(audit.mock.calls)).not.toContain("架空")
    })
})

describe("accounts", () => {
    it("メモリ版は、同じメールアドレスを2回作れない", async () => {
        const accounts = createMemoryAccountDirectory()
        await accounts.createAccount("a@example.com", false)
        await expect(accounts.createAccount("a@example.com", false)).rejects.toThrow()
    })
})
