// Cognito のログイン画面を使う認可コードフロー + PKCE。Web 標準の機能だけで実装する
export type AuthConfig = { domain: string; clientId: string }
type TokenStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">

const TOKEN_KEY = "monshin.token"
const PENDING_KEY = "monshin.pkce"

export const redirectUri = (origin: string) => `${origin}/auth/callback`

export function readAuthConfig(env: Record<string, unknown>): AuthConfig | null {
    const domain = env.VITE_COGNITO_DOMAIN
    const clientId = env.VITE_COGNITO_CLIENT_ID
    if (typeof domain !== "string" || typeof clientId !== "string" || !domain || !clientId) return null
    return { domain: domain.replace(/\/$/, ""), clientId }
}

const base64Url = (bytes: Uint8Array) =>
    btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")

const randomString = () => base64Url(crypto.getRandomValues(new Uint8Array(32)))

export async function createChallenge(verifier: string) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
    return base64Url(new Uint8Array(digest))
}

export async function createLoginUrl(config: AuthConfig, origin: string, storage: TokenStorage) {
    const verifier = randomString()
    const state = randomString()
    storage.setItem(PENDING_KEY, JSON.stringify({ verifier, state }))

    const url = new URL("/oauth2/authorize", config.domain)
    url.search = new URLSearchParams({
        response_type: "code",
        client_id: config.clientId,
        redirect_uri: redirectUri(origin),
        scope: "openid",
        state,
        code_challenge: await createChallenge(verifier),
        code_challenge_method: "S256",
    }).toString()
    return url.toString()
}

/** ログイン後に戻った URL から、アクセストークンを受け取って保存する */
export async function completeLogin(
    config: AuthConfig,
    currentUrl: URL,
    storage: TokenStorage,
    fetchFn: typeof fetch = fetch,
) {
    const pending = JSON.parse(storage.getItem(PENDING_KEY) ?? "null") as { verifier: string; state: string } | null
    storage.removeItem(PENDING_KEY)

    const code = currentUrl.searchParams.get("code")
    // state が一致しなければ、自分が始めたログインではない
    if (!pending || !code || currentUrl.searchParams.get("state") !== pending.state) {
        throw new Error("ログインをやり直してください")
    }

    const response = await fetchFn(new URL("/oauth2/token", config.domain), {
        method: "POST",
        body: new URLSearchParams({
            grant_type: "authorization_code",
            client_id: config.clientId,
            code,
            redirect_uri: redirectUri(currentUrl.origin),
            code_verifier: pending.verifier,
        }),
    })
    if (!response.ok) throw new Error("ログインに失敗しました")

    const token = (await response.json()) as { access_token: string; expires_in: number }
    // リフレッシュトークンは保存しない。タブを閉じると消える
    storage.setItem(
        TOKEN_KEY,
        JSON.stringify({ accessToken: token.access_token, expiresAt: Date.now() + token.expires_in * 1000 }),
    )
}

export function readAccessToken(storage: TokenStorage, now = Date.now()): string | undefined {
    const saved = JSON.parse(storage.getItem(TOKEN_KEY) ?? "null") as { accessToken: string; expiresAt: number } | null
    return saved && saved.expiresAt > now ? saved.accessToken : undefined
}

export const clearToken = (storage: TokenStorage) => storage.removeItem(TOKEN_KEY)

export function createLogoutUrl(config: AuthConfig, origin: string) {
    const url = new URL("/logout", config.domain)
    url.search = new URLSearchParams({ client_id: config.clientId, logout_uri: `${origin}/` }).toString()
    return url.toString()
}
