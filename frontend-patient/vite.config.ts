import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5175,
    proxy: {
      // O app fala com o backend pelo mesmo host em desenvolvimento, o que
      // evita CORS e mantém o token fora de configuração cruzada.
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      '/fhir': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/teste-setup.ts'],
  },
});
