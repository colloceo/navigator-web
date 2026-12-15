import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { createRequire } from 'node:module';

const { buildInfo } = createRequire(import.meta.url)('./build-info.cjs');
const build = buildInfo(process.cwd());

// Requests a driver makes before they have their own token. Only these get the
// server's API key, and the key is added here (and by nginx in production), so
// it never reaches the browser bundle.
const PRE_AUTH = /^\/api\/v1\/drivers\/(login-with-sms|verify-code|auth-config)(\?|$)/;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const host = (env.FLEETBASE_HOST || 'https://api.silica.ke').replace(/\/+$/, '');
  const key = env.FLEETBASE_KEY || '';

  return {
    define: {
      __APP_VERSION__: JSON.stringify(build.version),
      __APP_COMMIT__: JSON.stringify(build.commit),
      __APP_BUILT_AT__: JSON.stringify(build.builtAt),
    },
    server: {
      proxy: {
        '/api': {
          target: host,
          changeOrigin: true,
          secure: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq, req) => {
              if (key && PRE_AUTH.test(req.url ?? '') && !req.headers.authorization) {
                proxyReq.setHeader('Authorization', `Bearer ${key}`);
              }
            });
          },
        },
      },
    },
    plugins: [
      react(),
      // /version.json: lets anyone check what a deployment is running without opening the app.
      {
        name: 'silica-version-json',
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ app: 'silica-drive-web', ...build }, null, 2) + '\n' });
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['brand/favicon.png', 'brand/apple-touch-icon.png', 'brand/splash-drive.png'],
        manifest: {
          name: 'Silica Drive',
          short_name: 'Silica Drive',
          description: 'Your deliveries, route and proof of delivery, for Silica drivers.',
          theme_color: '#080B12',
          background_color: '#080B12',
          display: 'standalone',
          start_url: '/',
          icons: [
            { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          navigateFallbackDenylist: [/^\/api\//, /^\/version\.json$/],
          globIgnores: ['version.json'],
        },
      }),
    ],
  };
});
