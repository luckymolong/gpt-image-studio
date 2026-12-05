'use strict';
/**
 * Images API 客户端离线测试（对接本地 mock server）
 * 运行：node tests/api.test.js
 */

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert');
const { createServer, getLog, clearLog } = require('./mock-server');
const { ImageAPI, normalizeBase } = require('../src/api');

const results = [];
let failures = 0;

async function test(name, fn) {
  try {
    await fn();
    results.push(`  ✓ ${name}`);
  } catch (err) {
    failures += 1;
    results.push(`  ✗ ${name}\n      ${err.message}`);
  }
}

(async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/v1`;

  let config = { apiKey: 'mock-local-key', baseUrl, timeout: 30000, stream: true };
  const makeApi = (patch = {}) => {
    const cfg = { ...config, ...patch };
    return new ImageAPI({ fetchImpl: fetch, getConfig: () => cfg });
  };

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'gpt-image-studio-test-'));
  const refPath = path.join(tmp, 'ref.png');
  await fs.writeFile(refPath, require('./mock-server').makeArtPng(96, 96, 3));

  const isPng = (b64) => Buffer.from(b64, 'base64').slice(0, 4).toString('hex') === '89504e47';

  await test('Base URL 归一化（兼容完整 endpoints）', async () => {
    assert.strictEqual(normalizeBase('https://api.openai.com/v1/'), 'https://api.openai.com/v1');
    assert.strictEqual(
      normalizeBase('https://api.openai.com/v1/images/generations'),
      'https://api.openai.com/v1',
    );
    assert.strictEqual(normalizeBase('api.example.com/v1'), 'https://api.example.com/v1');
  });

  await test('获取模型列表并按图像模型过滤', async () => {
    const api = makeApi();
    const { imageIds, ids } = await api.listModels();
    assert.ok(ids.includes('gpt-4o'), '应返回全部模型');
    assert.ok(imageIds.includes('gpt-image-2.6-flare'));
    assert.ok(!imageIds.includes('gpt-4o'), '应过滤掉非图像模型');
    assert.ok(!imageIds.includes('text-embedding-3-small'));
  });

  await test('文生图：返回可解码的 PNG', async () => {
    clearLog();
    const api = makeApi();
    const out = await api.createImage({
      prompt: 'a lighthouse at dusk',
      params: { model: 'gpt-image-2.6-flare', size: '1024x1024', quality: 'auto', n: 1, outputFormat: 'png' },
    });
    assert.strictEqual(out.images.length, 1);
    assert.ok(isPng(out.images[0].b64_json), '返回的数据不是 PNG');
    assert.ok(out.usage && out.usage.total_tokens > 0, '应返回 usage');
    const log = getLog();
    assert.strictEqual(log[0].body.model, 'gpt-image-2.6-flare');
    assert.strictEqual(log[0].body.size, '1024x1024');
  });

  await test('文生图：n=3 返回三张', async () => {
    const api = makeApi();
    const out = await api.createImage({
      prompt: 'three variations',
      params: { model: 'gpt-image-2.6-flare', size: '1024x1024', n: 3, outputFormat: 'png' },
    });
    assert.strictEqual(out.images.length, 3);
    out.images.forEach((img) => assert.ok(isPng(img.b64_json)));
  });

  await test('流式生成：收到部分图像与最终结果', async () => {
    const api = makeApi();
    const partials = [];
    const out = await api.createImage({
      prompt: 'streaming test',
      params: { model: 'gpt-image-2.6-flare', size: '1024x1024', n: 1, outputFormat: 'png', stream: true, partialImages: 2 },
      onPartial: (b64, index) => partials.push({ b64, index }),
    });
    assert.ok(partials.length >= 2, `应至少收到 2 个部分图像，实际 ${partials.length}`);
    assert.strictEqual(out.images.length, 1);
    assert.ok(isPng(out.images[0].b64_json));
    assert.ok(out.usage, '流式响应应携带 usage');
  });

  await test('图生图：multipart 上传参考图', async () => {
    clearLog();
    const api = makeApi();
    const out = await api.createImage({
      prompt: 'make it night',
      refs: [refPath],
      params: { model: 'gpt-image-2.6-flare', size: '1024x1536', n: 1, outputFormat: 'png' },
    });
    assert.strictEqual(out.images.length, 1);
    const log = getLog();
    assert.strictEqual(log[0].type, 'edit');
    assert.strictEqual(log[0].hasImage, true, 'multipart 中应包含 image 字段');
    assert.ok(log[0].length > 1000, 'multipart 体积异常');
  });

  await test('自动兼容：旧模型拒绝 complexity 时自动移除并重试', async () => {
    const api = makeApi();
    const out = await api.createImage({
      prompt: 'compat test',
      params: {
        model: 'gpt-image-1.5',
        size: '1024x1024',
        n: 1,
        outputFormat: 'png',
        complexity: 'high',
      },
    });
    assert.strictEqual(out.images.length, 1);
    assert.ok(out.dropped.includes('complexity'), `dropped 应包含 complexity，实际 ${JSON.stringify(out.dropped)}`);
  });

  await test('GIF 输出：携带 frame_count 与 frame_duration_ms', async () => {
    clearLog();
    const api = makeApi();
    const out = await api.createImage({
      prompt: 'little monkey waving',
      params: {
        model: 'gpt-image-2.6-sunburst',
        size: '512x512',
        n: 1,
        outputFormat: 'gif',
        frameCount: 9,
        frameDuration: 200,
      },
    });
    assert.strictEqual(out.images.length, 1);
    const buf = Buffer.from(out.images[0].b64_json, 'base64');
    assert.strictEqual(buf.slice(0, 4).toString('ascii'), 'GIF8', '返回的数据不是 GIF');
    const log = getLog()[0].body;
    assert.strictEqual(log.output_format, 'gif');
    assert.strictEqual(log.frame_count, 9);
    assert.strictEqual(log.frame_duration_ms, 200);
  });

  await test('GIF 帧数越界时自动收敛到 2-16', async () => {
    clearLog();
    const api = makeApi();
    await api.createImage({
      prompt: 'clip',
      params: { model: 'gpt-image-2.6-sunburst', n: 1, outputFormat: 'gif', frameCount: 99, frameDuration: 5 },
    });
    const log = getLog()[0].body;
    assert.strictEqual(log.frame_count, 16);
    assert.ok(log.frame_duration_ms >= 20);
  });

  await test('错误处理：401 返回可读错误', async () => {
    const api = makeApi({ apiKey: 'invalid-local-key' });
    await assert.rejects(
      () =>
        api.createImage({
          prompt: 'x',
          params: { model: 'gpt-image-2.6-flare', n: 1, size: '1024x1024' },
        }),
      (err) => {
        assert.strictEqual(err.status, 401);
        assert.ok(/incorrect api key/i.test(err.message), err.message);
        return true;
      },
    );
  });

  await test('错误处理：模型不存在返回 404', async () => {
    const api = makeApi();
    await assert.rejects(
      () =>
        api.createImage({
          prompt: 'x',
          params: { model: 'not-a-model', n: 1, size: '1024x1024' },
        }),
      (err) => err.status === 404,
    );
  });

  await test('缺少 API Key 时本地即报错', async () => {
    const api = makeApi({ apiKey: '' });
    await assert.rejects(() => api.listModels(), (err) => err.status === 401 && /API Key/.test(err.message));
  });

  server.close();
  await fs.rm(tmp, { recursive: true, force: true });

  console.log('\nImages API 客户端测试');
  console.log(results.join('\n'));
  console.log(`\n${failures === 0 ? '全部通过' : `${failures} 项失败`}（共 ${results.length} 项）\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});