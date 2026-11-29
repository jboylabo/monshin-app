// 画面で共通の、ログイン状態と読み込みの処理
import { useCallback, useEffect, useState } from "react"
import { ForbiddenError, UnauthorizedError } from "./api"
import { clearToken, createLoginUrl, createLogoutUrl, readAccessToken, readAuthConfig } from "./auth"

export const authConfig = readAuthConfig(import.meta.env)
// ログインなしは、開発サーバーでローカル API を使う場合だけ
const localMode = !authConfig && import.meta.env.DEV

export type Status = "loading" | "signedOut" | "forbidden" | "ready" | "loadError"

/** 画面を開いたときに load を1回呼ぶ。load には、コンポーネントの外で定義した関数を渡す */
export function useSession<T>(load: (token?: string) => Promise<T>) {
    const [status, setStatus] = useState<Status>("loading")
    const [data, setData] = useState<T>()

    const signOutLocally = useCallback(() => {
        clearToken(sessionStorage)
        setData(undefined)
        setStatus("signedOut")
    }, [])

    /** API に付けるトークン。期限切れなら UnauthorizedError */
    const token = useCallback(() => {
        const value = authConfig ? readAccessToken(sessionStorage) : undefined
        if (!localMode && !value) throw new UnauthorizedError()
        return value
    }, [])

    useEffect(() => {
        let ignore = false
        setStatus("loading")
        Promise.resolve()
            .then(() => load(token()))
            .then(
                (result) => {
                    if (ignore) return
                    setData(result)
                    setStatus("ready")
                },
                (error: unknown) => {
                    if (ignore) return
                    if (error instanceof UnauthorizedError) signOutLocally()
                    else setStatus(error instanceof ForbiddenError ? "forbidden" : "loadError")
                },
            )
        return () => {
            ignore = true
        }
    }, [load, token, signOutLocally])

    const login = async () => {
        if (authConfig) location.assign(await createLoginUrl(authConfig, location.origin, sessionStorage))
    }

    const logout = () => {
        signOutLocally()
        if (authConfig) location.assign(createLogoutUrl(authConfig, location.origin))
    }

    return { status, data, setData, token, signOutLocally, login, logout }
}
