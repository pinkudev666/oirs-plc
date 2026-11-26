import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/portal/',  // Permite que cargue desde http://oirs-plc.local/portal/
})
