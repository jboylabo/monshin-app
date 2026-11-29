import { QUESTIONS } from "@monshin/shared/questions"

/** フォームの値を、質問の形式に合わせた回答にする */
export function toAnswers(form: FormData) {
    const answers: Record<string, string | number | string[]> = {}
    for (const question of QUESTIONS) {
        if (question.type === "multi") {
            answers[question.id] = form.getAll(question.id).map(String)
            continue
        }
        const value = String(form.get(question.id) ?? "")
        // 未入力の項目は送らない
        if (value === "") continue
        answers[question.id] = question.type === "number" ? Number(value) : value
    }
    return answers
}
