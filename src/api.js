'use strict';
/**
 * OpenAI Images API 客户端（GPT Image 系列）
 * - 支持 /images/generations、/images/edits（multipart）、流式部分图像
 * - 自动兼容：服务端不认识的参数会被自动移除并重试
 * - 网络错误 / 429 / 5xx 自动重试
 */

const fs = require('node:fs/promises');
const path = require('node:path');

const DEFAULT_BASE = 'https://api.openai.com/v1';
const DEFAULT_TIMEOUT = 300000;

class ApiError extends Error {
  constructor(message, opts = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = opts.status || 0;
    this.code = opts.code || '';
    this.param = opts.param || '';
    this.type = opts.type || '';
    this.body = opts.body || '';
    this.retryable = opts.retryable === true;
  }
}

function normalizeBase(baseUrl) {
  let base = String(baseUrl || DEFAULT_BASE).trim();
  if (!base) base = DEFAULT_BASE;
  if (!/^https?:\/\//i.test(base)) base = 'https://' + base;
  base = base.replace(/\/+$/, '');
  // 允许用户填写完整的 .../v1/images/generations
  base = base.replace(/\/images\/(generations|edits)$/i, '');
  return base;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function buildMultipart(fields, files) {
  const boundary = `----GPTImageStudio${Math.random().toString(16).slice(2)}${Date.now().toString(16)}`;
  const chunks = [];
  const push = (text) => chunks.push(Buffer.from(text, 'utf8'));
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null || value === '') continue;
    push(`--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`);
  }
  for (const file of files) {
    push(
      `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.name}"\r\nContent-Type: ${file.type}\r\n\r\n`,
    );
    chunks.push(file.buffer);
    push('\r\n');
  }
  push(`--${boundary}--\r\n`);
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}

function parseErrorBody(status, text) {
  let message = String(text || '').trim();
  let code = '';
  let param = '';
  let type = '';
  try {
    const json = JSON.parse(text);
    const err = json.error || json;
    if (err && typeof err === 'object') {
      message = err.message || message;
      code = err.code || err.type || '';
      param = err.param || '';
      type = err.type || '';
    }
  } catch {
    /* 非 JSON 错误体，保留原文 */
  }
  if (!message) message = `HTTP ${status}`;
  return new ApiError(message, { status, code, param, type, body: text });
}

function isUnsupportedParam(err) {
  if (!err || ![400, 404, 422].includes(err.status)) return false;
  const text = `${err.message || ''} ${err.code || ''} ${err.body || ''}`.toLowerCase();
  return (
    text.includes('unsupported parameter') ||
    text.includes('unrecognized request argument') ||
    text.includes('unknown parameter') ||
    text.includes('unknown field') ||
    text.includes('unexpected field') ||
    text.includes('additional propert') ||
    text.includes('extra fields') ||
    text.includes('not supported') ||
    text.includes('无效的参数') ||
    text.includes('不支持的参数')
  );
}

function pickParamName(err, candidates) {
  const named = String(err.param || '').trim();
  if (named && candidates.includes(named)) return named;
  const text = `${err.message || ''} ${err.body || ''}`.toLowerCase();
  return candidates.find((key) => text.includes(key.toLowerCase())) || '';
}

async function readBody(res) {
  try {
    return await res.text();
  } catch {
    return '';
  }
}

function decodeDataUrl(b64) {
  if (!b64) return null;
  return String(b64).replace(/^data:image\/[a-z]+;base64,/i, '');
}

/** 读取 SSE 流；onPartial(base64, index) 用于实时预览 */
async function consumeStream(res, onPartial, onStatus) {
  if (!res.body) return { images: [], usage: null };
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const images = [];
  let usage = null;
  let buffer = '';

  const handleChunk = (raw) => {
    const lines = raw.split(/\r?\n/);
    const dataLines = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(':') || trimmed.startsWith('event:') || trimmed.startsWith('id:')) continue;
      if (trimmed.startsWith('data:')) dataLines.push(trimmed.slice(5).trim());
    }
    if (!dataLines.length) return;
    const payload = dataLines.join('');
    if (payload === '[DONE]') return;
    let ev;
    try {
      ev = JSON.parse(payload);
    } catch {
      return;
    }
    const type = ev.type || ev.event || '';
    const b64 = ev.b64_json || (ev.image && ev.image.b64_json);
    if (type.includes('partial') || (b64 && typeof ev.partial_image_index === 'number')) {
      if (b64 && onPartial) onPartial(decodeDataUrl(b64), ev.partial_image_index || 0);
      return;
    }
    if (type.includes('failed') || type.includes('error')) {
      const msg = (ev.error && ev.error.message) || ev.message || '图像生成失败';
      throw new ApiError(msg, { status: 400, body: payload });
    }
    if (b64) {
      images.push({
        b64_json: decodeDataUrl(b64),
        revised_prompt: ev.revised_prompt || '',
        usage: ev.usage || null,
      });
      usage = ev.usage || usage;
      if (onStatus) onStatus('还在绘制…');
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while ((index = buffer.indexOf('\n\n')) >= 0) {
      const chunk = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      handleChunk(chunk);
    }
  }
  if (buffer.trim()) handleChunk(buffer);
  return { images, usage };
}

