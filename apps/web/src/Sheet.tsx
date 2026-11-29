// 問診票の枠、画面の切り替え、ログイン・読み込みの状態の表示
import { Alert, Button, Container, Group, Loader, Stack, Text, Title } from "@mantine/core"
import { Link } from "@tanstack/react-router"
import { type ReactNode, useEffect, useState } from "react"
import { getMe } from "./api"
import { readAccessToken } from "./auth"
import classes from "./routes/sheet.module.css"
import { authConfig, type Status } from "./session"

type Props = { title: string; status: Status; onLogin: () => void; onLogout: () => void; children: ReactNode }

/** 病院の人かどうか。メニューの表示にだけ使う(権限の確認は API が行う) */
function useIsStaff(ready: boolean) {
    const [isStaff, setIsStaff] = useState(false)
    useEffect(() => {
        if (!ready) return
        let ignore = false
        getMe(authConfig ? readAccessToken(sessionStorage) : undefined).then(
            (me) => !ignore && setIsStaff(me.role === "staff"),
            () => {},
        )
        return () => {
            ignore = true
        }
    }, [ready])
    return isStaff
}

export function Sheet({ title, status, onLogin, onLogout, children }: Props) {
    const signedIn = status !== "signedOut" && status !== "loading"
    const isStaff = useIsStaff(signedIn)
    const current = { "aria-current": "page" } as const
    const exact = { exact: true }

    return (
        <Container size="sm" py="md">
            <nav className={classes.pageNav}>
                <Link to="/" activeProps={current} activeOptions={exact}>
                    今日の問診
                </Link>
                <Link to="/profile" activeProps={current}>
                    基本情報
                </Link>
                {isStaff && (
                    <>
                        <Link to="/staff" activeProps={current} activeOptions={exact}>
                            受付一覧(病院)
                        </Link>
                        <Link to="/staff/patients/new" activeProps={current}>
                            患者の登録(病院)
                        </Link>
                    </>
                )}
                {authConfig && signedIn && (
                    <Button variant="subtle" size="compact-sm" ml="auto" onClick={onLogout}>
                        ログアウト
                    </Button>
                )}
            </nav>
            <div className={classes.sheet}>
                <Title order={1} className={classes.sheetTitle}>
                    {title}
                </Title>
                <Text size="sm" c="dimmed" ta="center" my="xs">
                    学習用です。架空のデータだけを入力してください。
                </Text>

                {status === "loading" && (
                    <Group justify="center" p="xl">
                        <Loader />
                    </Group>
                )}
                {status === "signedOut" && (
                    <Stack align="center" p="xl">
                        {authConfig ? (
                            <Button onClick={onLogin}>ログイン</Button>
                        ) : (
                            <Alert color="red">ログインの設定がありません</Alert>
                        )}
                    </Stack>
                )}
                {status === "forbidden" && (
                    <Alert color="red" m="md">
                        病院の人だけが使える画面です。
                    </Alert>
                )}
                {status === "loadError" && (
                    <Alert color="red" m="md">
                        読み込めませんでした。API が起動しているか確認して、再読み込みしてください。
                    </Alert>
                )}
                {status === "ready" && children}
            </div>
        </Container>
    )
}
