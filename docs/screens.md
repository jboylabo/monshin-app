# 画面設計: 患者用と病院用

**6画面すべてを実装しました。** デプロイするまで、公開版には反映されません。

## 画面一覧

| # | 画面 | パス | 使う人 |
| --- | --- | --- | --- |
| P1 | 今日の問診 | `/` | 患者 |
| P2 | 基本情報 | `/profile` | 患者 |
| S1 | 受付一覧 | `/staff` | 病院 |
| S2 | 患者の詳細と受付・診察メモ | `/staff/patients/:patientId` | 病院 |
| S3 | 患者の登録 | `/staff/patients/new` | 病院 |
| S4 | 紙の問診票の代理入力 | `/staff/patients/:patientId/questionnaire` | 病院 |

専用のレイアウトを持つのは 5 画面です。ログイン画面は Cognito が用意します。

## URL 一覧

**公開しているページの URL です。リポジトリを公開する場合は、この節を削除してください。** URL を知る人が増えると、大量のアクセスを受けやすくなります。

| # | 画面 | 公開(CloudFront、デプロイ後) | ローカル |
| --- | --- | --- | --- |
| P1 | 今日の問診 | https://d9klj6n0ud28q.cloudfront.net/ | http://localhost:5173/ |
| P2 | 基本情報 | https://d9klj6n0ud28q.cloudfront.net/profile | http://localhost:5173/profile |
| S1 | 受付一覧 | https://d9klj6n0ud28q.cloudfront.net/staff | http://localhost:5173/staff |
| S2 | 患者の詳細 | https://d9klj6n0ud28q.cloudfront.net/staff/patients/{patientId} | http://localhost:5173/staff/patients/{patientId} |
| S3 | 患者の登録 | https://d9klj6n0ud28q.cloudfront.net/staff/patients/new | http://localhost:5173/staff/patients/new |
| S4 | 代理入力 | https://d9klj6n0ud28q.cloudfront.net/staff/patients/{patientId}/questionnaire | http://localhost:5173/staff/patients/{patientId}/questionnaire |

- ログインの戻り先は `/auth/callback`(直接は開かない)。ログイン画面はアプリの「ログイン」ボタンから開く
- ローカルは `pnpm dev` と `pnpm dev:web` で起動する。ログインなしで、病院の人として全画面を試せる
- CloudFront のドメインは、`destroy` して作り直すと変わる(`infra/cdk.out/outputs.json` の `WebUrl`)

## 画面遷移

```mermaid
flowchart TD
    login["Cognito のログイン画面"] --> me{"役割は?"}
    me -- 患者 --> registered{"基本情報がある?"}
    registered -- いいえ --> p2["P2 基本情報"]
    registered -- はい --> p1["P1 今日の問診"]
    p2 --> p1
    me -- "病院(staff)" --> s1["S1 受付一覧"]
    s1 --> s2["S2 患者の詳細・メモ"]
    s1 --> s3["S3 患者の登録"]
    s3 --> s2
    s2 --> s4["S4 代理入力"]
    s4 --> s2
```

## 画面のイメージ

```text
S1 受付一覧                                   [患者を登録]
日付 [2026-04-01]
┌────────┬──────────┬──────────────┬────────┬──────┐
│ 時刻   │ 氏名     │ 症状         │ 体温   │ 状態 │
│ 09:05  │ 架空 太郎│ 発熱、せき   │ 37.5℃ │ 未受付│
└────────┴──────────┴──────────────┴────────┴──────┘

S2 患者の詳細
┌ 基本情報 ─────────┐ ┌ 今日の回答 ───────────┐
│ 氏名、年齢、連絡先 │ │ 症状、いつから、体温、薬 │
└───────────────────┘ └───────────────────────┘
状態 (○未受付 ○受付済み ○診察済み)
メモ(病院の人だけが見える) [                    ]  [保存]
                                         [代理入力する]
```

- P1 は、前回の回答を入れた状態で開く(今の実装のまま)
- スマートフォンは P1、P2 を優先する。S1〜S3 は PC の画面を想定する

## 権限

| 操作 | 患者 | 病院(`staff`) |
| --- | --- | --- |
| 自分の基本情報と回答の読み書き | できる | — |
| 全患者の一覧と詳細の閲覧 | できない | できる |
| 受付状態とメモの読み書き | できない(返さない) | できる |
| 患者の登録、代理入力 | できない | できる |

