// 問診票の枠と、ログイン・読み込みの状態の表示
import { Alert, Button, Container, Group, Loader, Stack, Text, Title } from "@mantine/core"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import classes from "./routes/index.module.css"
import { authConfig, type Status } from "./session"

type Props = { title: string; status: Status; onLogin: () => void; children: ReactNode }

export function Sheet({ title, status, onLogin, children }: Props) {
    return (
        <Container size="sm" py="md">
            <nav className={classes.pageNav}>
                <Link to="/" activeProps={{ "aria-current": "page" }}>
                    基本情報
                </Link>
                <Link to="/questionnaire" activeProps={{ "aria-current": "page" }}>
                    今日の問診
                </Link>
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
