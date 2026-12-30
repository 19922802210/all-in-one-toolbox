# 截图

用无头 Chromium（Playwright 自带的 chrome-headless-shell）生成：桌面 1440×900、手机 375×812，浅色和深色各一张，视口截图，JPEG 质量 78。只用演示数据（张三、李四、Alex、示例公司、example.com），生成时拦截了所有外部网络请求。

| 项目 | 画面 | 桌面浅色 | 桌面深色 | 手机浅色 | 手机深色 |
|---|---|---|---|---|---|
| 商场物业办公工具台 | 排班表（演示数据） | `office-desktop-light.jpg` | `office-desktop-dark.jpg` | `office-mobile-light.jpg` | `office-mobile-dark.jpg` |
| Xiaoding Studio 网站 | 首页 | `studio-desktop-light.jpg` | `studio-desktop-dark.jpg` | `studio-mobile-light.jpg` | `studio-mobile-dark.jpg` |
| AI 订阅与额度看板 | 载入演示数据后 | `aiboard-desktop-light.jpg` | `aiboard-desktop-dark.jpg` | `aiboard-mobile-light.jpg` | `aiboard-mobile-dark.jpg` |
| 接单作品集与报价工具 | 报价计算器（Alex，Logo×2，4 次修改） | `freelance-desktop-light.jpg` | `freelance-desktop-dark.jpg` | `freelance-mobile-light.jpg` | `freelance-mobile-dark.jpg` |
| 个人工具集网页版 | JSON 格式化示例 | `toolset-desktop-light.jpg` | `toolset-desktop-dark.jpg` | `toolset-mobile-light.jpg` | `toolset-mobile-dark.jpg` |
| 域名与云资源台账看板 | 汇总页（演示数据） | `ledger-desktop-light.jpg` | `ledger-desktop-dark.jpg` | `ledger-mobile-light.jpg` | `ledger-mobile-dark.jpg` |
| 综合工具箱（小程序） | — | — | — | — | — |
| 小程序开源模板 | — | — | — | — | — |

小程序两项需要在微信开发者工具里手动截图，本环境没有开发者工具。

## 说明
- 截图环境没有中文字体，生成时注入了本地的 Noto Sans SC（@fontsource/noto-sans-sc，OFL-1.1，只在截图时使用，不进仓库）。真实浏览器会用系统字体，观感会略有不同。
- 无头浏览器的语言是英文，所以办公工具台月份选择框显示为 “December 2026”。中文系统下会显示中文。
- 截图脚本在仓库外（`docshots.js`），界面改动后需要重新生成。

## 英文界面截图 / English UI screenshots

同一组画面的英文版，文件名加 `-en` 后缀，例如 `aiboard-desktop-dark-en.jpg`。个人工具集和办公工具台的英文截图来自双语 PR #35、#36 的代码，合并后与 main 一致。
The same views in English, with an `-en` suffix (e.g. `aiboard-desktop-dark-en.jpg`). The toolset and office toolbox English shots were taken from the code in PRs #35 and #36 and match main once those are merged.
