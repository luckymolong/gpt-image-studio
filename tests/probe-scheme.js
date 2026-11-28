'use strict';
const CDP = require('chrome-remote-interface');

(async () => {
  const c = await CDP({ port: 9222 });
  const { Page, Runtime } = c;
  await Page.enable();
  await Runtime.enable();
  const ev = (e) => Runtime.evaluate({ expression: e, returnByValue: true, awaitPromise: true }).then((r) => r.result.value);

  console.log('1) URL 解析:', await ev(`(()=>{
    try {
      const u = new URL('appfile:///E%3A/test.png');
      return 'OK protocol=' + u.protocol + ' pathname=' + u.pathname + ' host=' + u.host;
    } catch (e) { return 'PARSE FAIL: ' + e.message; }
  })()`));

  console.log('2) 检查 CSP:', await ev(`document.querySelector('meta[http-equiv="Content-Security-Policy"]') ? '有CSP meta' : '无CSP meta'`));

  const r = await ev(`(async()=>{
    const img = new Image();
    img.onload = () => { window.__imgLoad = 'loaded ' + img.naturalWidth + 'x' + img.naturalHeight; };
    img.onerror = () => { window.__imgLoad = 'error'; };
    img.src = 'appfile:///E%3A/%E6%A1%8C%E9%9D%A2/GPTImageStudio-test/GPTImage_2026-11-28_174148_gpt-image-2.6-flare_1.png';
    await new Promise(res => setTimeout(res, 3000));
    return window.__imgLoad || 'no-callback';
  })()`);
  console.log('3) 图片加载结果:', r);

  await c.close();
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
