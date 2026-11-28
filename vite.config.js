import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'

// Cada edição usa uma porta própria para permitir abrir mais de uma ao mesmo tempo.
const PORTAS_POR_EDICAO = {
  farmacia: 5173,
  rt: 5174,
  diretoria: 5175,
  rh: 5176,
  carrinho: 5177,
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const porta = PORTAS_POR_EDICAO[mode] || 5173

  return {
    server: {
      port: porta,
      strictPort: true,
    },
    plugins: [
      react(),
    ],
    resolve: {
      extensions: ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'],
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    optimizeDeps: {
      exclude: ['sql.js'],
    },
    build: {
      rollupOptions: {
        external: [],
      },
    },
  }
});
