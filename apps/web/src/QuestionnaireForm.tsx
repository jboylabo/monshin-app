// 問診の入力欄。患者の「今日の問診」と、病院の代理入力で使う
import { Button, Checkbox, Group, NumberInput, Radio, Text } from "@mantine/core"
import { QUESTIONNAIRE_VERSION, QUESTIONS } from "@monshin/shared/questions"
import type { SubmitEvent } from "react"
import { toAnswers } from "./answers"
import classes from "./routes/sheet.module.css"
import { useSubmit } from "./useSubmit"

type Props = {
    answers?: Record<string, unknown>
    onSave: (input: unknown) => Promise<void>
    onUnauthorized: () => void
}

export function QuestionnaireForm({ answers = {}, onSave, onUnauthorized }: Props) {
    const { saving, message, submit, setMessage } = useSubmit(onUnauthorized)
    const classNames = { root: classes.fieldRow, label: classes.fieldLabel }

    const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault()
        const input = toAnswers(new FormData(event.currentTarget))
        if (Array.isArray(input.symptoms) && input.symptoms.length === 0) {
            setMessage("症状を1つ以上選んでください")
            return
        }
        void submit(() => onSave({ version: QUESTIONNAIRE_VERSION, answers: input }))
    }

    return (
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
                <Button type="submit" loading={saving}>
                    保存
                </Button>
            </Group>
            <Text ta="center" pb="md" role="status">
                {message}
            </Text>
        </form>
    )
}
