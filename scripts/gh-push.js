'use strict';
/**
 * 创建 GitHub 仓库（如不存在）并推送当前仓库。
 *
 * 令牌通过环境变量 GH_TOKEN 传入，避免出现在命令行参数里。
 * 用法：
 *   GH_TOKEN=xxxxxx node scripts/gh-push.js <仓库名> [是否私有: private|public]
 */

const { execFileSync } = require('node:child_process');

const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const repoName = process.argv[2];
const isPrivate = (process.argv[3] || 'private').toLowerCase() !== 'public';

if (!TOKEN) {
  console.error('缺少 GH_TOKEN 环境变量');
  process.exit(1);
}
if (!repoName) {
  console.error('缺少仓库名参数，例如：node scripts/gh-push.js gpt-image-studio');
  process.exit(1);
}

const API = 'https://api.github.com';

async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'gpt-image-studio-setup',
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText}: ${(body && body.message) || text}`);
  }
  return body;
}

(async () => {
  const owner = await api('/user').catch((err) => {
    console.error('令牌无效或无权限：', err.message);
    process.exit(1);
  }).then((u) => u.login);
  console.log('已登录 GitHub 账号：', owner);

  const fullName = `${owner}/${repoName}`;

  let repo;
  try {
    repo = await api(`/repos/${fullName}`);
    console.log(`仓库已存在：${fullName}（${repo.private ? '私有' : '公开'}）`);
  } catch (err) {
    if (err.message.startsWith('404')) {
      console.log(`正在创建仓库 ${fullName}（${isPrivate ? '私有' : '公开'}）...`);
      repo = await api('/user/repos', {
        method: 'POST',
        body: JSON.stringify({
          name: repoName,
          private: isPrivate,
          description: '基于 OpenAI GPT Image 系列模型的 Windows 桌面绘图工具',
          auto_init: true,
        }),
      });
      console.log('仓库创建成功，已自动初始化 README 提交');
    } else {
      throw err;
    }
  }

  // 若仓库由 auto_init 生成了默认 README，先拉取再推送，避免非快进拒绝
  const remote = repo.clone_url;
  try {
    execFileSync('git', ['fetch', 'origin', 'main'], { stdio: 'inherit' });
  } catch {
    console.log('（远端暂无可拉取的 main 分支，忽略）');
  }

  execFileSync('git', ['remote', 'set-url', 'origin', remote], { stdio: 'inherit' });
  console.log('远端地址：', remote);

  execFileSync('git', ['push', '-u', 'origin', 'main'], { stdio: 'inherit' });
  console.log(`\n推送完成：https://github.com/${fullName}`);
})().catch((err) => {
  console.error('推送失败：', err.message);
  process.exit(1);
});