import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// Two plain pages, so /privacy/ is a real address on any static host, with no redirect rules.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The privacy text lives in ../docs, next to the code it describes.
  server: { fs: { allow: [here('..')] } },
  build: {
    rolldownOptions: { input: { main: here('./index.html'), privacy: here('./privacy/index.html') } },
  },
})
