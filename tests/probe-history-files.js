'use strict';
const CDP = require('chrome-remote-interface');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const c = await CDP({ port: 9222 });
  const { Page, Runtime } = c;
  await Page.enable();
  await Runtime.enable();
  const ev = (e) => Runtime.evaluate({ expression: e, returnByValue: true, awaitPromise: true }).then((r) => r.result.value);

  const srcs = await ev(`(()=>{
    return [...document.querySelectorAll('.history-thumb')].map(im => im.src);
  })()`);

  for (const src of srcs) {
    // 从 appfile://img/<encoded> 还原文件路径
    const m = /^appfile:\/\/img\/(.*)$/.exec(src);
    if (!m) { console.log('无法解析:', src); continue; }
    const filePath = decodeURIComponent(m[1]);
    const exists = fs.existsSync(filePath);
    console.log((exists ? '✓' : '✗') + ' 存在=' + exists + '  ' + filePath);
    if (!exists) {
      // 列出目录，看实际文件名
      const dir = path.dirname(filePath);
      if (fs.existsSync(dir)) {
        console.log('     目录内容:', fs.readdirSync(dir).slice(0, 10).join(', '));
      } else {
        console.log('     目录不存在:', dir);
      }
    }
  }

  await c.close();
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
