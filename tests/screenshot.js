'use strict';
/**
 * 通过 CDP 驱动运行中的窗口并截图（开发验证用）
 * 用法：
 *   node tests/screenshot.js <输出文件> [步骤...]
 * 步骤：
 *   wait:毫秒          等待
 *   waitFor:表达式     轮询直到表达式为真
 *   eval:表达式        在页面执行表达式
 *   其他文本           直接作为 JS 表达式执行
 */

const fs = require('node:fs');
const path = require('node:path');
const CDP = require('chrome-remote-interface');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const timeout = (p, ms, label) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`timeout: ${label}`)), ms))]);

async function evaluate(Runtime, expression) {
  const result = await timeout(
    Runtime.evaluate({ expression, awaitPromise: true, returnByValue: true }),
    15000,
    'evaluate',
  );
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

(async () => {
  const outFile = process.argv[2] || 'shots/shot.png';
  const steps = process.argv.slice(3);

  const client = await timeout(CDP({ port: Number(process.env.CDP_PORT || 9222) }), 8000, 'connect');
  const { Page, Runtime } = client;
  await timeout(Page.enable(), 5000, 'Page.enable');
  await timeout(Runtime.enable(), 5000, 'Runtime.enable');
  await timeout(Page.bringToFront(), 5000, 'bringToFront').catch(() => {});

  for (const step of steps) {
    if (step.startsWith('wait:')) {
      await sleep(Number(step.slice(5)));
    } else if (step.startsWith('waitFor:')) {
      const expr = step.slice(8);
      for (let i = 0; i < 180; i += 1) {
        if (await evaluate(Runtime, `Boolean(${expr})`)) break;
        await sleep(500);
      }
    } else if (step.startsWith('eval:')) {
      await evaluate(Runtime, step.slice(5));
    } else {
      await evaluate(Runtime, step);
    }
  }

  await sleep(400);
  await timeout(Page.bringToFront(), 4000, 'bringToFront2').catch(() => {});
  const shot = await timeout(Page.captureScreenshot({ format: 'png', fromSurface: true }), 20000, 'capture');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, Buffer.from(shot.data, 'base64'));
  console.log(`screenshot -> ${outFile}`);
  await client.close();
  process.exit(0);
})().catch((err) => {
  console.error('CDP error:', err.message);
  process.exit(1);
});