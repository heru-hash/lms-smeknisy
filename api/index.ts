import type { IncomingMessage, ServerResponse } from 'node:http';
import { createLmsApiApp } from '../server/createApp.ts';

const app = createLmsApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const urlObj = new URL(req.url || '/api', 'http://localhost');
    const rewrittenPath = urlObj.searchParams.get('__path');
    if (rewrittenPath !== null) {
      urlObj.searchParams.delete('__path');
      const cleaned = rewrittenPath.replace(/^\/+/, '');
      const qs = urlObj.searchParams.toString();
      req.url = `/api/${cleaned}${qs ? `?${qs}` : ''}`;
    } else if (!urlObj.pathname.startsWith('/api')) {
      req.url = `/api${urlObj.pathname.startsWith('/') ? '' : '/'}${urlObj.pathname}${urlObj.search}`;
    }
  } catch {
    // Biarkan req.url asli jika parsing URL gagal
  }

  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
