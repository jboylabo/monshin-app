import { z } from "zod"

export * from "./questionnaire"
export * from "./questions"

/** 日本時間の今日(YYYY-MM-DD) */
export const todayInJapan = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" })

/** 生年月日から年齢を計算する。年齢は保存しない */
export function calculateAge(birthDate: string, today: string = todayInJapan()): number {
    const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4))
    // 今年の誕生日がまだなら 1 引く
    return today.slice(5) < birthDate.slice(5) ? years - 1 : years
}

/** 全角を半角にして、ハイフンや空白、かっこを取り除く */
export const normalizeDigits = (input: string) => input.normalize("NFKC").replace(/[-‐‑–—―−ー()\s]/g, "")

const text = (max: number) => z.string().trim().min(1).max(max)
const digits = (pattern: RegExp, message: string) =>
    z.string().max(30).transform(normalizeDigits).pipe(z.string().regex(pattern, message))

export const profileSchema = z.strictObject({
    name: text(50),
    nameKana: text(50).regex(/^[ぁ-ゖー\s]+$/, "ひらがなで入力してください"),
    birthDate: z.iso
        .date()
        .refine((date) => date >= "1900-01-01" && date <= todayInJapan(), "生年月日が範囲外です"),
    sex: z.enum(["male", "female", "other", "unanswered"]),
    postalCode: digits(/^\d{7}$/, "郵便番号は7桁です"),
    address: text(200),
    // 先頭の 0 が消えないように文字列で持つ
    phone: digits(/^0\d{9,10}$/, "電話番号は0で始まる10桁か11桁です"),
})

export type Profile = z.output<typeof profileSchema>
export type ProfileResponse = Profile & { age: number }
