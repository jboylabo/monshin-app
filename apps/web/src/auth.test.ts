import { describe, expect, it, vi } from "vitest"
import { completeLogin, createChallenge, createLoginUrl, readAccessToken, readAuthConfig } from "./auth"

const config = { domain: "https://example.auth.test", clientId: "client" }
const origin = "http://localhost:5173"

function memoryStorage() {
    const map = new Map<string, string>()
    return {
        getItem: (key: string) => map.get(key) ?? null,
        setItem: (key: string, value: string) => void map.set(key, value),
        removeItem: (key: string) => void map.delete(key),
    }
}

const tokenResponse = () => vi.fn<typeof fetch>(async () => Response.json({ access_token: "token", expires_in: 3600 }))

describe("auth", () => {
    it("RFC 7636 の例と同じ code_challenge を作る", async () => {
        expect(await createChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
        )
    })

    it("設定が足りなければ null", () => {
        expect(readAuthConfig({ VITE_COGNITO_DOMAIN: "https://a.test" })).toBeNull()
    })

    it("state が一致すればトークンを保存する", async () => {
        const storage = memoryStorage()
        const login = new URL(await createLoginUrl(config, origin, storage))
        expect(login.searchParams.get("code_challenge_method")).toBe("S256")

        const fetchFn = tokenResponse()
        const callback = new URL(`${origin}/auth/callback?code=abc&state=${login.searchParams.get("state")}`)
        await completeLogin(config, callback, storage, fetchFn)

        const body = fetchFn.mock.calls[0]?.[1]?.body as URLSearchParams
        expect(await createChallenge(body.get("code_verifier") ?? "")).toBe(login.searchParams.get("code_challenge"))
        expect(readAccessToken(storage)).toBe("token")
        expect(readAccessToken(storage, Date.now() + 3_601_000)).toBeUndefined()
    })

    it("state が違えばトークンを要求しない", async () => {
        const storage = memoryStorage()
        await createLoginUrl(config, origin, storage)
        const fetchFn = tokenResponse()
        const callback = new URL(`${origin}/auth/callback?code=abc&state=other`)
        await expect(completeLogin(config, callback, storage, fetchFn)).rejects.toThrow()
        expect(fetchFn).not.toHaveBeenCalled()
    })
})
