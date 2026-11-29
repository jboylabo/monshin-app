import type { Questionnaire } from "@monshin/shared"

export type VisitRecord = Questionnaire & { patientId: string }

export type QuestionnaireRepository = {
    /** enteredBy は代理入力した病院の人の sub */
    add(patientId: string, questionnaire: Questionnaire, enteredBy?: string): Promise<void>
    latest(patientId: string): Promise<Questionnaire | undefined>
    get(patientId: string, createdAt: string): Promise<Questionnaire | undefined>
    /** 日本時間の日付(YYYY-MM-DD)の回答を、古い順に返す */
    listByDate(date: string): Promise<VisitRecord[]>
}

/** 作成日時(UTC)を、日本時間の日付にする */
export const visitDateOf = (createdAt: string) =>
    new Date(createdAt).toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" })

/** ローカル開発とテスト用。再起動すると消える */
export function createMemoryQuestionnaireRepository(): QuestionnaireRepository {
    // 保存した順に並ぶので、患者ごとの最後が最新
    const records: VisitRecord[] = []
    const strip = ({ patientId: _, ...questionnaire }: VisitRecord): Questionnaire => questionnaire
    const find = (match: (record: VisitRecord) => boolean) => {
        const record = records.findLast(match)
        return record && strip(record)
    }
    return {
        async add(patientId, questionnaire) {
            records.push({ patientId, ...questionnaire })
        },
        async latest(patientId) {
            return find((record) => record.patientId === patientId)
        },
        async get(patientId, createdAt) {
            return find((record) => record.patientId === patientId && record.createdAt === createdAt)
        },
        async listByDate(date) {
            return records
                .filter((record) => visitDateOf(record.createdAt) === date)
                .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
        },
    }
}
