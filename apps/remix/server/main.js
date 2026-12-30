/**
 * This is the main entry point for the server which will launch the RR7 application
 * and spin up auth, api, etc.
 *
 * Note:
 *  This file will be copied to the build folder during build time.
 *  Running this file will not work without a build.
 */
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import handle from 'hono-react-router-adapter/node';

import server from './hono/server/router.js';
import * as build from './index.js';

// Never serve a stale app shell. The SSR HTML document references content-hashed
// asset bundles; browsers were heuristically caching the document (it ships no
// Cache-Control), so after a deploy a returning browser kept running the OLD JS
// (seen on CBL: a cached get-file.js kept fetching Wasabi directly even after the
// upload-proxy build shipped). Force revalidation of HTML documents only — the
// hashed assets below stay immutably cached, so this costs one small conditional
// request per navigation, not a re-download of the app.
server.use(async (c, next) => {
  await next();
  const contentType = c.res.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    c.res.headers.set('Cache-Control', 'no-cache');
  }
});

server.use(
  serveStatic({
    root: 'build/client',
    onFound: (path, c) => {
      if (path.startsWith('./build/client/assets')) {
        // Hard cache assets with hashed file names.
        c.header('Cache-Control', 'public, immutable, max-age=31536000');
      } else {
        // Cache with revalidation for rest of static files.
        c.header('Cache-Control', 'public, max-age=0, stale-while-revalidate=86400');
      }
    },
  }),
);

const handler = handle(build, server);

const port = Number(process.env.PORT) || 3000;

serve({ fetch: handler.fetch, port });

// eslint-disable-next-line no-console
console.log(`Server listening on http://localhost:${port}`);

// WorkHub inbox fetching is manual-only (the "Fetch from WorkHub" button) —
// no background poller. An earlier automatic poller was reverted after it
// exhausted WorkHub's API quota; automatic refresh should be push-based
// (WorkHub notifying HubSign) rather than polling, pending that integration.
