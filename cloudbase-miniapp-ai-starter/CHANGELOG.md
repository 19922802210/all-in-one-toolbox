# 更新日志 / Changelog

格式参考 [Keep a Changelog](https://keepachangelog.com/)，版本号遵循语义化版本。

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
- 静态自检脚本 `scripts/check.js`（12 条规则）与 325 项单元和流程测试。

### 已知问题 / Known issues

见 README「已知问题」。未在微信开发者工具与真机上验证。
