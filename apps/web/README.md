# web

TanStack Start(SPA モード)+ Mantine の画面です。起動方法はルートの `README.md` と `docs/deploy.md` を参照してください。

- `src/auth.ts`: Cognito のログイン(認可コード + PKCE)。Web Crypto と fetch だけを使う
- `src/api.ts`: API との通信(fetch)
- `src/routes/`: 画面
