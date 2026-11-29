// ローカル開発専用の入口。認証がないので、Lambda には含めない
import { serve } from "@hono/node-server"
import { createApp } from "./app"
import { createMemoryQuestionnaireRepository } from "./questionnaireRepository"
import { createMemoryRepository } from "./repository"

const app = createApp({
    repository: createMemoryRepository(),
    questionnaires: createMemoryQuestionnaireRepository(),
    getUserId: () => "dev-user",
})

// 自分の PC からだけ接続できるようにする
serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 3000 }, ({ port }) => {
    console.log(`monshin-api: http://127.0.0.1:${port}/api`)
})
