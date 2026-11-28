'use strict';
/**
 * 打包 Windows 单文件夹版（无需安装，双击 GPT Image Studio.exe 即可使用）
 * 运行：npm run package
 */

const path = require('node:path');
const packager = require('@electron/packager');

(async () => {
  const root = path.resolve(__dirname, '..');
  console.log('正在打包 GPT Image Studio ...');

  const appPaths = await packager({
    dir: root,
    out: path.join(root, 'dist'),
    name: 'GPT Image Studio',
    platform: 'win32',
    arch: 'x64',
    asar: true,
    prune: true,
    overwrite: true,
    icon: path.join(root, 'build', 'icon.ico'),
    ignore: [
      /^dist(\/|\\)/,
      /^shots(\/|\\)/,
      /^demo-output(\/|\\)/,
      /^tests(\/|\\)/,
      /^build\/make_icon\.py$/,
      /^el\d+\.(err|out)\.txt$/,
      /^_probe(\/|\\)/,
      /^\.git(\/|\\)/,
      /\.md$/,
      /^package-lock\.json$/,
    ],
  });

  for (const appPath of appPaths) {
    console.log('打包完成：', appPath);
  }
})().catch((err) => {
  console.error('打包失败：', err);
  process.exit(1);
});