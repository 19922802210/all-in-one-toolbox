# 三个版本与私有精装版 / Three editions and the private deluxe edition

同一仓库里有三个版本，共用同一套原生 WXML/WXSS/JS，无构建、无 npm 运行时依赖：

| 版本 / Edition | 位置 / Where | 内容 / What's in it |
|---|---|---|
| 精装版（公开）/ Deluxe (public) | `all-in-one-toolbox/` | 公开工具箱整体：对话（附件、图片、画图模式、导出、收藏、会话管理）、生图、文案工坊、单位换算、字数统计、货币换算、拍照识字、拍照翻译、收藏、用量、设置（浅色/深色/跟随系统 + 中英双语）、关于；云函数 `cloudfunctions/document-bridge` |
| 简洁版 / Lite | `all-in-one-toolbox-lite/` | 只要对话 + 生图：单页对话，支持照片/图片与 Excel/Word/PDF 经云函数互发，生图从对话框调用并把结果发回对话；同样中英双语与三档主题 |
| 私有精装版 / Private deluxe | 由脚本导出到你自己的私有仓库 / exported to your own private repo | 与精装版同功能，方便放私有部署说明和本机配置；源码由 `all-in-one-toolbox/scripts/export-private.js` 生成 |

## 导出私有精装版 / Exporting the private deluxe edition

```sh
cd all-in-one-toolbox
node scripts/export-private.js "D:/your-path/all-in-one-toolbox-private"
```

- 输出目录不能放在项目目录里面，默认是仓库外的 `all-in-one-toolbox-private/`。
- 脚本只复制本仓库里本来就公开的源码、云函数目录和文档，不读取也不写入任何真实环境 ID、AppID 或密钥；`config.js`、`project.private.config.json` 始终被排除。
- 输出里会多一份 `PRIVATE-EDITION.md` 说明和 `.gitignore`（忽略 `config.js`、`project.private.config.json`、`node_modules/`）。
- 在 GitHub 新建私有仓库并推送该目录即可；**即使私有仓库，也不要把真实环境 ID / AppID / 密钥提交进去**，它们只留在本机 `config.js`。
- 限制：当前自动化环境里的 GitHub 应用没有创建仓库的权限，私有仓库需要你在 GitHub 上手动新建（Private），再推送这个目录。

## English

Three editions share the same native WXML/WXSS/JS with no build step and no runtime npm dependencies:

- Deluxe (public) — `all-in-one-toolbox/`: chat (attachments, images, draw mode, export, favorites, session management), image generation, copywriting studio, unit converter, word count, currency converter, photo OCR, photo translate, favorites, usage, settings (light/dark/system + Chinese/English), about, plus the `cloudfunctions/document-bridge` cloud function.
- Lite — `all-in-one-toolbox-lite/`: chat and image generation only. A single chat page handles photos/images and Excel/Word/PDF via the cloud function, and image generation is invoked from the chat composer with the result posted back into the conversation; bilingual and three theme modes too.
- Private deluxe — exported with `node scripts/export-private.js "<outDir>"` from `all-in-one-toolbox/`, for your own private repo. The script copies only already-public source and never touches real env IDs, AppIDs or keys; `config.js` and `project.private.config.json` are excluded. Create the private repo yourself on GitHub (the automation's GitHub App can't create repositories), push the folder, and still keep real IDs only in local `config.js`.
