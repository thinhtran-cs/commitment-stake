import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // ABI và địa chỉ contract nằm ở ../shared (dùng chung với backend)
  server: { fs: { allow: ['..'] } },
})
