import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { createRequire } from 'node:module';

const { buildInfo } = createRequire(import.meta.url)('./build-info.cjs');
const build = buildInfo(process.cwd());

// Requests a driver makes before they have their own token. Only these get the
// server's API key, and the key is added here (and by nginx in production), so
// it never reaches the browser bundle.
const PRE_AUTH = /^\/api\/v1\/drivers\/(login-with-sms|verify-code|auth-config|signup\/request-code|signup)(\?|$)/;
// Sign-up document photos are uploaded before the driver has a token. Opening files/base64 to
// anyone is a real risk (free uploads into the organisation), so it stays off unless asked for.
const PRE_AUTH_UPLOAD = /^\/api\/v1\/files\/base64(\?|$)/;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const host = (env.FLEETBASE_HOST || 'https://api.silica.ke').replace(/\/+$/, '');
  const key = env.FLEETBASE_KEY || '';
  const allowSignupUploads = env.ALLOW_SIGNUP_UPLOADS === 'true';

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
              const url = req.url ?? '';
              if (key && !req.headers.authorization && (PRE_AUTH.test(url) || (allowSignupUploads && PRE_AUTH_UPLOAD.test(url)))) {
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
          theme_color: '#E9EDF4',
          background_color: '#E9EDF4',
          display: 'standalone',
          start_url: '/',
          icons: [
            { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Push and notification-click handling for the TinyDrop driver interface (public/tinydrop-push.js).
          importScripts: ['/tinydrop-push.js'],
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          navigateFallbackDenylist: [/^\/api\//, /^\/version\.json$/],
          globIgnores: ['version.json'],
        },
      }),
    ],
  };
});
