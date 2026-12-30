# 设计说明

## 文件结构
```
index.html  about.html  404.html
css/style.css          主题变量、布局、动效
js/i18n.js             zh/en 字典 + 应用函数(浏览器与 node 均可加载)
js/boot.js             <head> 内同步执行:主题、首屏语言(避免闪烁)
js/main.js             主题、语言、reveal、作品弹窗、表单、导航
robots.txt sitemap.xml _headers(favicon 为内联 data URI SVG,无单独文件)
tools/sync-fallback.js 从 zh 字典同步 HTML 兜底文本
test/site.test.js      静态检查
test/dom.test.js       jsdom 行为测试(无 jsdom 时跳过)
```

## 国际化
- 元素用 `data-i18n="key"` 设置文本;`data-i18n-attr="aria-label:key;content:key"` 设置属性;title 与 meta description 用 `data-i18n` / `data-i18n-attr`。
- HTML 内预置中文文本作为无 JS 兜底,测试校验其与 zh 字典一致。
- 语言优先级:localStorage > 浏览器语言(zh 开头为中文)> 中文。
- 非中文首屏:boot.js 先写 `<html lang>` 并加 `i18n-wait`(隐藏 body),字典套用后移除;DOMContentLoaded 与 3 秒超时兜底。
- 单 URL 双语(JS 切换),不写 hreflang。

## 主题
`<html data-theme="light|dark">`。`js/boot.js` 在 head 中、样式表之前同步执行,首屏前设置主题,避免闪烁(外部文件,CSP 不需要 'unsafe-inline')。手动选择存 localStorage,失败静默。无 JS 时 html 上没有 data-theme,CSS 用 `prefers-color-scheme` 兜底。

## 作品
6 个概念作品(虚构品牌名),卡片为静态 HTML + 内联 SVG,`data-work` 指向 id。卡片为 `<article>`,内含「查看详情」按钮(伪元素铺满卡片,整卡可点)。点击打开 `<dialog>`,内容取自 i18n 键 `work.<id>.*`,图为卡片 SVG 的克隆。弹窗有关闭按钮、Esc、点击遮罩关闭(按下与松开都在框外才算);关闭后焦点回到触发按钮。不支持 dialog 时降级为 `open` 属性并手动处理 Esc。

## 价格
三档示例价(Logo 基础 / 品牌识别 / 完整品牌系统),只写"起"价与"示例,可调整",不写天数与修改次数。

## 联系
表单(称呼、邮箱、需求)提交后拼接 mailto 链接。若 `{{CONTACT_EMAIL}}` 尚未替换,显示"联系邮箱尚未配置"的错误提示,不假装发送。提交后按钮禁用约 2.5 秒防重复。另提供邮箱与 Fiverr 链接;二者未配置时点击不跳转,就近提示。

## 动效
`.reveal` 只在 main.js 给 `<html>` 加上 `reveal-on` 后才隐藏,由 IntersectionObserver 加 `.in`;首屏内元素直接显示。reduced-motion、无 IO、脚本失败时不加 `reveal-on`,内容始终可见。

## 响应式
mobile-first,容器 `max-width` + `padding`,网格 `auto-fit/minmax(min(100%,Npx),1fr)`,长词 `overflow-wrap:anywhere`,导航在 ≤820px 折叠为「菜单」;≤520px 时语言、主题按钮也收进菜单,顶栏只剩品牌和菜单按钮,保持一行(60px),锚点偏移 `scroll-padding-top: 76px`。中文大标题按字数单独设字号下限,避免末字单独换行。作品 SVG 用 `.f-c1`、`.s-c2` 等 class 着色,不在呈现属性里写 `var()`。社交分享图 `assets/og.png` 由 `tools/og-image.js` 生成。
