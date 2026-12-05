'use strict';
/**
 * 本地模拟 OpenAI Images API，用于离线验证客户端行为。
 *  - GET  /v1/models
 *  - POST /v1/images/generations   (JSON / SSE)
 *  - POST /v1/images/edits         (multipart)
 */

const http = require('node:http');
const zlib = require('node:zlib');
const path = require('node:path');

/* ------------------------------ PNG 生成 ------------------------------ */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

function makeArtPng(width, height, seed = 1) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  let offset = 0;
  const rand = (() => {
    let s = seed * 9301 + 49297;
    return () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
  })();

  // 程序化“插画”：天空渐变 + 太阳 + 山峦 + 星空
  for (let y = 0; y < height; y += 1) {
    raw[offset++] = 0; // filter type
    const t = y / height;
    for (let x = 0; x < width; x += 1) {
      const u = x / width;
      let r = Math.round(28 + 210 * Math.pow(t, 1.6) + 40 * Math.sin(u * 3.1 + 0.6));
      let g = Math.round(20 + 90 * Math.pow(t, 2.2) + 55 * Math.pow(u, 2));
      let b = Math.round(60 + 150 * Math.pow(1 - t, 2.0) + 30 * Math.cos(u * 2.2));

      // 太阳
      const sunX = width * 0.68;
      const sunY = height * 0.34;
      const sunR = Math.min(width, height) * 0.13;
      const dist = Math.hypot(x - sunX, y - sunY);
      const glow = Math.max(0, 1 - dist / (sunR * 4.2));
      r = Math.min(255, r + glow * glow * 220);
      g = Math.min(255, g + glow * glow * 160);
      b = Math.min(255, b + glow * glow * 60);
      if (dist < sunR) {
        const edge = Math.min(1, (sunR - dist) / 6);
        r = Math.round(r * (1 - edge) + 255 * edge);
        g = Math.round(g * (1 - edge) + 244 * edge);
        b = Math.round(b * (1 - edge) + 200 * edge);
      }

      // 山峦剪影
      const ridge =
        height * (0.66 + 0.08 * Math.sin(u * 6.0 + seed) + 0.05 * Math.sin(u * 15.0 + 2.1) + 0.02 * Math.sin(u * 31.0));
      if (y > ridge) {
        const depth = Math.min(1, (y - ridge) / (height * 0.34));
        r = Math.round(26 * (1 - depth) + 8 * depth);
        g = Math.round(22 * (1 - depth) + 10 * depth);
        b = Math.round(48 * (1 - depth) + 26 * depth);
      }

      // 星星
      if (t < 0.5 && rand() > 0.9993) {
        r = 255;
        g = 255;
        b = 255;
      }

      // 暗角
      const vx = (u - 0.5) * 2;
      const vy = (t - 0.5) * 2;
      const vignette = 1 - Math.min(1, Math.hypot(vx, vy) * 0.42);
      r = Math.round(r * vignette);
      g = Math.round(g * vignette);
      b = Math.round(b * vignette);

      raw[offset++] = Math.max(0, Math.min(255, r));
      raw[offset++] = Math.max(0, Math.min(255, g));
      raw[offset++] = Math.max(0, Math.min(255, b));
      raw[offset++] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ------------------------------ 请求处理 ------------------------------ */

function parseSize(size) {
  const match = /^(\d{2,5})x(\d{2,5})$/.exec(String(size || ''));
  if (!match) return [1024, 1024];
  return [Number(match[1]), Number(match[2])];
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function apiError(res, status, message, extra = {}) {
  json(res, status, { error: { message, type: 'invalid_request_error', ...extra } });
}

let requestLog = [];

function handleModels(req, res, token) {
  if (token !== 'Bearer mock-local-key') return apiError(res, 401, 'Incorrect API key provided');
  json(res, 200, {
    data: [
      { id: 'gpt-image-2.6-flare' },
      { id: 'gpt-image-2.6-sunburst' },
      { id: 'gpt-image-2.5-flare' },
      { id: 'gpt-image-2' },
      { id: 'gpt-image-1.5' },
      { id: 'gpt-4o' },
      { id: 'text-embedding-3-small' },
    ],
  });
}

function readFixtureGif() {
  try {
    return require('node:fs').readFileSync(path.join(__dirname, 'fixtures', 'demo.gif'));
  } catch {
    return null;
  }
}

function buildImagePayload({ n, size, format, seed }) {
  const [width, height] = parseSize(size);
  const images = [];

  // GIF 输出：返回真实的 9 帧动图，用于验证动图链路
  if (String(format).toLowerCase() === 'gif') {
    const gif = readFixtureGif();
    if (gif) {
      for (let i = 0; i < n; i += 1) {
        images.push({ b64_json: gif.toString('base64'), revised_prompt: '' });
      }
      return { created: Math.floor(Date.now() / 1000), data: images, output_format: 'gif' };
    }
  }

  for (let i = 0; i < n; i += 1) {
    const png = makeArtPng(width, height, seed + i);
    images.push({ b64_json: png.toString('base64'), revised_prompt: '' });
  }
  return { created: Math.floor(Date.now() / 1000), data: images, output_format: format || 'png' };
}

async function handleGenerate(req, res, token) {
  if (token !== 'Bearer mock-local-key') return apiError(res, 401, 'Incorrect API key provided');
  const raw = await readBody(req);
  let body;
  try {
    body = JSON.parse(raw.toString('utf8'));
  } catch {
    return apiError(res, 400, 'Invalid JSON body');
  }
  requestLog.push({ type: 'generate', body });

  if (!body.prompt) return apiError(res, 400, 'Missing required parameter: prompt');
  if (body.model === 'not-a-model') return apiError(res, 404, 'The model `not-a-model` does not exist');

  // 模拟：旧模型不支持 complexity
  if (body.complexity && !/2\.6/.test(String(body.model))) {
    return apiError(res, 400, `Unsupported parameter: 'complexity' is not supported with this model.`, {
      param: 'complexity',
      code: 'unsupported_parameter',
    });
  }

  const n = Math.max(1, Math.min(10, Number(body.n) || 1));
  const payload = buildImagePayload({
    n,
    size: body.size,
    format: body.output_format,
    seed: Math.floor(Math.random() * 1000) + 1,
  });

  if (body.stream) {
    const delay = Number(process.env.MOCK_DELAY_MS || 350);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    const first = payload.data[0];
    const [pw, ph] = parseSize(body.size);
    const partial = makeArtPng(Math.max(64, Math.round(pw / 4)), Math.max(64, Math.round(ph / 4)), 7);
    const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    send('image_generation.partial_image', {
      type: 'image_generation.partial_image',
      partial_image_index: 0,
      b64_json: partial.toString('base64'),
    });
    setTimeout(() => {
      send('image_generation.partial_image', {
        type: 'image_generation.partial_image',
        partial_image_index: 1,
        b64_json: first.b64_json,
      });
      send('image_generation.completed', {
        type: 'image_generation.completed',
        b64_json: first.b64_json,
        output_format: body.output_format || 'png',
        size: body.size || '1024x1024',
        usage: { input_tokens: 24, output_tokens: 1056, total_tokens: 1080 },
      });
      res.end();
    }, delay);
    return;
  }

  json(res, 200, { ...payload, usage: { input_tokens: 24, output_tokens: 1056, total_tokens: 1080 } });
}

async function handleEdit(req, res, token) {
  if (token !== 'Bearer mock-local-key') return apiError(res, 401, 'Incorrect API key provided');
  const raw = await readBody(req);
  const text = raw.toString('utf8');
  const hasImage = /name="image(\[\])?"/.test(text);
  requestLog.push({ type: 'edit', hasImage, length: raw.length });
  if (!hasImage) return apiError(res, 400, "Missing required parameter: 'image'");

  const sizeMatch = /name="size"\r\n\r\n([^\r]+)/.exec(text);
  const nMatch = /name="n"\r\n\r\n([^\r]+)/.exec(text);
  const payload = buildImagePayload({
    n: Math.max(1, Math.min(10, Number(nMatch ? nMatch[1] : 1) || 1)),
    size: sizeMatch ? sizeMatch[1] : '1024x1024',
    seed: 42,
  });
  json(res, 200, payload);
}

function createServer() {
  return http.createServer(async (req, res) => {
    const token = req.headers.authorization || '';
    try {
      if (req.method === 'GET' && req.url === '/v1/models') return handleModels(req, res, token);
      if (req.method === 'POST' && req.url === '/v1/images/generations') return await handleGenerate(req, res, token);
      if (req.method === 'POST' && req.url === '/v1/images/edits') return await handleEdit(req, res, token);
      apiError(res, 404, `Unknown endpoint: ${req.method} ${req.url}`);
    } catch (err) {
      apiError(res, 500, err.message);
    }
  });
}

module.exports = { createServer, makeArtPng, getLog: () => requestLog, clearLog: () => (requestLog = []) };

if (require.main === module) {
  const port = Number(process.env.MOCK_PORT) || 8787;
  createServer().listen(port, '127.0.0.1', () => {
    console.log(`mock OpenAI Images API listening on http://127.0.0.1:${port}/v1`);
  });
}