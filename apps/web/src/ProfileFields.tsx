// 基本情報の入力欄。患者の基本情報と、病院の患者の登録で使う
import { Group, Radio, TextInput } from "@mantine/core"
import type { ProfileResponse } from "@monshin/shared"
import classes from "./routes/sheet.module.css"

type Props = { profile?: ProfileResponse; errors: Record<string, string>; autoFill?: boolean }

export function ProfileFields({ profile, errors, autoFill = true }: Props) {
    const field = (name: keyof ProfileResponse) => ({
        name,
        defaultValue: String(profile?.[name] ?? ""),
        error: errors[name],
        required: true,
        classNames: { root: classes.fieldRow, label: classes.fieldLabel },
    })
    // 病院の端末では、入力者自身の情報が自動で入らないようにする
    const complete = (token: string) => (autoFill ? token : "off")

    return (
        <>
            <TextInput {...field("nameKana")} label="ふりがな" pattern="[ぁ-ゖー\s]+" title="ひらがなで入力してください" maxLength={50} />
            <TextInput {...field("name")} label="氏名" autoComplete={complete("name")} maxLength={50} />
            <TextInput {...field("birthDate")} label="生年月日" type="date" min="1900-01-01" />
            <Radio.Group {...field("sex")} label="性別">
                <Group py={6}>
                    <Radio value="male" label="男性" required />
                    <Radio value="female" label="女性" />
                    <Radio value="other" label="その他" />
                    <Radio value="unanswered" label="回答しない" />
                </Group>
            </Radio.Group>
            <TextInput {...field("postalCode")} label="郵便番号" inputMode="numeric" autoComplete={complete("postal-code")} />
            <TextInput {...field("address")} label="住所" autoComplete={complete("street-address")} maxLength={200} />
            <TextInput {...field("phone")} label="電話番号" type="tel" autoComplete={complete("tel")} />
        </>
    )
}
