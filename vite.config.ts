import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// 正式建置部署在 GitHub Pages 子路徑 https://qq928672.github.io/RE-WORK/，
// 因此 build 時 base 設為 /RE-WORK/；開發與驗收（dev server）維持根目錄 /。
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/RE-WORK/' : '/',
  plugins: [react()],
}))
