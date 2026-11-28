'use strict';
const CDP = require('chrome-remote-interface');

(async () => {
  const c = await CDP({ port: Number(process.env.CDP_PORT || 9222) });
  const { Page, Runtime } = c;
  await Page.enable();
  await Runtime.enable();
  const ev = (e) => Runtime.evaluate({ expression: e, returnByValue: true, awaitPromise: true }).then((r) => r.result.value);

  const result = await ev(`(async()=>{
    const imgs = [...document.querySelectorAll('img')];
    const rows = [];
    for (const im of imgs) {
      // 等待加载完成
      if (!im.complete) await new Promise(r => { im.onload = im.onerror = r; setTimeout(r, 3000); });
      rows.push({
        src: im.src.slice(0, 60) + (im.src.length > 60 ? '...' : ''),
        w: im.naturalWidth,
        h: im.naturalHeight,
        ok: im.naturalWidth > 0
      });
    }
    return rows;
  })()`);

  console.log('页面上图片元素共 ' + result.length + ' 个：');
  let allOk = true;
  for (const r of result) {
    console.log((r.ok ? '  ✓' : '  ✗') + '  ' + r.w + 'x' + r.h + '  ' + r.src);
    if (!r.ok) allOk = false;
  }
  console.log(allOk ? '\n全部图片加载成功 ✓' : '\n存在加载失败的图片 ✗');

  await c.close();
  process.exit(allOk ? 0 : 1);
})().catch((e) => { console.error(e.message); process.exit(1); });
