# monshin-app

紙の問診票の手間を減らすための**学習用**アプリです。**架空のデータだけ**を使ってください。

## 構成

```text
apps/api/         Hono (monshin-api)
packages/shared/  型と入力チェック
apps/web/         画面(TanStack Start + Mantine)
infra/            CDK: Cognito / HTTP API / Lambda / DynamoDB / S3 / CloudFront
scripts/          画面の公開
```

## 技術構成

図は [docs/architecture.md](docs/architecture.md) を参照してください。
患者用と病院用の画面の設計は [docs/screens.md](docs/screens.md) にあります。

| 分類 | 技術 | 状態 |
| --- | --- | --- |
| 言語・管理 | TypeScript 7、Node.js 24以上(Lambda は Node.js 24)、pnpm 12 のモノレポ | 実装済み |
| API | Hono 4(ローカルは `@hono/node-server`) | 実装済み |
| 入力チェック | Zod 4 | 実装済み |
| テスト | Vitest 5(開発ルールは `AGENTS.md`) | 実装済み |
| インフラ定義 | AWS CDK v2(`aws-cdk-lib`) | デプロイ確認済み |
| デプロイ | cdkd(開発・テスト用) | デプロイ確認済み |
| 認証 | Amazon Cognito + HTTP API の JWT オーソライザー | デプロイ確認済み |
| 実行環境 | API Gateway (HTTP API)、AWS Lambda、CloudWatch Logs | デプロイ確認済み |
| データベース | Amazon DynamoDB(オンデマンド) | デプロイ確認済み |
| 画面 | TanStack Start (SPA)、Mantine、CSS Modules | 実装済み |
| 画面のログイン | Cognito のログイン画面 + 認可コード + PKCE | 実装済み・未確認 |
| 配信 | Amazon S3 + CloudFront | デプロイ確認済み |
| CI/CD | GitHub Actions(AWS の認証は OIDC) | 予定 |

リージョンは東京(`ap-northeast-1`)です。

## ローカルで動かす

```bash
pnpm install
pnpm dev        # API: http://127.0.0.1:3000/api (認証なし、データはメモリ)
pnpm dev:web    # 画面: http://localhost:5173 (別のターミナルで実行)
pnpm test
pnpm typecheck
pnpm lint       # 画面の静的解析(Biome)。非推奨の import はエラー
pnpm synth      # CloudFormation テンプレートの生成(AWS には何も作らない)
```

## API

| メソッド | パス | 内容 |
| --- | --- | --- |
| GET | `/api/me` | 役割(`patient` / `staff`)と、基本情報の有無 |
| GET | `/api/me/profile` | 基本情報を取得(未登録は 404) |
| PUT | `/api/me/profile` | 基本情報を登録・更新(入力不正は 400) |
| GET | `/api/staff/receptions?date=YYYY-MM-DD` | その日の受付一覧(病院のみ) |
| GET / POST | `/api/staff/patients/{patientId}`、`/api/staff/patients` | 患者の詳細 / 登録(病院のみ) |
| PUT | `/api/staff/receptions/{receptionId}` | 受付状態とメモ(病院のみ) |
| POST | `/api/staff/patients/{patientId}/questionnaires` | 代理入力(病院のみ) |
| POST | `/api/me/questionnaires` | 問診の回答を保存(201。入力不正は 400) |
| GET | `/api/me/questionnaires/latest` | 自分の最新の回答(未回答は 404) |

質問は `packages/shared/src/questions.ts` に定義しています(学習用の架空の内容)。質問や選択肢を変えたら `QUESTIONNAIRE_VERSION` を上げ、再デプロイと画面の公開をします。

```bash
curl -X PUT http://127.0.0.1:3000/api/me/profile -H 'content-type: application/json' \
  -d '{"name":"架空 太郎","nameKana":"かくう たろう","birthDate":"1990-04-01","sex":"male","postalCode":"100-0001","address":"東京都架空区1-2-3","phone":"090-0000-0000"}'
curl http://127.0.0.1:3000/api/me/profile
```

## デプロイと削除

手順は [docs/deploy.md](docs/deploy.md) を参照してください。

## これから

- 問診の履歴の表示、受付用の画面