- 役割は Cognito のグループ `staff` で区別する。スタッフのアカウントは管理者が作り、画面からは作れない
- **画面の出し分けは見た目だけ**。`/api/staff/*` は API のミドルウェアで毎回確認し、`staff` でなければ 403 を返す
- API Gateway の JWT オーソライザーはログインを確認するだけで、グループの確認はアプリで行う
- `cognito:groups` が Lambda にどの形で渡るかは**未確認**。配列と文字列の両方を受け付ける(`apps/api/src/auth.ts`)。解釈できない値はグループなし。デプロイ後に実際のトークンで確かめる
- 病院の人の閲覧と更新は、「誰が(`sub`)、いつ、どの `patientId` に、何をしたか」を記録する。氏名や回答の内容はログに出さない

## API

| メソッドとパス | 内容 | 使う人 |
| --- | --- | --- |
| `GET /api/me` | 役割と、基本情報の有無 | 全員 |
| `GET` `PUT /api/me/profile` | 自分の基本情報(実装済み) | 患者 |
| `POST /api/me/questionnaires`、`GET .../latest` | 自分の回答(実装済み・未デプロイ) | 患者 |
| `GET /api/staff/receptions?date=YYYY-MM-DD` | 指定した日の回答の一覧 | 病院 |
| `GET /api/staff/patients/{patientId}` | 基本情報、最新の回答、受付状態、メモ | 病院 |
| `PUT /api/staff/receptions/{receptionId}` | 受付状態とメモの更新 | 病院 |
| `POST /api/staff/patients` | 患者の登録(必要ならアカウントも作る) | 病院 |
| `POST /api/staff/patients/{patientId}/questionnaires` | 代理入力 | 病院 |

## データ

```mermaid
erDiagram
    PATIENT ||--o{ QUESTIONNAIRE : "回答する"
    QUESTIONNAIRE ||--o| RECEPTION : "受け付ける"
    PATIENT {
        string patientId PK
        map profile
    }
    ACCOUNT |o--|| PATIENT : "任意で結び付く"
    ACCOUNT {
        string accountSub PK "ログインの sub"
        string patientId
    }
    QUESTIONNAIRE {
        string patientId PK
        string createdAt SK
        string visitDate "日本時間の日付。受付一覧の索引"
        string enteredBy "代理入力した人。本人なら無し"
        number version
        map answers
    }
    RECEPTION {
        string patientId PK
        string createdAt SK
        string status "waiting / received / done"
        string memo "病院の人だけ"
        string updatedBy
        string updatedAt
    }
```

- ログインと患者の対応は、別のテーブルに持つ。索引(GSI)は反映が遅れることがあり、直後の読み取りで患者が二重に作られる恐れがあるため
- `receptionId` は、回答を特定する値(`patientId` と `createdAt`)から作る
- 受付状態とメモは回答と別に保存し、患者の API が誤って返さないようにする
- 受付一覧のために、`visitDate` をキーにした索引(GSI)を追加する

### 患者の登録

- アカウントを作る場合、Lambda に `cognito-idp:AdminCreateUser` を**このユーザープールに限って**許可する
- Cognito の標準のメール送信は、AWS アカウントあたり 1 日 50 通まで([クォータ](https://docs.aws.amazon.com/cognito/latest/developerguide/quotas.html))。招待メールがこの数に含まれるかは未確認。多く送る場合は Amazon SES を設定する([メール設定](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-email.html))
- 学習中は、架空のアドレスに招待メールを送らない設定にする

## 決定事項

### ログインと患者を分ける

患者ごとに `patientId` を作り、ログインのアカウント(`sub`)は任意で結び付けます。病院が登録していないアカウントは、最初の保存で患者を作ります(患者の登録画面ができるまでの動き)。

- メールアドレスがない患者も登録でき、代理入力の対象にできる
- 患者の API は、`sub` から自分の `patientId` を引く。`patientId` を本文や URL で受け取らない
- テーブルのキーが変わるので作り直す。デプロイ済みの基本情報は架空データなので引き継がない
- 回答のテーブルは未デプロイなので、新しいキーで作る

## 決める必要があること

| 項目 | 推奨 |
| --- | --- |
| 受付状態の種類 | 未受付、受付済み、診察済みの 3 つ |
| メモの変更履歴 | 最初は持たない(更新者と日時だけ) |
| 患者の検索 | 最初は持たない(受付一覧から開く)。ただし代理入力には、氏名か生年月日の検索が必要になる可能性がある |

## まだないもの

- 患者の検索(代理入力は、患者の登録直後か受付一覧から開く)
- 既存の患者を一覧する画面
- メモの変更履歴

## 前提

学習用で、**架空のデータだけ**を使います。実際の病院で使うには、医療情報の安全管理のガイドラインへの対応、同意の取得、閲覧記録の管理などが必要です。
