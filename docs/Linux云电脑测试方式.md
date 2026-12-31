# 在 Linux 云电脑（如 Muse）上测试两个小程序 / Testing the mini programs on a Linux cloud machine

## 结论 / Summary
- **官方微信开发者工具没有 Linux 版**，只有 Windows 和 macOS。所以在 Linux 上做不到“真实编译、预览、真机调试”。非官方的 Linux 移植版我没有验证过来源和安全性，不建议用，也没有放进仓库。
  WeChat DevTools has no official Linux build (Windows and macOS only), so real compile / preview / on-device debugging isn't possible on Linux. I haven't verified the source or safety of unofficial Linux ports, so I don't recommend them and nothing here depends on them.
- 小程序页面不能在普通浏览器里“网页模拟”：页面依赖 `wx.*` 接口和 WXML/WXSS，只有微信的运行环境能渲染。我没有做假的网页模拟器，因为它测出来的结果不能代表真机，反而会误导。
  Mini program pages can't be previewed in a normal browser: they depend on `wx.*` APIs and WXML/WXSS, which only WeChat's runtime renders. I did not build a fake web simulator, since its results wouldn't match a real device and would mislead.
- **能在 Linux 上做的**，已经放进仓库：导入预检、打包检查、全部单元测试。**必须在 Windows / macOS 的开发者工具里做的**：真实导入、填 AppID、编译、预览、真机、真实 AI 调用。
  What Linux can do is in the repo: the import pre-check, pack check and all unit tests. What needs DevTools on Windows / macOS: real import, entering the AppID, compile, preview, devices and real AI calls.

## 在 Linux 上怎么跑 / How to run on Linux
需要 Node 20 或更高（Node 18 也能跑预检）。Requires Node 20+ (the pre-check also runs on 18).

```bash
cd all-in-one-toolbox            # 或 / or cloudbase-miniapp-ai-starter
node scripts/verify-import.js          # 检查当前文件夹 / check this folder
node scripts/verify-import.js --zip    # 先打包再检查打包结果 / pack, then check the packed result
node --test                            # 全部单元测试 / all unit tests
node scripts/check.js                  # 静态规则 / static rules
```

`verify-import.js` 检查 / checks:
1. `project.config.json` 合法、没有写死 `appid`（写死会让导入时改不了 AppID）、`libVersion` 存在。
   valid, no hard-coded `appid`, `libVersion` present.
2. `project.private.config.json`（如有）的 `appid` 格式是 `wx` + 16 位十六进制。
   If present, its `appid` is `wx` + 16 hex digits.
3. `app.json` 里每个页面都有 `.js` 和 `.wxml`；`tabBar` 页面都在 `pages` 里；`usingComponents` 指向的组件文件齐全。
   Every page has `.js` and `.wxml`; tabBar pages are in `pages`; referenced components exist.
4. 所有 JSON 能解析、所有 JS 通过语法编译（不执行）、所有 WXML 标签闭合。
   All JSON parses, all JS compiles (syntax only, not executed), all WXML tags are closed.
5. `--zip`：zip 只有一个顶层文件夹、能解压，解压结果同样通过上面的检查，且不含 `appid`、`project.private.config.json`、`config.js`、测试和脚本。
   The zip has one top-level folder, unzips, passes the same checks, and has no `appid`, `project.private.config.json`, `config.js`, tests or scripts.

## 它测不到什么 / What it can't test
WXSS 语法与渲染效果、`wx.*` 接口的真实行为、云开发与 AI 的真实调用、真机表现、基础库兼容。这些在 README 的“已知问题 / 未验证”里一直如实标为未验证。
WXSS syntax and rendering, real `wx.*` behaviour, real CloudBase / AI calls, device behaviour and base-library compatibility. The READMEs already list these as not verified.

## 给 Muse 的建议流程 / Suggested flow for Muse
1. 在 Linux 上跑上面四条命令，全部通过再交给人。 Run the four commands above on Linux; hand off only when all pass.
2. 人在 Windows / macOS 上：解压 `scripts/pack.js` 生成的 zip → 开发者工具「导入」→ 在 AppID 一栏填自己的 AppID → 编译预览。步骤见各项目 README。
   A person on Windows / macOS unzips the pack output, imports it in DevTools, enters their own AppID and compiles; see each project's README.
3. 如果以后微信官方发布 Linux 版，或提供命令行编译接口，再补自动化实测。
   If WeChat ever ships an official Linux build or a CLI compiler, real automated tests can be added then.
