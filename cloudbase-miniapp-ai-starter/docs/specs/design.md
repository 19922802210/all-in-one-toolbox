# 设计（开源版）/ Design

## 配置机制 / Config
- `config.example.js`：模板，`appid`、`envId` 为占位符（`your-appid-here`、`your-env-id-here`），注释写明去哪里获取。
- `config.js`：用户 `cp config.example.js config.js` 后填写，被 `.gitignore` 忽略。
- `utils/config.js`：统一读取。小程序里 `require` 不存在的文件会抛错，所以先 `try { require('../config.js') }`，失败回退 `require('../config.example.js')`（始终存在，全是占位符）。因此 clone 后不创建 `config.js` 也能编译，并自动进入演示模式。
- 导出 `getEnvId()`、`getAppId()`、`isDemo()`、`isPlaceholder()` 与可注入加载器的 `createConfig(load)`，便于 Node 单测。
- 占位符判定：空值、非字符串、`your-` 开头、含 `<` `>`、`xxx`、`placeholder`、`example` 等。
- 未验证：开发者工具对「try/catch 包裹不存在文件的 require」的编译告警表现（本环境无开发者工具）。

## 应用入口 / App entry
`app.js` 从 `utils/config` 取 `envId` 与 `demo`，写入 `globalData`；演示模式不调用 `wx.cloud.init`。

## 静态检查 / Static check
`scripts/check.js` 规则 6 改为：`config.example.js` 存在；`.gitignore` 含 `config.js`；源码中 `envId`/`appid` 字面量必须是占位符。

## 模块 / Modules
沿用自用版结构：`pages/`（每页 `index.*` + 纯逻辑 `logic.js`）、`components/dl-*`、`custom-tab-bar/`、`utils/`、`services/`（`ai.js` 是唯一 AI 调用入口）、`config/`（模型、模板、预设、工具）、`test/`、`scripts/`。

## 演示模式与双语 / Demo & i18n
由后续任务实现：演示回复、占位图、顶部提示条、示例数据；中英文文案表与语言切换。本步新增的文案先写中文，后续统一国际化。
