# 需求说明

项目:Xiaoding Studio(品牌识别与视觉设计工作室)官网新版。双站 dingshuyi.com / wanwenjiao.com 可共用同一份静态文件,Fiverr 账号 dingshuyi。

## 范围
1. 页面:首页(品牌主张、服务、作品、流程、价格档位、FAQ、联系)、关于页、作品详情(弹窗)。
2. 双语:中文 / English,自然表达,无漏译;语言选择记忆,`<html lang>` 随切换。
3. 主题:跟随系统 `prefers-color-scheme`,可手动切换,localStorage 不可用时降级。
4. 作品:仅为概念研究占位卡片,每处明确标注「概念作品 / Concept Work」,不冒充客户项目。
5. 配图全部用 CSS / 内联 SVG,favicon 用内联 SVG。
6. 动效:大字留白网格、轻微动效、滚动 reveal;尊重 `prefers-reduced-motion`。
7. 移动端 375px 不横向溢出。
8. SEO:title、description、canonical、OG、Twitter、JSON-LD(Organization/WebSite),robots.txt、sitemap.xml。
9. 占位符:`{{CONTACT_EMAIL}}`、`{{FIVERR_URL}}`、`{{SITE_URL}}`,README 说明替换位置。

## 约束
- 纯 HTML/CSS/JS,无构建,可直接部署 Cloudflare Pages。
- 禁止外部图片、字体、CDN、统计脚本。
- 不编造评价、获奖、公司规模、交付天数、修改次数等数字承诺;价格档位只给"起"价示例并注明可调整。
- 不留假按钮;表单不假提交(用 mailto,占位符未替换时如实提示),按钮防重复点击。
- 代码注释用中文;不含密钥与真实个人数据。

## 验收
- `python3 -m http.server` 打开各页面完整。
- `node --test test/*.test.js`:中英键集合一致、HTML 中 data-i18n 键均存在、无外部资源引用、JSON-LD 可解析、无固定宽度超限。
- `node --check js/*.js` 通过。
- 真实浏览器布局与 Lighthouse:本环境无 Chrome,标"未验证"。
