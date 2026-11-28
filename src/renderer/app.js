'use strict';

/* ============================================================
   GPT Image Studio — 渲染进程
   ============================================================ */

const api = window.studio;

/* ----------------------------- 图标 ----------------------------- */

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  settings:
    '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3"/><circle cx="4" cy="12" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="20" cy="14" r="2"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  download: '<path d="M12 3v12m0 0l4-4m-4 4l-4-4M4 21h16"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7M21 3v6h-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  sparkles:
    '<path d="M12 3.5l1.7 4.3 4.3 1.7-4.3 1.7L12 15.5l-1.7-4.3L6 9.5l4.3-1.7z"/><path d="M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>',
  aspect: '<rect x="3" y="5" width="14" height="14" rx="2"/><path d="M21 7v12a2 2 0 0 1-2 2H7"/>',
  arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 6.2A9.9 9.9 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 4M6.2 6.2A16.7 16.7 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4-1"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l2 2M14 9l2 2"/>',
  wand: '<path d="M15 4V2M15 10V8M12 7H10M20 7h-2M4 20l10-10"/><path d="M18 18l3 3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
};

function icon(name, size = 16) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
}

function brandMarkSvg(size = 22) {
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" fill="none">
    <defs>
      <linearGradient id="bm" x1="0" y1="0" x2="32" y2="32">
        <stop offset="0" stop-color="#19c37d"/><stop offset="1" stop-color="#7c5cff"/>
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#bm)"/>
    <path d="M16 8.2l1.9 4.6 4.6 1.9-4.6 1.9L16 21.2l-1.9-4.6-4.6-1.9 4.6-1.9z" fill="#fff"/>
    <circle cx="23.4" cy="9.4" r="1.5" fill="#fff" opacity=".85"/>
    <circle cx="8.8" cy="22.6" r="1.1" fill="#fff" opacity=".7"/>
  </svg>`;
}

/* ----------------------------- 选项数据 ----------------------------- */

const MODEL_PRESETS = [
  { id: 'gpt-image-2.6-flare', name: 'GPT Image 2.6 Flare', sub: '速度优先 · 推荐' },
  { id: 'gpt-image-2.6-sunburst', name: 'GPT Image 2.6 Sunburst', sub: '细节与编辑精度优先' },
  { id: 'gpt-image-2.5-flare', name: 'GPT Image 2.5 Flare', sub: '上一代快速模型' },
  { id: 'gpt-image-2.5-sunburst', name: 'GPT Image 2.5 Sunburst', sub: '上一代高精度模型' },
  { id: 'gpt-image-2', name: 'GPT Image 2', sub: '通用模型' },
  { id: 'gpt-image-1.5', name: 'GPT Image 1.5', sub: '兼容旧版参数' },
];

const SIZE_OPTIONS = [
  { value: 'auto', label: '自动', sub: '由模型决定尺寸' },
  { value: '1024x1024', label: '1024 × 1024', sub: '方形 · 1:1' },
  { value: '1536x1024', label: '1536 × 1024', sub: '横向 · 3:2' },
  { value: '1024x1536', label: '1024 × 1536', sub: '竖向 · 2:3' },
  { value: '2048x2048', label: '2048 × 2048', sub: '2K 方形' },
  { value: '2048x1152', label: '2048 × 1152', sub: '2K 横向' },
  { value: '3840x2160', label: '3840 × 2160', sub: '4K 横向' },
  { value: '2160x3840', label: '2160 × 3840', sub: '4K 竖向' },
];

const QUALITY_OPTIONS = [
  { value: 'auto', label: '自动', sub: '模型自行判断' },
  { value: 'low', label: '低', sub: '草稿 · 最快' },
  { value: 'medium', label: '中', sub: '日常使用' },
  { value: 'high', label: '高', sub: '细节丰富' },
  { value: 'xhigh', label: '极高', sub: '2.6 系列支持' },
  { value: 'max', label: '最高', sub: '2.6 系列支持' },
];

const COUNT_OPTIONS = Array.from({ length: 10 }, (_, i) => ({
  value: i + 1,
  label: `${i + 1} 张`,
  sub: i === 0 ? '单张生成' : '一次生成多张备选',
}));

const BACKGROUND_OPTIONS = [
  { value: 'auto', label: '自动', sub: '由模型判断' },
  { value: 'opaque', label: '不透明', sub: '常规图片' },
  { value: 'transparent', label: '透明', sub: 'PNG / WebP 支持' },
];

const FORMAT_OPTIONS = [
  { value: 'png', label: 'PNG', sub: '无损 · 支持透明' },
  { value: 'jpeg', label: 'JPEG', sub: '体积小 · 不支持透明' },
  { value: 'webp', label: 'WebP', sub: '体积小 · 支持透明' },
];

const COMPLEXITY_OPTIONS = [
  { value: 'auto', label: '自动', sub: '模型默认' },
  { value: 'low', label: '低', sub: '快速、局部修改' },
  { value: 'medium', label: '中', sub: '平衡' },
  { value: 'high', label: '高', sub: '复杂排版与文字' },
];

const FIDELITY_OPTIONS = [
  { value: 'auto', label: '自动', sub: '模型默认' },
  { value: 'low', label: '低', sub: '允许更多改动' },
  { value: 'high', label: '高', sub: '尽量保留原图细节' },
];

const SUGGESTIONS = [
  { tag: '摄影', text: '黄昏时分海边的灯塔，长曝光，电影感色调，超写实摄影' },
  { tag: '插画', text: '扁平风格插画：一只橘猫坐在窗台上看雨，暖色调，简洁构图' },
  { tag: '产品', text: '极简风格的香水瓶产品图，柔和渐变背景，工作室灯光，透明玻璃质感' },
  { tag: '界面', text: '深色主题的智能家居控制面板 UI 设计稿，圆角卡片，霓虹蓝点缀' },
];

/* ----------------------------- 工具函数 ----------------------------- */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const uid = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key.startsWith('on') && typeof value === 'function')
      node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(3)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function modelLabel(id) {
  const preset = MODEL_PRESETS.find((m) => m.id === id);
  if (preset) return preset.name;
  return String(id || '')
    .replace(/^gpt-image-/, 'GPT Image ')
    .replace(/-/g, ' ');
}

function makeTitle(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > 24 ? `${clean.slice(0, 24)}…` : clean || '新对话';
}

function groupLabel(ts) {
  const now = new Date();
  const d = new Date(ts);
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  if (sameDay(now, d)) return '今天';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(yesterday, d)) return '昨天';
  if (now - d < 7 * 24 * 3600 * 1000) return '最近 7 天';
  if (now.getMonth() === d.getMonth() && now.getFullYear() === d.getFullYear()) return '更早';
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`;
}

