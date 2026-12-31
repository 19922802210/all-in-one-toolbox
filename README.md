# 工具箱中枢 / Toolbox Hub

中文 | [English](README.en.md)

个人工具仓库：一个微信小程序、它的开源模板，以及 5 个本地网页工具和 1 个工作室官网。
每个子项目都在自己的文件夹里，互不依赖。网页工具都是零构建，双击 `index.html` 就能用，数据只存在你自己的浏览器里。

> 仓库内已不含真实云环境 ID（改为本机 `config.js`），但 git 历史里还有旧值，详见 [docs/脱敏复查-2026-12.md](docs/脱敏复查-2026-12.md)。

## 项目地图

| 项目 | 文件夹 | 类型 | 入口 | 状态 |
|---|---|---|---|---|
| 综合工具箱（小程序） | [`all-in-one-toolbox/`](all-in-one-toolbox/) | 微信小程序 | 微信开发者工具导入该文件夹 | 可用；两轮评审已合并（#13、#26）；界面仅中文（自用版），英文界面用开源模板 |
| 小程序开源模板 | [`cloudbase-miniapp-ai-starter/`](cloudbase-miniapp-ai-starter/) | 微信小程序模板 | 微信开发者工具导入；未配置时进入演示模式 | 可用；三轮评审已合并（#14、#29、#31）；中英双语界面；未公开、未发 Release |
| 物业办公工具台 | [`商场物业办公工具台-20261229/`](商场物业办公工具台-20261229/) | 本地网页 | `index.html` | 可用；评审、橙色主题、第二轮已合并（#12、#20、#28）；中英双语界面已合并（#36） |
| Xiaoding Studio 网站新版 | [`XiaodingStudio网站新版-20261229/`](XiaodingStudio网站新版-20261229/) | 静态网站 | `index.html`、`about.html` | 可用；评审与第二轮已合并（#11、#25）；中英双语界面（建站即双语）；**未部署**，占位符待替换 |
| AI 订阅与额度看板 | [`AI订阅与额度看板-20261229/`](AI订阅与额度看板-20261229/) | 本地网页 | `index.html` | 可用；评审与橙色主题已合并（#15、#21）；中英双语界面已合并（#32） |
| 接单作品集与报价工具 | [`接单作品集与报价工具-20261229/`](接单作品集与报价工具-20261229/) | 本地网页 | `index.html` | 可用；评审与橙色主题已合并（#17、#23）；中英双语界面已合并（#34） |
| 综合工具箱（网页版） | [`all-in-one-toolbox-web/`](all-in-one-toolbox-web/) | 单文件网页 | `index.html` | 可用；评审与橙色主题已合并（#16、#24）；中英双语界面已合并（#35） |
| 域名与云资源台账看板 | [`域名与云资源台账看板-20261229/`](域名与云资源台账看板-20261229/) | 本地网页 | `index.html` | 可用；评审与橙色主题已合并（#18、#22）；中英双语界面已合并（#33） |
| 工作记录 | [`toolbox-hub-work/`](toolbox-hub-work/) | 文档 | [`总单.md`](toolbox-hub-work/总单.md) | 原始需求与过程记录，只读 |

“可用”指功能已完成、自动测试通过。各项目 README 的「已知问题」和「自测结果」里如实写了哪些在真实设备上还没验证。截至 #38，所有 PR 都已合并，没有未合并分支。

逐项验收结果、测试数字和需要你处理的事项见 [docs/验收清单-2026-12.md](docs/验收清单-2026-12.md)。

## 各项目怎么用

### 综合工具箱（小程序）
- 用途：AI 对话、AI 生图、文案工坊（12 个模板）、11 个本地小工具，以及主题、用量、收藏、备份恢复。
- 运行：微信开发者工具 → 导入 `all-in-one-toolbox/` → 填自己的 AppID → 预览或上传体验版。详细步骤见 [README](all-in-one-toolbox/README.md)。
- 测试：在该文件夹运行 `node --test` 和 `node scripts/check.js`。
- 限制：个人主体只能体验版自用；真机效果未验证；界面仅中文，英文界面见开源模板。英文说明见 [README.en](all-in-one-toolbox/README.en.md)。

### 小程序开源模板（cloudbase-miniapp-ai-starter）
- 用途：从自用版脱敏而来的 CloudBase AI 小程序模板，中英双语，MIT 许可证。
- 运行：复制 `config.example.js` 为 `config.js` 并填 envId；不填时自动进入演示模式。见 [README](cloudbase-miniapp-ai-starter/README.md) / [README.en](cloudbase-miniapp-ai-starter/README.en.md)。
- 测试：`npm ci && npx eslint . && node --test && node scripts/check.js`。

