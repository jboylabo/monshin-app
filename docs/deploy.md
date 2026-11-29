# デプロイから削除までの手順

cdkd は開発・テスト用です。**個人の学習用アカウント**で、**架空のデータだけ**を使ってください。
コマンドは、同じターミナルで上から順に実行します。

## 0. 事前確認

```bash
cd monshin-app/infra
export AWS_REGION=ap-northeast-1
aws sts get-caller-identity     # デプロイ先のアカウントを確認する
pnpm install
(cd .. && pnpm test && pnpm typecheck)
```

- AWS Budgets で予算の通知を設定する(通知だけで、課金は止まらない)
- アカウントで初めて cdkd を使う場合だけ `pnpm exec cdkd bootstrap --region ap-northeast-1`
  - S3 バケット、ECR リポジトリ、KMS キーなどが作られる。KMS キーは置いておくだけで月 1 ドル程度かかる

## 1. 差分を確認してデプロイ

```bash
pnpm diff:cdkd
pnpm deploy:cdkd --require-approval any-change -O cdk.out/outputs.json
```

`--require-approval any-change` を付けると、変更を適用する前に確認されます。

## 2. 出力を変数に入れる

```bash
out() { node -p "require('./cdk.out/outputs.json').MonshinDevStack.$1"; }
API=$(out ApiEndpoint)
POOL=$(out UserPoolId)
CLIENT=$(out UserPoolClientId)
```

API の URL などは、公開の場所に貼らないでください。

## 3. 認証なしで拒否されることを確認

```bash
curl -i "$API/api/me/profile"    # 401 になる
```

## 4. テストユーザーを作ってログイン

パスワードは 8 文字以上で、大文字、小文字、数字、記号を含めます(カンマは使わない)。

```bash
read -s "PASS?パスワード: "    # zsh の場合
USER_EMAIL=test@example.com

aws cognito-idp admin-create-user --user-pool-id "$POOL" --username "$USER_EMAIL" \
  --message-action SUPPRESS \
  --user-attributes Name=email,Value="$USER_EMAIL" Name=email_verified,Value=true
aws cognito-idp admin-set-user-password --user-pool-id "$POOL" --username "$USER_EMAIL" \
  --password "$PASS" --permanent

TOKEN=$(aws cognito-idp admin-initiate-auth --user-pool-id "$POOL" --client-id "$CLIENT" \
  --auth-flow ADMIN_USER_PASSWORD_AUTH \
  --auth-parameters USERNAME="$USER_EMAIL",PASSWORD="$PASS" \
  --query AuthenticationResult.IdToken --output text)
```

## 5. API を試す

```bash
curl -i "$API/api/me/profile" -H "Authorization: Bearer $TOKEN"    # 初回は 404

curl -i -X PUT "$API/api/me/profile" -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"name":"架空 太郎","nameKana":"かくう たろう","birthDate":"1990-04-01","sex":"male","postalCode":"100-0001","address":"東京都架空区1-2-3","phone":"090-0000-0000"}'

curl -i "$API/api/me/profile" -H "Authorization: Bearer $TOKEN"    # 200
```

## 画面からログインして試す

上の 1 でデプロイ(画面の追加後に初めての場合は再デプロイ)してから、`infra/` で実行します。

```bash
out() { node -p "require('./cdk.out/outputs.json').MonshinDevStack.$1"; }
cat > ../apps/web/.env.local <<EOT
API_ORIGIN=$(out ApiEndpoint)
VITE_COGNITO_DOMAIN=$(out AuthDomainUrl)
VITE_COGNITO_CLIENT_ID=$(out UserPoolClientId)
EOT
(cd .. && pnpm dev:web)    # http://localhost:5173
```

- 上の 4 で作ったテストユーザーでログインする
- `.env.local` は Git の対象外。ローカル API に戻すときは削除する
- ログインのドメイン接頭辞は `cdk.json` の `authDomainPrefix`。「使用済み」で失敗した場合は別の値にする
- アクセストークンはタブの `sessionStorage` に保存する。期限が切れたら再ログイン
- ログインできる戻り先は、`http://localhost:5173` と CloudFront の URL

## 病院の画面を使う

テストユーザーを `staff` グループに追加してから、**ログインし直します**(トークンに反映するため)。

```bash
aws cognito-idp admin-add-user-to-group --user-pool-id "$POOL" --group-name staff --username "$USER_EMAIL"
```

- 画面の上に「受付一覧(病院)」「患者の登録(病院)」が出る
- 患者の登録で「招待メールを送る」を外すと、アカウントは作られるがパスワードがない。ログインさせる場合は `admin-set-user-password` で設定する

## CloudFront で画面を公開する

上の 1 でデプロイしてから、リポジトリの一番上で実行します。

```bash
pnpm publish:web    # build → S3 にアップロード → キャッシュの削除
```

最後に表示される URL を開き、テストユーザーでログインします。

- 画面を直したら、もう一度 `pnpm publish:web` を実行する(インフラを変えていなければ再デプロイは不要)
- 画面はインターネットに公開される。架空のデータだけを使い、URL を公開の場所に貼らない
- 作成直後は、配信が始まるまで数分かかることがある
- `/api/*` は API Gateway に転送される。API の認証はそのまま必要

## 6. 削除する

画面用のバケットは、空にしてから削除します(`infra/` で実行)。

```bash
BUCKET=$(node -p "require('./cdk.out/outputs.json').MonshinDevStack.WebBucketName")
aws s3 rm "s3://$BUCKET" --recursive
pnpm destroy:cdkd
unset PASS TOKEN
```

CloudFront の削除には数分かかります。

ユーザー、保存したデータ、ログも一緒に削除されます。元に戻せません。

### 削除できたことを確認

```bash
aws cognito-idp describe-user-pool --user-pool-id "$POOL"    # ResourceNotFoundException になる
curl -i "$API/api/me/profile"                                # 接続できないか、404 になる
```

### 残るもの

`destroy` はこのアプリのリソースだけを消します。次のものは残ります。

- cdkd の状態用バケット(デプロイ履歴を含む)と、アセット用バケット・ECR リポジトリ
- KMS キー `alias/cdkd-noecho-mac`(月 1 ドル程度)

これらは同じアカウントのほかの cdkd プロジェクトと**共有**しています。cdkd をもう使わない場合だけ削除します。

```bash
pnpm exec cdkd bootstrap --destroy --include-state-bucket --region ap-northeast-1
# 上のコマンドは KMS キーを削除しないので、別に削除を予約する(7 日後に削除)
KEY_ID=$(aws kms describe-key --key-id alias/cdkd-noecho-mac --query KeyMetadata.KeyId --output text)
aws kms delete-alias --alias-name alias/cdkd-noecho-mac
aws kms schedule-key-deletion --key-id "$KEY_ID" --pending-window-in-days 7
```

## 失敗したとき

- `pnpm exec cdkd events MonshinDevStack` でデプロイの記録を確認する
- 途中で止まった場合は、`pnpm destroy:cdkd` で削除してからやり直す
