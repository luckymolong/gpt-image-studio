'use strict';
/**
 * 最小复现：连续生成两张图（用于定位崩溃原因）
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
  const evaluate = async (expression) => {
    const res = await timeout(Runtime.evaluate({ expression, awaitPromise: true, returnByValue: true }), 15000, 'eval');
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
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
  const waitImage = async (label) => {
    for (let i = 0; i < 120; i += 1) {
      const state = await evaluate(`(document.querySelectorAll('.img-card img').length ? 'img' : (document.querySelector('.error-card') ? 'err' : (document.querySelector('.pending-card') ? 'run' : '')))`);
      if (state === 'img') return console.log(label, 'done');
      if (state === 'err') throw new Error(label + ' error card');
      await sleep(300);
    }
    throw new Error(label + ' timeout');
  };

  console.log('reload...');
  await evaluate('location.reload()');
  await sleep(1200);
  await waitImage('boot');
  await submit('第一次生成：海边灯塔');
  await waitImage('gen1');
  console.log('first done');
  await submit('第二次生成：窗台看雨的橘猫');
  console.log('second submitted');
  await waitImage('gen2');
  console.log('second done');
  await client.close();
  process.exit(0);
})().catch((e) => {
  console.error('repro error:', e.message);
  process.exit(1);
});