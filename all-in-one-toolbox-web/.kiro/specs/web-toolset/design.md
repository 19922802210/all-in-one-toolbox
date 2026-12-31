# 设计:综合工具箱（网页版）

## 文件结构
- `index.html`:唯一产物。依次包含 `<style>`、页面骨架、`<script id="qrlib">`(二维码库原样)、`<script id="core">`(纯函数)、`<script id="ui">`(DOM 与事件)。
- `test/*.test.js`:node:test。
- `scripts/check.js`:离线合规检查。

## core 脚本
- 纯函数,不访问 DOM、localStorage、window。以 `var TOOLS = {...}` 暴露:`timestamp`、`json`、`wordcount`、`textlines`、`textcase`、`url`、`base64`、`password`、`daterange`、`unit`、`qrcode`。
- 每个函数返回 `{ ok: true, ... }` 或 `{ ok: false, error: '中文原因' }`,不抛异常。
- 随机数通过参数注入(`rand(n)` 回调),测试可确定;UI 传入基于 `crypto.getRandomValues` 的实现。
- 二维码依赖 `qrcode` 全局,core 中 `TOOLS.qrcode.matrix(text, level)` 返回布尔矩阵;初始化时设置 `qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']`。

## 测试方式
测试用正则提取 `<script id="qrlib">` 与 `<script id="core">` 内容,在 `vm.createContext` 沙箱中依次运行,取出 `TOOLS`。qrlib 末尾的 UMD 包装在沙箱和浏览器里无害,保留。

## UI
- 工具列表数据驱动:每个工具声明 id、名称、渲染函数;导航与面板由列表生成。
- 输入事件 -> 防抖 -> 调 core -> 渲染结果/空/错误。
- 按钮防重复:`guard(btn, fn)` 执行期间设 disabled。
- 主题:`data-theme` 属性 + CSS 变量;跟随系统用 `prefers-color-scheme`。
- 布局:CSS 媒体查询切换底部导航/侧栏。

## 决策
- 单文件而非多文件:满足双击打开、断网可用、便于分发。
- 不使用 eval 或外部库,二维码库是唯一第三方代码。