/* ----------------------------- 状态 ----------------------------- */

const state = {
  config: null,
  info: null,
  sessions: [],
  sessionId: null,
  models: [],
  attachments: [],
  busy: false,
  theme: 'dark',
  activeRequests: new Map(),
};

const threadEl = () => $('#thread');
const promptEl = () => $('#prompt');

/* ----------------------------- 初始化 ----------------------------- */

async function init() {
  $('#brandMark').innerHTML = brandMarkSvg(22);
  $$('.side-icon').forEach((node) => {
    const name = node.dataset.icon || 'settings';
    node.innerHTML = icon(name, 16);
  });

  state.config = await api.getConfig();
  state.info = await api.info();
  state.theme = state.config.theme || 'dark';
  applyTheme(state.theme, false);

  const history = await api.historyList();
  state.sessions = history.sessions || [];

  buildStaticUi();
  renderChips();
  renderHistory();
  updateApiState();
  updateModelLabel();
  updateThemeButton();

  if (state.sessions.length) {
    openSession(state.sessions[0].id);
  } else {
    newSession(false);
  }

  if (!state.config.apiKey) {
    setTimeout(() => openSettings(true), 700);
  } else {
    refreshModels(true);
  }

  api.onPartial(({ id, b64 }) => handlePartial(id, b64));
  api.onProgress(({ id, text }) => handleProgress(id, text));

  window.addEventListener('keydown', onGlobalKeyDown);
  window.addEventListener('resize', () => closePopover());
}

function buildStaticUi() {
  $('#sidebarToggle').innerHTML = icon('panel', 18);
  $('#themeBtn').innerHTML = icon('moon', 18);

  $('#sidebarToggle').addEventListener('click', () => {
    $('.app').classList.toggle('sidebar-hidden');
  });

  $('#newChatBtn').addEventListener('click', () => newSession(true));
  $('#settingsBtn').addEventListener('click', () => openSettings(false));
  $('#openFolderBtn').addEventListener('click', async () => {
    await api.openPath(state.config.outputDir);
  });
  $('#themeBtn').addEventListener('click', toggleTheme);
  $('#advancedBtn').addEventListener('click', openAdvanced);
  $('#modelBtn').addEventListener('click', (event) => openModelPicker(event.currentTarget));

  $('#composer').addEventListener('submit', (event) => {
    event.preventDefault();
    sendPrompt();
  });
  $('#sendBtn').addEventListener('click', (event) => {
    if (state.busy) {
      event.preventDefault();
      cancelGeneration();
    }
  });

  const ta = promptEl();
  ta.addEventListener('input', () => {
    autoGrow();
    updateSendState();
  });
  ta.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendPrompt();
    }
  });
}

function onGlobalKeyDown(event) {
  const meta = event.ctrlKey || event.metaKey;
  if (event.key === 'Escape') {
    if ($('#lightboxRoot').firstChild) closeLightbox();
    else if ($('#modalRoot').firstChild) closeModal();
    else closePopover();
    return;
  }
  if (meta && event.key.toLowerCase() === 'n') {
    event.preventDefault();
    newSession(true);
  }
  if (meta && event.key === ',') {
    event.preventDefault();
    openSettings(false);
  }
  if (meta && event.key === 'Enter') {
    event.preventDefault();
    sendPrompt();
  }
}

/* ----------------------------- 主题 ----------------------------- */

function applyTheme(theme, notifyMain = true) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  updateThemeButton();
  if (notifyMain) api.setTheme(theme);
}

function updateThemeButton() {
  const btn = $('#themeBtn');
  if (!btn) return;
  btn.innerHTML = icon(state.theme === 'dark' ? 'sun' : 'moon', 18);
  btn.title = state.theme === 'dark' ? '切换到浅色主题' : '切换到深色主题';
}

async function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  state.config = await api.setConfig({ theme: state.theme });
}

/* ----------------------------- 侧边栏历史 ----------------------------- */

function renderHistory() {
  const list = $('#historyList');
  list.innerHTML = '';
  if (!state.sessions.length) {
    list.append(el('div', { class: 'history-empty', text: '还没有创作记录。\n输入提示词，开始生成第一张图片。' }));
    return;
  }

  const sorted = [...state.sessions].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  let lastGroup = '';
  for (const session of sorted) {
    const label = groupLabel(session.updatedAt || session.createdAt || Date.now());
    if (label !== lastGroup) {
      list.append(el('div', { class: 'history-group', text: label }));
      lastGroup = label;
    }
    const firstImage = session.messages?.flatMap((m) => m.images || []).find((img) => img && img.path);
    const placeholder = el('span', { class: 'history-thumb placeholder', html: icon('image', 14) });
    const thumb = firstImage
      ? (() => {
          const img = el('img', {
            class: 'history-thumb',
            src: api.toImageUrl(firstImage.path),
            alt: '',
          });
          // 文件被删除或读取失败时，回退为占位图，避免显示破图
          img.addEventListener('error', () => {
            if (img.parentNode) img.replaceWith(placeholder);
          });
          return img;
        })()
      : placeholder;

    const item = el(
      'div',
      {
        class: `history-item${session.id === state.sessionId ? ' active' : ''}`,
        onclick: () => openSession(session.id),
        title: session.title || '',
      },
      thumb,
      el('span', { class: 'history-title', text: session.title || '新对话' }),
      el('button', {
        class: 'history-del',
        title: '删除记录',
        html: icon('trash', 13),
        onclick: async (event) => {
          event.stopPropagation();
          const result = await api.historyDelete(session.id);
          state.sessions = result.sessions || state.sessions.filter((s) => s.id !== session.id);
          if (state.sessionId === session.id) newSession(false);
          renderHistory();
          toast('已删除记录');
        },
      }),
    );
    list.append(item);
  }
}

function newSession(focus = true) {
  state.sessionId = null;
  state.attachments = [];
  renderAttachments();
  renderThread();
  renderHistory();
  updateSendState();
  if (focus) promptEl().focus();
}

function openSession(id) {
  const session = state.sessions.find((s) => s.id === id);
  if (!session) return;
  state.sessionId = id;
  state.attachments = [];
  renderAttachments();
  renderThread();
  renderHistory();
  updateSendState();
  scrollToBottom(true);
}

