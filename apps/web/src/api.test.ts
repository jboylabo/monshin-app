import { describe, expect, it, vi } from "vitest"
import { getProfile, saveProfile, UnauthorizedError, ValidationError } from "./api"

const respond = (status: number, body: unknown = {}) =>
    vi.fn<typeof fetch>(async () => Response.json(body, { status }))

describe("api", () => {
    it("トークンを Authorization ヘッダーで送る", async () => {
        const fetchFn = respond(200, { name: "架空 太郎" })
        await getProfile("token", fetchFn)
        expect(new Headers(fetchFn.mock.calls[0]?.[1]?.headers).get("authorization")).toBe("Bearer token")
    })

    it("404 は未登録", async () => {
        expect(await getProfile(undefined, respond(404))).toBeUndefined()
    })

    it("401 は UnauthorizedError", async () => {
        await expect(getProfile("old", respond(401))).rejects.toBeInstanceOf(UnauthorizedError)
    })

    it("400 は項目ごとのエラー", async () => {
        const errors = [{ field: "phone", message: "電話番号を確認してください" }]
        const error = await saveProfile({}, "token", respond(400, { errors })).catch((e: unknown) => e)
        expect(error).toBeInstanceOf(ValidationError)
        expect((error as ValidationError).errors).toEqual(errors)
    })

    it("500 は例外", async () => {
        await expect(getProfile("token", respond(500))).rejects.toThrow("500")
    })
})
