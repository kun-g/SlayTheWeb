import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  root: __dirname,
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@slaytheweb/domain': path.resolve(__dirname, '../../packages/domain/src/index.ts'),
      '@slaytheweb/application': path.resolve(__dirname, '../../packages/application/src/index.ts'),
      '@slaytheweb/content-classic': path.resolve(__dirname, '../../packages/content-classic/src/index.ts'),
      '@slaytheweb/plugin-agent-autopilot': path.resolve(__dirname, '../../packages/plugins/agent-autopilot/src/index.ts'),
    },
  },
  build: {
    outDir: path.resolve(__dirname, '../../dist/web'),
    emptyOutDir: true,
  },
});
