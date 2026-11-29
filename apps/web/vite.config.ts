import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

export default defineConfig(({ mode }) => {
    // API_ORIGIN は VITE_ を付けないので、ブラウザには渡らない
    const env = loadEnv(mode, import.meta.dirname, "")
    return {
        server: {
            port: 5173,
            // Cognito の戻り先が 5173 なので、別のポートに変えない
            strictPort: true,
            // /api を転送する。ブラウザからは同じオリジンになる
            proxy: { "/api": { target: env.API_ORIGIN || "http://127.0.0.1:3000", changeOrigin: true } },
        },
        plugins: [tanstackStart({ spa: { enabled: true } }), viteReact()],
    }
})
