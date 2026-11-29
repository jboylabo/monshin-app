// フォームの送信で共通の処理(送信中の表示、エラーの表示)
import { useState } from "react"
import { ConflictError, ForbiddenError, UnauthorizedError, ValidationError } from "./api"
import { toJapanese } from "./format"

export function useSubmit(onUnauthorized: () => void) {
    const [saving, setSaving] = useState(false)
    const [message, setMessage] = useState("")
    const [errors, setErrors] = useState<Record<string, string>>({})

    const submit = async (action: () => Promise<void>, done = "保存しました") => {
        setSaving(true)
        setMessage("")
        setErrors({})
        try {
            await action()
            setMessage(done)
        } catch (error) {
            if (error instanceof UnauthorizedError) onUnauthorized()
            else if (error instanceof ValidationError) {
                // "profile.phone" のような項目名は、最後の部分を使う
                setErrors(
                    Object.fromEntries(
                        error.errors.map((e) => [e.field.split(".").at(-1) ?? "", toJapanese(e.message)]),
                    ),
                )
                setMessage(error.message)
            } else if (error instanceof ConflictError || error instanceof ForbiddenError) setMessage(error.message)
            else setMessage("保存できませんでした。時間をおいてやり直してください")
        } finally {
            setSaving(false)
        }
    }

    return { saving, message, errors, submit, setMessage }
}
