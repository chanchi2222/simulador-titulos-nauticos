import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    VitePWA({
      // 'prompt' en vez de 'autoUpdate': el service worker nuevo espera y avisa,
      // así no se cambia el bundle a mitad de un examen.
      registerType: 'prompt',
      includeAssets: ['icons/*.png'],

      manifest: {
        name: 'Náutica Recreo España',
        short_name: 'Náutica',
        description: 'Plataforma de entrenamiento con preguntas reales de exámenes náuticos oficiales.',
        start_url: '/',
        display: 'standalone',
        background_color: '#0f172a',
        theme_color: '#3b82f6',
        orientation: 'portrait-primary',
        lang: 'es',
        categories: ['education'],
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ],
        shortcuts: [
          {
            name: 'Examen Aleatorio',
            short_name: 'Aleatorio',
            description: 'Inicia un test aleatorio rápido',
            url: '/?action=random',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }]
          },
          {
            name: 'Modo Supervivencia',
            short_name: 'Supervivencia',
            description: 'Desafío de preguntas infinitas',
            url: '/?action=survival',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }]
          }
        ]
      },

      workbox: {
        // Estrategia de caché
        runtimeCaching: [
          {
            // Supabase API calls - Network first con cache fallback
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'supabase-api-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 5 * 60 // 5 minutos
              },
              networkTimeoutSeconds: 10,
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // CDN assets (Chart.js, Tailwind, etc) - Cache first
            urlPattern: /^https:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdn\.tailwindcss\.com)\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'cdn-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 30 * 24 * 60 * 60 // 30 días
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // Imágenes de preguntas - Cache first con stale-while-revalidate
            urlPattern: /\.(png|jpg|jpeg|webp|svg|gif)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'images-cache',
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 7 * 24 * 60 * 60 // 7 días
              }
            }
          },
          {
            // Google Fonts
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 365 * 24 * 60 * 60 // 1 año
              }
            }
          }
        ],

        // Pre-cache de assets críticos
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],

        // No cachear estos archivos
        navigateFallbackDenylist: [/^\/admin/],

        // Limpiar cachés antiguas
        cleanupOutdatedCaches: true
      },

      devOptions: {
        enabled: true, // Habilitar PWA en desarrollo para testing
        type: 'module'
      }
    })
  ],

  build: {
    target: 'es2020',
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        admin: resolve(__dirname, 'admin.html'),
        adminPanel: resolve(__dirname, 'admin-panel.html'),
      },
      output: {
        manualChunks: {
          'vendor-charts': ['chart.js'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-confetti': ['canvas-confetti'],
        },
      },
    },
  },
});
