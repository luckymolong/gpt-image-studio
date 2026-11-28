'use strict';
/**
 * 验证：参数弹层、参考图（图生图）、错误卡片
 */
const CDP = require('chrome-remote-interface');
const fs = require('node:fs');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const timeout = (p, ms, label) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout ' + label)), ms))]);

(async () => {
  const client = await timeout(CDP({ port: 9222 }), 8000, 'connect');
  const { Page, Runtime } = client;
  await Page.enable();
  await Runtime.enable();
  await timeout(Page.bringToFront(), 5000, 'front').catch(() => {});

  const evaluate = async (expression) => {
    const res = await timeout(Runtime.evaluate({ expression, awaitPromise: true, returnByValue: true }), 15000, 'eval');
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  };

  const capture = async (file) => {
    await sleep(350);
    await timeout(Page.bringToFront(), 4000, 'front2').catch(() => {});
    const shot = await timeout(Page.captureScreenshot({ format: 'png', fromSurface: true }), 20000, 'capture');
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    console.log('captured', file);
  };

  const submit = async (text) =>
    evaluate(`(() => {
      const ta = document.querySelector('#prompt');
      ta.value = ${JSON.stringify(text)};
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#composer').requestSubmit();
      return 'ok';
    })()`);

  const waitFor = async (expr, label, max = 120) => {
    for (let i = 0; i < max; i += 1) {
      if (await evaluate(`Boolean(${expr})`)) return;
      await sleep(300);
    }
    throw new Error(`等待超时: ${label}`);
  };

  await evaluate('location.reload()');
  await sleep(1400);
  await waitFor('document.querySelector("#prompt")', 'app ready');
  await evaluate(`document.querySelector('#newChatBtn').click()`);
  await sleep(400);

  // 1) 参数弹层
  await evaluate(`document.querySelector('[data-chip="quality"]').click()`);
  await sleep(450);
  await capture('shots/06-popover.png');
  await evaluate(`(document.querySelector('.pop-item') && document.querySelector('.pop-item').click(), 'ok')`);
  await sleep(250);

  // 2) 文生图一张，再把它当作参考图继续编辑
  await submit('生成一张极简风格的香水瓶产品图，柔和渐变背景');
  await waitFor('document.querySelector(".img-card img")', 'result1', 180);
  await sleep(600);

  await evaluate(`(() => {
    const actions = document.querySelectorAll('.img-card .card-action');
    if (actions.length < 4) return 'no-actions';
    actions[3].click();  // 用作参考图继续编辑
    return 'added';
  })()`);
  await sleep(400);
  await capture('shots/07-reference.png');

  await submit('把背景换成清晨的森林，保持瓶身不变');
  await waitFor(
    `(function(){const ms=[...document.querySelectorAll('.msg.assistant')];const m=ms[ms.length-1];return !!(m&&m.querySelector('.img-card img'));})()`,
    'result2',
    180,
  );
  await sleep(700);
  await capture('shots/08-edit-result.png');

  // 3) 错误卡片：把 API Key 改成错误的再生成
  await evaluate(`(async () => { await window.studio.setConfig({ apiKey: 'invalid-local-key' }); return 'ok'; })()`);
  await submit('测试错误提示');
  await waitFor('document.querySelector(".error-card")', 'error card', 120);
  await sleep(600);
  await capture('shots/09-error.png');

  // 还原配置，避免影响后续测试
  await evaluate(`(async () => { await window.studio.setConfig({ apiKey: 'mock-local-key' }); return 'ok'; })()`);
  await sleep(200);

  await client.close();
  process.exit(0);
})().catch((e) => {
  console.error('demo error:', e.message);
  process.exit(1);
});