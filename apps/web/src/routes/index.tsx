// P1 今日の問診
import { Alert, Text } from "@mantine/core"
import { QUESTIONNAIRE_VERSION } from "@monshin/shared/questions"
import { createFileRoute, Link } from "@tanstack/react-router"
import { getLatestQuestionnaire, getMe, saveQuestionnaire } from "../api"
import { formatDateTime } from "../format"
import { QuestionnaireForm } from "../QuestionnaireForm"
import { useSession } from "../session"
import { Sheet } from "../Sheet"

export const Route = createFileRoute("/")({ component: TodayPage })

const load = async (token?: string) => {
    const [me, previous] = await Promise.all([getMe(token), getLatestQuestionnaire(token)])
    return { me, previous }
}

function TodayPage() {
    const { status, data, setData, token, signOutLocally, login, logout } = useSession(load)
    const previous = data?.previous

    return (
        <Sheet title="内科 問診票(今日の症状)" status={status} onLogin={login} onLogout={logout}>
            {data && !data.me.hasProfile && (
                <Alert m="md">
                    基本情報が未登録です。先に <Link to="/profile">基本情報</Link> を入力してください。
                </Alert>
            )}
            {previous && (
                <Text size="sm" ta="center" mb="xs">
                    前回({formatDateTime(previous.createdAt)})の内容です。変わった所だけ直してください。
                </Text>
            )}
            <QuestionnaireForm
                // 版が違う回答は、質問が変わっているので入れない
                answers={previous?.version === QUESTIONNAIRE_VERSION ? previous.answers : undefined}
                onUnauthorized={signOutLocally}
                onSave={async (input) => {
                    const saved = await saveQuestionnaire(input, token())
                    setData((current) => current && { ...current, previous: saved })
                }}
            />
        </Sheet>
    )
}
