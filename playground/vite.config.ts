import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import domlink from '@domlink/domlink/vite'

export default defineConfig({
  // domlink must run before react so JSX is tagged with accurate source lines
  plugins: [domlink(), react()],
  server: {
    port: 5173,
  },
})