class ImageAPI {
  constructor({ fetchImpl, getConfig }) {
    this.fetchImpl = fetchImpl;
    this.getConfig = getConfig;
  }

  _cfg() {
    const cfg = (this.getConfig && this.getConfig()) || {};
    return {
      apiKey: (cfg.apiKey || '').trim(),
      baseUrl: normalizeBase(cfg.baseUrl),
      timeout: Number(cfg.timeout) > 0 ? Number(cfg.timeout) : DEFAULT_TIMEOUT,
      proxy: cfg.proxy || '',
    };
  }

  _headers(extra = {}) {
    const cfg = this._cfg();
    if (!cfg.apiKey) throw new ApiError('请先在设置中填写 API Key', { status: 401 });
    return {
      Authorization: `Bearer ${cfg.apiKey}`,
      ...extra,
    };
  }

  async _doFetch(url, init, { retries = 2, signal } = {}) {
    const cfg = this._cfg();
    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      const controller = new AbortController();
      const onAbort = () => controller.abort();
      if (signal) signal.addEventListener('abort', onAbort);
      const timer = setTimeout(() => controller.abort(), cfg.timeout);
      try {
        const res = await this.fetchImpl(url, { ...init, signal: controller.signal });
        if (res.ok) return res;
        const text = await readBody(res);
        const err = parseErrorBody(res.status, text);
        err.retryable = res.status === 429 || res.status >= 500;
        if (!err.retryable || attempt === retries) throw err;
        lastErr = err;
        const retryAfter = Number(res.headers.get('retry-after')) * 1000;
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 20000) : 1200 * 2 ** attempt);
      } catch (e) {
        if (e instanceof ApiError) throw e;
        if (e.name === 'AbortError') {
          throw new ApiError(signal && signal.aborted ? '已取消' : '请求超时，请检查网络或代理设置', { status: 0 });
        }
        lastErr = new ApiError(`网络请求失败：${e.message}`, { status: 0, retryable: true });
        if (attempt === retries) throw lastErr;
        await sleep(1200 * 2 ** attempt);
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
      }
    }
    throw lastErr || new ApiError('请求失败', { status: 0 });
  }

  async listModels() {
    const cfg = this._cfg();
    const url = `${cfg.baseUrl}/models`;
    const res = await this._doFetch(url, { method: 'GET', headers: this._headers() }, { retries: 1 });
    const text = await readBody(res);
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new ApiError('模型列表返回格式异常', { body: text });
    }
    const rows = Array.isArray(json.data) ? json.data : [];
    const ids = rows.map((r) => (typeof r === 'string' ? r : r && r.id)).filter(Boolean);
    const imageIds = ids.filter((id) => /gpt-image|dall-e|image/i.test(id));
    return { ids, imageIds: imageIds.length ? imageIds : ids };
  }

  /**
   * 生成 / 编辑
   * @param {object} p
   * @param {string} p.prompt
   * @param {string[]} [p.refs] 参考图本地路径（有值则走 edits）
   * @param {string} [p.mask] 蒙版本地路径
   */
  async createImage({ prompt, refs = [], mask = null, params = {}, onPartial, signal }) {
    const cfg = this._cfg();
    const isEdit = refs.length > 0;
    const body = this._buildParams(params);
    body.model = params.model;
    body.prompt = prompt;

    const candidates = Object.keys(body).filter((k) => !['model', 'prompt'].includes(k));

    let imageField = 'image[]';

    const attempt = async (currentBody, field) => {
      if (isEdit) {
        const fields = { ...currentBody };
        delete fields.stream;
        delete fields.partial_images;
        if (params.stream) {
          fields.stream = 'true';
          fields.partial_images = String(params.partialImages || 2);
        }
        const files = [];
        for (const ref of refs) {
          files.push({
            field,
            name: path.basename(ref),
            type: guessMime(ref),
            buffer: await fs.readFile(ref),
          });
        }
        if (mask) {
          files.push({
            field: 'mask',
            name: path.basename(mask),
            type: guessMime(mask),
            buffer: await fs.readFile(mask),
          });
        }
        const { body: multipart, contentType } = buildMultipart(fields, files);
        // 注意：Chromium 的 fetch 不允许调用方手动设置 Content-Length，交给它自行计算
        return this._doFetch(
          `${cfg.baseUrl}/images/edits`,
          {
            method: 'POST',
            headers: this._headers({ 'Content-Type': contentType }),
            body: multipart,
          },
          { signal },
        );
      }
      return this._doFetch(
        `${cfg.baseUrl}/images/generations`,
        {
          method: 'POST',
          headers: this._headers({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(currentBody),
        },
        { signal },
      );
    };

    let dropped = [];
    let current = { ...body };
    for (let round = 0; round < 4; round += 1) {
      let res;
      try {
        res = await attempt(current, imageField);
      } catch (err) {
        const message = `${err.message || ''} ${err.body || ''}`.toLowerCase();
        if (isEdit && imageField === 'image[]' && message.includes('image[]')) {
          imageField = 'image';
          dropped.push('image[] → image');
          continue;
        }
        if (isUnsupportedParam(err)) {
          const name = pickParamName(err, candidates.filter((k) => k in current));
          if (name) {
            delete current[name];
            dropped.push(name);
            continue;
          }
        }
        throw err;
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/event-stream')) {
        const { images, usage } = await consumeStream(res, onPartial, params.onStatus);
        if (!images.length) throw new ApiError('服务器未返回图像（流式响应为空）', { body: '' });
        return { images, usage, dropped, isEdit };
      }

      const text = await readBody(res);
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        throw new ApiError('服务器返回内容无法解析，请检查 API 地址是否为 OpenAI 兼容接口', { body: text });
      }
      const data = Array.isArray(json.data) ? json.data : [];
      const images = data
        .map((item) => ({
          b64_json: decodeDataUrl(item.b64_json || (item.image && item.image.b64_json) || ''),
          url: item.url || '',
          revised_prompt: item.revised_prompt || '',
        }))
        .filter((item) => item.b64_json || item.url);
      if (!images.length) {
        const msg = (json.error && json.error.message) || '未返回图像，请稍后重试';
        throw new ApiError(msg, { status: 400, body: text });
      }
      return { images, usage: json.usage || null, dropped, isEdit };
    }
    throw new ApiError('接口不接受任何参数组合，请求失败', { status: 400 });
  }

  _buildParams(params) {
    const out = {};
    const put = (key, value) => {
      if (value === undefined || value === null || value === '') return;
      out[key] = value;
    };
    put('n', Number(params.n) > 0 ? Number(params.n) : 1);
    put('size', params.size || 'auto');
    put('quality', params.quality && params.quality !== 'default' ? params.quality : undefined);
    put('background', params.background && params.background !== 'auto' ? params.background : undefined);
    const format = (params.outputFormat || 'png').toLowerCase();
    put('output_format', format === 'png' ? undefined : format);
    if (['jpeg', 'webp'].includes(format) && params.compression) put('output_compression', Number(params.compression));
    if (format === 'gif') {
      // 2.6 系列：GIF 输出，帧数 2-16，帧时长单位为毫秒（默认 9 帧 / 200ms）
      const frames = Math.max(2, Math.min(16, Number(params.frameCount) || 9));
      const frameMs = Math.max(20, Math.min(655350, Number(params.frameDuration) || 200));
      put('frame_count', frames);
      put('frame_duration_ms', frameMs);
    }
    if (params.complexity && params.complexity !== 'auto') put('complexity', params.complexity);
    if (params.inputFidelity && params.inputFidelity !== 'auto') put('input_fidelity', params.inputFidelity);
    if (params.safetyIdentifier) put('safety_identifier', String(params.safetyIdentifier).slice(0, 128));
    if (params.stream) {
      put('stream', true);
      put('partial_images', Number(params.partialImages) || 2);
    }
    return out;
  }
}

function guessMime(name) {
  const ext = path.extname(name || '').toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'image/png';
}

module.exports = { ImageAPI, ApiError, normalizeBase, guessMime };