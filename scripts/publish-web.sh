#!/usr/bin/env bash
# 画面を build して S3 に置き、CloudFront のキャッシュを消す
# 先に infra/ で `pnpm deploy:cdkd -O cdk.out/outputs.json` を実行しておく
set -euo pipefail
cd "$(dirname "$0")/.."

out() {
    node -p "require('./infra/cdk.out/outputs.json').MonshinDevStack.$1 ?? (() => { throw new Error('出力 $1 がありません。再デプロイしてください') })()"
}

BUCKET=$(out WebBucketName)
DISTRIBUTION=$(out DistributionId)
DOMAIN=$(out AuthDomainUrl)
CLIENT=$(out UserPoolClientId)
URL=$(out WebUrl)

# 環境変数は .env.local より優先される
VITE_COGNITO_DOMAIN="$DOMAIN" VITE_COGNITO_CLIENT_ID="$CLIENT" pnpm --filter web build

DIST=apps/web/dist/client
# 先にファイル名にハッシュが付くものを置き、入口は最後に置き換える
aws s3 sync "$DIST/assets" "s3://$BUCKET/assets" --cache-control "public,max-age=31536000,immutable"
aws s3 cp "$DIST/_shell.html" "s3://$BUCKET/_shell.html" --cache-control "no-cache"
aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION" --paths "/_shell.html" >/dev/null

echo "公開しました: $URL"
