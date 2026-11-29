// S1 受付一覧
import { Button, Group, Text, TextInput } from "@mantine/core"
import { RECEPTION_STATUSES } from "@monshin/shared/reception"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useCallback, useState } from "react"
import { getReceptions } from "../api"
import { answerText } from "../format"
import { useSession } from "../session"
import { Sheet } from "../Sheet"
import classes from "./sheet.module.css"

export const Route = createFileRoute("/staff/")({ component: ReceptionPage })

const todayInJapan = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" })
const time = (iso: string) =>
    new Date(iso).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" })

function ReceptionPage() {
    const [date, setDate] = useState(todayInJapan)
    const [version, setVersion] = useState(0)
    // 日付を変えるか、更新を押すと読み直す
    // biome-ignore lint/correctness/useExhaustiveDependencies: version は読み直しのためだけに使う
    const load = useCallback((token?: string) => getReceptions(date, token), [date, version])
    const { status, data: rows, login, logout } = useSession(load)

    return (
        <Sheet title="受付一覧" status={status} onLogin={login} onLogout={logout}>
            <Group p="md" align="flex-end" justify="space-between">
                <TextInput
                    type="date"
                    label="日付"
                    value={date}
                    onChange={(e) => e.currentTarget.value && setDate(e.currentTarget.value)}
                />
                <Button variant="default" onClick={() => setVersion((v) => v + 1)}>
                    更新
                </Button>
            </Group>
            {rows?.length === 0 ? (
                <Text ta="center" pb="md">
                    この日の問診はありません。
                </Text>
            ) : (
                <div className={classes.tableScroll}>
                    <table className={classes.table}>
                        <thead>
                            <tr>
                                <th>時刻</th>
                                <th>氏名</th>
                                <th>症状</th>
                                <th>体温</th>
                                <th>状態</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows?.map((row) => (
                                <tr key={row.receptionId}>
                                    <td>{time(row.createdAt)}</td>
                                    <td>
                                        <Link to="/staff/patients/$patientId" params={{ patientId: row.patientId }}>
                                            {row.name}
                                        </Link>
                                    </td>
                                    <td>{answerText("symptoms", row.symptoms)}</td>
                                    <td>{row.temperature === undefined ? "-" : `${row.temperature}℃`}</td>
                                    <td>{RECEPTION_STATUSES.find((s) => s.value === row.status)?.label}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Sheet>
    )
}
