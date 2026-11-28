'use strict';
const CDP = require('chrome-remote-interface');

(async () => {
  const c = await CDP({ port: 9222 });
  const { Page, Runtime } = c;
  await Page.enable();
  await Runtime.enable();
  const ev = (e) => Runtime.evaluate({ expression: e, returnByValue: true, awaitPromise: true }).then((r) => r.result.value);

  const variants = [
    'appfile:///test.png',
    'appfile:///C:/test.png',
    'appfile:///E:/test.png',
    'appfile:///E%3A/test.png',
    'appfile:/test.png',
    'appfile://test.png',
    'appfile:///C%3A/test.png',
    'file:///E:/test.png',
    'file:///E%3A/test.png',
  ];

  for (const v of variants) {
    const res = await ev(`(()=>{
      try {
        const u = new URL(${JSON.stringify(v)});
        return 'OK   protocol=' + u.protocol + ' host=' + JSON.stringify(u.host) + ' path=' + JSON.stringify(u.pathname);
      } catch (e) { return 'FAIL ' + e.message; }
    })()`);
    console.log(v.padEnd(28), '->', res);
  }

  await c.close();
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
