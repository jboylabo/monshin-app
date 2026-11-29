// 受付の状態。画面と入力チェックで共有する
export const RECEPTION_STATUSES = [
    { value: "waiting", label: "未受付" },
    { value: "received", label: "受付済み" },
    { value: "done", label: "診察済み" },
] as const

export type ReceptionStatus = (typeof RECEPTION_STATUSES)[number]["value"]