function currentSession() {
  return state.sessions.find((s) => s.id === state.sessionId) || null;
}

function ensureSession() {
  let session = currentSession();
  if (!session) {
    session = { id: uid(), title: '新对话', createdAt: Date.now(), updatedAt: Date.now(), messages: [] };
    state.sessions.unshift(session);
    state.sessionId = session.id;
  }
  return session;
}

let persistTimer = null;
function persistSession(immediate = false) {
  const session = currentSession();
  if (!session) return;
  session.updatedAt = Date.now();
  const firstUser = session.messages.find((m) => m.role === 'user');
  if (firstUser) session.title = makeTitle(firstUser.text);
  renderHistory();
  const snapshot = JSON.parse(JSON.stringify(session));
  clearTimeout(persistTimer);
  const run = () => api.historyUpsert(snapshot);
  if (immediate) run();
  else persistTimer = setTimeout(run, 250);
}

/* ----------------------------- 线程渲染 ----------------------------- */

function renderThread() {
  const thread = threadEl();
  thread.innerHTML = '';
  const session = currentSession();
  const wrapper = el('div', { class: 'thread-inner' });
  thread.append(wrapper);

  if (!session || !session.messages.length) {
    wrapper.append(renderEmptyState());
    return;
  }
  for (const message of session.messages) {
    wrapper.append(renderMessage(message));
  }
  updateSendState();
}

function renderEmptyState() {
  const box = el('div', { class: 'empty-state' });
  box.append(
    el('div', { class: 'empty-mark', html: icon('sparkles', 30) }),
    el('h1', { class: 'empty-title', text: '今天想画点什么？' }),
    el('p', {
      class: 'empty-sub',
      text: '用 GPT Image 系列模型把想法变成图片：写清主体、风格、光线和构图，效果会更接近预期。',
    }),
  );
  const grid = el('div', { class: 'suggestions' });
  for (const item of SUGGESTIONS) {
    grid.append(
      el(
        'button',
        {
          class: 'suggestion',
          onclick: () => {
            promptEl().value = item.text;
            autoGrow();
            updateSendState();
            promptEl().focus();
          },
        },
        el('span', { class: 'tag', text: item.tag }),
        item.text,
      ),
    );
  }
  box.append(grid);
  return box;
}

function renderMessage(message) {
  if (message.role === 'user') return renderUserMessage(message);
  return renderAssistantMessage(message);
}

function renderUserMessage(message) {
  const wrap = el('div', { class: 'msg user', dataset: { msgId: message.id } });
  if (message.refs && message.refs.length) {
    const refs = el('div', { class: 'msg-refs' });
    for (const ref of message.refs) {
      refs.append(el('img', { class: 'ref-thumb', src: api.toImageUrl(ref.path), alt: '' }));
    }
    wrap.append(refs);
  }
  wrap.append(el('div', { class: 'bubble', text: message.text }));

  const tools = el('div', { class: 'msg-tools' });
  tools.append(
    el('button', {
      class: 'tool-btn',
      html: `${icon('copy', 14)}<span>复制</span>`,
      onclick: () => {
        api.copyText(message.text);
        toast('提示词已复制');
      },
    }),
    el('button', {
      class: 'tool-btn',
      html: `${icon('refresh', 14)}<span>重新生成</span>`,
      onclick: () => retry(message),
    }),
  );
  wrap.append(tools);
  return wrap;
}

function renderAssistantMessage(message) {
  const wrap = el('div', { class: 'msg assistant', dataset: { msgId: message.id } });

  if (message.pending) {
    wrap.append(renderPending(message));
    return wrap;
  }

  if (message.error) {
    wrap.append(renderError(message));
    return wrap;
  }

  if (!message.images || !message.images.length) {
    wrap.append(el('div', { class: 'error-card' }, el('div', { class: 'err-icon', text: '!' }), el('div', { text: '没有返回图像' })));
    return wrap;
  }

  const count = Math.min(message.images.length, 6);
  const grid = el('div', { class: `grid n${Math.min(count, 4)}${count > 4 ? ' more' : ''}` });
  for (const image of message.images.slice(0, 6)) {
    grid.append(renderImageCard(image, message));
  }
  wrap.append(grid);
  wrap.append(renderMeta(message));
  wrap.append(renderAssistantTools(message));
  return wrap;
}

function renderImageCard(image, message) {
  const card = el('div', { class: 'img-card rendered', onclick: () => openLightbox(image) });
  card.append(el('img', { src: api.toImageUrl(image.path), alt: '', loading: 'lazy' }));

  const actions = el('div', { class: 'card-actions' });
  const action = (name, title, handler) => {
    const btn = el('button', {
      class: 'card-action',
      title,
      html: icon(name, 15),
      onclick: (event) => {
        event.stopPropagation();
        handler();
      },
    });
    actions.append(btn);
    return btn;
  };
  action('download', '保存为…', async () => {
    const res = await api.saveAs(image.path);
    if (res.ok) toast('已保存');
  });
  action('copy', '复制图片', async () => {
    const res = await api.copyImage(image.path);
    toast(res.ok ? '图片已复制到剪贴板' : res.error || '复制失败', res.ok ? 'ok' : 'err');
  });
  action('expand', '查看大图', () => openLightbox(image));
  action('edit', '用作参考图继续编辑', () => {
    addAttachment(image.path);
    toast('已加入参考图，可继续编辑');
    promptEl().focus();
  });
  card.append(actions);
  return card;
}

function renderMeta(message) {
  const meta = message.meta || {};
  const params = message.params || {};
  const first = (message.images || [])[0] || {};
  const parts = [];
  if (first.width && first.height) parts.push(`${first.width} × ${first.height}`);
  if (first.format) parts.push(first.format);
  if (meta.ms) parts.push(`${(meta.ms / 1000).toFixed(1)} 秒`);
  if (params.size && params.size !== 'auto' && !(first.width && first.height)) parts.push(params.size);

  const line = el('div', { class: 'result-meta' });
  line.append(el('span', { text: parts.join(' · ') }));
  line.append(el('span', { class: 'sep', text: '|' }));
  line.append(el('span', { text: modelLabel(meta.model || params.model) }));
  if (params.n && params.n > 1) line.append(el('span', { text: `${message.images.length} 张` }));
  const usage = meta.usage;
  if (usage && (usage.output_tokens || usage.total_tokens)) {
    line.append(el('span', { class: 'sep', text: '|' }));
    line.append(el('span', { text: `${(usage.output_tokens || usage.total_tokens).toLocaleString()} tokens` }));
  }
  return line;
}

