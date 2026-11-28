'use strict';
const CDP = require('chrome-remote-interface');

(async () => {
  const c = await CDP({ port: 9222 });
  const { Page, Runtime } = c;
  await Page.enable();
  await Runtime.enable();
  const ev = (e) => Runtime.evaluate({ expression: e, returnByValue: true, awaitPromise: true }).then((r) => r.result.value);

  const variants = [
    'appfile://img/E:/test.png',
    'appfile://img/E%3A/test.png',
    'appfile://img/test.png',
    'appfile://local/E:/test.png',
    'appfile://local/E%3A/test.png',
    'appfile://assets/E:/test.png',
    'appfile://E:/test.png',
    'appfile://E%3A/test.png',
  ];

  for (const v of variants) {
    const res = await ev(`(()=>{
      try {
        const u = new URL(${JSON.stringify(v)});
        return 'OK   host=' + JSON.stringify(u.host) + ' path=' + JSON.stringify(u.pathname);
      } catch (e) { return 'FAIL ' + e.message; }
    })()`);
    console.log(v.padEnd(32), '->', res);
  }

  await c.close();
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
