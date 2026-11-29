import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const code = readFileSync(new URL("./spa-rewrite.js", import.meta.url), "utf8")
const handler = new Function(`${code}; return handler`)() as (event: { request: { uri: string } }) => { uri: string }
const rewrite = (uri: string) => handler({ request: { uri } }).uri

describe("spa-rewrite", () => {
    it.each(["/", "/auth/callback", "/profile/"])("画面の URL は入口にする: %s", (uri) => {
        expect(rewrite(uri)).toBe("/_shell.html")
    })

    it.each(["/assets/index-abc.js", "/favicon.ico", "/_shell.html"])("ファイルはそのまま: %s", (uri) => {
        expect(rewrite(uri)).toBe(uri)
    })
})