function renderAssistantTools(message) {
  const tools = el('div', { class: 'msg-tools' });
  const first = message.images[0];

  tools.append(
    el('button', {
      class: 'tool-btn',
      html: `${icon('download', 14)}<span>保存</span>`,
      onclick: async () => {
        for (const image of message.images) {
          await api.saveAs(image.path);
        }
      },
    }),
    el('button', {
      class: 'tool-btn',
      html: `${icon('folder', 14)}<span>在文件夹中显示</span>`,
      onclick: () => api.showInFolder(first.path),
    }),
    el('button', {
      class: 'tool-btn',
      html: `${icon('refresh', 14)}<span>重新生成</span>`,
      onclick: () => retry(message),
    }),
    el('button', {
      class: 'tool-btn',
      html: `${icon('trash', 14)}<span>删除</span>`,
      onclick: () => deleteMessage(message),
    }),
  );
  return tools;
}

function renderPending(message) {
  const params = message.params || {};
  let frameClass = 'pending-frame';
  const size = params.size || '1024x1024';
  const [w, h] = size.split('x').map((n) => Number(n));
  if (w && h) {
    if (h > w * 1.15) frameClass += ' portrait';
    else if (w > h * 1.15) frameClass += ' landscape';
  }
  const frame = el('div', { class: frameClass });
  const statusText = message.statusText || '正在连接模型…';
  const status = el('span', { class: 'pending-text', text: statusText });
  const progress = el('span', { class: 'pending-progress', text: '0.0s' });

  const card = el(
    'div',
    { class: 'pending-card', dataset: { pendingId: message.id } },
    frame,
    el('div', { class: 'pending-status' }, el('span', { class: 'spinner' }), status, progress),
  );

  startPendingTimer(message.id, progress);
  return card;
}

function startPendingTimer(id, node) {
  if (!node) return;
  const started = Date.now();
  const timer = setInterval(() => {
    if (!node.isConnected) {
      clearInterval(timer);
      return;
    }
    node.textContent = `${((Date.now() - started) / 1000).toFixed(1)}s`;
  }, 100);
}

function renderError(message) {
  const error = message.error || {};
  const card = el('div', { class: 'error-card' });
  const body = el('div');
  body.append(
    el('div', { class: 'error-title', text: error.message || '生成失败' }),
    error.hint ? el('div', { class: 'error-detail', text: error.hint }) : null,
    error.detail ? el('div', { class: 'error-detail', text: error.detail }) : null,
  );
  const actions = el('div', { class: 'error-actions' });
  actions.append(
    el('button', { class: 'mini-btn', text: '重试', onclick: () => retry(message) }),
    el('button', {
      class: 'mini-btn',
      text: error.status === 401 || error.status === 403 ? '检查设置' : '复制错误信息',
      onclick: () => {
        if (error.status === 401 || error.status === 403) openSettings(false);
        else {
          api.copyText(`${error.message}\n${error.detail || ''}`);
          toast('错误信息已复制');
        }
      },
    }),
  );
  body.append(actions);
  card.append(el('div', { class: 'err-icon', text: '!' }), body);
  return card;
}

function deleteMessage(message) {
  const session = currentSession();
  if (!session) return;
  session.messages = session.messages.filter((m) => m.id !== message.id);
  persistSession(true);
  renderThread();
  toast('已删除该消息');
}

/* ----------------------------- 生成请求 ----------------------------- */

function collectParams() {
  const cfg = state.config;
  return {
    model: cfg.model,
    size: cfg.size,
    quality: cfg.quality,
    background: cfg.background,
    outputFormat: cfg.outputFormat,
    compression: cfg.compression,
    n: cfg.count,
    complexity: cfg.complexity,
    inputFidelity: cfg.inputFidelity,
    safetyIdentifier: cfg.safetyIdentifier,
    stream: cfg.stream !== false,
    partialImages: 2,
  };
}

function autoGrow() {
  const ta = promptEl();
  ta.style.height = 'auto';
  ta.style.height = `${Math.min(ta.scrollHeight, 190)}px`;
}

function updateSendState() {
  const btn = $('#sendBtn');
  if (!btn) return;
  if (state.busy) {
    btn.disabled = false;
    btn.classList.add('busy');
    btn.title = '停止生成';
    btn.innerHTML = `<span class="arrow-icon">${icon('arrowUp', 17)}</span><span class="stop-icon">${icon('stop', 15)}</span>`;
    return;
  }
  btn.classList.remove('busy');
  btn.innerHTML = icon('arrowUp', 17);
  btn.title = '生成 (Enter)';
  btn.disabled = !promptEl().value.trim();
}

async function sendPrompt() {
  const text = promptEl().value.trim();
  if (!text) return;
  if (state.busy) {
    toast('正在生成中，请稍候');
    return;
  }
  if (!state.config.apiKey) {
    openSettings(true);
    toast('请先配置 API Key', 'err');
    return;
  }

  const refs = state.attachments.slice();
  const params = collectParams();
  const session = ensureSession();
  const userMessage = {
    id: uid(),
    role: 'user',
    text,
    refs,
    params: { ...params },
    createdAt: Date.now(),
  };
  const assistantMessage = {
    id: uid(),
    role: 'assistant',
    pending: true,
    prompt: text,
    refs,
    params: { ...params },
    images: [],
    createdAt: Date.now(),
  };
  session.messages.push(userMessage, assistantMessage);
  if (!session.messages.some((m) => m.role === 'user' && m.id !== userMessage.id)) {
    session.title = makeTitle(text);
  }

  promptEl().value = '';
  autoGrow();
  state.attachments = [];
  renderAttachments();
  persistSession(true);
  renderThread();
  scrollToBottom(true);

  await runGeneration(assistantMessage, userMessage);
}

