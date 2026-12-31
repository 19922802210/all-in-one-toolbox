【开源版需求】
追加任务：把任务1「丁老板工具箱」做成开源项目（等任务1做完打包后再开始，不要中途改任务1的需求）

背景与目标：
- 腾讯云小程序成长计划送 10 亿 Token + 10 万张生图，很多人领了额度不知道怎么用。这个开源模板就是给他们用的：clone 下来，填自己的 AppID 和 CloudBase 环境 ID，就能在自己的小程序里用上 AI 对话、生图和文案工具。
- 仓库名：cloudbase-miniapp-ai-starter。定位：开箱即用的微信小程序 AI 模板（CloudBase 成长计划版）。
- 基于任务1的代码改造，不要重写；自用版和开源版是两个独立文件夹、两个 zip，不要互相覆盖。

第一步：脱敏（最重要，逐项做完并汇报自查结果）
- 去掉我的真实环境 ID（<ENV_ID，已掩码，真实值只在 all-in-one-toolbox/app.js>）、小程序原始 ID、我的名字和一切个人痕迹（包括文案模板里的工作痕迹，改成通用模板）。
- 配置改成 config.example.js：envId、appid 全部占位符，注释写清去哪拿（微信公众平台拿 AppID，CloudBase 控制台拿环境 ID，成长计划报名入口路径）。
- .gitignore 忽略 config.js（真实配置）、node_modules、.DS_Store、project.private.config.json。
- 交付前全仓搜索自查：真实环境 ID、原始 ID、我的名字、任何形似密钥的字符串（sk-、AKID、password、secret 等），把搜索结果写进交付汇报，搜到就清掉再交付。

第二步：演示模式
- 没填真实 envId 时自动进入演示模式：AI 对话返回预置的演示回复（带打字机效果）、生图返回本地占位图、页面顶部有「演示模式」提示条，点提示条跳到配置说明页。
- 填了真实配置自动切真实调用；README 写清两种模式怎么切换、怎么判断当前是哪种模式。
- 演示数据要像样：预置 2-3 个示例会话、示例文案模板结果、示例图片卡片，让别人不填配置也能看懂产品长什么样。

第三步：功能完整性（继承任务1，逐项确认可用，不许留假按钮）
- AI 对话：四模型切换（hy4-flash 默认、hy4、deepseek-v4.1-flash、deepseek-v4.1-flash-1017）、多会话、流式输出、Markdown 渲染、系统提示词预设、复制/重新生成/收藏。
- AI 生图：hy-image-v3.5-preview、风格预设、历史画廊、保存相册。
- 文案工坊：至少 12 个通用模板（周报、通知公告、会议纪要、工作总结、请假条、朋友圈文案、商品标题、短视频脚本、中英翻译、文章润色、邮件草稿、活动策划），填空式表单、一键生成、复制。
- 本地工具箱：时间戳、JSON 格式化、字数统计、文本去重、大小写转换、URL/Base64 编解码、随机密码、日期间隔、单位换算。
- 深浅双主题、自定义 tabBar、空状态/加载/错误状态齐全；调用失败显示错误码和人话提示。

第四步：开源标配文件（全部写好，不要留 TODO 占位）
- LICENSE：MIT，年份 2026，版权人写 Xiaoding Studio。
- README.md（中文为主）：项目简介、功能清单、界面截图占位区（注明截图放 docs/screenshots/ 并写清要截哪几张、什么尺寸）、快速开始（克隆->填配置->导入开发者工具->上传体验版，四步写细）、成长计划报名与领取说明（入口路径、额度内容、一个小程序只能参加一次）、配置说明表、模型清单表、额度来源规则提醒、常见问题 FAQ（至少 8 条：下拉为空怎么办、调用失败错误码、基础库版本、生图没反应、额度扣哪笔、能不能商用、能不能换环境、演示模式怎么关）、路线图、贡献入口、许可证说明。
- README 顶部加英文简介段落（3-5 句）和徽章占位（license、PRs welcome）。
- CONTRIBUTING.md：怎么提 Issue、怎么提 PR、代码风格、提交信息格式。
- .github/ISSUE_TEMPLATE/：bug 报告模板、功能建议模板；.github/PULL_REQUEST_TEMPLATE.md。
- .github/workflows/ci.yml：GitHub Actions 跑 ESLint（Node 版本写明），README 带 CI 徽章占位。
- CHANGELOG.md：v0.1.0 首版记录。
- docs/RELEASE-v0.1.0.md：Release 说明草稿（亮点、安装方法、已知问题）。
- docs/仓库设置建议.md：仓库简介中英各一句、Topics 标签清单（wechat-miniprogram、cloudbase、ai、hunyuan、mini-program、tencent-cloud 等）、About 区填写建议、社交预览图制作说明。

第五步：代码质量
- ESLint 配置并实际跑通，报错清零；目录结构清晰（pages/components/utils/services），AI 调用统一在 services/ai.js，配置统一从 config.js 读。
- 注释中文，关键函数 JSDoc；不引入来历不明的第三方库，引入的在 README 列明名称、用途、许可证。
- project.config.json：libVersion 3.17.4+，appid 占位；project.private.config.json 不进仓库。

第六步：合规（写进 README，也落实到代码）
- 明确声明：本项目只做小程序内正常调用，不提供 API 网关、反代、access token 转发等绕过成长计划来源治理的功能，请勿用于违反平台规则的用途。
- 提醒：赠送额度只认小程序基础库、小程序调用的云函数/云托管、云开发控制台三类来源；第三方 API 调用扣的是套餐资源点，需要开套餐抵扣。
- 不要自己建公开仓库、不要自己发布 Release，全部打包好等我确认后我来发布。

交付（全部整好再汇报）：
- 独立文件夹 cloudbase-miniapp-ai-starter + zip（cloudbase-miniapp-ai-starter-20261229.zip）。
- 汇报内容：文件夹路径、脱敏自查结果、演示模式验证结果、lint 结果、功能清单、没做完/降级的项及原因、我发布时要做的步骤清单（建仓库->推代码->填简介和 Topics->发 Release->配截图）。
- 验收标准：假配置能进演示模式跑通主要页面；全仓搜不到我的真实 ID；lint 通过；陌生人照 README 10 分钟能跑起来。
