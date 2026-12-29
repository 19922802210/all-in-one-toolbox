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
**演示模式 / Demo mode**（已实现 / implemented）

- 判定：`utils/config.isDemo()`，环境 ID 为空或占位符即演示模式。`services/ai.js` 在演示模式下不调用云开发：`stream`/`chat` 返回 `services/demo.js` 选出的预置回复（打字机分块输出，可停止，重新生成轮转到下一条），`image` 返回 `assets/demo/` 下的本地 PNG 占位图（由 `scripts/gen-demo-assets.js` 生成，无第三方素材），演示调用不计入用量。
  Detection: `utils/config.isDemo()`. In demo mode `services/ai.js` never calls CloudBase: chat streams a canned reply in chunks (stoppable, regenerate rotates), image returns a local PNG placeholder, and nothing is counted as usage.
- 回复选择：按最后一条用户消息匹配，文案模板提示词命中模板结果，含代码关键词返回代码块，其余通用回复轮转；提问不含中文时回英文。
  Reply choice: copy-template prompts get their own result, code keywords get a code block, other input rotates general replies. Input without CJK characters gets English.
- 示例数据：`services/demo.seed` 在演示模式首次启动预置 3 个会话和 4 张图片，带 `demo: true`。只有「没有 `demoSeeded` 标记且没有任何会话和图片」才预置，不覆盖用户数据；配置说明页可一键清除。
  Seed data: 3 sessions and 4 images flagged `demo: true`, written only when no data exists. The setup page can clear them.
- 界面：`components/demo-banner` 提示条（首页、对话、生图、文案工坊、工具箱、我的）点击进入 `pages/setup/index` 配置说明页。
- 文案集中在 `config/demo.js`（`UI.zh` / `UI.en`、演示回复、示例会话），页面不写死，后续 i18n 直接抽取。语言暂按系统语言（`detectLang`）选择。

**中英文界面切换 / Full UI i18n**：未实现，留给下一步（FEAT-003）。Not done yet, planned for the next step.
