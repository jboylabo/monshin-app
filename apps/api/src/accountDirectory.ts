export class AccountExistsError extends Error {}

export type AccountDirectory = {
    /** ログインのアカウントを作り、sub を返す。登録済みなら AccountExistsError */
    createAccount(email: string, sendInvitation: boolean): Promise<string>
}

/** ローカル開発とテスト用。実際のアカウントは作らない */
export function createMemoryAccountDirectory(): AccountDirectory {
    const emails = new Set<string>()
    return {
        async createAccount(email) {
            if (emails.has(email)) throw new AccountExistsError()
            emails.add(email)
            return `sub:${email}`
        },
    }
}
