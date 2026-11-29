import type { ProfileResponse } from "@monshin/shared"
import { Button, Group, Radio, Text, TextInput } from "@mantine/core"
import { createFileRoute } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { getProfile, saveProfile, UnauthorizedError, ValidationError } from "../api"
import { authConfig, useSession } from "../session"
import { Sheet } from "../Sheet"
import classes from "./index.module.css"

export const Route = createFileRoute("/")({ component: ProfilePage })

function ProfilePage() {
    const { status, data: profile, setData: setProfile, token, signOutLocally, login, logout } = useSession(getProfile)
    const [errors, setErrors] = useState<Record<string, string>>({})
    const [message, setMessage] = useState("")
    const [saving, setSaving] = useState(false)

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        // 入力値は FormData(Web 標準)で読み取る
        const input = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
        setErrors({})
        setMessage("")
        setSaving(true)
        try {
            setProfile(await saveProfile(input, token()))
            setMessage("保存しました")
        } catch (error) {
            if (error instanceof UnauthorizedError) signOutLocally()
            else if (error instanceof ValidationError) {
                setErrors(Object.fromEntries(error.errors.map((e) => [e.field, toJapanese(e.message)])))
                setMessage(error.message)
            } else setMessage("保存できませんでした。時間をおいてやり直してください")
        } finally {
            setSaving(false)
        }
    }

    const field = (name: keyof ProfileResponse) => ({
        name,
        defaultValue: String(profile?.[name] ?? ""),
        error: errors[name],
        required: true,
        classNames: { root: classes.fieldRow, label: classes.fieldLabel },
    })

    return (
        <Sheet title="内科 問診票(基本情報)" status={status} onLogin={login}>
            <form onSubmit={handleSubmit}>
                <TextInput {...field("nameKana")} label="ふりがな" pattern="[ぁ-ゖー\s]+" title="ひらがなで入力してください" maxLength={50} />
                <TextInput {...field("name")} label="氏名" autoComplete="name" maxLength={50} />
                <TextInput {...field("birthDate")} label="生年月日" type="date" min="1900-01-01" />
                <Radio.Group {...field("sex")} label="性別">
                    <Group py={6}>
                        <Radio value="male" label="男性" required />
                        <Radio value="female" label="女性" />
                        <Radio value="other" label="その他" />
                        <Radio value="unanswered" label="回答しない" />
                    </Group>
                </Radio.Group>
                <TextInput {...field("postalCode")} label="郵便番号" inputMode="numeric" autoComplete="postal-code" />
                <TextInput {...field("address")} label="住所" autoComplete="street-address" maxLength={200} />
                <TextInput {...field("phone")} label="電話番号" type="tel" autoComplete="tel" />

                <Group justify="space-between" p="md">
                    <Text size="sm">{profile ? `年齢: ${profile.age}歳` : "未登録です"}</Text>
                    <Group>
                        {authConfig && (
                            <Button type="button" variant="default" onClick={logout}>
                                ログアウト
                            </Button>
                        )}
                        <Button type="submit" loading={saving}>
                            保存
                        </Button>
                    </Group>
                </Group>
                <Text ta="center" pb="md" role="status">
                    {message}
                </Text>
            </form>
        </Sheet>
    )
}

// サーバーの検証には英語の既定メッセージもあるので、その場合は日本語にする
const toJapanese = (message: string) => (/[ぁ-んァ-ン一-龠]/.test(message) ? message : "入力内容を確認してください")
