import { describe, expect, it } from "vitest"
import { answerText } from "./format"

describe("answerText", () => {
    it("選択肢の言葉にする", () => {
        expect(answerText("symptoms", ["fever", "cough"])).toBe("発熱、せき")
        expect(answerText("since", "today")).toBe("今日")
    })

    it("数値はそのまま、ないものは未入力", () => {
        expect(answerText("temperature", 37.5)).toBe("37.5")
        expect(answerText("temperature", undefined)).toBe("未入力")
    })
})
