export type User = { sub: string; groups: string[] }

export const STAFF_GROUP = "staff"

/**
 * cognito:groups の値をグループ名の配列にする。
 * HTTP API からは "[a b]" のような文字列で届く場合があるので、配列と文字列の両方を受け付ける。
 * 解釈できない値は、グループなしにする。
 */
export function parseGroups(claim: unknown): string[] {
    if (Array.isArray(claim)) return claim.filter((group): group is string => typeof group === "string")
    if (typeof claim !== "string") return []
    return claim
        .replace(/^\[|\]$/g, "")
        .split(/[\s,]+/)
        .filter(Boolean)
}