async function runGeneration(assistantMessage, userMessage) {
  state.busy = true;
  updateSendState();

  const reqId = assistantMessage.id;
  state.activeRequests.set(reqId, {
    started: Date.now(),
    mime: mimeForFormat(assistantMessage.params.outputFormat),
    statusText: '',
  });

  const res = await api.createImage({
    id: reqId,
    prompt: userMessage.text,
    refs: (userMessage.refs || []).map((r) => r.path),
    params: assistantMessage.params,
  });

  state.activeRequests.delete(reqId);
  state.busy = false;

  const session = state.sessions.find((s) => s.messages.includes(assistantMessage)) || currentSession();
  assistantMessage.pending = false;

  if (res.ok) {
    assistantMessage.images = res.images;
    assistantMessage.meta = {
      ms: res.ms,
      usage: res.usage,
      dropped: res.dropped,
      model: res.model,
    };
    if (res.dropped && res.dropped.length) {
      toast(`接口不支持这些参数，已自动忽略：${res.dropped.join('、')}`);
    }
  } else {
    assistantMessage.error = res.error || { message: '生成失败' };
  }

  if (session) {
    session.updatedAt = Date.now();
    persistSession(true);
  }
  if (state.sessionId === session?.id) {
    renderThread();
    scrollToBottom();
  }
  updateSendState();
}

async function cancelGeneration() {
  if (!state.busy) return;
  const [reqId] = state.activeRequests.keys();
  if (reqId) {
    await api.cancelImage(reqId);
    toast('已取消');
  }
}

function mimeForFormat(format) {
  if (format === 'jpeg') return 'image/jpeg';
  if (format === 'webp') return 'image/webp';
  return 'image/png';
}

function handlePartial(id, b64) {
  const ctx = state.activeRequests.get(id);
  if (!ctx) return;
  const card = document.querySelector(`[data-msg-id="${id}"] .pending-frame`);
  if (!card) return;
  let img = card.querySelector('img');
  if (!img) {
    img = document.createElement('img');
    card.append(img);
  }
  img.src = `data:${ctx.mime};base64,${b64}`;
  img.style.filter = 'blur(6px)';
  const text = card.parentElement.querySelector('.pending-text');
  if (text) text.textContent = '正在绘制…';
}

function handleProgress(id, text) {
  const ctx = state.activeRequests.get(id);
  if (!ctx) return;
  const card = document.querySelector(`[data-pending-id="${id}"] .pending-text`);
  if (card && text) card.textContent = text;
}

function retry(message) {
  const text = message.prompt || message.text;
  const params = message.params || collectParams();
  if (!text) return;
  const session = ensureSession();
  const userMessage = {
    id: uid(),
    role: 'user',
    text,
    refs: message.refs || [],
    params: { ...params },
    createdAt: Date.now(),
  };
  const assistantMessage = {
    id: uid(),
    role: 'assistant',
    pending: true,
    prompt: text,
    refs: message.refs || [],
    params: { ...params },
    images: [],
    createdAt: Date.now(),
  };
  session.messages.push(userMessage, assistantMessage);
  persistSession(true);
  renderThread();
  scrollToBottom(true);
  runGeneration(assistantMessage, userMessage);
}

function addAttachment(filePath) {
  if (state.attachments.some((a) => a.path === filePath)) return;
  if (state.attachments.length >= 4) {
    toast('最多添加 4 张参考图', 'err');
    return;
  }
  state.attachments.push({ path: filePath });
  renderAttachments();
}

function renderAttachments() {
  const box = $('#attachments');
  box.innerHTML = '';
  state.attachments.forEach((item, index) => {
    const wrap = el('div', { class: 'attach-item' });
    wrap.append(el('img', { src: api.toImageUrl(item.path), alt: '' }));
    wrap.append(
      el('button', {
        class: 'attach-remove',
        title: '移除',
        text: '×',
        onclick: () => {
          state.attachments.splice(index, 1);
          renderAttachments();
        },
      }),
    );
    box.append(wrap);
  });
  updateSendState();
}

function scrollToBottom(force = false) {
  const thread = threadEl();
  const nearBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 220;
  if (force || nearBottom) {
    requestAnimationFrame(() => {
      thread.scrollTop = thread.scrollHeight;
    });
  }
}

/* ----------------------------- 参数 chips ----------------------------- */

const CHIP_DEFS = [
  {
    key: 'size',
    icon: 'aspect',
    label: () => {
      const option = SIZE_OPTIONS.find((o) => o.value === state.config.size);
      return option ? option.label.replace(/ /g, '') : state.config.size;
    },
    open: (anchor) =>
      openPopover(anchor, {
        title: '图片尺寸',
        items: SIZE_OPTIONS,
        selected: state.config.size,
        onSelect: (value) => patchConfig({ size: value }),
      }),
  },
  {
    key: 'quality',
    icon: 'sparkles',
    label: () => {
      const option = QUALITY_OPTIONS.find((o) => o.value === state.config.quality);
      return `质量 ${option ? option.label : state.config.quality}`;
    },
    open: (anchor) =>
      openPopover(anchor, {
        title: '生成质量',
        items: QUALITY_OPTIONS,
        selected: state.config.quality,
        onSelect: (value) => patchConfig({ quality: value }),
      }),
  },
  {
    key: 'count',
    icon: 'image',
    label: () => `${state.config.count} 张`,
    open: (anchor) =>
      openPopover(anchor, {
        title: '生成数量',
        items: COUNT_OPTIONS.map((o) => ({ ...o, label: `${o.value} 张` })),
        selected: state.config.count,
        onSelect: (value) => patchConfig({ count: Number(value) }),
      }),
  },
  {
    key: 'background',
    icon: 'wand',
    label: () => {
      const option = BACKGROUND_OPTIONS.find((o) => o.value === state.config.background);
      return option && state.config.background !== 'auto' ? `背景${option.label}` : '背景自动';
    },
    open: (anchor) =>
      openPopover(anchor, {
        title: '背景',
        items: BACKGROUND_OPTIONS,
        selected: state.config.background,
        onSelect: (value) => {
          const patch = { background: value };
          if (value === 'transparent' && state.config.outputFormat === 'jpeg') {
            patch.outputFormat = 'png';
            toast('透明背景需要 PNG / WebP，已自动切换为 PNG');
          }
          patchConfig(patch);
        },
      }),
  },
  {
    key: 'format',
    icon: 'download',
    label: () => (state.config.outputFormat || 'png').toUpperCase(),
    open: (anchor) =>
      openPopover(anchor, {
        title: '输出格式',
        items: FORMAT_OPTIONS,
        selected: state.config.outputFormat,
        onSelect: (value) => patchConfig({ outputFormat: value }),
      }),
  },
];

