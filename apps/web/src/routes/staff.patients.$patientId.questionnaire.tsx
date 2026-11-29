// S4 紙の問診票の代理入力
import { Group, Text } from "@mantine/core"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useCallback } from "react"
import { getPatient, saveProxyQuestionnaire } from "../api"
import { QuestionnaireForm } from "../QuestionnaireForm"
import { useSession } from "../session"
import { Sheet } from "../Sheet"

export const Route = createFileRoute("/staff/patients/$patientId/questionnaire")({ component: ProxyPage })

function ProxyPage() {
    const { patientId } = Route.useParams()
    const navigate = Route.useNavigate()
    const load = useCallback((token?: string) => getPatient(patientId, token), [patientId])
    const { status, data, token, signOutLocally, login, logout } = useSession(load)

    return (
        <Sheet title="代理入力" status={status} onLogin={login} onLogout={logout}>
            <Group justify="space-between" px="md" pb="xs">
                <Text fw={700}>{data?.profile.name} さん</Text>
                <Link to="/staff/patients/$patientId" params={{ patientId }}>
                    詳細に戻る
                </Link>
            </Group>
            {/* 紙の内容を入力するので、前回の回答は入れない */}
            <QuestionnaireForm
                onUnauthorized={signOutLocally}
                onSave={async (input) => {
                    await saveProxyQuestionnaire(patientId, input, token())
                    await navigate({ to: "/staff/patients/$patientId", params: { patientId } })
                }}
            />
        </Sheet>
    )
}
