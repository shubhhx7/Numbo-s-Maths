import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the static build works on Vercel, GitHub Pages or any sub-folder.
  base: './',
  server: {
    port: 5173,
    strictPort: false,
  },
  preview: {
    port: 4173,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsDir: 'build',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1700,
    rollupOptions: {
      output: {
        manualChunks: (id: string) => (id.includes('node_modules/phaser') ? 'phaser' : undefined),
      },
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // 'vmThreads' also works when Windows opens the project with a lower-case drive letter
    // (e.g. g:\ in VS Code); the default pools then load Vitest twice and every suite fails.
    pool: 'vmThreads',
  },
});
