import { calculateAge, profileSchema, type Profile, type ProfileResponse } from "@monshin/shared"
import { Hono, type Context } from "hono"
import { bodyLimit } from "hono/body-limit"
import { HTTPException } from "hono/http-exception"
import type { ProfileRepository } from "./repository"

type Options = {
    repository: ProfileRepository
    // ユーザー ID の取り出し方は入口ごとに違う(lambda.ts / dev.ts)
    getUserId: (c: Context) => string | undefined
}

const toResponse = (profile: Profile): ProfileResponse => ({ ...profile, age: calculateAge(profile.birthDate) })

export function createApp({ repository, getUserId }: Options) {
    const app = new Hono<{ Variables: { userId: string } }>().basePath("/api")

    app.use(async (c, next) => {
        // 個人情報をキャッシュさせない
        c.header("Cache-Control", "no-store")
        const userId = getUserId(c)
        if (!userId) return c.json({ message: "Unauthorized" }, 401)
        c.set("userId", userId)
        await next()
    })

    app.get("/me/profile", async (c) => {
        const profile = await repository.get(c.get("userId"))
        if (!profile) return c.json({ message: "Not Found" }, 404)
        return c.json(toResponse(profile))
    })

    app.put("/me/profile", bodyLimit({ maxSize: 10 * 1024 }), async (c) => {
        const body: unknown = await c.req.json().catch(() => undefined)
        const result = profileSchema.safeParse(body)
        if (!result.success) {
            // 入力値は返さず、項目名と理由だけを返す
            const errors = result.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }))
            return c.json({ message: "Bad Request", errors }, 400)
        }
        await repository.put(c.get("userId"), result.data)
        return c.json(toResponse(result.data))
    })

    app.onError((error, c) => {
        // 本文が大きすぎる場合の 413 などは、そのまま返す
        if (error instanceof HTTPException) return error.getResponse()
        // エラーの内容には個人情報が混ざることがあるので、種類だけを記録する
        console.error("unhandled error:", error.name)
        return c.json({ message: "Internal Server Error" }, 500)
    })

    return app
}