### 物业办公工具台
- 用途：排班表、考勤统计、档案盒台账、夜间抽查表、首页仪表盘；可导出 Excel、A4 横向打印。
- 运行：双击 `index.html`，断网可用。数据存在浏览器 localStorage。
- 备份：页面里「导出备份（JSON）」，换电脑时「导入备份」。
- 测试：`node --test test/*.test.js`。

### Xiaoding Studio 网站新版
- 用途：品牌识别与视觉设计工作室官网，中英双语、深浅主题，作品区为标注了 Concept Work 的概念作品。
- 运行：双击 `index.html` 本地预览；部署方式见 [README](XiaodingStudio网站新版-20261229/README.md) / [README.en](XiaodingStudio网站新版-20261229/README.en.md)（Cloudflare Pages，本仓库没有部署）。
- 测试：`node --test test/*.test.js` 和 `node --check js/*.js`；jsdom 行为测试和浏览器测试要另设 `NODE_PATH`、`CHROMIUM_PATH`，见该项目 README。
- 上线前：按 README 的替换表替换 `{{SITE_URL}}`、`{{CONTACT_EMAIL}}`、`{{FIVERR_URL}}`，把示例价格改成真实价格。
- Lighthouse（无头 Chromium 实测首页）：性能 / 无障碍 / 最佳实践均为 100；SEO 在占位符状态下为 83，替换成真实域名后为 100。数据见该项目 README「Lighthouse 分数」。

### AI 订阅与额度看板
- 用途：记录各 AI 平台的订阅、免费额度和 API 余额，按到期日倒计时提醒，统计月度支出（多币种分开）。
- 运行：双击 `index.html`。备份：导出 / 导入 JSON。
- 测试：`node --test test/*.test.js`。

### 接单作品集与报价工具
- 用途：作品集卡片（本地图片，不上传）、报价计算器（公式见 README）、8 个英文沟通模板、订单记录与逾期提醒。
- 运行：双击 `index.html`。备份：导出 / 导入 JSON。
- 测试：`node --test test/lib.test.js test/ui.test.js test/i18n.test.js`；jsdom 冒烟见该项目 README。

### 综合工具箱（网页版）
- 用途：时间戳、JSON、字数统计、去重排序、大小写、URL、Base64、随机密码、日期间隔、单位换算、二维码，共 11 个工具。
- 运行：单个 `index.html`，可以拷到 U 盘或手机里离线打开。没有需要备份的数据（只记主题偏好）。
- 测试：`node --test`（不带参数）和 `node scripts/check.js`。

### 域名与云资源台账看板
- 用途：域名和云资源（VPS、云电脑、免费额度）到期提醒，30/90 天到期清单，年度费用估算。
- 运行：双击 `index.html`。备份：导出 / 导入 JSON。
- 测试：`node --test test/*.test.js`。

## 一键验收（Linux 云电脑可直接跑）

```bash
bash acceptance.sh                 # 第一次会自动装验收依赖（jsdom、playwright-core）和无头 Chromium，再跑全部验收
bash acceptance.sh office ledger   # 只跑某几个项目
bash acceptance.sh --no-install    # 不自动下载任何东西（缺什么就标为跳过并说明）
```

Windows / macOS 也可以运行 `node tools/acceptance/run.js`。验收内容：

- **两个小程序**：单元测试、静态规则、导入预检。导入预检会检查 `project.config.json` 没有写死 AppID（包括游客号），页面和组件文件齐全，JSON 和 JS 合法，WXML 标签闭合；`--zip` 会先打包再检查打包结果。
- **6 个网页项目**：单元测试、冒烟测试，以及用真实浏览器（无头 Chromium）做的验收：
  - 页面能打开，没有脚本报错；
  - 每个按钮点了都有反应；
  - 英文界面没有残留中文；
  - 320 / 375 / 1440 宽度没有横向溢出；
  - 主题三档在电脑和手机上都按“跟随系统 → 浅色 → 深色 → 跟随系统”切换，刷新后保持选择。
