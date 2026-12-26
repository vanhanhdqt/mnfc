import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const SHORT_ID_REGEX = /^[a-zA-Z0-9_-]{3,80}$/;
const CLIP_ID_REGEX = /^[a-zA-Z0-9_-]{4,128}$/;
const SONG_PATH_REGEX = /\/song\/([a-zA-Z0-9_-]{4,128})/;

function extractSongIdFromLocation(locationHeader: string | null): string | null {
  if (!locationHeader) return null;
  const match = locationHeader.match(SONG_PATH_REGEX);
  return match ? match[1] : null;
}

async function startServer() {
  const app = express();

  // Strictly-scoped Suno short-link redirect resolver (no arbitrary URLs, no cookies, no media proxying)
  app.get('/api/suno/resolve-share', async (req, res) => {
    const rawId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const rawType = typeof req.query.type === 'string' ? req.query.type.trim() : 's';
    const safeType = rawType === 'hook' ? 'hook' : 's';

    if (!SHORT_ID_REGEX.test(rawId)) {
      res.status(400).json({ error: 'Mã liên kết rút gọn không hợp lệ.' });
      return;
    }

    const targetUrl = `https://suno.com/${safeType}/${encodeURIComponent(rawId)}`;
    try {
      const upstream = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });

      const location = upstream.headers.get('location');
      const songIdFromLocation = extractSongIdFromLocation(location);
      if (songIdFromLocation) {
        res.json({
          songId: songIdFromLocation,
          canonicalUrl: `https://suno.com/song/${songIdFromLocation}`,
        });
        return;
      }

      // If Suno returned 200 HTML directly for a public short/hook page, check canonical/og:url
      if (upstream.ok) {
        const html = await upstream.text();
        const canonicalMatch =
          html.match(/property=["']og:url["'][^>]*content=["']([^"']+)["']/i) ||
          html.match(/rel=["']canonical["'][^>]*href=["']([^"']+)["']/i);
        const songIdFromHtml = extractSongIdFromLocation(canonicalMatch?.[1] ?? null);
        if (songIdFromHtml) {
          res.json({
            songId: songIdFromHtml,
            canonicalUrl: `https://suno.com/song/${songIdFromHtml}`,
          });
          return;
        }
      }

      res.status(404).json({
        error: 'Không tìm thấy bài hát tương ứng từ liên kết rút gọn này.',
      });
    } catch {
      res.status(502).json({
        error: 'Không thể kết nối tới suno.com để giải mã liên kết rút gọn.',
      });
    }
  });

  // Strictly-scoped public Suno clip metadata reader (unauthenticated JSON metadata only; no cookies, no media proxying)
  app.get('/api/suno/clip/:id', async (req, res) => {
    const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!CLIP_ID_REGEX.test(rawId)) {
      res.status(400).json({ error: 'Mã bài hát Suno không hợp lệ.' });
      return;
    }

    const upstreamUrl = `https://studio-api.prod.suno.com/api/clip/${encodeURIComponent(rawId)}`;
    try {
      const upstream = await fetch(upstreamUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(10000),
      });

      res.setHeader('Cache-Control', 'no-store');

      if (upstream.status === 404) {
        res.status(404).json({ error: 'Không tìm thấy bài hát Suno (HTTP 404).' });
        return;
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: `Suno từ chối truy cập metadata bài hát (HTTP ${upstream.status}).`,
        });
        return;
      }

      const data = (await upstream.json()) as unknown;
      res.json(data);
    } catch {
      res.status(502).json({
        error: 'Không thể kết nối tới máy chủ metadata công khai của Suno.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Suno Downloader Studio listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
