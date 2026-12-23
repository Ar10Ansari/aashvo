import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Vite's dynamic-import runtime (`\0vite/preload-helper.js`) is injected into every
          // module that calls import(): src/App.tsx and @modelcontextprotocol/client. Rollup
          // moves the unassigned static dependencies of a manual chunk into that chunk, so
          // without this rule the helper lands in vendor-mcp and the entry then statically
          // imports (and index.html modulepreloads) the whole ~590 kB AI bundle, which only
          // the lazy AashvoAiConnectDrawer needs. Pin it to the always-loaded React chunk.
          if (id.includes('vite/preload-helper')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/framer-motion/')) {
            return 'vendor-motion';
          }
          if (id.includes('node_modules/lucide-react/')) {
            return 'vendor-icons';
          }
          if (id.includes('packages/contracts')) {
            return 'vendor-contracts';
          }
          if (id.includes('@tensorpass/') || id.includes('@modelcontextprotocol/')) {
            return 'vendor-mcp';
          }
        },
      },
    },
    chunkSizeWarningLimit: 600,
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  // @ts-expect-error vitest config extension
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
