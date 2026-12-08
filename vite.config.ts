import { defineConfig, type Plugin } from 'vite';
// @ts-ignore - local ESM helper
import { loadGlobalMemories } from './server/memoryLoader.mjs';
// @ts-ignore - local ESM helper
import {
  isAllowedLocalMemoryRequest,
  isBlockedPrivateJsonUrl,
  isDemoReferer,
} from './server/requestGuard.mjs';

function memoryApiPlugin(isDemoOnlyServer: boolean): Plugin {
  return {
    name: 'memory-bonsai-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (isBlockedPrivateJsonUrl(req.url)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end('Not Found');
          return;
        }
        next();
      });

      server.middlewares.use('/api/memories', async (req, res, next) => {
        if (req.method !== 'GET') {
          next();
          return;
        }
        try {
          const url = new URL(req.url ?? '/', 'http://127.0.0.1');
          const referer = typeof req.headers.referer === 'string' ? req.headers.referer : undefined;
          const useDemo =
            isDemoOnlyServer ||
            url.searchParams.get('mode') === 'demo' ||
            isDemoReferer(referer);

          if (!useDemo) {
            const remoteAddr = req.socket?.remoteAddress || '';
            const secFetchSite =
              typeof req.headers['sec-fetch-site'] === 'string'
                ? req.headers['sec-fetch-site']
                : '';
            const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
            const host = typeof req.headers.host === 'string' ? req.headers.host : undefined;

            if (
              !isAllowedLocalMemoryRequest({
                remoteAddr,
                host,
                origin,
                secFetchSite,
              })
            ) {
              res.statusCode = 403;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store');
              res.end(
                JSON.stringify({
                  error:
                    'Local global memories are restricted to same-origin loopback requests. Use ?mode=demo or `npm run dev:demo` for isolated preview.',
                })
              );
              return;
            }
          }

          const payload = await loadGlobalMemories({ mode: useDemo ? 'demo' : undefined });
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(payload));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : String(err),
            })
          );
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const isDemoOnlyServer = mode === 'demo' || process.env.BONSAI_MODE === 'demo';
  return {
    base: './',
    plugins: [memoryApiPlugin(isDemoOnlyServer)],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: false,
      fs: {
        deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/bonsai.local.json', '**/*.local.json'],
      },
    },
  };
});
