import { describe, expect, it } from "vitest"
import { toAnswers } from "./answers"

const form = (entries: [string, string][]) => {
    const data = new FormData()
    for (const [name, value] of entries) data.append(name, value)
    return data
}

describe("toAnswers", () => {
    it("複数選択は配列、体温は数値にする", () => {
        const data = form([["symptoms", "fever"], ["symptoms", "cough"], ["since", "today"], ["temperature", "37.5"], ["medication", "no"]])
        expect(toAnswers(data)).toEqual({ symptoms: ["fever", "cough"], since: "today", temperature: 37.5, medication: "no" })
    })

    it("未入力の体温は送らず、未選択の症状は空の配列", () => {
        expect(toAnswers(form([["temperature", ""]]))).toEqual({ symptoms: [] })
    })
})
