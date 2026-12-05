'use strict';
/**
 * 端到端验证：画板 / 剪贴板粘贴 / GIF 输出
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

  const errors = [];
  Runtime.consoleAPICalled((ev) => { if (ev.type === 'error') errors.push(ev.args.map((a) => a.value || a.description).join(' ')); });
  Runtime.exceptionThrown((ev) => { errors.push('EXCEPTION: ' + (ev.exceptionDetails?.exception?.description || ev.exceptionDetails?.text)); });

  const ev = async (expression) => {
    const res = await timeout(Runtime.evaluate({ expression, awaitPromise: true, returnByValue: true }), 20000, 'eval');
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  };
  const waitFor = async (expr, label, max = 90) => {
    for (let i = 0; i < max; i += 1) {
      if (await ev(`Boolean(${expr})`)) return true;
      await sleep(300);
    }
    throw new Error('等待超时: ' + label);
  };

  console.log('1) 页面就绪检查');
  await waitFor(`document.querySelector('#drawBtn') && document.querySelector('#pasteBtn')`, 'buttons');
  // 先开一个干净会话，避免上一轮的错误卡片干扰断言
  await ev(`document.querySelector('#newChatBtn').click()`);
  await sleep(500);
  console.log('   画板按钮:', await ev(`!!document.querySelector('#drawBtn')`));
  console.log('   粘贴按钮:', await ev(`!!document.querySelector('#pasteBtn')`));

  console.log('\n2) 打开画板并绘制一笔');
  await ev(`document.querySelector('#drawBtn').click()`);
  await waitFor(`document.querySelector('.sketch-canvas')`, 'sketch canvas');
  const canvasInfo = await ev(`(()=>{const c=document.querySelector('.sketch-canvas');return {w:c.width,h:c.height};})()`);
  console.log('   画布尺寸:', JSON.stringify(canvasInfo));

  // 模拟一次拖动绘制
  const drawn = await ev(`(() => {
    const c = document.querySelector('.sketch-canvas');
    const r = c.getBoundingClientRect();
    const toC = (x, y) => ({ clientX: r.left + x * r.width / c.width, clientY: r.top + y * r.height / c.height });
    const p0 = toC(100, 100), p1 = toC(400, 300);
    c.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, ...p0 }));
    for (let i = 1; i <= 10; i++) {
      const x = p0.clientX + (p1.clientX - p0.clientX) * i / 10;
      const y = p0.clientY + (p1.clientY - p0.clientY) * i / 10;
      window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y }));
    }
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    // 检查画布确实有非白像素
    const ctx = c.getContext('2d');
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) { if (data[i] < 200) dark++; }
    return { darkPixels: dark };
  })()`);
  console.log('   绘制后非白像素数:', drawn.darkPixels);

  console.log('\n3) 导出画板为参考图');
  await ev(`[...document.querySelectorAll('.sketch-foot-actions .btn')].find(b => b.textContent.includes('生成')).click()`);
  await waitFor(`document.querySelectorAll('.attach-item').length > 0`, 'attachment added');
  const attachCount = await ev(`document.querySelectorAll('.attach-item').length`);
  console.log('   参考图数量:', attachCount);
  console.log('   提示词占位:', await ev(`document.querySelector('#prompt').placeholder`));

  console.log('\n4) 用该草图生成（走 edits 接口）');
  await ev(`(()=>{const t=document.querySelector('#prompt');t.value='根据草图生成一张图';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#composer').requestSubmit();return 'ok';})()`);
  await waitFor(`document.querySelectorAll('.img-card img').length > 0 || document.querySelector('.error-card')`, 'result', 120);
  const result = await ev(`(()=>{
    const imgs = [...document.querySelectorAll('.img-card img')];
    const last = imgs[imgs.length - 1];
    const err = document.querySelector('.error-card');
    return {
      images: imgs.length,
      lastW: last ? last.naturalWidth : 0,
      lastH: last ? last.naturalHeight : 0,
      error: err ? err.innerText.slice(0, 200) : null,
    };
  })()`);
  console.log('   结果:', JSON.stringify(result).slice(0, 300));

  console.log('\n5) 剪贴板粘贴测试（主进程 IPC）');
  const clip = await ev(`(async()=>{ const r = await window.studio.readClipboardImage(); return r && r.ok ? {ok:true,w:r.width,h:r.height} : {ok:false, empty:r&&r.empty, err:r&&r.error}; })()`);
  console.log('   剪贴板读图 IPC:', JSON.stringify(clip));

  console.log('\n6) 控制台错误');
  console.log(errors.length ? errors.slice(0, 10).join('\n') : '   （无）');

  await client.close();
  process.exit(0);
})().catch((e) => { console.error('验证失败:', e.message); process.exit(1); });
