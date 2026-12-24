import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Without VITE_API_BASE_URL the client falls back to the relative `/api/v1`
// (src/services/apiClient.ts), which only works where something proxies /api.
// A Vercel production deployment must say where the API is, so stop that build
// instead of shipping a site whose every request can silently miss the API.
// Scoped to `vite build` with VERCEL_ENV=production: local, CI and Vercel
// preview builds are never affected.
function requireApiBaseUrlOnVercelProduction(): Plugin {
  return {
    name: 'aashvo:require-api-base-url',
    config(_config, { command, mode }) {
      if (command !== 'build' || process.env.VERCEL_ENV !== 'production') return;
      const env = loadEnv(mode, process.cwd(), 'VITE_');
      if (!(env.VITE_API_BASE_URL ?? '').trim()) {
        throw new Error(
          'VITE_API_BASE_URL is not set for this Vercel production build. ' +
            'Set it under Vercel > Project > Settings > Environment Variables (Production), ' +
            'for example https://aashvo-api.onrender.com, then redeploy.',
        );
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), requireApiBaseUrlOnVercelProduction()],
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