function renderChips() {
  const box = $('#chips');
  box.innerHTML = '';
  for (const def of CHIP_DEFS) {
    const chip = el('button', {
      type: 'button',
      class: 'chip',
      dataset: { chip: def.key },
      onclick: (event) => {
        event.stopPropagation();
        def.open(event.currentTarget);
      },
    });
    chip.innerHTML = `${icon(def.icon, 13)}<span class="chip-label">${escapeHtml(def.label())}</span>`;
    box.append(chip);
  }
  box.append(
    el(
      'button',
      {
        type: 'button',
        class: 'chip add-ref',
        title: '添加参考图（图生图 / 局部编辑）',
        onclick: async () => {
          const res = await api.pickImages();
          if (res.ok) res.files.forEach(addAttachment);
        },
      },
      el('span', { html: `${icon('plus', 13)}<span style="margin-left:4px">参考图</span>` }),
    ),
  );
}

function refreshChipLabels() {
  for (const def of CHIP_DEFS) {
    const label = document.querySelector(`[data-chip="${def.key}"] .chip-label`);
    if (label) label.textContent = def.label();
  }
}

async function patchConfig(patch) {
  state.config = await api.setConfig(patch);
  refreshChipLabels();
  updateModelLabel();
}

/* ----------------------------- 模型选择 ----------------------------- */

function updateModelLabel() {
  const label = modelLabel(state.config.model);
  $('#modelLabel').textContent = label;
}

function knownModels() {
  const map = new Map(MODEL_PRESETS.map((m) => [m.id, m]));
  for (const id of state.models) {
    if (!map.has(id)) map.set(id, { id, name: modelLabel(id), sub: '接口返回的模型' });
  }
  return Array.from(map.values());
}

function openModelPicker(anchor) {
  const models = knownModels();
  const pop = el('div', { class: 'popover', style: { minWidth: '280px' } });
  pop.append(el('div', { class: 'popover-title', text: '选择模型' }));

  for (const model of models) {
    pop.append(
      el(
        'button',
        {
          class: `pop-item${model.id === state.config.model ? ' selected' : ''}`,
          onclick: async () => {
            await patchConfig({ model: model.id });
            closePopover();
            toast(`已切换到 ${model.name}`);
          },
        },
        el(
          'span',
          { class: 'pop-main' },
          el('span', { class: 'pop-name', text: model.name }),
          model.sub ? el('span', { class: 'pop-sub', text: `${model.id} · ${model.sub}` }) : el('span', { class: 'pop-sub', text: model.id }),
        ),
        el('span', { class: 'pop-check', html: icon('check', 15) }),
      ),
    );
  }

  pop.append(el('div', { class: 'pop-sep' }));
  pop.append(
    el(
      'button',
      {
        class: 'pop-item',
        onclick: async () => {
          closePopover();
          await refreshModels(false);
        },
      },
      el('span', { class: 'pop-main' }, el('span', { class: 'pop-name', text: '刷新模型列表' })),
      el('span', { class: 'pop-check', html: icon('refresh', 15) }),
    ),
    el(
      'button',
      {
        class: 'pop-item',
        onclick: async () => {
          closePopover();
          const value = window.prompt('输入模型 ID（例如 gpt-image-2.6-flare）', state.config.model);
          if (value && value.trim()) {
            await patchConfig({ model: value.trim() });
            toast(`模型已设置为 ${value.trim()}`);
          }
        },
      },
      el('span', { class: 'pop-main' }, el('span', { class: 'pop-name', text: '自定义模型 ID…' })),
    ),
  );

  showPopover(pop, anchor);
}

async function refreshModels(silent) {
  if (!state.config.apiKey) return;
  const res = await api.listModels();
  if (res.ok) {
    state.models = res.models || [];
    state.config = await api.setConfig({ models: state.models });
    if (!silent) toast(`已获取 ${state.models.length} 个可用模型`);
    updateApiState(true);
  } else if (!silent) {
    toast(res.error?.message || '获取模型列表失败', 'err');
  }
}

function updateApiState(verified) {
  const node = $('#apiState');
  const text = node.querySelector('.api-text');
  node.classList.remove('ok', 'err');
  if (!state.config.apiKey) {
    text.textContent = '未配置 API Key';
    node.classList.add('err');
    return;
  }
  if (verified || state.models.length) {
    text.textContent = `API 已连接 · ${state.models.length} 个模型`;
    node.classList.add('ok');
  } else {
    text.textContent = '已配置 API Key';
  }
}

/* ----------------------------- 设置 ----------------------------- */

