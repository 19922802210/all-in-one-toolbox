# 安全策略 / Security Policy

中文在前，English below.

## 支持的版本

本项目目前只维护 0.x 主线（`main` 分支上的最新代码和最新的 0.x 版本）。安全修复只合进 `main`，并在下一个 0.x 版本里发布；更早的 0.x 版本不单独打补丁，请升级到最新版本。

| 版本 | 是否接收安全修复 |
|---|---|
| 0.x 最新版本与 `main` | 是 |
| 更早的 0.x 版本 | 否，请升级 |

## 如何私下报告漏洞

**请不要在公开的 Issue、Discussion 或 PR 里描述漏洞细节。**

首选方式是 GitHub 的 **Private vulnerability reporting**（私密漏洞报告）：

1. 打开仓库的 **Security** 标签页，点 **Report a vulnerability**。
2. 写清：受影响的文件或页面、复现步骤、可能造成的影响、你使用的版本或提交号。
3. 报告只有你和仓库维护者能看到。

这个入口需要仓库维护者在 **Settings → Code security（或 Security）→ Private vulnerability reporting** 里手动开启，默认是关闭的。

**如果 Security 标签页里没有 Report a vulnerability 按钮**（说明还没开启）：

- 请通过 `{{SECURITY_CONTACT}}` 私下联系维护者（发布者在发布仓库时把这个占位符换成真实的私下联系方式）。
- 如果这个占位符还没被替换，请开一个**不含任何漏洞细节**的 Issue，标题写「请开启私密漏洞报告 / Please enable private vulnerability reporting」，等维护者开启后再通过私密报告提交细节。

## 响应时间预期

本项目由个人业余维护，以下是目标，不是承诺：

- 7 天内确认收到报告；
- 30 天内给出处理结论（修复、缓解办法，或说明不认为是漏洞的理由）；
- 修复发布后，在 CHANGELOG 里注明，并在报告人同意时致谢。

如果超过 7 天没有回复，可以在私密报告里追问一次。

## 本项目不存储密钥

- 小程序通过微信内置的 `wx.cloud.extend.AI` 调用云开发 AI，**没有云函数、没有数据库、源码里没有任何 API Key、AppSecret 或 access token**。
- 仓库里只有占位配置 `config.example.js`；真实的 `config.js`（环境 ID）被 `.gitignore` 忽略，不会提交。`scripts/check.js` 会检查源码里没有密钥字样和非占位的环境 ID。
- 对话、画廊、收藏等数据只存在用户手机的小程序本地存储里，不上传到本项目的任何服务器（本项目没有服务器）。

因此，下面这些情况**请先自查**，通常不属于本项目的漏洞：

- 你 fork 后自己提交了真实的环境 ID 或 AppID：请轮换配置并清理 git 历史。
- 云开发控制台、微信小程序后台本身的配置或计费问题：请联系腾讯云或微信官方。

报告时也请不要附上你自己的环境 ID、AppID 或任何密钥。

---

## Supported versions

Only the 0.x line is maintained: the latest code on `main` and the latest 0.x release. Security fixes land on `main` and ship in the next 0.x release. Older 0.x releases do not get separate patches, so please upgrade.

| Version | Security fixes |
|---|---|
| Latest 0.x and `main` | Yes |
| Older 0.x | No, please upgrade |

## Reporting a vulnerability privately

**Please do not describe vulnerabilities in public issues, discussions or pull requests.**

Use GitHub **Private vulnerability reporting**:

1. Open the repository's **Security** tab and click **Report a vulnerability**.
2. Include the affected file or page, steps to reproduce, the possible impact, and the version or commit you used.
3. Only you and the maintainers can see the report.

A maintainer has to turn this on under **Settings → Code security (or Security) → Private vulnerability reporting**. It is off by default.

**If there is no Report a vulnerability button** (reporting is not enabled yet):

- Contact the maintainers privately at `{{SECURITY_CONTACT}}`. Whoever publishes the repository replaces this placeholder with a real private contact.
- If the placeholder has not been replaced, open an issue **without any vulnerability details** titled "Please enable private vulnerability reporting", then send the details through the private report once it is enabled.

## Response times

This project is maintained in spare time. These are goals, not guarantees:

- acknowledge the report within 7 days;
- reach a decision within 30 days (a fix, a workaround, or the reason it is not considered a vulnerability);
- note the fix in the CHANGELOG and credit the reporter if they agree.

If you hear nothing after 7 days, feel free to follow up once in the private report.

## This project stores no secrets

- The mini program calls CloudBase AI through WeChat's built-in `wx.cloud.extend.AI`. **There are no cloud functions, no database, and no API keys, AppSecrets or access tokens in the source.**
- The repository only contains the placeholder `config.example.js`. The real `config.js` (with your environment ID) is ignored by `.gitignore`. `scripts/check.js` checks that the source has no secret-like strings and no non-placeholder environment IDs.
- Chats, gallery items and favorites stay in the mini program's local storage on the user's phone. Nothing is uploaded to a server run by this project (it has none).

So please check these first. They are usually not vulnerabilities in this project:

- You committed your own environment ID or AppID in a fork: rotate the configuration and clean the git history.
- Configuration or billing issues in the CloudBase console or the WeChat admin console: contact Tencent Cloud or WeChat.

Please do not include your own environment ID, AppID or any secrets in a report.
