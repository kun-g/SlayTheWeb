import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@slaytheweb/domain': path.resolve(__dirname, 'packages/domain/src/index.ts'),
      '@slaytheweb/application': path.resolve(__dirname, 'packages/application/src/index.ts'),
      '@slaytheweb/content-classic': path.resolve(__dirname, 'packages/content-classic/src/index.ts'),
      '@slaytheweb/plugin-agent-autopilot': path.resolve(__dirname, 'packages/plugins/agent-autopilot/src/index.ts'),
      '@slaytheweb/agent-gym': path.resolve(__dirname, 'packages/agent-gym/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
