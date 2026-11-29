// 型だけを import する。入力チェックの本体はサーバー側にある
import type { ProfileResponse, Questionnaire } from "@monshin/shared"

export type FieldError = { field: string; message: string }

export class UnauthorizedError extends Error {}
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
    const response = await fetchFn(`/api/me/${path}`, { ...init, headers, signal: AbortSignal.timeout(10_000) })
    if (response.status === 401) throw new UnauthorizedError("ログインしてください")
    return response
}

const failed = (status: number) => new Error(`通信に失敗しました(${status})`)

/** 未登録の場合は undefined */
export async function getProfile(token?: string, fetchFn: typeof fetch = fetch) {
    const response = await request("profile", token, {}, fetchFn)
    if (response.status === 404) return undefined
    if (!response.ok) throw failed(response.status)
    return (await response.json()) as ProfileResponse
}

export async function saveProfile(input: Record<string, string>, token?: string, fetchFn: typeof fetch = fetch) {
    const response = await request(
        "profile",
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
    const response = await request("questionnaires/latest", token, {}, fetchFn)
    if (response.status === 404) return undefined
    if (!response.ok) throw failed(response.status)
    return (await response.json()) as Questionnaire
}

export async function saveQuestionnaire(input: unknown, token?: string, fetchFn: typeof fetch = fetch) {
    const response = await request(
        "questionnaires",
        token,
        { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) },
        fetchFn,
    )
    await ensureSaved(response)
    return (await response.json()) as Questionnaire
}
