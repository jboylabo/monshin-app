import type { Profile } from "@monshin/shared"

export type PatientRepository = {
    /** ログインに結び付いた patientId。なければ undefined */
    findIdByAccount(sub: string): Promise<string | undefined>
    /** なければ患者を作って結び付ける。同時に呼んでも同じ ID になる */
    ensureIdForAccount(sub: string): Promise<string>
    /** 病院が作ったアカウントを患者に結び付ける */
    linkAccount(sub: string, patientId: string): Promise<void>
    getProfile(patientId: string): Promise<Profile | undefined>
    putProfile(patientId: string, profile: Profile): Promise<void>
}

/** ローカル開発とテスト用。再起動すると消える */
export function createMemoryPatientRepository(): PatientRepository {
    const idsByAccount = new Map<string, string>()
    const profiles = new Map<string, Profile>()
    return {
        async findIdByAccount(sub) {
            return idsByAccount.get(sub)
        },
        async ensureIdForAccount(sub) {
            const patientId = idsByAccount.get(sub) ?? crypto.randomUUID()
            idsByAccount.set(sub, patientId)
            return patientId
        },
        async linkAccount(sub, patientId) {
            if (!idsByAccount.has(sub)) idsByAccount.set(sub, patientId)
        },
        async getProfile(patientId) {
            return profiles.get(patientId)
        },
        async putProfile(patientId, profile) {
            profiles.set(patientId, profile)
        },
    }
}
