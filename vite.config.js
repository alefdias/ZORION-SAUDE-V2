import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'

// Cada edição usa uma porta própria para permitir abrir mais de uma ao mesmo tempo.
const PORTAS_POR_EDICAO = {
  central: 5173,
  satelite: 5174,
  rt: 5175,
  diretoria: 5176,
  rh: 5177,
  medico: 5178,
  carrinho: 5179,
  recepcao: 5180,
  enfermagem: 5181,
  terapia_ocupacional: 5182,
  servico_social: 5183,
  nir: 5184,
  sentinela: 5185,
  ti: 5188,
  separacao: 5187,
  etiquetadora: 5186,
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
      dedupe: ['react', 'react-dom'],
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
