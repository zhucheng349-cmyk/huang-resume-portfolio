import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads', 'campaigns');
const PORTFOLIO_JSON = path.join(DATA_DIR, 'portfolio.json');
const CAMPAIGNS_JSON = path.join(DATA_DIR, 'campaigns.json');
const PORTFOLIO_ROOT = path.resolve('e:\\BaiduNetdiskDownload\\作品集');

await fsp.mkdir(UPLOADS_DIR, { recursive: true });
await fsp.mkdir(DATA_DIR, { recursive: true });

if (!fs.existsSync(CAMPAIGNS_JSON)) {
  await fsp.writeFile(CAMPAIGNS_JSON, JSON.stringify({ items: [] }, null, 2), 'utf8');
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function safeResolve(baseDir, relPath) {
  const decoded = decodeURIComponent(relPath).replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, decoded);
  const rel = path.relative(baseDir, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  return resolved;
}

async function readBody(req, limitBytes = 35 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function loadCampaigns() {
  try {
    const raw = await fsp.readFile(CAMPAIGNS_JSON, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

async function saveCampaigns(items) {
  await fsp.writeFile(CAMPAIGNS_JSON, JSON.stringify({ items }, null, 2), 'utf8');
}

function serveFileWithRange(req, res, filePath, cacheControl = 'public, max-age=3600') {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
      if (start >= stat.size || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
      });
      const stream = fs.createReadStream(filePath, { start, end });
      stream.on('error', () => res.destroy());
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': cacheControl,
    });
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });
}

