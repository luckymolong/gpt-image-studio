'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, ClipboardItem, nativeImage, protocol, net, Menu, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const fss = require('node:fs');
const os = require('node:os');
const { ImageAPI, ApiError } = require('./api');

const APP_NAME = 'GPT Image Studio';

// 部分 Windows 环境（远程桌面、虚拟机、受限显卡驱动）下 Chromium GPU 进程无法启动，
// 会导致窗口直接退出。默认使用软件渲染，需要硬件加速时设置 GPTIMAGE_GPU=1。
if (process.env.GPTIMAGE_GPU !== '1') {
  app.disableHardwareAcceleration();
}

// 个别受限账户 / 远程桌面会话无法启动 Chromium 渲染沙箱，会导致窗口一闪而过。
// 本应用只加载本地打包资源，不加载远程页面；如需要完整沙箱可设置 GPTIMAGE_SANDBOX=1。
if (process.env.GPTIMAGE_SANDBOX !== '1') {
  app.commandLine.appendSwitch('no-sandbox');
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'appfile',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true },
  },
]);

const userDataDir = () => app.getPath('userData');
const configPath = () => path.join(userDataDir(), 'config.json');
const historyPath = () => path.join(userDataDir(), 'history.json');

const DEFAULT_CONFIG = {
  apiKey: process.env.OPENAI_API_KEY || '',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-image-2.6-flare',
  size: '1024x1024',
  quality: 'auto',
  background: 'auto',
  outputFormat: 'png',
  compression: 100,
  count: 1,
  frameCount: 9,
  frameDuration: 200,
  complexity: 'auto',
  inputFidelity: 'auto',
  safetyIdentifier: '',
  proxy: '',
  timeout: 300000,
  stream: true,
  theme: 'dark',
  outputDir: path.join(os.homedir(), 'Pictures', 'GPT Image Studio'),
  models: [],
};

let mainWindow = null;
const activeRequests = new Map();

/* ------------------------------------------------------------------ *
 * 配置 / 历史 存储
 * ------------------------------------------------------------------ */

function readJsonSync(file, fallback) {
  try {
    // 兼容带 BOM 的 UTF-8 文件（Windows 记事本 / PowerShell 常见）
    const text = fss.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(tmp, file);
}

async function getConfig() {
  const stored = readJsonSync(configPath(), {});
  const config = { ...DEFAULT_CONFIG, ...stored };
  if (!config.outputDir) config.outputDir = DEFAULT_CONFIG.outputDir;
  return config;
}

async function setConfig(patch) {
  const current = await getConfig();
  const next = { ...current, ...patch };
  await writeJson(configPath(), next);
  if (patch.proxy !== undefined) applyProxy(next.proxy);
  return next;
}

function applyProxy(proxy) {
  const proxyRules = String(proxy || '').trim();
  try {
    session.defaultSession.setProxy(proxyRules ? { proxyRules } : { mode: 'system' });
  } catch (err) {
    console.warn('设置代理失败：', err.message);
  }
}

async function getHistory() {
  const data = readJsonSync(historyPath(), { sessions: [] });
  return Array.isArray(data.sessions) ? data : { sessions: [] };
}

/* ------------------------------------------------------------------ *
 * 图像落盘
 * ------------------------------------------------------------------ */

function sniffExt(buffer) {
  if (!buffer || buffer.length < 12) return 'png';
  const b = buffer;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.slice(0, 4).toString('ascii') === 'RIFF' && b.slice(8, 12).toString('ascii') === 'WEBP') return 'webp';
  if (b.slice(0, 4).toString('ascii') === 'GIF8') return 'gif';
  const head = b.slice(0, 512).toString('utf8').trim().toLowerCase();
  if (head.startsWith('<svg') || head.startsWith('<?xml')) return 'svg';
  return 'png';
}

