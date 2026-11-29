import { bodyLimit } from "hono/body-limit"
import type { ZodError } from "zod"

export const limit = bodyLimit({ maxSize: 10 * 1024 })

// 入力値は返さず、項目名と理由だけを返す
export const badRequest = (error: ZodError) => ({
    message: "Bad Request",
    errors: error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
})
