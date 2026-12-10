const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'));
}

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8765);
const HOST = process.env.HOST || '127.0.0.1';
const cache = new Map();
const pending = new Map();
let browserPromise;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.md': 'text/markdown; charset=utf-8',
};

function getBrowser() {
  if (!browserPromise) {
    const launchOptions = {
      headless: true,
      args: ['--disable-blink-features=AutomationControlled'],
    };
    const chromePath = process.env.CHROME_PATH || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '');
    if (chromePath) launchOptions.executablePath = chromePath;
    browserPromise = chromium.launch(launchOptions);
  }
  return browserPromise;
}

async function resolveVideo(awemeId) {
  const cached = cache.get(awemeId);
  if (cached && Date.now() - cached.time < 20 * 60 * 1000) return cached.url;
  if (pending.has(awemeId)) return pending.get(awemeId);

  const task = (async () => {
    const browser = await getBrowser();
    const page = await browser.newPage({ viewport: { width: 480, height: 800 }, locale: 'zh-CN' });
    try {
      await page.goto(`https://open.douyin.com/player/video?vid=${awemeId}&autoplay=0`, {
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });
      await page.locator('video').waitFor({ timeout: 20000 });
      await page.waitForFunction(() => {
        const video = document.querySelector('video');
        return Boolean(video && (video.currentSrc || video.src));
      }, null, { timeout: 12000 });
      const url = await page.locator('video').evaluate(video => video.currentSrc || video.src);
      if (!/^https:\/\//.test(url)) throw new Error('未取得视频媒体地址');
      cache.set(awemeId, { url, time: Date.now() });
      return url;
    } finally {
      await page.close();
    }
  })();

  pending.set(awemeId, task);
  try {
    return await task;
  } finally {
    pending.delete(awemeId);
  }
}

function serveFile(requestPath, res) {
  const relative = requestPath === '/' ? 'index.html' : decodeURIComponent(requestPath.slice(1));
  const target = path.resolve(ROOT, relative);
  if (!target.startsWith(`${ROOT}${path.sep}`) && target !== path.join(ROOT, 'index.html')) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  fs.stat(target, (error, stat) => {
    if (error || !stat.isFile()) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': mime[path.extname(target).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': path.extname(target) === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    fs.createReadStream(target).pipe(res);
  });
}

function proxyMedia(req, res, mediaUrl) {
  const headers = {
    Referer: 'https://open.douyin.com/',
    'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0',
  };
  if (req.headers.range) headers.Range = req.headers.range;
  const upstream = https.request(mediaUrl, { method: req.method, headers }, response => {
    const passthrough = {};
    for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control', 'etag', 'last-modified']) {
      if (response.headers[name]) passthrough[name] = response.headers[name];
    }
    passthrough['Accept-Ranges'] = passthrough['accept-ranges'] || 'bytes';
    res.writeHead(response.statusCode || 502, passthrough);
    response.pipe(res);
  });
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '视频流暂时不可用。' }));
  });
  res.on('close', () => upstream.destroy());
  upstream.end();
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const match = url.pathname.match(/^\/api\/video\/(\d+)$/);
  if (match) {
    try {
      const mediaUrl = await resolveVideo(match[1]);
      proxyMedia(req, res, mediaUrl);
    } catch (error) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '视频暂时无法加载，请稍后重试。' }));
    }
    return;
  }
  serveFile(url.pathname, res);
});

server.listen(PORT, HOST, () => {
  const address = `http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`;
  console.log(`素材库已启动：${address}`);
  if (process.env.NO_OPEN !== '1') execFile('open', [address]);
});

async function shutdown() {
  server.close();
  if (browserPromise) await (await browserPromise).close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
