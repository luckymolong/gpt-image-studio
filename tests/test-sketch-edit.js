'use strict';
/** 验证：在已有图片上用画板标注改图 */
const CDP = require('chrome-remote-interface');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const timeout = (p, ms, label) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout ' + label)), ms))]);

(async () => {
  const client = await timeout(CDP({ port: 9222 }), 8000, 'connect');
  const { Page, Runtime } = client;
  await Page.enable(); await Runtime.enable();
  await Page.bringToFront().catch(() => {});

  const errors = [];
  Runtime.exceptionThrown((e) => errors.push(e.exceptionDetails?.exception?.description || e.exceptionDetails?.text));
  Runtime.consoleAPICalled((e) => { if (e.type === 'error') errors.push(e.args.map(a => a.value || a.description).join(' ')); });

  const ev = async (expression) => {
    const res = await timeout(Runtime.evaluate({ expression, awaitPromise: true, returnByValue: true }), 25000, 'eval');
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  };
  const waitFor = async (expr, label, max = 100) => {
    for (let i = 0; i < max; i++) { if (await ev(`Boolean(${expr})`)) return; await sleep(300); }
    throw new Error('等待超时: ' + label);
  };

  // 回到 PNG 并生成一张图
  await ev(`(async()=>{ await window.studio.setConfig({ outputFormat: 'png' }); return 'ok'; })()`);
  await ev(`location.reload()`);
  await sleep(2500);
  await waitFor(`document.querySelector('#chips')`, 'reload');
  await ev(`document.querySelector('#newChatBtn').click()`);
  await sleep(400);
  await ev(`(()=>{const t=document.querySelector('#prompt');t.value='a red apple on a table';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#composer').requestSubmit();return 'ok';})()`);
  await waitFor(`document.querySelectorAll('.img-card img').length > 0`, 'image', 150);
  await sleep(800);

  console.log('1) 点击图片卡片的「画板改图」按钮');
  const clicked = await ev(`(()=>{
    const btns=[...document.querySelectorAll('.img-card .card-action')];
    const b=btns.find(x=>(x.title||'').includes('画板改图'));
    if(!b) return 'NOT_FOUND:'+btns.map(x=>x.title).join('|');
    b.click(); return 'ok';
  })()`);
  console.log('   ', clicked);

  await waitFor(`document.querySelector('.sketch-canvas')`, 'sketch open');
  await sleep(1500); // 等底图加载

  const canvasState = await ev(`(()=>{
    const c=document.querySelector('.sketch-canvas');
    const ctx=c.getContext('2d');
    const d=ctx.getImageData(0,0,c.width,c.height).data;
    let nonWhite=0;
    for(let i=0;i<d.length;i+=4){ if(d[i]<240||d[i+1]<240||d[i+2]<240) nonWhite++; }
    return { w:c.width, h:c.height, nonWhite };
  })()`);
  console.log('   画布:', JSON.stringify(canvasState), '（nonWhite>0 说明底图已绘制）');

  // 画一笔标注
  const drew = await ev(`(()=>{
    const c=document.querySelector('.sketch-canvas');
    const r=c.getBoundingClientRect();
    const toC=(x,y)=>({clientX:r.left+x*r.width/c.width, clientY:r.top+y*r.height/c.height});
    const p=toC(c.width/2, c.height/2);
    c.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,...p}));
    window.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:p.clientX+80,clientY:p.clientY+40}));
    window.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
    return 'drawn';
  })()`);
  console.log('   标注:', drew);

  console.log('\n2) 尝试导出（关键：canvas.toDataURL 不能因跨源污染抛错）');
  const exported = await ev(`(()=>{
    try {
      const c=document.querySelector('.sketch-canvas');
      const url=c.toDataURL('image/png');
      return { ok:true, len:url.length };
    } catch(e) { return { ok:false, err:String(e) }; }
  })()`);
  console.log('   toDataURL:', JSON.stringify(exported));

  await ev(`[...document.querySelectorAll('.sketch-foot-actions .btn')].find(b=>b.textContent.includes('生成')).click()`);
  await waitFor(`document.querySelectorAll('.attach-item').length > 0`, 'attachment', 60);
  console.log('   参考图数量:', await ev(`document.querySelectorAll('.attach-item').length`));
  console.log('   提示词占位:', await ev(`document.querySelector('#prompt').placeholder`));

  console.log('\n3) 控制台错误');
  console.log(errors.length ? errors.slice(0,5).join('\n') : '   （无）');

  await client.close();
  process.exit(0);
})().catch((e) => { console.error('失败:', e.message); process.exit(1); });
