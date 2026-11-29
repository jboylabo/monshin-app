import { QUESTIONNAIRE_VERSION, QUESTIONS } from "@monshin/shared/questions"
import { Button, Checkbox, Group, NumberInput, Radio, Text } from "@mantine/core"
import { createFileRoute } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { getLatestQuestionnaire, saveQuestionnaire, UnauthorizedError, ValidationError } from "../api"
import { toAnswers } from "../answers"
import { authConfig, useSession } from "../session"
import { Sheet } from "../Sheet"
import classes from "./index.module.css"

export const Route = createFileRoute("/questionnaire")({ component: QuestionnairePage })

function QuestionnairePage() {
    const { status, data: previous, setData, token, signOutLocally, login, logout } = useSession(getLatestQuestionnaire)
    const [message, setMessage] = useState("")
    const [saving, setSaving] = useState(false)

    // 版が違う回答は、質問が変わっているので入れない
    const answers: Record<string, unknown> =
        previous?.version === QUESTIONNAIRE_VERSION ? previous.answers : {}

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        const input = toAnswers(new FormData(event.currentTarget))
        if (Array.isArray(input.symptoms) && input.symptoms.length === 0) {
            setMessage("症状を1つ以上選んでください")
            return
        }
        setMessage("")
        setSaving(true)
        try {
            setData(await saveQuestionnaire({ version: QUESTIONNAIRE_VERSION, answers: input }, token()))
            setMessage("保存しました")
        } catch (error) {
            if (error instanceof UnauthorizedError) signOutLocally()
            else if (error instanceof ValidationError) setMessage(error.message)
            else setMessage("保存できませんでした。時間をおいてやり直してください")
        } finally {
            setSaving(false)
        }
    }

    const classNames = { root: classes.fieldRow, label: classes.fieldLabel }

    return (
        <Sheet title="内科 問診票(今日の症状)" status={status} onLogin={login}>
            {previous && (
                <Text size="sm" ta="center" mb="xs">
                    前回({new Date(previous.createdAt).toLocaleString("ja-JP")})の内容です。変わった所だけ直してください。
                </Text>
            )}
            <form onSubmit={handleSubmit}>
                {QUESTIONS.map((question) => {
                    const value = answers[question.id]
                    switch (question.type) {
                        case "multi":
                            return (
                                <Checkbox.Group
                                    key={question.id}
                                    label={question.label}
                                    withAsterisk={question.required}
                                    defaultValue={Array.isArray(value) ? value : []}
                                    classNames={classNames}
                                >
                                    <Group py={6}>
                                        {question.options.map((option) => (
                                            <Checkbox key={option.value} name={question.id} value={option.value} label={option.label} />
                                        ))}
                                    </Group>
                                </Checkbox.Group>
                            )
                        case "single":
                            return (
                                <Radio.Group
                                    key={question.id}
                                    name={question.id}
                                    label={question.label}
                                    withAsterisk={question.required}
                                    defaultValue={typeof value === "string" ? value : ""}
                                    classNames={classNames}
                                >
                                    <Group py={6}>
                                        {question.options.map((option) => (
                                            <Radio key={option.value} value={option.value} label={option.label} required />
                                        ))}
                                    </Group>
                                </Radio.Group>
                            )
                        default:
                            return (
                                <NumberInput
                                    key={question.id}
                                    name={question.id}
                                    label={`${question.label}(℃、任意)`}
                                    defaultValue={typeof value === "number" ? value : ""}
                                    min={question.min}
                                    max={question.max}
                                    step={question.step}
                                    decimalScale={1}
                                    hideControls
                                    classNames={classNames}
                                />
                            )
                    }
                })}

                <Group justify="flex-end" p="md">
                    {authConfig && (
                        <Button type="button" variant="default" onClick={logout}>
                            ログアウト
                        </Button>
                    )}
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
