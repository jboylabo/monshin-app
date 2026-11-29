// 型だけを import する。入力チェックの本体はサーバー側にある
import type { PatientDetail, ProfileResponse, Questionnaire, Reception, ReceptionRow } from "@monshin/shared"

export type FieldError = { field: string; message: string }

export class UnauthorizedError extends Error {}
export class ForbiddenError extends Error {}
export class ConflictError extends Error {}
export class ValidationError extends Error {
    readonly errors: FieldError[]
    constructor(errors: FieldError[]) {
        super("入力内容を確認してください")
        this.errors = errors
    }
}

async function request(path: string, token: string | undefined, init: RequestInit, fetchFn: typeof fetch) {
    const headers = new Headers(init.headers)
    if (token) headers.set("authorization", `Bearer ${token}`)
    const response = await fetchFn(`/api/${path}`, { ...init, headers, signal: AbortSignal.timeout(10_000) })
    if (response.status === 401) throw new UnauthorizedError("ログインしてください")
    if (response.status === 403) throw new ForbiddenError("この画面を使う権限がありません")
    return response
}

const failed = (status: number) => new Error(`通信に失敗しました(${status})`)

/** 未登録の場合は undefined */
export async function getProfile(token?: string, fetchFn: typeof fetch = fetch) {
    const response = await request("me/profile", token, {}, fetchFn)
    if (response.status === 404) return undefined
    if (!response.ok) throw failed(response.status)
    return (await response.json()) as ProfileResponse
}

export async function saveProfile(input: Record<string, string>, token?: string, fetchFn: typeof fetch = fetch) {
    const response = await request(
        "me/profile",
        token,
        { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(input) },
        fetchFn,
    )
    await ensureSaved(response)
    return (await response.json()) as ProfileResponse
}

async function ensureSaved(response: Response) {
    if (response.status === 400) {
        const body = (await response.json()) as { errors?: FieldError[] }
        throw new ValidationError(body.errors ?? [])
    }
    if (!response.ok) throw failed(response.status)
}

/** まだ回答がない場合は undefined */
export async function getLatestQuestionnaire(token?: string, fetchFn: typeof fetch = fetch) {
    const response = await request("me/questionnaires/latest", token, {}, fetchFn)
    if (response.status === 404) return undefined
    if (!response.ok) throw failed(response.status)
    return (await response.json()) as Questionnaire
}

export async function saveQuestionnaire(input: unknown, token?: string, fetchFn: typeof fetch = fetch) {
    const response = await request(
        "me/questionnaires",
        token,
        { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) },
        fetchFn,
    )
    await ensureSaved(response)
    return (await response.json()) as Questionnaire
}

export type Me = { role: "staff" | "patient"; hasProfile: boolean }

async function getJson<T>(path: string, token?: string, fetchFn: typeof fetch = fetch) {
    const response = await request(path, token, {}, fetchFn)
    if (!response.ok) throw failed(response.status)
    return (await response.json()) as T
}

async function sendJson<T>(method: "POST" | "PUT", path: string, body: unknown, token?: string) {
    const response = await request(
        path,
        token,
        { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
        fetch,
    )
    if (response.status === 409) throw new ConflictError("このメールアドレスは登録済みです")
    await ensureSaved(response)
    return (await response.json()) as T
}

export const getMe = (token?: string) => getJson<Me>("me", token)
export const getReceptions = (date: string, token?: string) =>
    getJson<ReceptionRow[]>(`staff/receptions?date=${encodeURIComponent(date)}`, token)
export const getPatient = (patientId: string, token?: string) =>
    getJson<PatientDetail>(`staff/patients/${encodeURIComponent(patientId)}`, token)
export const saveReception = (receptionId: string, input: unknown, token?: string) =>
    sendJson<Reception>("PUT", `staff/receptions/${encodeURIComponent(receptionId)}`, input, token)
export const registerPatient = (input: unknown, token?: string) =>
    sendJson<{ patientId: string }>("POST", "staff/patients", input, token)
export const saveProxyQuestionnaire = (patientId: string, input: unknown, token?: string) =>
    sendJson<Questionnaire>("POST", `staff/patients/${encodeURIComponent(patientId)}/questionnaires`, input, token)