function openSettings(firstRun) {
  const cfg = state.config;
  modal({
    title: '设置',
    width: 620,
    body: (body) => {
      if (firstRun) {
        body.append(
          el('div', {
            class: 'hint',
            text: '首次使用需要填写 OpenAI API Key。Key 只会保存在本机配置文件中，不会上传到其他地方。',
            style: { color: 'var(--text-2)' },
          }),
        );
      }

      const keyInput = el('input', {
        class: 'input',
        type: 'password',
        value: cfg.apiKey || '',
        placeholder: 'sk-...',
        spellcheck: 'false',
      });
      const keyRow = el(
        'div',
        { class: 'field-row' },
        keyInput,
        el('button', {
          class: 'btn',
          type: 'button',
          html: icon('eye', 16),
          title: '显示 / 隐藏',
          style: { flex: '0 0 42px', padding: '0' },
          onclick: (event) => {
            const shown = keyInput.type === 'text';
            keyInput.type = shown ? 'password' : 'text';
            event.currentTarget.innerHTML = icon(shown ? 'eye' : 'eyeOff', 16);
          },
        }),
      );
      body.append(
        el(
          'label',
          { class: 'field' },
          el('span', { class: 'field-label', text: 'API Key' }),
          keyRow,
          el('span', {
            class: 'hint',
            text: '在 platform.openai.com/api-keys 创建。第三方中转服务请填写它提供的 Key。',
          }),
        ),
      );

      const baseInput = el('input', {
        class: 'input',
        value: cfg.baseUrl || '',
        placeholder: 'https://api.openai.com/v1',
        spellcheck: 'false',
      });
      body.append(
        el(
          'label',
          { class: 'field' },
          el('span', { class: 'field-label', text: 'API 地址（Base URL）' }),
          baseInput,
          el('span', { class: 'hint', text: '官方地址为 https://api.openai.com/v1；使用中转服务时改成对应的 /v1 地址。' }),
        ),
      );

      const proxyInput = el('input', {
        class: 'input',
        value: cfg.proxy || '',
        placeholder: '例如 http://127.0.0.1:7890（留空则使用系统代理）',
        spellcheck: 'false',
      });
      body.append(
        el('label', { class: 'field' }, el('span', { class: 'field-label', text: '网络代理（可选）' }), proxyInput),
      );

      const dirInput = el('input', { class: 'input', value: cfg.outputDir || '', spellcheck: 'false' });
      const dirRow = el(
        'div',
        { class: 'field-row' },
        dirInput,
        el('button', {
          class: 'btn',
          type: 'button',
          text: '浏览…',
          onclick: async () => {
            const res = await api.chooseDir();
            if (res.ok) dirInput.value = res.path;
          },
        }),
      );
      body.append(
        el('label', { class: 'field' }, el('span', { class: 'field-label', text: '图片保存目录' }), dirRow),
      );

      const timeoutInput = el('input', {
        class: 'input',
        type: 'number',
        min: '30',
        max: '1200',
        value: String(Math.round((cfg.timeout || 300000) / 1000)),
      });
      body.append(
        el(
          'label',
          { class: 'field' },
          el('span', { class: 'field-label', text: '请求超时（秒）' }),
          timeoutInput,
          el('span', { class: 'hint', text: '高质量或 4K 图片生成较慢，建议 300 秒以上。' }),
        ),
      );

      const streamSwitch = el('div', { class: `switch${cfg.stream !== false ? ' on' : ''}` });
      streamSwitch.addEventListener('click', () => streamSwitch.classList.toggle('on'));
      body.append(
        el(
          'div',
          { class: 'toggle-row' },
          el(
            'div',
            { class: 'toggle-text' },
            el('span', { class: 'toggle-title', text: '流式预览' }),
            el('span', { class: 'toggle-sub', text: '生成过程中显示逐步成形的图像（部分服务不支持，可关闭）' }),
          ),
          streamSwitch,
        ),
      );

      const testResult = el('div', { class: 'test-result' });
      const testBtn = el('button', {
        class: 'btn',
        type: 'button',
        text: '测试连接',
        onclick: async () => {
          testBtn.disabled = true;
          testBtn.textContent = '测试中…';
          const res = await api.testConfig({
            apiKey: keyInput.value.trim(),
            baseUrl: baseInput.value.trim(),
            proxy: proxyInput.value.trim(),
          });
          testBtn.disabled = false;
          testBtn.textContent = '测试连接';
          testResult.className = `test-result show ${res.ok ? 'ok' : 'err'}`;
          testResult.textContent = res.ok
            ? `连接成功，发现 ${res.count} 个图像模型：${res.models.slice(0, 4).join('、')}`
            : `连接失败：${res.error?.message || '未知错误'}${res.error?.detail ? `（${res.error.detail}）` : ''}`;
        },
      });
      body.append(el('div', { class: 'field-row', style: { gap: '10px' } }, testBtn, testResult));
      testResult.style.flex = '1';

      return {
        footer: [
          el('button', { class: 'btn', text: '取消', onclick: closeModal }),
          el('button', {
            class: 'btn primary',
            text: '保存',
            onclick: async () => {
              const patch = {
                apiKey: keyInput.value.trim(),
                baseUrl: baseInput.value.trim() || 'https://api.openai.com/v1',
                proxy: proxyInput.value.trim(),
                outputDir: dirInput.value.trim() || cfg.outputDir,
                timeout: Math.max(30, Number(timeoutInput.value) || 300) * 1000,
                stream: streamSwitch.classList.contains('on'),
              };
              state.config = await api.setConfig(patch);
              updateApiState();
              closeModal();
              toast('设置已保存');
              if (state.config.apiKey) refreshModels(true);
            },
          }),
        ],
      };
    },
  });
}

/* ----------------------------- 高级参数 ----------------------------- */

function openAdvanced() {
  const cfg = state.config;
  modal({
    title: '高级参数',
    width: 560,
    body: (body) => {
      const complexitySelect = el('select', { class: 'select' });
      for (const option of COMPLEXITY_OPTIONS) {
        complexitySelect.append(el('option', { value: option.value, text: `${option.label}${option.sub ? ` — ${option.sub}` : ''}` }));
      }
      complexitySelect.value = cfg.complexity || 'auto';
      body.append(
        el(
          'label',
          { class: 'field' },
          el('span', { class: 'field-label', text: '复杂度（GPT Image 2.6）' }),
          complexitySelect,
          el('span', { class: 'hint', text: '控制模型绘制前的规划程度：越高越能处理密集文字和复杂排版，但耗时更长。' }),
        ),
      );

      const fidelitySelect = el('select', { class: 'select' });
      for (const option of FIDELITY_OPTIONS) {
        fidelitySelect.append(el('option', { value: option.value, text: `${option.label} — ${option.sub}` }));
      }
      fidelitySelect.value = cfg.inputFidelity || 'auto';
      body.append(
        el(
          'label',
          { class: 'field' },
          el('span', { class: 'field-label', text: '输入保真度（GPT Image 1.5 图生图）' }),
          fidelitySelect,
          el('span', { class: 'hint', text: '越高越接近原图；不支持的模型会自动忽略该参数。' }),
        ),
      );

      const compressionInput = el('input', {
        class: 'input',
        type: 'number',
        min: '0',
        max: '100',
        value: String(cfg.compression ?? 100),
      });
      body.append(
        el(
          'label',
          { class: 'field' },
          el('span', { class: 'field-label', text: '压缩质量（JPEG / WebP）' }),
          compressionInput,
        ),
      );

      const safetyInput = el('input', {
        class: 'input',
        value: cfg.safetyIdentifier || '',
        placeholder: '可选：用户标识的哈希值（≤128 字符）',
        spellcheck: 'false',
      });
      body.append(
        el(
          'label',
          { class: 'field' },
          el('span', { class: 'field-label', text: '安全标识 safety_identifier（可选）' }),
          safetyInput,
          el('span', { class: 'hint', text: '用于面向终端用户时的安全追踪，建议填写用户名的哈希值，切勿填写明文个人信息。' }),
        ),
      );

      body.append(
        el('div', {
          class: 'hint',
          text: `当前模型：${modelLabel(cfg.model)} · 接口地址：${cfg.baseUrl}`,
        }),
      );

      return {
        footer: [
          el('button', { class: 'btn', text: '取消', onclick: closeModal }),
          el('button', {
            class: 'btn primary',
            text: '保存',
            onclick: async () => {
              state.config = await api.setConfig({
                complexity: complexitySelect.value,
                inputFidelity: fidelitySelect.value,
                compression: Math.max(0, Math.min(100, Number(compressionInput.value) || 100)),
                safetyIdentifier: safetyInput.value.trim(),
              });
              closeModal();
              toast('高级参数已保存');
            },
          }),
        ],
      };
    },
  });
}

