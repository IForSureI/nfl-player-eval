/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In development the API runs on :5080 and Vite proxies /api to it, so the browser sees one origin.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:5080';

// The live demo (VITE_DEMO=true) is a static build for GitHub Pages: relative asset paths and the
// exported data snapshot in demo/ as its public folder. The normal build has neither.
const demo = process.env.VITE_DEMO === 'true';

export default defineConfig({
  plugins: [react()],
  base: demo ? './' : '/',
  publicDir: demo ? 'demo' : 'public',
  server: {
    port: 5173,
    proxy: { '/api': apiTarget, '/health': apiTarget },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
