# Xiaoding Studio 网站(新版)

品牌识别与视觉设计工作室的纯静态展示站(HTML/CSS/JS),无构建、无外部依赖、无外部资源。中英双语。

## 功能清单

- 首页:品牌主张、服务、作品区、流程、价格档位、FAQ、联系
- 关于页 `about.html`;`404.html`(noindex,Cloudflare Pages 用它返回真正的 404)
- 作品:6 个虚构品牌的 CSS/SVG 概念作品卡片,全部标注「概念作品 / Concept Work」,点击用 `<dialog>` 弹窗看详情
- 中英双语(`js/i18n.js` 字典),语言记忆(localStorage,不可用时降级为不记忆),同步更新 `<html lang>`;`js/boot.js` 在首屏前确定语言,英文访客不会先看到中文
- 深浅主题:跟随 `prefers-color-scheme`(无 JS 时也生效),可手动切换并记忆
- 滚动 reveal(IntersectionObserver),尊重 `prefers-reduced-motion`;脚本失败或不支持时内容照常显示
- 联系表单:用 `mailto:` 打开邮件客户端,不假提交;提交后按钮短暂禁用防重复点击
- SEO:title、description、canonical、Open Graph、Twitter Card、JSON-LD(Organization、WebSite,无评价/评分/获奖)、`robots.txt`、`sitemap.xml`
- `_headers`:Cloudflare Pages 安全响应头(CSP 不含 `'unsafe-inline'`,页面没有内联脚本和内联样式)
- favicon 使用内联 SVG

## 运行方法

```bash
cd XiaodingStudio网站新版-20261229
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000/
```

也可直接双击 `index.html` 打开,但建议用本地服务器。

测试与语法检查(需要 Node.js 18+,无需安装依赖):

```bash
node --test test/*.test.js          # 静态检查;jsdom 行为测试自动跳过
NODE_PATH=/path/to/node_modules node --test test/*.test.js   # 有 jsdom 时连行为测试一起跑
node --check js/*.js
```

改了 `js/i18n.js` 的中文后,运行 `node tools/sync-fallback.js` 把 HTML 里的无 JS 兜底文本同步过去(测试会检查二者一致)。

## 部署到 Cloudflare Pages

1. 先按下表替换占位符。
2. 把本文件夹推到 Git 仓库,在 Cloudflare Pages 新建项目并连接该仓库。
3. 构建命令留空,输出目录设为本文件夹(或仓库根,取决于仓库结构)。
4. 绑定自定义域名(计划为 dingshuyi.com / wanwenjiao.com)。两站部署同一份文件时,`{{SITE_URL}}` 两边都填**同一个主域名**,让 canonical 都指向主域名,避免搜索引擎把两站当成重复内容;更好的做法是把另一个域名 301 跳转到主域名。
5. `_headers` 会被 Cloudflare Pages 自动识别。CSP 为 `script-src 'self'; style-src 'self'`:以后加代码时不要写内联 `<script>`、`<style>`、`style=""` 或 `onclick=`,否则会被拦截(测试会检查)。
6. Cloudflare Pages 会把 `/about.html` 308 跳转到 `/about`,所以 canonical、og:url、sitemap 写的是 `/about`;站内链接仍写 `about.html`,方便本地直接打开。
7. 输出目录如果就是本文件夹,`test/`、`docs/`、`tools/` 也会被公开访问(内容不敏感)。介意的话可以只发布页面与 `css/`、`js/`。

## 占位符替换位置

上线前全局替换。当前站点内未替换时:邮箱显示"尚未配置"类错误且不打开邮件,Fiverr 链接点击不跳转并提示。

| 占位符 | 含义 | 出现位置 |
|---|---|---|
| `{{SITE_URL}}` | 站点主域名根地址,如 `https://example.com`(末尾不带 `/`) | `index.html`、`about.html`(canonical、og:url、JSON-LD 的 url 与 @id,各 11 处)、`robots.txt`(1 处)、`sitemap.xml`(2 处) |
| `{{CONTACT_EMAIL}}` | 联系邮箱 | `index.html`(JSON-LD email、联系区 mailto 与显示文本)、`about.html`(JSON-LD email) |
| `{{FIVERR_URL}}` | Fiverr 主页链接 | `index.html`(JSON-LD sameAs、联系区链接)、`about.html`(JSON-LD sameAs) |

查找命令:`grep -rn "{{" --include=*.html --include=*.txt --include=*.xml .`
(`test/site.test.js` 与 `docs/`、`进度.md` 里也出现占位符字样,仅为说明,不必替换。)

注意:替换后 `test/site.test.js` 中"占位符存在"的断言会失败,这是预期的;替换只在部署分支做,或之后调整该测试。

## 价格示例需修改

页面价格为示例数值:Logo 基础 $150 起、品牌识别 $480 起、完整品牌系统 $1,200 起,页面上注明"示例,可调整"。这些数字并非真实报价,上线前请按实际调整(同时改 `js/i18n.js` 与 `index.html` 中对应文本,二者需一致,测试会检查)。
作品也是虚构概念作品,不是真实客户案例。