function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function saveImageBuffer(item, config, index, model) {
  let buffer;
  let ext;
  if (item.b64_json) {
    buffer = Buffer.from(item.b64_json, 'base64');
    ext = sniffExt(buffer);
  } else if (item.url) {
    const res = await net.fetch(item.url);
    if (!res.ok) throw new ApiError('下载生成结果失败', { status: res.status });
    buffer = Buffer.from(await res.arrayBuffer());
    ext = sniffExt(buffer);
  } else {
    throw new ApiError('返回的图像数据为空');
  }

  const dir = config.outputDir || DEFAULT_CONFIG.outputDir;
  await fs.mkdir(dir, { recursive: true });
  const safeModel = String(model || 'gpt-image').replace(/[^a-zA-Z0-9._-]+/g, '-');
  let base = `GPTImage_${timestamp()}_${safeModel}`;
  if (index) base += `_${index}`;
  let filePath = path.join(dir, `${base}.${ext}`);
  let n = 1;
  while (fss.existsSync(filePath)) {
    filePath = path.join(dir, `${base}-${n++}.${ext}`);
  }
  await fs.writeFile(filePath, buffer);

  let width = 0;
  let height = 0;
  try {
    const img = nativeImage.createFromPath(filePath);
    if (!img.isEmpty()) {
      const size = img.getSize();
      width = size.width;
      height = size.height;
    }
  } catch {
    /* 忽略尺寸解析失败 */
  }

  return {
    path: filePath,
    name: path.basename(filePath),
    format: ext.toUpperCase(),
    bytes: buffer.length,
    width,
    height,
  };
}

/* ------------------------------------------------------------------ *
 * 窗口
 * ------------------------------------------------------------------ */

function titleBarColors(theme) {
  return theme === 'light'
    ? { color: '#f7f7f8', symbolColor: '#1a1a1a' }
    : { color: '#1f1f1f', symbolColor: '#d8d8d8' };
}

async function createWindow() {
  const config = await getConfig();
  const colors = titleBarColors(config.theme);

  mainWindow = new BrowserWindow({
    width: 1420,
    height: 920,
    minWidth: 1060,
    minHeight: 680,
    backgroundColor: config.theme === 'light' ? '#ffffff' : '#212121',
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...colors, height: 48 },
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    if (level >= 2) console.error(`[renderer] ${message} (${sourceId}:${line})`);
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://') && !url.startsWith('appfile://')) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });

  const config2 = await getConfig();
  applyProxy(config2.proxy);
}

/* ------------------------------------------------------------------ *
 * 自定义图片协议：appfile:///C:/path/to.png
 * ------------------------------------------------------------------ */

const IMAGE_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
};

function registerImageProtocol() {
  protocol.handle('appfile', async (request) => {
    try {
      const url = new URL(request.url);
      // URL 形如 appfile://img/E%3A/<路径>，host 固定为 img，盘符在 pathname 中
      let filePath = decodeURIComponent(url.pathname);
      if (/^\/[A-Za-z]:/.test(filePath)) filePath = filePath.slice(1);
      if (!filePath) return new Response('not found', { status: 404 });

      // 注意：Chromium 的 net.fetch 不支持 file: 协议，必须直接读取文件再构造 Response
      const buffer = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const mime = IMAGE_MIME[ext] || 'application/octet-stream';
      return new Response(buffer, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Content-Length': String(buffer.length),
          'Cache-Control': 'no-cache',
        },
      });
    } catch (err) {
      return new Response(String(err && err.message), { status: 500 });
    }
  });
}

