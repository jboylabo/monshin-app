import {
    calculateAge,
    questionnaireSchema,
    receptionSchema,
    registerPatientSchema,
    type PatientDetail,
    type Questionnaire,
    type Reception,
    type ReceptionRow,
} from "@monshin/shared"
import { Hono } from "hono"
import { z } from "zod"
import { AccountExistsError, type AccountDirectory } from "./accountDirectory"
import type { User } from "./auth"
import { badRequest, limit } from "./http"
import type { PatientRepository } from "./patientRepository"
import type { QuestionnaireRepository } from "./questionnaireRepository"
import type { ReceptionRepository } from "./receptionRepository"

/** 病院の人の操作の記録。氏名や回答の内容は含めない */
export type AuditEntry = { staff: string; action: string; patientId?: string; date?: string }

export type StaffOptions = {
    patients: PatientRepository
    questionnaires: QuestionnaireRepository
    receptions: ReceptionRepository
    accounts: AccountDirectory
    audit: (entry: AuditEntry) => void
}

const toReceptionId = (patientId: string, createdAt: string) => `${patientId}_${createdAt}`
const notReceived: Reception = { status: "waiting", memo: "" }

/** staff の確認は、呼び出し元(app.ts)で行う */
export function createStaffRoutes({ patients, questionnaires, receptions, accounts, audit }: StaffOptions) {
    const routes = new Hono<{ Variables: { user: User } }>()

    routes.get("/receptions", async (c) => {
        const date = z.iso.date().safeParse(c.req.query("date"))
        if (!date.success) return c.json({ message: "Bad Request" }, 400)

        const records = await questionnaires.listByDate(date.data)
        const rows = await Promise.all(
            records.map(async ({ patientId, createdAt, answers }): Promise<ReceptionRow> => {
                const [profile, reception] = await Promise.all([
                    patients.getProfile(patientId),
                    receptions.get(patientId, createdAt),
                ])
                return {
                    receptionId: toReceptionId(patientId, createdAt),
                    patientId,
                    createdAt,
                    name: profile?.name ?? "(基本情報なし)",
                    symptoms: answers.symptoms,
                    temperature: answers.temperature,
                    status: reception?.status ?? notReceived.status,
                }
            }),
        )
        audit({ staff: c.get("user").sub, action: "reception.list", date: date.data })
        return c.json(rows)
    })

    routes.put("/receptions/:receptionId", limit, async (c) => {
        const body: unknown = await c.req.json().catch(() => undefined)
        const result = receptionSchema.safeParse(body)
        if (!result.success) return c.json(badRequest(result.error), 400)

        const [patientId = "", createdAt = ""] = c.req.param("receptionId").split("_")
        if (!(await questionnaires.get(patientId, createdAt))) return c.json({ message: "Not Found" }, 404)

        const staff = c.get("user").sub
        const reception: Reception = { ...result.data, updatedBy: staff, updatedAt: new Date().toISOString() }
        await receptions.put(patientId, createdAt, reception)
        audit({ staff, action: "reception.update", patientId })
        return c.json(reception)
    })

    routes.post("/patients", limit, async (c) => {
        const body: unknown = await c.req.json().catch(() => undefined)
        const result = registerPatientSchema.safeParse(body)
        if (!result.success) return c.json(badRequest(result.error), 400)
        const { profile, email, sendInvitation } = result.data

        let sub: string | undefined
        try {
            // 先にアカウントを作る。登録済みなら、患者を作らずに終わる
            if (email) sub = await accounts.createAccount(email, sendInvitation)
        } catch (error) {
            if (error instanceof AccountExistsError) {
                return c.json({ message: "このメールアドレスは登録済みです" }, 409)
            }
            throw error
        }

        const patientId = crypto.randomUUID()
        await patients.putProfile(patientId, profile)
        if (sub) await patients.linkAccount(sub, patientId)
        audit({ staff: c.get("user").sub, action: "patient.create", patientId })
        return c.json({ patientId }, 201)
    })

    routes.get("/patients/:patientId", async (c) => {
        const patientId = c.req.param("patientId")
        const profile = await patients.getProfile(patientId)
        if (!profile) return c.json({ message: "Not Found" }, 404)

        const questionnaire = await questionnaires.latest(patientId)
        const detail: PatientDetail = {
            patientId,
            profile: { ...profile, age: calculateAge(profile.birthDate) },
            ...(questionnaire && {
                questionnaire,
                receptionId: toReceptionId(patientId, questionnaire.createdAt),
                reception: (await receptions.get(patientId, questionnaire.createdAt)) ?? notReceived,
            }),
        }
        audit({ staff: c.get("user").sub, action: "patient.read", patientId })
        return c.json(detail)
    })

    routes.post("/patients/:patientId/questionnaires", limit, async (c) => {
        const body: unknown = await c.req.json().catch(() => undefined)
        const result = questionnaireSchema.safeParse(body)
        if (!result.success) return c.json(badRequest(result.error), 400)

        const patientId = c.req.param("patientId")
        if (!(await patients.getProfile(patientId))) return c.json({ message: "Not Found" }, 404)

        const staff = c.get("user").sub
        const questionnaire: Questionnaire = { createdAt: new Date().toISOString(), ...result.data }
        await questionnaires.add(patientId, questionnaire, staff)
        audit({ staff, action: "questionnaire.create", patientId })
        return c.json(questionnaire, 201)
    })

    return routes
}