## 备份

站点是纯静态页面,没有用户数据、数据库或后台。联系表单不向服务器提交。localStorage 只存语言与主题偏好。备份只需保留 Git 仓库。

## 已知问题

2026-12 评审的完整清单见 `docs/review-2026-12.md`。仍未解决的:

- 未在真实浏览器中验证布局(含 375px 顶栏是否一行、无横向溢出),只做了 CSS 层面自查与估算。
- `<dialog>`、`:has()` 卡片焦点描边、reveal 观感在各浏览器的表现未实测;CSP 在 Cloudflare Pages 上的实际效果未实测(上线后请看控制台有无 CSP 报错)。
- 作品 SVG 在呈现属性里用了 `var(--c1)` 等 CSS 变量,主流浏览器支持,但未真机确认。
- 没有 og:image(不引用外部图,社交预览需位图,待有真实素材)。
- 单 URL 双语:搜索引擎基本只会收录中文版;如需英文收录,要拆出独立的英文 URL 再配 hreflang。
- 价格、作品为示例;邮箱、Fiverr、域名为占位符。

## 后续方向

- 有真实作品与授权后替换概念作品。
- 增加 og:image 与真实截图。
- 在真机与 Safari / Firefox 上验收;上线后用真实域名再跑一次 Lighthouse。
- 联系表单可接入 Cloudflare Pages Functions 或第三方表单服务(需另行评估隐私与外部资源)。

## 自测结果(如实)

2026-12 评审后:
- `node --test test/*.test.js`:42 项,28 通过、14 跳过(jsdom 行为测试,未设 NODE_PATH 时跳过)、0 失败。
- `NODE_PATH=/opt/kiro-agent/node_modules node --test test/*.test.js`:42 项全部通过。新增覆盖:CSP 与内联脚本/样式、脚本加载顺序、reveal 兜底、按钮结构与可访问名、两套主题文字对比度 ≥4.5:1、canonical/og/sitemap/JSON-LD 一致、404 页、中文全角标点、HTML 兜底同步、禁用夸大/误译词、移动端顶栏与锚点偏移;jsdom 下验证英文首屏、localStorage 抛错、主题记忆、reveal 在无 IO/减少动效/脚本失败时可见、弹窗焦点与遮罩点击、降级 Esc、菜单 Esc、占位链接拦截、表单校验与 mailto 编码。
- `node --check js/*.js` 通过。

### Lighthouse 分数(2026-12-30 实测)

后来在环境里找到了 Playwright 自带的无头 Chromium(chrome-headless-shell 1232),用 Lighthouse 13.9.1 对本地静态服务器实测首页:

| 条件 | 性能 | 无障碍 | 最佳实践 | SEO |
|---|---|---|---|---|
| 移动端,占位符原样 | 100 | 100 | 100 | 83 |
| 桌面端,占位符原样 | 100 | 100 | 100 | 83 |
| 移动端,`{{SITE_URL}}` 换成 `https://example.com`(临时副本) | 100 | 100 | 100 | 100 |

- SEO 83 的两项扣分都来自占位符:`canonical` 不是绝对地址、`robots.txt` 的 Sitemap 地址无效。替换成真实域名后为 100。
- 本地服务器没有 `_headers` 里的缓存头和压缩,线上 Cloudflare Pages 的性能分可能略有不同。
- 只测了首页;关于页未单独跑分。

### 真实浏览器检查(无头 Chromium)

- 首页、关于页在 375 / 768 / 1440 宽度、浅色 / 深色下逐屏截图,均无横向溢出,控制台无报错,无 404 请求。
- 375 宽度下顶栏分两行(品牌与 Menu 一行,语言与主题按钮一行),不溢出但占高约 88px,留待界面打磨轮优化。
- 截图时 reveal 只在元素进入视口后出现,`fullPage` 截图会把未进视口的区块拍成空白,这是截图方式造成的,逐屏截图正常。
- 仍未验证:Safari / Firefox、真机触屏、`<dialog>` 在旧浏览器的表现。

首版(评审前)记录:
- `node --test test/*.test.js` 16 项通过:zh/en 键集合一致、英文不含中文、data-i18n 键均存在、HTML 预置中文与字典一致、无外部资源引用、JSON-LD 可解析且无评价字段、meta/OG/Twitter/canonical 齐全、占位符只在预期文件(index.html、about.html、robots.txt、sitemap.xml)、站内链接与锚点目标存在、CSS 无超 375px 固定宽度、button 均有 type。
- `node --check js/*.js` 通过。
- jsdom 冒烟(一次性脚本,未入库):语言切换、弹窗开关、主题切换、未配置邮箱时的表单错误。
- `python3 -m http.server` 下各文件返回 200。

未验证:
- Lighthouse:首版时未找到浏览器,没有分数。2026-12-30 已补测,分数见上方「Lighthouse 分数」。
- 真实浏览器渲染、375px 实际布局、`<dialog>` 兼容性、reveal 观感。

降级:首版因无浏览器只做了静态检查加 jsdom 冒烟;现已补无头 Chromium 实测,真机仍未验证。
