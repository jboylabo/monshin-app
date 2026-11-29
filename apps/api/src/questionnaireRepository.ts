import type { Questionnaire } from "@monshin/shared"

export type QuestionnaireRepository = {
    add(userId: string, questionnaire: Questionnaire): Promise<void>
    latest(userId: string): Promise<Questionnaire | undefined>
}

/** ローカル開発とテスト用。再起動すると消える */
export function createMemoryQuestionnaireRepository(): QuestionnaireRepository {
    // 保存した順に並ぶので、最後が最新
    const byUser = new Map<string, Questionnaire[]>()
    return {
        async add(userId, questionnaire) {
            byUser.set(userId, [...(byUser.get(userId) ?? []), questionnaire])
        },
        async latest(userId) {
            return byUser.get(userId)?.at(-1)
        },
    }
}
