import { z } from "zod"
import { profileSchema, type Profile } from "./profile"
import type { Questionnaire } from "./questionnaire"
import { RECEPTION_STATUSES, type ReceptionStatus } from "./reception"

export const receptionSchema = z.strictObject({
    status: z.enum(RECEPTION_STATUSES.map((status) => status.value)),
    memo: z.string().max(1000, "メモは1000文字までです"),
})

export const registerPatientSchema = z.strictObject({
    profile: profileSchema,
    // メールアドレスがある患者だけ、ログインのアカウントを作る
    email: z.email("メールアドレスの形式で入力してください").max(254).optional(),
    sendInvitation: z.boolean().default(false),
})

export type Reception = { status: ReceptionStatus; memo: string; updatedBy?: string; updatedAt?: string }
export type ReceptionRow = {
    receptionId: string
    patientId: string
    createdAt: string
    name: string
    symptoms: Questionnaire["answers"]["symptoms"]
    temperature?: number
    status: ReceptionStatus
}
export type PatientDetail = {
    patientId: string
    profile: Profile & { age: number }
    questionnaire?: Questionnaire
    receptionId?: string
    reception?: Reception
}