- **依赖版本锁定**：jsdom 26.1.0、playwright-core 1.66.1，锁在 `tools/acceptance/package-lock.json`。第一次运行会自动 `npm ci`，之后总是优先用这份，外部 NODE_PATH 里的其他版本不会被用到。也实测兼容 jsdom 31.3.0（Node 24.22.1）。
- **浏览器**：`tools/acceptance/find-chromium.js` 依次找 `CHROMIUM_PATH`、playwright 的浏览器目录（`PLAYWRIGHT_BROWSERS_PATH`，默认 `~/.cache/ms-playwright`，无头 shell 优先）、系统里的 chromium / chrome，每个候选都真的启动一次。都不行就自动下载 playwright 的无头 shell（约 110MB，只需一次；官方源不通时改用 npmmirror 镜像）；缺系统库时，如果是 root 或有免密 sudo 就自动装，否则打印要执行的命令。下载失败或仍启动不了，浏览器验收才标为“跳过”并写明原因，其余步骤照常判定。`--install` 仍可用，现在默认就会下载。
- 缺依赖的步骤标为“跳过”，不算通过。报告写到终端和系统临时目录的 `acceptance-report.md`。
- 它测不到的：微信开发者工具里的真实导入和编译、真机、Safari / Firefox。官方开发者工具没有 Linux 版，详见 [docs/Linux云电脑测试方式.md](docs/Linux云电脑测试方式.md)。

## 截图

桌面深色 / 手机浅色，全部截图和生成方法见 [docs/screenshots/](docs/screenshots/)。中文界面和英文界面各 24 张，英文截图文件名带 `-en` 后缀。

**物业办公工具台**（排班表（演示数据））

<img src="docs/screenshots/office-desktop-dark.jpg" width="640" alt="物业办公工具台 桌面深色"> <img src="docs/screenshots/office-mobile-light.jpg" width="180" alt="物业办公工具台 手机浅色">

**Xiaoding Studio 网站**（首页）

<img src="docs/screenshots/studio-desktop-dark.jpg" width="640" alt="Xiaoding Studio 网站 桌面深色"> <img src="docs/screenshots/studio-mobile-light.jpg" width="180" alt="Xiaoding Studio 网站 手机浅色">

**AI 订阅与额度看板**（载入演示数据后）

<img src="docs/screenshots/aiboard-desktop-dark.jpg" width="640" alt="AI 订阅与额度看板 桌面深色"> <img src="docs/screenshots/aiboard-mobile-light.jpg" width="180" alt="AI 订阅与额度看板 手机浅色">

**接单作品集与报价工具**（报价计算器（Alex，Logo×2，4 次修改））

<img src="docs/screenshots/freelance-desktop-dark.jpg" width="640" alt="接单作品集与报价工具 桌面深色"> <img src="docs/screenshots/freelance-mobile-light.jpg" width="180" alt="接单作品集与报价工具 手机浅色">

**综合工具箱（网页版）**（JSON 格式化示例）

<img src="docs/screenshots/toolset-desktop-dark.jpg" width="640" alt="综合工具箱（网页版） 桌面深色"> <img src="docs/screenshots/toolset-mobile-light.jpg" width="180" alt="综合工具箱（网页版） 手机浅色">

**域名与云资源台账看板**（汇总页（演示数据））

<img src="docs/screenshots/ledger-desktop-dark.jpg" width="640" alt="域名与云资源台账看板 桌面深色"> <img src="docs/screenshots/ledger-mobile-light.jpg" width="180" alt="域名与云资源台账看板 手机浅色">

## 数据与隐私

- 网页工具的数据只存在当前浏览器的 localStorage 里，不上传。换浏览器、清缓存或换存放路径（`file://`）都会看不到原来的数据，请定期用各工具的「导出备份」保存 JSON。
- 演示数据只用张三、李四、Alex、示例公司、example.com 这类假数据。
- 仓库里不写任何密钥、密码或 AppSecret。复查记录见 [docs/脱敏复查-2026-12.md](docs/脱敏复查-2026-12.md)。

## 第三方代码

| 名称 | 版本 | 用在哪里 | 许可证 |
|---|---|---|---|
| SheetJS（xlsx） | 0.18.5 | 物业办公工具台导出 / 导入 Excel | Apache-2.0 |
| qrcode-generator（Kazuhiko Arase） | 1.4.4 | 小程序、开源模板、综合工具箱（网页版）的二维码 | MIT |

各项目 README 里写了具体来源。开源模板的开发依赖（ESLint）只在开发时用，不打进小程序。

## 变更记录

见 [CHANGELOG.md](CHANGELOG.md)。
