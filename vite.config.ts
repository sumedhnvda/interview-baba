import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      deny: [
        '**/.env*',
        '**/.data/**',
        '**/server/**',
        '**/.git/**',
        '**/recordings/**',
        '**/*.{crt,pem}',
      ],
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'editor-core', test: /node_modules\/@codemirror\/(view|state|commands)\// },
            { name: 'editor-language', test: /node_modules\/@lezer\// },
          ],
        },
      },
    },
  },
})
