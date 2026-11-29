// P2 基本情報
import { Button, Group, Text } from "@mantine/core"
import { createFileRoute } from "@tanstack/react-router"
import type { SubmitEvent } from "react"
import { getProfile, saveProfile } from "../api"
import { ProfileFields } from "../ProfileFields"
import { useSession } from "../session"
import { Sheet } from "../Sheet"
import { useSubmit } from "../useSubmit"

export const Route = createFileRoute("/profile")({ component: ProfilePage })

function ProfilePage() {
    const { status, data: profile, setData, token, signOutLocally, login, logout } = useSession(getProfile)
    const { saving, message, errors, submit } = useSubmit(signOutLocally)

    const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault()
        // 入力値は FormData(Web 標準)で読み取る
        const input = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
        void submit(async () => setData(await saveProfile(input, token())))
    }

    return (
        <Sheet title="内科 問診票(基本情報)" status={status} onLogin={login} onLogout={logout}>
            <form onSubmit={handleSubmit}>
                <ProfileFields profile={profile} errors={errors} />
                <Group justify="space-between" p="md">
                    <Text size="sm">{profile ? `年齢: ${profile.age}歳` : "未登録です"}</Text>
                    <Button type="submit" loading={saving}>
                        保存
                    </Button>
                </Group>
                <Text ta="center" pb="md" role="status">
                    {message}
                </Text>
            </form>
        </Sheet>
    )
}
