'use strict';
const CDP = require('chrome-remote-interface');

(async () => {
  const c = await CDP({ port: 9222 });
  const { Page, Runtime } = c;
  await Page.enable();
  await Runtime.enable();
  const ev = (e) => Runtime.evaluate({ expression: e, returnByValue: true, awaitPromise: true }).then((r) => r.result.value);

  const rows = await ev(`(()=>{
    const imgs = [...document.querySelectorAll('img')];
    return imgs.map(im => {
      const r = im.getBoundingClientRect();
      const inView = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
      return {
        src: im.src,
        w: im.naturalWidth,
        h: im.naturalHeight,
        complete: im.complete,
        loading: im.getAttribute('loading') || '(none)',
        inViewport: inView,
        rect: Math.round(r.width) + 'x' + Math.round(r.height) + '@' + Math.round(r.top),
        cls: im.closest('.history-thumb,.ref-thumb,.img-card,.attach-item')?.className || '(其他)'
      };
    });
  })()`);

  for (const r of rows) {
    console.log((r.w > 0 ? '✓' : '✗') + ' ' + String(r.w).padStart(5) + 'x' + String(r.h).padStart(5) +
      '  lazy=' + r.loading.padEnd(6) + ' inView=' + String(r.inViewport).padEnd(5) +
      ' ' + r.cls.padEnd(16) + ' ' + r.rect + '  ' + r.src.slice(0, 45));
  }

  await c.close();
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
