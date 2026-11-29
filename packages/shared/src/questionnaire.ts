import { z } from "zod"
import { QUESTIONNAIRE_VERSION, QUESTIONS } from "./questions"

// 定義の順番どおりに取り出す
const [symptoms, since, temperature, medication] = QUESTIONS

// 選択肢の値は、定義(questions.ts)から作る
const oneOf = <Value extends string>(options: readonly { readonly value: Value }[]) =>
    z.enum(options.map((option) => option.value))

export const questionnaireSchema = z.strictObject({
    // 古い画面からの送信は受け付けない
    version: z.literal(QUESTIONNAIRE_VERSION),
    answers: z.strictObject({
        symptoms: z
            .array(oneOf(symptoms.options))
            .min(1, "症状を1つ以上選んでください")
            .refine((values) => new Set(values).size === values.length, "同じ症状が重複しています"),
        since: oneOf(since.options),
        temperature: z.number().min(temperature.min).max(temperature.max).optional(),
        medication: oneOf(medication.options),
    }),
})

export type QuestionnaireInput = z.output<typeof questionnaireSchema>
export type Questionnaire = QuestionnaireInput & { createdAt: string }