function parseDataUrl(dataUrl) {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif|avif));base64,(.+)$/i.exec(dataUrl || '');
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const extMap = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/avif': '.avif',
  };
  return {
    ext: extMap[mime] || '.png',
    buffer: Buffer.from(match[2], 'base64'),
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    // Health check
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, mode: 'local-server', timestamp: Date.now() });
    }

    // Portfolio manifest API
    if (pathname === '/api/portfolio' && req.method === 'GET') {
      try {
        const raw = await fsp.readFile(PORTFOLIO_JSON, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(raw);
      } catch {
        sendJson(res, 500, { error: 'Portfolio manifest not found. Run scripts/build-portfolio.py first.' });
      }
      return;
    }

    // Campaigns GET list
    if (pathname === '/api/campaigns' && req.method === 'GET') {
      const items = await loadCampaigns();
      return sendJson(res, 200, { items });
    }

    // Campaigns POST create (supports JSON with base64 image)
    if (pathname === '/api/campaigns' && req.method === 'POST') {
      const buf = await readBody(req);
      let body;
      try {
        body = JSON.parse(buf.toString('utf8'));
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON body' });
      }

      const parsedImg = parseDataUrl(body.imageDataUrl);
      if (!parsedImg) {
        return sendJson(res, 400, { error: '请上传有效的图片文件（PNG / JPG / WebP / GIF）' });
      }

      const id = `camp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const filename = `${id}${parsedImg.ext}`;
      const outPath = path.join(UPLOADS_DIR, filename);
      await fsp.writeFile(outPath, parsedImg.buffer);

      const item = {
        id,
        title: String(body.title || '投放数据战报').trim().slice(0, 80),
        category: String(body.category || '信息流投放').trim().slice(0, 32),
        platform: String(body.platform || '巨量引擎').trim().slice(0, 32),
        spend: String(body.spend || '').trim().slice(0, 32),
        roi: String(body.roi || '').trim().slice(0, 32),
        ctr: String(body.ctr || '').trim().slice(0, 32),
        impressions: String(body.impressions || '').trim().slice(0, 32),
        period: String(body.period || '').trim().slice(0, 32),
        notes: String(body.notes || '').trim().slice(0, 400),
        imageUrl: `/uploads/campaigns/${filename}`,
        filename,
        createdAt: new Date().toISOString(),
      };

      const items = await loadCampaigns();
      items.unshift(item);
      await saveCampaigns(items);
      return sendJson(res, 201, { item });
    }

    // Campaigns PATCH / DELETE by id
    const campMatch = /^\/api\/campaigns\/([a-zA-Z0-9_-]+)$/.exec(pathname);
    if (campMatch) {
      const targetId = campMatch[1];
      const items = await loadCampaigns();
      const idx = items.findIndex((i) => i.id === targetId);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'Case not found' });
      }

      if (req.method === 'PATCH') {
        const buf = await readBody(req);
        let body;
        try {
          body = JSON.parse(buf.toString('utf8'));
        } catch {
          return sendJson(res, 400, { error: 'Invalid JSON body' });
        }

        const existing = items[idx];
        if (body.imageDataUrl) {
          const parsedImg = parseDataUrl(body.imageDataUrl);
          if (parsedImg) {
            // Remove old file
            if (existing.filename) {
              fsp.unlink(path.join(UPLOADS_DIR, existing.filename)).catch(() => {});
            }
            const newFilename = `${targetId}-${crypto.randomBytes(2).toString('hex')}${parsedImg.ext}`;
            await fsp.writeFile(path.join(UPLOADS_DIR, newFilename), parsedImg.buffer);
            existing.filename = newFilename;
            existing.imageUrl = `/uploads/campaigns/${newFilename}`;
          }
        }

        for (const field of ['title', 'category', 'platform', 'spend', 'roi', 'ctr', 'impressions', 'period', 'notes']) {
          if (body[field] !== undefined) {
            existing[field] = String(body[field]).trim().slice(0, field === 'notes' ? 400 : 80);
          }
        }
        existing.updatedAt = new Date().toISOString();
        items[idx] = existing;
        await saveCampaigns(items);
        return sendJson(res, 200, { item: existing });
      }

      if (req.method === 'DELETE') {
        const [removed] = items.splice(idx, 1);
        if (removed?.filename) {
          fsp.unlink(path.join(UPLOADS_DIR, removed.filename)).catch(() => {});
        }
        await saveCampaigns(items);
        return sendJson(res, 200, { ok: true, id: targetId });
      }
    }

    // HR PDF Resume download endpoint
    if (pathname === '/download/resume.pdf' && req.method === 'GET') {
      const pdfPath = path.join(PUBLIC_DIR, 'assets', '黄祝城-视频剪辑-个人简历.pdf');
      fs.stat(pdfPath, (err, stat) => {
        if (err || !stat.isFile()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Resume PDF not found');
          return;
        }
        const dlName = encodeURIComponent('黄祝城-视频剪辑-个人简历.pdf');
        const inline = urlObj.searchParams.get('preview') === '1';
        res.writeHead(200, {
          'Content-Type': 'application/pdf',
          'Content-Length': stat.size,
          'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="HuangZhucheng-Resume.pdf"; filename*=UTF-8''${dlName}`,
          'Cache-Control': 'no-cache',
        });
        fs.createReadStream(pdfPath).pipe(res);
      });
      return;
    }

    // Stream portfolio videos from e:\BaiduNetdiskDownload\作品集
    if (pathname.startsWith('/media/portfolio/')) {
      const rel = pathname.slice('/media/portfolio/'.length);
      const target = safeResolve(PORTFOLIO_ROOT, rel);
      if (!target) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      return serveFileWithRange(req, res, target, 'public, max-age=86400');
    }

    // Serve uploaded campaign images
    if (pathname.startsWith('/uploads/campaigns/')) {
      const rel = pathname.slice('/uploads/campaigns/'.length);
      const target = safeResolve(UPLOADS_DIR, rel);
      if (!target) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      return serveFileWithRange(req, res, target, 'public, max-age=3600');
    }

    // Static assets from public/ (no-cache for HTML/CSS/JS so updates apply immediately)
    const staticRel = pathname === '/' ? 'index.html' : pathname.slice(1);
    const target = safeResolve(PUBLIC_DIR, staticRel);
    if (!target) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    const ext = path.extname(target).toLowerCase();
    const isCodeAsset = ext === '.html' || ext === '.css' || ext === '.js' || ext === '.mjs';
    return serveFileWithRange(req, res, target, isCodeAsset ? 'no-cache' : 'public, max-age=86400');
  } catch (err) {
    if (err.message === 'PAYLOAD_TOO_LARGE') {
      return sendJson(res, 413, { error: '图片体积过大，请控制在 30MB 以内' });
    }
    console.error('[Server Error]', err);
    sendJson(res, 500, { error: 'Internal Server Error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  ✦ ANTIGRAVITY RESUME STUDIO READY`);
  console.log(`  ✦ Local URL: http://${HOST}:${PORT}`);
  console.log(`  ✦ Portfolio: ${PORTFOLIO_ROOT}`);
  console.log(`  ✦ Uploads:   ${UPLOADS_DIR}\n`);
});
