import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Относительная база — чтобы собранный dist/index.html открывался из Electron через file://
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // превью Arena проксируется под своим хостом — разрешаем любые Host
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 7000,
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