/* ----------------------------- 通用弹层 ----------------------------- */

let activePopover = null;

function showPopover(node, anchor) {
  closePopover();
  const root = $('#popoverRoot');
  root.append(node);
  activePopover = node;

  const rect = anchor.getBoundingClientRect();
  const popRect = node.getBoundingClientRect();
  let left = rect.left;
  let top = rect.top - popRect.height - 8;
  if (top < 12) top = rect.bottom + 8;
  const maxLeft = window.innerWidth - popRect.width - 12;
  left = Math.max(12, Math.min(left, maxLeft));
  node.style.left = `${left}px`;
  node.style.top = `${top}px`;

  requestAnimationFrame(() => {
    document.addEventListener('mousedown', onDocMouseDown, true);
  });
}

function onDocMouseDown(event) {
  if (activePopover && !activePopover.contains(event.target)) closePopover();
}

function closePopover() {
  if (!activePopover) return;
  activePopover.remove();
  activePopover = null;
  document.removeEventListener('mousedown', onDocMouseDown, true);
}

function openPopover(anchor, { title, items, selected, onSelect }) {
  const pop = el('div', { class: 'popover' });
  if (title) pop.append(el('div', { class: 'popover-title', text: title }));
  for (const item of items) {
    const isSelected = String(item.value) === String(selected);
    pop.append(
      el(
        'button',
        {
          class: `pop-item${isSelected ? ' selected' : ''}`,
          onclick: () => {
            onSelect(item.value);
            closePopover();
          },
        },
        el(
          'span',
          { class: 'pop-main' },
          el('span', { class: 'pop-name', text: item.label }),
          item.sub ? el('span', { class: 'pop-sub', text: item.sub }) : null,
        ),
        el('span', { class: 'pop-check', html: icon('check', 15) }),
      ),
    );
  }
  showPopover(pop, anchor);
}

function modal({ title, body, width }) {
  closeModal();
  const root = $('#modalRoot');
  const overlay = el('div', { class: 'modal-overlay' });
  const dialog = el('div', { class: 'modal', style: width ? { width: `${width}px` } : {} });
  const head = el(
    'div',
    { class: 'modal-head' },
    el('div', { class: 'modal-title', text: title }),
    el('button', { class: 'icon-btn', html: icon('close', 18), onclick: closeModal }),
  );
  const bodyEl = el('div', { class: 'modal-body' });
  const footEl = el('div', { class: 'modal-foot' });
  dialog.append(head, bodyEl, footEl);
  overlay.append(dialog);
  root.append(overlay);

  overlay.addEventListener('mousedown', (event) => {
    if (event.target === overlay) closeModal();
  });

  const result = body(bodyEl);
  if (result?.footer) result.footer.forEach((node) => footEl.append(node));
  else footEl.style.display = 'none';
  return { dialog, bodyEl, footEl };
}

function closeModal() {
  const root = $('#modalRoot');
  root.innerHTML = '';
}

/* ----------------------------- 大图查看 ----------------------------- */

let lightboxState = null;

function openLightbox(image) {
  closeLightbox();
  const root = $('#lightboxRoot');
  const overlay = el('div', { class: 'lightbox' });
  const img = el('img', { src: api.toImageUrl(image.path), alt: '' });
  let scale = 1;

  const bar = el('div', { class: 'lb-bar' });
  const btn = (name, label, handler) => {
    const node = el('button', { class: 'lb-btn', html: `${icon(name, 15)}${label ? `<span>${label}</span>` : ''}`, onclick: handler });
    bar.append(node);
    return node;
  };
  btn('download', '保存', async () => {
    const res = await api.saveAs(image.path);
    if (res.ok) toast('已保存');
  });
  btn('copy', '复制', async () => {
    const res = await api.copyImage(image.path);
    toast(res.ok ? '已复制到剪贴板' : '复制失败', res.ok ? 'ok' : 'err');
  });
  btn('edit', '用作参考图', () => {
    addAttachment(image.path);
    closeLightbox();
    toast('已加入参考图');
  });
  btn('folder', '文件夹', () => api.showInFolder(image.path));
  btn('close', '', closeLightbox);

  const info = el('div', {
    class: 'lb-info',
    text: [image.name, image.width && image.height ? `${image.width} × ${image.height}` : '', formatBytes(image.bytes)]
      .filter(Boolean)
      .join(' · '),
  });

  overlay.append(img, bar, info);
  root.append(overlay);

  const onWheel = (event) => {
    event.preventDefault();
    scale = Math.min(4, Math.max(0.4, scale - Math.sign(event.deltaY) * 0.12));
    img.style.transform = `scale(${scale})`;
  };
  overlay.addEventListener('wheel', onWheel, { passive: false });

  let dragging = false;
  let startX = 0;
  let startY = 0;
  let offsetX = 0;
  let offsetY = 0;
  img.addEventListener('mousedown', (event) => {
    dragging = true;
    startX = event.clientX - offsetX;
    startY = event.clientY - offsetY;
    img.classList.add('dragging');
  });
  window.addEventListener('mousemove', (event) => {
    if (!dragging) return;
    offsetX = event.clientX - startX;
    offsetY = event.clientY - startY;
    img.style.translate = `${offsetX}px ${offsetY}px`;
  });
  window.addEventListener('mouseup', () => {
    dragging = false;
    img.classList.remove('dragging');
  });

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) closeLightbox();
  });

  lightboxState = { overlay, img, onWheel };
}

function closeLightbox() {
  const root = $('#lightboxRoot');
  root.innerHTML = '';
  lightboxState = null;
}

/* ----------------------------- Toast ----------------------------- */

function toast(message, type = 'ok') {
  const root = $('#toastRoot');
  const node = el(
    'div',
    { class: `toast${type === 'err' ? ' err' : ''}` },
    el('span', { class: 'toast-dot' }),
    el('span', { text: message }),
  );
  root.append(node);
  setTimeout(() => {
    node.style.transition = 'opacity .25s ease, transform .25s ease';
    node.style.opacity = '0';
    node.style.transform = 'translateY(6px)';
    setTimeout(() => node.remove(), 260);
  }, 2600);
}

/* ----------------------------- 启动 ----------------------------- */

init().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<pre style="color:#f88;padding:24px;font-family:monospace">初始化失败：${escapeHtml(err.stack || err.message)}</pre>`;
});