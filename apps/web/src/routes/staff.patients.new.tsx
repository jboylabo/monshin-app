// S3 患者の登録
import { Button, Checkbox, Group, Text, TextInput } from "@mantine/core"
import { createFileRoute } from "@tanstack/react-router"
import type { SubmitEvent } from "react"
import { getMe, ForbiddenError, registerPatient } from "../api"
import { ProfileFields } from "../ProfileFields"
import { useSession } from "../session"
import { Sheet } from "../Sheet"
import { useSubmit } from "../useSubmit"
import classes from "./sheet.module.css"

export const Route = createFileRoute("/staff/patients/new")({ component: NewPatientPage })

const load = async (token?: string) => {
    const me = await getMe(token)
    if (me.role !== "staff") throw new ForbiddenError()
    return me
}

function NewPatientPage() {
    const navigate = Route.useNavigate()
    const { status, token, signOutLocally, login, logout } = useSession(load)
    const { saving, message, errors, submit } = useSubmit(signOutLocally)

    const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault()
        const { email, sendInvitation, ...profile } = Object.fromEntries(new FormData(event.currentTarget))
        void submit(async () => {
            const { patientId } = await registerPatient(
                { profile, ...(email && { email, sendInvitation: sendInvitation === "on" }) },
                token(),
            )
            await navigate({ to: "/staff/patients/$patientId", params: { patientId } })
        })
    }

    return (
        <Sheet title="患者の登録" status={status} onLogin={login} onLogout={logout}>
            <form onSubmit={handleSubmit}>
                <ProfileFields errors={errors} autoFill={false} />
                <TextInput
                    name="email"
                    type="email"
                    label="メールアドレス"
                    description="入力すると、患者のログイン用アカウントも作ります"
                    error={errors.email}
                    autoComplete="off"
                    classNames={{ root: classes.fieldRow, label: classes.fieldLabel }}
                />
                <Checkbox name="sendInvitation" label="招待メールを送る(架空のアドレスには送らないでください)" p="md" />
                <Group justify="flex-end" px="md">
                    <Button type="submit" loading={saving}>
                        登録
                    </Button>
                </Group>
                <Text ta="center" py="md" role="status">
                    {message}
                </Text>
            </form>
        </Sheet>
    )
}
