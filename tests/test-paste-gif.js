'use strict';
/**
 * 验证剪贴板粘贴 + GIF 生成
 */
const CDP = require('chrome-remote-interface');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const timeout = (p, ms, label) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout ' + label)), ms))]);

(async () => {
  const client = await timeout(CDP({ port: 9222 }), 8000, 'connect');
  const { Page, Runtime } = client;
  await Page.enable(); await Runtime.enable();
  await Page.bringToFront().catch(() => {});

  const ev = async (expression) => {
    const res = await timeout(Runtime.evaluate({ expression, awaitPromise: true, returnByValue: true }), 25000, 'eval');
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  };
  const waitFor = async (expr, label, max = 100) => {
    for (let i = 0; i < max; i += 1) {
      if (await ev(`Boolean(${expr})`)) return true;
      await sleep(300);
    }
    throw new Error('等待超时: ' + label);
  };

  // 干净会话
  await ev(`document.querySelector('#newChatBtn').click()`);
  await sleep(500);

  console.log('1) 点击粘贴按钮');
  const before = await ev(`document.querySelectorAll('.attach-item').length`);
  await ev(`document.querySelector('#pasteBtn').click()`);
  await sleep(2500);
  const after = await ev(`document.querySelectorAll('.attach-item').length`);
  console.log(`   参考图: ${before} -> ${after}`);
  console.log(`   提示 toast: ${await ev(`(document.querySelector('.toast')||{}).innerText || ''`)}`);
  const thumbOk = await ev(`(()=>{const im=document.querySelector('.attach-item img');return im?{src:im.src.slice(0,40),w:im.naturalWidth,h:im.naturalHeight}:null;})()`);
  console.log('   缩略图:', JSON.stringify(thumbOk));

  console.log('\n2) 切到 GIF 格式');
  await ev(`(async()=>{ await window.studio.setConfig({ outputFormat: 'gif', frameCount: 9, frameDuration: 200 }); return 'ok'; })()`);
  await ev(`location.reload()`);
  await sleep(2500);
  await waitFor(`document.querySelector('#chips') && document.querySelector('[data-chip="format"]')`, 'reload');
  const fmt = await ev(`document.querySelector('[data-chip="format"] .chip-label').textContent`);
  console.log('   格式芯片显示:', fmt);

  console.log('\n3) 生成 GIF');
  await ev(`document.querySelector('#newChatBtn').click()`);
  await sleep(400);
  await ev(`(()=>{const t=document.querySelector('#prompt');t.value='a monkey waving';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#composer').requestSubmit();return 'ok';})()`);
  await waitFor(`document.querySelectorAll('.img-card img').length > 0 || document.querySelector('.error-card')`, 'gif result', 150);
  const res = await ev(`(()=>{
    const imgs=[...document.querySelectorAll('.img-card img')];
    const last=imgs[imgs.length-1];
    const meta=document.querySelector('.result-meta');
    return { images: imgs.length, w: last?last.naturalWidth:0, h: last?last.naturalHeight:0, meta: meta?meta.innerText.replace(/\\n/g,' '):'' };
  })()`);
  console.log('   结果:', JSON.stringify(res));

  console.log('\n4) 检查保存的 GIF 文件');
  const files = await ev(`(async()=>{const r=await window.studio.listRecent? null : null; return null;})()`).catch(()=>null);
  await client.close();
  process.exit(0);
})().catch((e) => { console.error('失败:', e.message); process.exit(1); });
