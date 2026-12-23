import basicSsl from '@vitejs/plugin-basic-ssl';
import { playwright } from '@vitest/browser-playwright';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

import baseConfig from './vite.config.ts';

// Serves a single-use HTTPS signing fixture on the Vitest dev server so browser tests
// exercise actual iframe navigation and postMessage handshakes without external servers.
const singleUseSignServer = (): Plugin => {
  const hits = new Map<string, number>();
  return {
    name: 'single-use-sign-server',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'https://localhost');
        if (url.pathname === '/__test__/embeddedSign') {
          const token = url.searchParams.get('token') ?? '';
          const count = (hits.get(token) ?? 0) + 1;
          hits.set(token, count);
          res.setHeader('cache-control', 'no-store');
          res.setHeader('content-type', 'text/html');
          if (count > 1) {
            res.statusCode = 410;
            res.end('<h1>Token expired</h1>');
            return;
          }
          res.statusCode = 200;
          res.end(`<!doctype html><html><body>
            <input id="draft" />
            <script>
              window.addEventListener('message', (event) => {
                if (event.source === window.parent && event.data?.type === 'hellosign:userCancelRequest') {
                  window.parent.postMessage({ type: 'hellosign:userCancelRequest' }, event.origin);
                }
              });
              window.parent.postMessage({ type: 'hellosign:initialize' }, '*');
            </script>
          </body></html>`);
          return;
        }
        if (url.pathname === '/__test__/hits') {
          const token = url.searchParams.get('token') ?? '';
          res.setHeader('cache-control', 'no-store');
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ hits: hits.get(token) ?? 0 }));
          return;
        }
        next();
      });
    },
  };
};

export default defineConfig({
  define: baseConfig.define,
  plugins: [basicSsl(), singleUseSignServer()],
  test: {
    include: ['src/**/*.browser.test.{ts,tsx}'],
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      // The modal's external Close button is only shown at desktop widths.
      instances: [{ browser: 'chromium', viewport: { width: 1280, height: 800 } }],
    },
  },
});
