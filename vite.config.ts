import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss()],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      proxy: {
        '/api/vnpt': {
          target: 'https://gwsca.vnpt.vn',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api\/vnpt/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.removeHeader('origin');
              proxyReq.removeHeader('referer');
            });
          },
        },
        '/api/mysign': {
          target: 'https://remotesigning.viettel.vn',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api\/mysign/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.removeHeader('origin');
              proxyReq.removeHeader('referer');
            });
          },
        },
        '/api/mysign-test': {
          target: 'https://remotesigning-test.viettel.vn',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api\/mysign-test/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.removeHeader('origin');
              proxyReq.removeHeader('referer');
            });
          },
        },
        '/api/emrhub-prod': {
          target: 'https://api.emrhub.vn',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api\/emrhub-prod/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.removeHeader('origin');
              proxyReq.removeHeader('referer');
            });
          },
        },
        '/api/emrhub-sandbox': {
          target: 'https://api-sandbox.emrhub.vn',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api\/emrhub-sandbox/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.removeHeader('origin');
              proxyReq.removeHeader('referer');
            });
          },
        },
      },
    },
  };
});
