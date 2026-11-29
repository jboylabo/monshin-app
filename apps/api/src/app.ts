import {
    calculateAge,
    profileSchema,
    questionnaireSchema,
    type Profile,
    type ProfileResponse,
    type Questionnaire,
} from "@monshin/shared"
import { Hono, type Context } from "hono"
import { bodyLimit } from "hono/body-limit"
import { HTTPException } from "hono/http-exception"
import type { ZodError } from "zod"
import type { QuestionnaireRepository } from "./questionnaireRepository"
import type { ProfileRepository } from "./repository"

type Options = {
    repository: ProfileRepository
    questionnaires: QuestionnaireRepository
    // ユーザー ID の取り出し方は入口ごとに違う(lambda.ts / dev.ts)
    getUserId: (c: Context) => string | undefined
}

const toResponse = (profile: Profile): ProfileResponse => ({ ...profile, age: calculateAge(profile.birthDate) })

// 入力値は返さず、項目名と理由だけを返す
const badRequest = (error: ZodError) => ({
    message: "Bad Request",
    errors: error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
})

const limit = bodyLimit({ maxSize: 10 * 1024 })

export function createApp({ repository, questionnaires, getUserId }: Options) {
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

    app.put("/me/profile", limit, async (c) => {
        const body: unknown = await c.req.json().catch(() => undefined)
        const result = profileSchema.safeParse(body)
        if (!result.success) return c.json(badRequest(result.error), 400)
        await repository.put(c.get("userId"), result.data)
        return c.json(toResponse(result.data))
    })

    app.post("/me/questionnaires", limit, async (c) => {
        const body: unknown = await c.req.json().catch(() => undefined)
        const result = questionnaireSchema.safeParse(body)
        if (!result.success) return c.json(badRequest(result.error), 400)
        // 作成日時はサーバーで付ける
        const questionnaire: Questionnaire = { createdAt: new Date().toISOString(), ...result.data }
        await questionnaires.add(c.get("userId"), questionnaire)
        return c.json(questionnaire, 201)
    })

    app.get("/me/questionnaires/latest", async (c) => {
        const questionnaire = await questionnaires.latest(c.get("userId"))
        if (!questionnaire) return c.json({ message: "Not Found" }, 404)
        return c.json(questionnaire)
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
