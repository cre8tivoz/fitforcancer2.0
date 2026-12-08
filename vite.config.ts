import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        // 'prompt' never hard-reloads the page by itself. A new version waits
        // until hooks/usePwaUpdate.ts finds a safe moment (no conversation,
        // no draft) or the app is fully closed and reopened.
        registerType: 'prompt',
        // Registration happens in hooks/usePwaUpdate.ts.
        injectRegister: false,
        // Icons are already in the precache via globPatterns.
        includeManifestIcons: false,
        devOptions: {
          enabled: false,
        },
        manifest: {
          name: 'Fit for Cancer',
          short_name: 'Fit for Cancer',
          description: 'Talk with Athena about your treatment day, and find low-effort food, gentle movement and Australian support resources.',
          id: '/',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          lang: 'en-AU',
          theme_color: '#FAF7F2',
          background_color: '#FAF7F2',
          icons: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        strategies: 'injectManifest',
        srcDir: '.',
        filename: 'sw.ts',
        injectManifest: {
          // App shell plus the bundled catalogue (recipes, movements and
          // resources ship inside the JavaScript) and their images.
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,webp,woff2}'],
          // The admin page's code is never stored for offline use.
          globIgnores: ['**/BaselinePage-*.js'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('react-markdown') || id.includes('remark-gfm') || id.includes('mdast-util') || id.includes('micromark')) {
              return 'markdown';
            }

            // Let the bundler place Motion and its shared React dependencies.
            // Forcing a Motion chunk can create a cycle with the Markdown chunk.
            if (id.includes('lucide-react')) {
              return 'icons';
            }
          },
        },
      },
    },
  };
});
