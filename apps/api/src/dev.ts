// ローカル開発専用の入口。認証がないので、Lambda には含めない
import { serve } from "@hono/node-server"
import { createMemoryAccountDirectory } from "./accountDirectory"
import { createApp } from "./app"
import { createMemoryQuestionnaireRepository } from "./questionnaireRepository"
import { createMemoryReceptionRepository } from "./receptionRepository"
import { createMemoryPatientRepository } from "./patientRepository"

const app = createApp({
    patients: createMemoryPatientRepository(),
    questionnaires: createMemoryQuestionnaireRepository(),
    receptions: createMemoryReceptionRepository(),
    accounts: createMemoryAccountDirectory(),
    audit: (entry) => console.log("audit", entry.action),
    // ローカルでは全画面を試せるように staff にする。DEV_ROLE=patient で患者になる
    getUser: () => ({ sub: "dev-user", groups: process.env.DEV_ROLE === "patient" ? [] : ["staff"] }),
})

// 自分の PC からだけ接続できるようにする
serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 3000 }, ({ port }) => {
    console.log(`monshin-api: http://127.0.0.1:${port}/api`)
})
