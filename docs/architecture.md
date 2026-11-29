# アーキテクチャ

## 全体構成

画面と API は、同じ CloudFront のドメインで配信します。開発中は、画面を Vite で動かし、`/api` を Vite が転送します。

```mermaid
flowchart LR
    user(["利用者のブラウザ"])

    subgraph aws["AWS"]
        cf["CloudFront"]
        s3[("S3<br/>画面の静的ファイル")]
        cognito["Cognito User Pool<br/>ログイン画面"]
        apigw["API Gateway HTTP API<br/>JWT オーソライザー"]
        lambda["Lambda<br/>Hono(monshin-api)"]
        db[("DynamoDB")]
        logs["CloudWatch Logs"]
    end

    user --> cf
    user -- ログイン --> cognito
    cf -- "画面(OAC)" --> s3
    cf -- "/api/*" --> apigw
    apigw -- トークンの検証に使う --> cognito
    apigw --> lambda
    lambda -- "GetItem / PutItem" --> db
    lambda --> logs
```

## 技術構成

```mermaid
flowchart TB
    subgraph repo["pnpm モノレポ(TypeScript)"]
        api["apps/api<br/>Hono"]
        shared["packages/shared<br/>Zod の入力チェックと型"]
        infra["infra<br/>AWS CDK"]
    end
    vitest["Vitest"]
    cdkd["cdkd"]
    aws["AWS"]

    api --> shared
    infra -- "lambda.ts をバンドル" --> api
    vitest -- テスト --> api
    vitest -- テスト --> shared
    cdkd -- デプロイと削除 --> infra
    cdkd --> aws
```

## コードの構成

Hono はアーキテクチャを決めていないフレームワークです。このアプリでは、**リポジトリパターン**と**依存性の注入**を使い、保存先とユーザー ID の取り出し方を外から渡しています。

```mermaid
flowchart TB
    lambda["lambda.ts<br/>本番の入口"]
    dev["dev.ts<br/>ローカルの入口"]
    test["app.test.ts<br/>テスト"]
    app["app.ts : createApp<br/>ルート、認証の確認、エラー処理"]
    port["repository.ts : ProfileRepository<br/>get / put の型"]
    dynamo["dynamoRepository.ts<br/>DynamoDB に保存"]
    memory["createMemoryRepository<br/>Map に保存"]
    shared["packages/shared<br/>profileSchema、calculateAge"]

    lambda --> app
    dev --> app
    test --> app
    app --> port
    app --> shared
    dynamo -- 型を満たす --> port
    memory -- 型を満たす --> port
    lambda -- 注入 --> dynamo
    dev -- 注入 --> memory
    test -- 注入 --> memory
```

| 入口 | 保存先 | ユーザー ID |
| --- | --- | --- |
| `lambda.ts` | DynamoDB | 検証済み JWT の `sub` |
| `dev.ts` | メモリ | 固定の `dev-user` |
| テスト | メモリ | テスト用ヘッダー |

`app.ts` は DynamoDB も Lambda も知らないので、AWS なしでテストできます。

テストがまだないもの: `dynamoRepository.ts`、`lambda.ts` の認証成功の経路。

## 認証

利用者は管理者が作成します(自己サインアップは無効)。画面は Cognito のログイン画面に移動し、認可コード + PKCE でアクセストークンを受け取ります。パスワードはアプリを通りません。動作確認用に CLI でもログインできます([deploy.md](./deploy.md))。

```mermaid
sequenceDiagram
    participant B as ブラウザ(apps/web)
    participant U as Cognito のログイン画面

    B->>B: verifier と state を作り sessionStorage に保存
    B->>U: /oauth2/authorize(code_challenge、state)
    U->>U: 利用者がパスワードを入力
    U-->>B: /auth/callback?code と state
    B->>B: state が一致するか確認
    B->>U: /oauth2/token(code、code_verifier)
    U-->>B: アクセストークン
```

API の呼び出しは次の流れです。

```mermaid
sequenceDiagram
    participant C as クライアント
    participant U as Cognito
    participant G as API Gateway
    participant L as Lambda(Hono)
    participant D as DynamoDB

    C->>U: ログイン(メールアドレスとパスワード)
    U-->>C: トークン(JWT)
    C->>G: GET /api/me/profile + Bearer トークン
    G->>G: 署名、発行元、期限、クライアントを検証
    alt トークンがない、または不正
        G-->>C: 401(Lambda は呼ばれない)
    else 正しい
        G->>L: 検証済みの claims を渡す
        L->>D: GetItem(userId = sub)
        D-->>L: 項目
        alt 登録済み
            L-->>C: 200(基本情報と年齢)
        else 未登録
            L-->>C: 404
        end
    end
```

URL や本文でユーザー ID を受け取らないので、他人の ID を指定して読むことはできません。

## データベース

テーブルは2つです。基本情報は1ユーザーにつき1項目、問診の回答は回答のたびに1項目増えます。

```mermaid
erDiagram
    COGNITO_USER ||--o| PROFILE_TABLE : "sub = userId"
    COGNITO_USER ||--o{ QUESTIONNAIRE_TABLE : "sub = userId"
    COGNITO_USER {
        string sub PK
        string email
    }
    PROFILE_TABLE {
        string userId PK "パーティションキー"
        map profile "基本情報"
    }
    QUESTIONNAIRE_TABLE {
        string userId PK "パーティションキー"
        string createdAt SK "ソートキー"
        number version "質問の版番号"
        map answers "回答"
    }
```

問診の質問はテーブルに持たず、`packages/shared/src/questions.ts` に定義しています。回答には版番号を一緒に保存します。

| `profile` の属性 | 内容 |
| --- | --- |
| `name`、`nameKana` | 氏名、ふりがな |
| `birthDate` | 生年月日(`YYYY-MM-DD`)。年齢は保存せず計算する |
| `sex` | `male` / `female` / `other` / `unanswered` |
| `postalCode`、`address` | 郵便番号(7桁の数字)、住所 |
| `phone` | 電話番号(数字の文字列) |

- 基本情報は `GetItem` と `PutItem`、回答は `PutItem` と `Query`(新しい順に1件)。Lambda の権限もこれだけ
- 課金はオンデマンド
- 学習用のため、削除するとデータも消える
