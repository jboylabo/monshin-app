import { QUESTIONS } from "@monshin/shared/questions"

type Option = { value: string; label: string }
const labels = new Map<string, string>(
    QUESTIONS.flatMap((question) =>
        "options" in question ? question.options.map((o: Option) => [`${question.id}:${o.value}`, o.label] as const) : [],
    ),
)

/** 回答の値を、画面に出す言葉にする */
export function answerText(id: string, value: unknown): string {
    if (value === undefined) return "未入力"
    if (Array.isArray(value)) return value.map((v) => answerText(id, v)).join("、")
    return labels.get(`${id}:${String(value)}`) ?? String(value)
}

export const formatDateTime = (iso: string) => new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })

/** サーバーの検証には英語の既定メッセージもあるので、その場合は日本語にする */
export const toJapanese = (message: string) =>
    /[ぁ-んァ-ン一-龠]/.test(message) ? message : "入力内容を確認してください"
