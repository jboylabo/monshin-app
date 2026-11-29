import { Alert, Container, Loader } from "@mantine/core"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { getMe } from "../api"
import { completeLogin, readAccessToken, readAuthConfig } from "../auth"

export const Route = createFileRoute("/auth/callback")({ component: Callback })

// 開発中は Effect が2回動くので、認可コードの交換は1回にまとめる
let exchange: Promise<void> | undefined

function Callback() {
    const navigate = Route.useNavigate()
    const [error, setError] = useState("")

    useEffect(() => {
        const config = readAuthConfig(import.meta.env)
        if (!config) {
            setError("ログインの設定がありません")
            return
        }
        exchange ??= completeLogin(config, new URL(location.href), sessionStorage)
        exchange.then(
            async () => {
                // 病院の人は受付一覧、患者は今日の問診を最初に表示する
                const role = await getMe(readAccessToken(sessionStorage)).then(
                    (me) => me.role,
                    () => "patient",
                )
                await navigate({ to: role === "staff" ? "/staff" : "/", replace: true })
            },
            (reason: unknown) => setError(reason instanceof Error ? reason.message : "ログインに失敗しました"),
        )
    }, [navigate])

    return (
        <Container size="sm" py="xl" ta="center">
            {error ? (
                <Alert color="red">
                    {error} <Link to="/">戻る</Link>
                </Alert>
            ) : (
                <Loader />
            )}
        </Container>
    )
}
