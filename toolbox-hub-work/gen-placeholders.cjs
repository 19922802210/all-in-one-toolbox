// 生成/重写 B 阶段占位页。只覆盖仍含“占位页”标记或本次新生成的页面
const fs = require('fs');
const path = require('path');
process.chdir(path.join(__dirname, '..', 'all-in-one-toolbox'));
const app = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const names = { home: '首页', chat: 'AI 对话', image: 'AI 生图', mine: '我的', copy: '文案工坊', 'copy/editor': '填写模板', favorites: '收藏', usage: '用量统计', about: '关于', settings: '设置', backup: '数据备份', tools: '工具箱' };
const tools = require(path.resolve('config/tools.js')).TOOLS;
const tabs = app.tabBar.list.map((t) => t.pagePath);
let n = 0;
for (const page of app.pages) {
  const jsFile = `${page}.js`;
  if (fs.existsSync(jsFile) && !fs.readFileSync(jsFile, 'utf8').includes('createPage({')) continue;
  const tool = tools.find((t) => t.path === '/' + page);
  const title = tool ? tool.name : names[page.replace(/^pages\//, '').replace(/\/index$/, '')];
  const tab = tabs.indexOf(page);
  const up = '../'.repeat(page.split('/').length - 1);
  fs.mkdirSync(path.dirname(page), { recursive: true });
  const files = {
    js: `// 占位页：由对应任务组替换\nconst { createPage } = require('${up}utils/page');\n\ncreatePage({${tab >= 0 ? ` tabIndex: ${tab} ` : ''}});\n`,
    json: JSON.stringify({ navigationBarTitleText: title }) + '\n',
    wxml: `<view class="page {{themeClass}}">\n  <view class="page-inner${tab >= 0 ? ' has-tabbar' : ''}">\n    <dl-empty theme="{{theme}}" icon="wand" title="${title}" desc="开发中" />\n  </view>\n  <dl-toast id="dl-toast" />\n  <dl-menu id="dl-menu" />\n  <dl-loading id="dl-loading" mode="overlay" theme="{{theme}}" />\n</view>\n`,
    wxss: `/* ${title} */\n`
  };
  for (const [ext, text] of Object.entries(files)) {
    fs.writeFileSync(`${page}.${ext}`, text);
    n++;
  }
}
console.log('written', n);
