import type { Reception } from "@monshin/shared"

export type ReceptionRepository = {
    get(patientId: string, createdAt: string): Promise<Reception | undefined>
    put(patientId: string, createdAt: string, reception: Reception): Promise<void>
}

export function createMemoryReceptionRepository(): ReceptionRepository {
    const receptions = new Map<string, Reception>()
    return {
        async get(patientId, createdAt) {
            return receptions.get(`${patientId}_${createdAt}`)
        },
        async put(patientId, createdAt, reception) {
            receptions.set(`${patientId}_${createdAt}`, reception)
        },
    }
}
