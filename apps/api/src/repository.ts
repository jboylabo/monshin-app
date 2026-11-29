import type { Profile } from "@monshin/shared"

export type ProfileRepository = {
    get(userId: string): Promise<Profile | undefined>
    put(userId: string, profile: Profile): Promise<void>
}

/** ローカル開発とテスト用。再起動すると消える */
export function createMemoryRepository(): ProfileRepository {
    const profiles = new Map<string, Profile>()
    return {
        async get(userId) {
            return profiles.get(userId)
        },
        async put(userId, profile) {
            profiles.set(userId, profile)
        },
    }
}
