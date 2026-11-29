// S2 患者の詳細と受付・診察メモ
import { Button, Group, Radio, Text, Textarea, Title } from "@mantine/core"
import { QUESTIONS } from "@monshin/shared/questions"
import { RECEPTION_STATUSES } from "@monshin/shared/reception"
import { createFileRoute, Link } from "@tanstack/react-router"
import { type SubmitEvent, useCallback } from "react"
import { getPatient, saveReception } from "../api"
import { answerText, formatDateTime } from "../format"
import { useSession } from "../session"
import { Sheet } from "../Sheet"
import { useSubmit } from "../useSubmit"
import classes from "./sheet.module.css"

export const Route = createFileRoute("/staff/patients/$patientId/")({ component: PatientPage })

const SEX = { male: "男性", female: "女性", other: "その他", unanswered: "回答しない" }

function PatientPage() {
    const { patientId } = Route.useParams()
    const load = useCallback((token?: string) => getPatient(patientId, token), [patientId])
    const { status, data, token, signOutLocally, login, logout } = useSession(load)
    const { saving, message, submit } = useSubmit(signOutLocally)

    const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault()
        const input = Object.fromEntries(new FormData(event.currentTarget))
        const receptionId = data?.receptionId
        if (receptionId) void submit(async () => void (await saveReception(receptionId, input, token())))
    }

    return (
        <Sheet title="患者の詳細" status={status} onLogin={login} onLogout={logout}>
            {data && (
                <>
                    <Title order={2} className={classes.sectionTitle}>
                        基本情報
                    </Title>
                    <table className={classes.table}>
                        <tbody>
                            {[
                                ["氏名", `${data.profile.name}(${data.profile.nameKana})`],
                                ["生年月日", `${data.profile.birthDate}(${data.profile.age}歳)`],
                                ["性別", SEX[data.profile.sex]],
                                ["住所", `〒${data.profile.postalCode} ${data.profile.address}`],
                                ["電話番号", data.profile.phone],
                            ].map(([label, value]) => (
                                <tr key={label}>
                                    <th>{label}</th>
                                    <td>{value}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <Title order={2} className={classes.sectionTitle}>
                        最新の問診
                    </Title>
                    {data.questionnaire ? (
                        <>
                            <Text size="sm" px="md" pb="xs">
                                回答日時: {formatDateTime(data.questionnaire.createdAt)}
                            </Text>
                            <table className={classes.table}>
                                <tbody>
                                    {QUESTIONS.map((question) => (
                                        <tr key={question.id}>
                                            <th>{question.label}</th>
                                            <td>{answerText(question.id, data.questionnaire?.answers[question.id])}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </>
                    ) : (
                        <Text px="md">まだ回答がありません。</Text>
                    )}

                    <Group justify="flex-end" p="md">
                        <Button
                            variant="default"
                            renderRoot={(props) => (
                                <Link to="/staff/patients/$patientId/questionnaire" params={{ patientId }} {...props} />
                            )}
                        >
                            代理入力する
                        </Button>
                    </Group>

                    {data.reception && (
                        // 回答が変わったら、入力欄を作り直す
                        <form onSubmit={handleSubmit} key={data.receptionId}>
                            <Title order={2} className={classes.sectionTitle}>
                                受付・診察メモ(病院の人だけに表示)
                            </Title>
                            <Radio.Group name="status" label="状態" defaultValue={data.reception.status} px="md">
                                <Group py={6}>
                                    {RECEPTION_STATUSES.map((s) => (
                                        <Radio key={s.value} value={s.value} label={s.label} />
                                    ))}
                                </Group>
                            </Radio.Group>
                            <Textarea name="memo" label="メモ" defaultValue={data.reception.memo} maxLength={1000} autosize minRows={3} px="md" />
                            <Group justify="flex-end" p="md">
                                <Button type="submit" loading={saving}>
                                    保存
                                </Button>
                            </Group>
                            <Text ta="center" pb="md" role="status">
                                {message}
                            </Text>
                        </form>
                    )}
                </>
            )}
        </Sheet>
    )
}
