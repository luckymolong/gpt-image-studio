'use strict';
/**
 * 打包 Windows 单文件夹版（无需安装，双击 GPT Image Studio.exe 即可使用）
 * 运行：npm run package
 *
 * 说明：Windows 下 electron-packager 会在临时目录复制源码，
 * 杀毒/索引服务偶尔会短暂锁定文件导致清理时 EPERM。
 * 这里隔离临时目录、自动重试，并在 staging 已完整时手动收尾。
 */

const path = require('node:path');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const packager = require('@electron/packager');

/** Windows 下用 rd /s /q 删除目录树：对杀软/索引短暂锁定的文件更稳 */
function rmTree(dir) {
  if (!fs.existsSync(dir)) return;
  try {
    execFileSync('cmd.exe', ['/d', '/c', 'rd', '/s', '/q', dir], { stdio: 'ignore' });
  } catch { /* 忽略 */ }
  if (fs.existsSync(dir)) {
    // 目录句柄被占用时 rd 会失败；先重命名再删通常能绕过
    const renamed = `${dir}-del-${Date.now()}`;
    try {
      fs.renameSync(dir, renamed);
      execFileSync('cmd.exe', ['/d', '/c', 'rd', '/s', '/q', renamed], { stdio: 'ignore' });
    } catch { /* 忽略 */ }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * packager 因 EPERM 中断时，staging 往往已完整（exe + app.asar 都在）。
 * 找到完整的 staging，删掉残留 app 目录、改名 exe、移动到 dist，完成收尾。
 */
async function recoverStaging(root, tmpdir, err) {
  if (!err || err.code !== 'EPERM') return null;
  const epDir = path.join(tmpdir, 'electron-packager');
  if (!fs.existsSync(epDir)) return null;

  const candidates = fs.readdirSync(epDir)
    .filter((n) => n.startsWith('tmp-'))
    .map((n) => path.join(epDir, n))
    .filter((p) => fs.existsSync(path.join(p, 'electron.exe')) && fs.existsSync(path.join(p, 'resources', 'app.asar')));
  if (!candidates.length) return null;

  const staging = candidates[candidates.length - 1];
  console.log('检测到完整 staging，手动收尾：', staging);

  // 残留的未打包 app 目录（asar 已生成，它只是待清理的副本）
  rmTree(path.join(staging, 'resources', 'app'));

  // exe 改名为产品名
  const exeSrc = path.join(staging, 'electron.exe');
  const exeDst = path.join(staging, 'GPT Image Studio.exe');
  if (fs.existsSync(exeSrc) && !fs.existsSync(exeDst)) fs.renameSync(exeSrc, exeDst);

  // 移动到 dist
  const finalPath = path.join(root, 'dist', 'GPT Image Studio-win32-x64');
  rmTree(finalPath);
  fs.mkdirSync(path.dirname(finalPath), { recursive: true });
  fs.renameSync(staging, finalPath);

  rmTree(tmpdir);
  return [finalPath];
}

async function buildOnce(root, attempt) {
  // 不用系统临时目录（受限环境下清理会 EPERM），也不能放项目内（会被当成
  // “复制到自身子目录”）。放在项目的兄弟目录，随用随删。
  const tmpdir = path.join(path.dirname(root), `.gis-pack-tmp-${process.pid}-${attempt}`);
  rmTree(tmpdir);
  fs.mkdirSync(tmpdir, { recursive: true });

  let appPaths;
  try {
    appPaths = await packager({
      dir: root,
      out: path.join(root, 'dist'),
      tmpdir,
      name: 'GPT Image Studio',
      platform: 'win32',
      arch: 'x64',
      asar: true,
      // 运行时只依赖 Node 内置模块，不需要 node_modules；
      // 关闭 prune 可避免 npm 修剪留下的空目录在删除时被杀软锁定（EPERM）。
      prune: false,
      overwrite: true,
      icon: path.join(root, 'build', 'icon.ico'),
      // 用函数形式：fs-extra 对“目录本身”传入的路径没有尾分隔符，
      // 正则若要求 (\/|\\) 会漏掉目录本身，导致空目录被复制、后续删除时 EPERM。
      ignore: (file) => {
        const name = file.replace(/\\/g, '/');
        return (
          /^\/(dist|shots|demo-output|tests|build|_probe|\.git|\.pack-tmp|node_modules)(\/|$)/.test(name) ||
          /^\/el\d+\.(err|out)\.txt$/.test(name) ||
          /\.md$/.test(name) ||
          /^\/package-lock\.json$/.test(name)
        );
      },
    });
  } catch (err) {
    const recovered = await recoverStaging(root, tmpdir, err);
    if (recovered) return recovered;
    throw err;
  }

  // 清理临时目录（失败不影响结果）
  rmTree(tmpdir);
  return appPaths;
}

(async () => {
  const root = path.resolve(__dirname, '..');
  console.log('正在打包 GPT Image Studio ...');

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const appPaths = await buildOnce(root, attempt);
      for (const appPath of appPaths) console.log('打包完成：', appPath);
      return;
    } catch (err) {
      lastErr = err;
      console.warn(`第 ${attempt} 次打包失败：${err.code || ''} ${err.message}`);
      // 清理可能残留的 dist，避免半成品
      rmTree(path.join(root, 'dist'));
      await sleep(6000);
    }
  }
  console.error('打包失败：', lastErr);
  process.exit(1);
})();
