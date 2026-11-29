import {
    calculateAge,
    profileSchema,
    questionnaireSchema,
    type Profile,
    type ProfileResponse,
    type Questionnaire,
} from "@monshin/shared"
import { Hono, type Context } from "hono"
import { HTTPException } from "hono/http-exception"
import { STAFF_GROUP, type User } from "./auth"
import { badRequest, limit } from "./http"
import { createStaffRoutes, type StaffOptions } from "./staffRoutes"

type Options = StaffOptions & {
    // ログインしている人の取り出し方は入口ごとに違う(lambda.ts / dev.ts)
    getUser: (c: Context) => User | undefined
}

const toResponse = (profile: Profile): ProfileResponse => ({ ...profile, age: calculateAge(profile.birthDate) })

export function createApp({ getUser, ...staffOptions }: Options) {
    const { patients, questionnaires } = staffOptions
    const app = new Hono<{ Variables: { user: User } }>().basePath("/api")
    const isStaff = (user: User) => user.groups.includes(STAFF_GROUP)
    // patientId はログインの sub から引く。本文や URL では受け取らない
    const findProfile = async (user: User) => {
        const patientId = await patients.findIdByAccount(user.sub)
        return patientId ? patients.getProfile(patientId) : undefined
    }

    app.use(async (c, next) => {
        // 個人情報をキャッシュさせない
        c.header("Cache-Control", "no-store")
        const user = getUser(c)
        if (!user) return c.json({ message: "Unauthorized" }, 401)
        c.set("user", user)
        await next()
    })

    // 病院用の API は、画面の表示に関係なく、ここで必ず確認する
    app.use("/staff/*", async (c, next) => {
        if (!isStaff(c.get("user"))) return c.json({ message: "Forbidden" }, 403)
        await next()
    })

    app.route("/staff", createStaffRoutes(staffOptions))

    app.get("/me", async (c) => {
        const user = c.get("user")
        return c.json({ role: isStaff(user) ? "staff" : "patient", hasProfile: Boolean(await findProfile(user)) })
    })

    app.get("/me/profile", async (c) => {
        const profile = await findProfile(c.get("user"))
        if (!profile) return c.json({ message: "Not Found" }, 404)
        return c.json(toResponse(profile))
    })

    app.put("/me/profile", limit, async (c) => {
        const body: unknown = await c.req.json().catch(() => undefined)
        const result = profileSchema.safeParse(body)
        if (!result.success) return c.json(badRequest(result.error), 400)
        const patientId = await patients.ensureIdForAccount(c.get("user").sub)
        await patients.putProfile(patientId, result.data)
        return c.json(toResponse(result.data))
    })

    app.post("/me/questionnaires", limit, async (c) => {
        const body: unknown = await c.req.json().catch(() => undefined)
        const result = questionnaireSchema.safeParse(body)
        if (!result.success) return c.json(badRequest(result.error), 400)
        // 作成日時はサーバーで付ける
        const questionnaire: Questionnaire = { createdAt: new Date().toISOString(), ...result.data }
        const patientId = await patients.ensureIdForAccount(c.get("user").sub)
        await questionnaires.add(patientId, questionnaire)
        return c.json(questionnaire, 201)
    })

    app.get("/me/questionnaires/latest", async (c) => {
        const patientId = await patients.findIdByAccount(c.get("user").sub)
        const questionnaire = patientId ? await questionnaires.latest(patientId) : undefined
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
