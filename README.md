# monshin-app

紙の問診票の手間を減らすための**学習用**アプリです。**架空のデータだけ**を使ってください。

## 構成

```text
apps/api/         Hono (monshin-api)
packages/shared/  型と入力チェック
infra/            CDK: Cognito / HTTP API / Lambda / DynamoDB
```

## 技術構成

図は [docs/architecture.md](docs/architecture.md) を参照してください。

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
| 画面 | TanStack Start (SPA)、Mantine、CSS Modules | 予定 |
| 配信 | Amazon S3 + CloudFront | 予定 |
| CI/CD | GitHub Actions(AWS の認証は OIDC) | 予定 |

リージョンは東京(`ap-northeast-1`)です。

## ローカルで動かす

```bash
pnpm install
pnpm dev        # http://127.0.0.1:3000/api (認証なし、データはメモリ)
pnpm test
pnpm typecheck
pnpm synth      # CloudFormation テンプレートの生成(AWS には何も作らない)
```

## API

| メソッド | パス | 内容 |
| --- | --- | --- |
| GET | `/api/me/profile` | 基本情報を取得(未登録は 404) |
| PUT | `/api/me/profile` | 基本情報を登録・更新(入力不正は 400) |

```bash
curl -X PUT http://127.0.0.1:3000/api/me/profile -H 'content-type: application/json' \
  -d '{"name":"架空 太郎","nameKana":"かくう たろう","birthDate":"1990-04-01","sex":"male","postalCode":"100-0001","address":"東京都架空区1-2-3","phone":"090-0000-0000"}'
curl http://127.0.0.1:3000/api/me/profile
```

## デプロイと削除

手順は [docs/deploy.md](docs/deploy.md) を参照してください。

## これから

- 画面: TanStack Start (SPA) + Mantine、S3 + CloudFront(`/api/*` を API に転送)
- ログイン
- 問診票
