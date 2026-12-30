# 更新日志 / Changelog

格式参考 [Keep a Changelog](https://keepachangelog.com/)，版本号遵循语义化版本。

## [Unreleased]

### 第二轮 / Round 2

- 备份导入改为事务式：新数据先写入临时键并逐项读回核对，写提交日志后才替换原数据；暂存失败时原数据不变，替换途中被中断会在下次启动时补完。 / Backup import is now staged and verified before commit; an interrupted import is completed on next launch.
- 最近使用、草稿、用量统计写满时给一次轻提示（同类 60 秒一次）。 / A light notice when recents, drafts or usage can't be saved because storage is full.
- 文案工坊按模板类型取默认温度，编辑页上有说明。 / Copy templates now use a per-type default temperature, shown on the editor page.
- URL 解码默认把 `+` 当空格，可关闭；解码失败时指出位置和原因。 / URL decode treats `+` as a space by default (toggle available) and reports where decoding failed.
- 没有 `wx.getRandomValues` 时拒绝生成密码，不再降级到 `Math.random`。 / The password tool refuses to generate when `wx.getRandomValues` is unavailable instead of falling back to `Math.random`.

语义评审修复，详见 [docs/review-2026-12.md](docs/review-2026-12.md)。 / Fixes from the semantic review.

### 修复 / Fixed

- 流式对话：请求已发出后，即使返回里没有可迭代的 `textStream` 也不再降级调用 `chat()` 重发（避免重复计费），改报新错误码 `E_NO_STREAM`，由用户决定是否重试；只有请求前就确定基础库没有流式接口时才走整段返回。
- 流式对话：收到首块后增加 30 秒空闲超时，超时保留已收到的内容并标注「已中断」；对话页的中断回复仍可复制、收藏。
- 生图：150 秒超时后明确提示服务端可能仍在生成；继续等原请求最多 5 分钟，迟到的图片自动入库并记用量；这期间再点生成会先确认。
- 生图：成功但写入画廊失败时照常显示图片并提示保存失败，可预览。
- 备份：导入时逐项校验会话、消息、收藏、画廊、最近使用、草稿、用量、设置的字段和类型，过滤异常、重复和超出上限的条目并在确认框提示跳过数；全部异常时拒绝导入；画廊路径、远程地址不从备份读取，最近使用只接受 `/pages/` 路径。
- 备份：回滚的清空与写回逐项检查结果，回滚不完整时返回 `rollbackFailed` 和未恢复的 key 并提示用户。
- 配置：envId 格式明显不对或 `config.js` 加载失败时进入演示模式（不调用云端），配置说明页写明原因。
- 界面语言：切换语言时后台页面不再改写前台页面的导航栏标题，回到前台时按当前语言重设自己的标题；文案编辑页的模板名标题同样处理。
- 配置说明页「复制文件名」补上复制结果提示。
- `project.config.json` 的 `packOptions.ignore` 增加 `docs/`、`.github/`、`node_modules/`、`eslint.config.js`、`package*.json`、`*.md`。

### 文档 / Docs

- README 中英文：演示模式触发条件、超时与「已中断」「E_NO_STREAM」「没能写入画廊」排查、备份逐项校验说明、已知问题、自测结果更新；英文版降级提示改为与界面一致的 "Returned in one piece"。
- `CONTRIBUTING.md` 与 README 开发步骤改用 `npm ci`，与 CI 一致。
- `docs/脱敏自查.md` 增加 2026-12 复查（补充 AppID 形态搜索）。
- 新增 `docs/review-2026-12.md` 评审报告。

### 测试 / Tests

- `node --test` 由 328 项增至 360 项（`test/e-review-*.test.js`），4 处旧测试按新行为调整预期。

## [0.1.0] - 2026-12-29

首个开源版本 / First open-source release.

### 新增 / Added

- AI 对话：4 个文本模型、流式输出、多会话、Markdown 渲染、系统提示词预设、复制/重新生成/收藏。
- AI 生图：`hy-image-v3.5-preview`、8 种风格词、5 种尺寸、画廊、保存相册。
- 文案工坊：12 个模板，填空表单与流式生成。
- 工具箱：11 个纯本地工具。
- 演示模式：没有配置环境 ID 时使用预置回复、占位图与示例数据，不调用云端。
- 配置：`config.example.js` 与 `utils/config.js` 统一读取，根目录 `config.js` 被 git 忽略（`.gitignore` 写作 `/config.js`），`utils/config.js` 入库。
- 中英双语界面，设置页可切换并立即生效，英文界面下发给模型的提示词也是英文。
- 浅色、深色、跟随系统主题；自定义 tabBar；数据备份与恢复。
- 开源标配：MIT 许可证、中英文 README、CONTRIBUTING、Issue/PR 模板、GitHub Actions CI、ESLint。
- 静态自检脚本 `scripts/check.js`（12 条规则）与 328 项单元和流程测试。

### 已知问题 / Known issues

见 README「已知问题」。未在微信开发者工具与真机上验证。
