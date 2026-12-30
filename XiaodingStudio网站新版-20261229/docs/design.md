# 设计说明

## 文件结构
```
index.html  about.html
css/style.css          主题变量、布局、动效
js/i18n.js             zh/en 字典 + 应用函数(浏览器与 node 均可加载)
js/main.js             主题、语言、reveal、作品弹窗、表单、导航
robots.txt sitemap.xml _headers favicon.svg(内联于 HTML,同时提供文件可选)
test/site.test.js
```

## 国际化
- 元素用 `data-i18n="key"` 设置文本;`data-i18n-attr="aria-label:key;content:key"` 设置属性;title 与 meta description 用 `data-i18n` / `data-i18n-attr`。
- HTML 内预置中文文本作为无 JS 兜底,测试校验其与 zh 字典一致。
- 语言优先级:localStorage > 浏览器语言(zh 开头为中文)> 中文。

## 主题
`<html data-theme="light|dark">`。head 内联小脚本在首屏前设置主题,避免闪烁。手动选择存 localStorage,失败静默。

## 作品
6 个概念作品(虚构品牌名),卡片为静态 HTML + 内联 SVG,`data-work` 指向 id。点击打开 `<dialog>`,内容取自 i18n 键 `work.<id>.*`,图为卡片 SVG 的克隆。弹窗有关闭按钮、Esc、点击遮罩关闭;不支持 dialog 时降级为 `open` 属性。

## 价格
三档示例价(Logo 基础 / 品牌识别 / 完整品牌系统),只写"起"价与"示例,可调整",不写天数与修改次数。

## 联系
表单(称呼、邮箱、需求)提交后拼接 mailto 链接。若 `{{CONTACT_EMAIL}}` 尚未替换,显示"联系邮箱尚未配置"的错误提示,不假装发送。提交后按钮禁用约 2 秒防重复。另提供邮箱与 Fiverr 链接。

## 动效
`.reveal` 元素由 IntersectionObserver 加 `.in`;reduced-motion 下直接显示、无位移动画。无 IO 时直接显示。

## 响应式
mobile-first,容器 `max-width` + `padding`,网格 `auto-fit/minmax(min(100%,Npx),1fr)`,长词 `overflow-wrap:anywhere`,导航在窄屏折叠为可横向换行的菜单。
