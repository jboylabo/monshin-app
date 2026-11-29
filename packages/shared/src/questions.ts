// 内科の問診の定義。画面と入力チェックで共有する(学習用の架空の内容)
// 質問や選択肢を変えたら、版番号を上げる
export const QUESTIONNAIRE_VERSION = 1

export const QUESTIONS = [
    {
        id: "symptoms",
        label: "今日の症状",
        type: "multi",
        required: true,
        options: [
            { value: "fever", label: "発熱" },
            { value: "cough", label: "せき" },
            { value: "sore_throat", label: "のどの痛み" },
            { value: "headache", label: "頭痛" },
            { value: "stomachache", label: "腹痛" },
        ],
    },
    {
        id: "since",
        label: "いつからですか",
        type: "single",
        required: true,
        options: [
            { value: "today", label: "今日" },
            { value: "yesterday", label: "昨日" },
            { value: "over_3_days", label: "3日以上前" },
        ],
    },
    { id: "temperature", label: "体温", type: "number", required: false, min: 34, max: 43, step: 0.1 },
    {
        id: "medication",
        label: "服用中の薬はありますか",
        type: "single",
        required: true,
        options: [
            { value: "yes", label: "はい" },
            { value: "no", label: "いいえ" },
        ],
    },
] as const
