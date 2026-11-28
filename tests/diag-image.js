'use strict';
/**
 * 诊断：生成图片后，检查聊天区的图片是否真正加载成功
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

  // 收集控制台错误
  const errors = [];
  Runtime.consoleAPICalled((ev) => {
    if (ev.type === 'error') errors.push(ev.args.map((a) => a.value || a.description).join(' '));
  });
  Runtime.exceptionThrown((ev) => {
    errors.push('EXCEPTION: ' + (ev.exceptionDetails?.exception?.description || ev.exceptionDetails?.text));
  });

  // 重置到新对话
  await evaluate(`(()=>{document.querySelector('#newChatBtn').click();return 'ok';})()`);
  await sleep(400);

  // 生成
  await evaluate(`(()=>{
    const ta=document.querySelector('#prompt');
    ta.value='测试图片显示';
    ta.dispatchEvent(new Event('input',{bubbles:true}));
    document.querySelector('#composer').requestSubmit();
    return 'ok';
  })()`);

  // 等待图片卡片出现
  for (let i = 0; i < 120; i += 1) {
    const has = await evaluate(`document.querySelectorAll('.img-card img').length`);
    if (has > 0) break;
    const err = await evaluate(`document.querySelectorAll('.error-card').length`);
    if (err > 0) {
      console.log('出现错误卡片，内容：');
      console.log(await evaluate(`document.querySelector('.error-card').innerText`));
      break;
    }
    await sleep(300);
  }

  await sleep(800);

  // 检查图片加载状态
  const info = await evaluate(`(()=>{
    const imgs=[...document.querySelectorAll('.img-card img')];
    return imgs.map(im=>({
      src: im.src,
      complete: im.complete,
      naturalWidth: im.naturalWidth,
      naturalHeight: im.naturalHeight,
      currentSrc: im.currentSrc
    }));
  })()`);

  console.log('图片元素数量:', info.length);
  for (const im of info) {
    console.log('---');
    console.log('src       :', im.src);
    console.log('complete  :', im.complete);
    console.log('naturalW/H:', im.naturalWidth + ' x ' + im.naturalHeight);
  }

  // 在页面内测试加载该 URL
  if (info.length) {
    const loadTest = await evaluate(`(async()=>{
      try {
        const r = await fetch(${JSON.stringify(info[0].src)}, {mode:'no-cors'});
        return {ok:true, status:r.status, type:r.type, size:r.headers.get('content-length')};
      } catch(e) { return {ok:false, err:String(e)}; }
    })()`);
    console.log('页面内 fetch 测试:', JSON.stringify(loadTest));
  }

  console.log('\n控制台错误:');
  if (errors.length === 0) console.log('（无）');
  else errors.forEach((e) => console.log('  -', e));

  await client.close();
  process.exit(0);
})().catch((e) => {
  console.error('诊断失败:', e.message);
  process.exit(1);
});