/* ------------------------------------------------------------------ *
 * IPC
 * ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.handle('app:info', async () => {
    const config = await getConfig();
    return {
      version: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      userData: userDataDir(),
      outputDir: config.outputDir,
      platform: process.platform,
      hasApiKey: Boolean(config.apiKey),
    };
  });

  ipcMain.handle('config:get', async () => getConfig());
  ipcMain.handle('config:set', async (_event, patch) => setConfig(patch || {}));

  ipcMain.handle('theme:set', async (_event, theme) => {
    if (!mainWindow) return;
    const colors = titleBarColors(theme);
    try {
      mainWindow.setTitleBarOverlay({ ...colors, height: 48 });
      mainWindow.setBackgroundColor(theme === 'light' ? '#ffffff' : '#212121');
    } catch {
      /* 旧版本不支持时忽略 */
    }
  });

  ipcMain.handle('config:test', async (_event, override = {}) => {
    const config = { ...(await getConfig()), ...override };
    const api = new ImageAPI({ fetchImpl: net.fetch, getConfig: () => config });
    try {
      const result = await api.listModels();
      return { ok: true, count: result.imageIds.length, models: result.imageIds };
    } catch (err) {
      return { ok: false, error: humanizeError(err) };
    }
  });

  ipcMain.handle('models:list', async () => {
    const config = await getConfig();
    const api = new ImageAPI({ fetchImpl: net.fetch, getConfig: () => config });
    try {
      const result = await api.listModels();
      return { ok: true, models: result.imageIds };
    } catch (err) {
      return { ok: false, error: humanizeError(err) };
    }
  });

  ipcMain.handle('image:create', async (event, payload) => {
    const config = await getConfig();
    const sender = event.sender;
    const api = new ImageAPI({ fetchImpl: net.fetch, getConfig: () => config });
    const startedAt = Date.now();
    const id = payload.id;
    const controller = new AbortController();
    activeRequests.set(id, controller);

    try {
      const result = await api.createImage({
        prompt: payload.prompt,
        refs: payload.refs || [],
        mask: payload.mask || null,
        signal: controller.signal,
        params: {
          ...config,
          ...payload.params,
          stream: config.stream !== false,
          partialImages: 2,
        },
        onPartial: (b64) => {
          if (b64 && !sender.isDestroyed()) sender.send('gen:partial', { id, b64 });
        },
        onStatus: (text) => {
          if (!sender.isDestroyed()) sender.send('gen:progress', { id, text });
        },
      });

      const images = [];
      for (let i = 0; i < result.images.length; i += 1) {
        images.push(await saveImageBuffer(result.images[i], config, i + 1, payload.params.model));
      }

      return {
        ok: true,
        images,
        usage: result.usage || null,
        dropped: result.dropped || [],
        ms: Date.now() - startedAt,
        model: payload.params.model,
        params: payload.params,
      };
    } catch (err) {
      console.error('[image:create] failed:', err && err.message, '| status:', err && err.status, '| body:', String(err && err.body || '').slice(0, 300));
      return { ok: false, error: humanizeError(err), ms: Date.now() - startedAt };
    } finally {
      activeRequests.delete(id);
    }
  });

  ipcMain.handle('image:cancel', async (_event, id) => {
    const controller = activeRequests.get(id);
    if (controller) {
      controller.abort();
      return { ok: true };
    }
    for (const ctrl of activeRequests.values()) ctrl.abort();
    return { ok: true };
  });

  ipcMain.handle('history:list', async () => getHistory());

  ipcMain.handle('history:upsert', async (_event, sessionData) => {
    const history = await getHistory();
    const index = history.sessions.findIndex((s) => s.id === sessionData.id);
    if (index >= 0) history.sessions[index] = sessionData;
    else history.sessions.unshift(sessionData);
    history.sessions = history.sessions.slice(0, 200);
    await writeJson(historyPath(), history);
    return { ok: true };
  });

  ipcMain.handle('history:delete', async (_event, id) => {
    const history = await getHistory();
    history.sessions = history.sessions.filter((s) => s.id !== id);
    await writeJson(historyPath(), history);
    return { ok: true, sessions: history.sessions };
  });

  ipcMain.handle('history:clear', async () => {
    await writeJson(historyPath(), { sessions: [] });
    return { ok: true };
  });

  ipcMain.handle('file:saveAs', async (_event, filePath) => {
    const config = await getConfig();
    const defaultPath = path.join(
      config.outputDir || app.getPath('pictures'),
      path.basename(filePath || 'image.png'),
    );
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '保存图片',
      defaultPath,
      filters: [
        { name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };
    await fs.copyFile(filePath, result.filePath);
    return { ok: true, path: result.filePath };
  });

  ipcMain.handle('file:copyImage', async (_event, filePath) => {
    try {
      const buffer = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const mime = IMAGE_MIME[ext] || 'image/png';
      // Electron 45 起 clipboard 使用 Promise + ClipboardItem（W3C 风格）
      await clipboard.write([new ClipboardItem({ [mime]: new Blob([buffer], { type: mime }) })]);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });

  ipcMain.handle('file:showInFolder', async (_event, filePath) => {
    shell.showItemInFolder(filePath);
    return { ok: true };
  });

  ipcMain.handle('file:open', async (_event, filePath) => {
    const err = await shell.openPath(filePath);
    return { ok: !err, error: err };
  });

  ipcMain.handle('file:delete', async (_event, filePath) => {
    try {
      await fs.rm(filePath, { force: true });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('dir:choose', async () => {
    const config = await getConfig();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择图片保存目录',
      defaultPath: config.outputDir,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
    return { ok: true, path: result.filePaths[0] };
  });

  ipcMain.handle('dialog:pickImages', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择参考图',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    });
    if (result.canceled) return { ok: false, canceled: true };
    return { ok: true, files: result.filePaths };
  });

  // 渲染端把粘贴板 / 画板导出的 dataURL 落盘，供 edits 接口使用
  ipcMain.handle('file:saveDataUrl', async (_event, payload = {}) => {
    try {
      const { dataUrl, name = 'pasted' } = payload;
      const match = typeof dataUrl === 'string' && /^data:image\/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) return { ok: false, error: '无法识别的图片数据' };
      let ext = match[1].toLowerCase();
      if (ext === 'jpg') ext = 'jpeg';
      if (ext === 'jpeg') ext = 'jpg';
      if (ext === 'svg+xml') ext = 'svg';
      const buffer = Buffer.from(match[2], 'base64');
      const cfg = await getConfig();
      // 放进输出目录下的 attachments 子目录，避免用系统临时目录导致重启后参考图丢失
      const dir = path.join(cfg.outputDir || path.join(os.homedir(), 'Pictures', 'GPT Image Studio'), 'attachments');
      await fs.mkdir(dir, { recursive: true });
      const safeName = String(name).replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 60) || 'pasted';
      const filePath = path.join(dir, `${safeName}_${Date.now()}.${ext}`);
      await fs.writeFile(filePath, buffer);
      return { ok: true, path: filePath, width: 0, height: 0 };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });

  // 读取剪贴板中的图片（主进程 electron.clipboard 最可靠），返回 dataURL
  ipcMain.handle('clipboard:readImage', async () => {
    try {
      const items = await clipboard.read();
      for (const item of items || []) {
        const type = (item.types || []).find((t) => /^image\//i.test(t));
        if (!type) continue;
        const blob = await item.getType(type);
        if (!blob) continue;
        const arrayBuffer = await blob.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        if (!buffer.length) continue;
        return {
          ok: true,
          dataUrl: `data:${type};base64,${buffer.toString('base64')}`,
          bytes: buffer.length,
        };
      }
      return { ok: false, empty: true };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });

  // 把本地图片读成 dataURL，供画板做底图（避免自定义协议导致 canvas 跨源污染）
  ipcMain.handle('file:readAsDataUrl', async (_event, filePath) => {
    try {
      if (!filePath || typeof filePath !== 'string') return { ok: false, error: '路径为空' };
      const buffer = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const mime = IMAGE_MIME[ext] || 'image/png';
      return { ok: true, dataUrl: `data:${mime};base64,${buffer.toString('base64')}`, bytes: buffer.length };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });

  ipcMain.handle('shell:openPath', async (_event, target) => {
    if (!target) return { ok: false };
    const err = await shell.openPath(target);
    return { ok: !err, error: err };
  });

  ipcMain.handle('shell:openExternal', async (_event, url) => {
    if (/^https?:\/\//i.test(url)) await shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle('clipboard:writeText', async (_event, text) => {
    clipboard.writeText(String(text || ''));
    return { ok: true };
  });
}

function humanizeError(err) {
  if (!err) return { message: '未知错误' };
  const status = err.status || 0;
  const raw = err.message || String(err);
  let hint = '';
  let friendly = raw;

  if (status === 401) {
    friendly = 'API Key 无效或已过期';
    hint = '请在「设置」中检查 API Key 是否正确；若是第三方中转服务，请确认它支持 OpenAI Images API。';
  } else if (status === 403) {
    friendly = '没有访问该模型的权限';
    hint = '可能需要在 OpenAI 平台完成组织验证，或该模型未对你的账号开放。';
  } else if (status === 404) {
    friendly = '接口或模型不存在';
    hint = '请检查 Base URL（一般以 /v1 结尾）和模型名称。';
  } else if (status === 429) {
    friendly = '请求过于频繁或额度不足';
    hint = '请稍等片刻再试，或在平台检查余额与速率限制。';
  } else if (status >= 500) {
    friendly = '服务端暂时不可用';
    hint = 'OpenAI 服务出现波动，请稍后重试。';
  } else if (status === 400) {
    if (/safety|policy|moderation|content/i.test(raw)) {
      friendly = '提示词未通过安全检查';
      hint = '请修改描述内容后重试，避免涉及敏感或受限制的内容。';
    } else if (/billing|quota|insufficient/i.test(raw)) {
      friendly = '账户额度不足';
      hint = '请在 OpenAI 平台充值后重试。';
    }
  } else if (/abort|timeout|超时/i.test(raw)) {
    friendly = '请求超时';
    hint = '图片生成可能需要较长时间，可在设置中调大超时时间，或检查网络 / 代理。';
  } else if (/fetch|network|ENOTFOUND|ECONN/i.test(raw)) {
    friendly = '网络连接失败';
    hint = '请检查网络连接或代理设置。';
  }

  return {
    message: friendly,
    detail: raw,
    hint,
    status,
    code: err.code || '',
    param: err.param || '',
  };
}

/* ------------------------------------------------------------------ *
 * 生命周期
 * ------------------------------------------------------------------ */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.gptimagestudio.app');
    registerImageProtocol();
    registerIpc();
    await createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}