import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // the built site works from any folder
  server: { port: 8000, allowedHosts: ['.trycloudflare.com'] }, // a tunnel gives phones the https they need
  build: {
    chunkSizeWarningLimit: 800, // three.js
    rollupOptions: { input: { home: resolve(import.meta.dirname, 'index.html'), walkthrough: resolve(import.meta.dirname, 'walkthrough/index.html') } },
  },
});
