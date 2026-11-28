'use strict';
/**
 * 端到端演示：在真实窗口里走一遍「输入提示词 → 生成 → 显示图片」，
 * 并在生成中 / 生成完成两个时刻各截一张图。需要 mock server + 已启动的应用。
 */

const fs = require('node:fs');
const path = require('node:path');
const CDP = require('chrome-remote-interface');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const timeout = (p, ms, label) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`timeout: ${label}`)), ms))]);

const PROMPTS = {
  first: '黄昏时分的海边灯塔，长曝光，电影感色调，超写实摄影',
  second: '扁平风格插画：一只橘猫坐在窗台上看雨，暖色调，简洁构图',
};

(async () => {
  const client = await timeout(CDP({ port: Number(process.env.CDP_PORT || 9222) }), 8000, 'connect');
  const { Page, Runtime } = client;
  await timeout(Page.enable(), 5000, 'Page.enable');
  await timeout(Runtime.enable(), 5000, 'Runtime.enable');
  await timeout(Page.bringToFront(), 5000, 'bringToFront').catch(() => {});

  const evaluate = async (expression) => {
    const res = await timeout(Runtime.evaluate({ expression, awaitPromise: true, returnByValue: true }), 15000, 'eval');
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  };

  const capture = async (file) => {
    await sleep(350);
    await timeout(Page.bringToFront(), 4000, 'bringToFront').catch(() => {});
    const shot = await timeout(Page.captureScreenshot({ format: 'png', fromSurface: true }), 20000, 'capture');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    console.log('captured', file);
  };

  const waitReady = async () => {
    for (let i = 0; i < 120; i += 1) {
      const ok = await evaluate(`Boolean(document.querySelector('#prompt'))`);
      if (ok) return;
      await sleep(250);
    }
    throw new Error('页面未就绪');
  };

  const submit = async (text) => {
    await evaluate(`(() => {
      const ta = document.querySelector('#prompt');
      ta.value = ${JSON.stringify(text)};
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#composer').requestSubmit();
      return 'ok';
    })()`);
  };

  const waitForImage = async () => {
    for (let i = 0; i < 120; i += 1) {
      const done = await evaluate(`(() => {
        const cards = document.querySelectorAll('.img-card img');
        const err = document.querySelector('.error-card');
        if (err) return 'error';
        return cards.length > 0 ? 'ok' : '';
      })()`);
      if (done === 'ok') return true;
      if (done === 'error') throw new Error('生成失败（页面出现错误卡片）');
      await sleep(300);
    }
    throw new Error('等待生成超时');
  };

  await waitReady();

  // 重置到“新对话”
  await evaluate(`document.querySelector('#newChatBtn').click()`);
  await sleep(300);

  await submit(PROMPTS.first);
  await sleep(1600);
  await capture('shots/03-generating.png');

  await waitForImage();
  await sleep(700);
  await capture('shots/04-result.png');

  // 连续生成第二张，验证多轮对话与历史记录
  await submit(PROMPTS.second);
  await sleep(500);
  await waitForImage();
  await sleep(700);
  await capture('shots/05-multi.png');

  await client.close();
  process.exit(0);
})().catch((err) => {
  console.error('demo error:', err.message);
  process.exit(1);
});