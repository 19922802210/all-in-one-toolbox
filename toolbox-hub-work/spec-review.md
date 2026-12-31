# spec 审查：只列要改的

## 下线日期复核（属实，但 spec 漏了扣费风险）

- [下线公告](https://docs.cloudbase.net/en/ai/announcement/deepseek-v4.1-flash-offline)原句："calls will automatically switch to deepseek-v4.1-flash-1214 and be billed at deepseek-v4.1-flash-1214 rates."
- [更新日志](https://docs.cloudbase.net/en/changelog)原句："The deepseek-v4.1-flash-1017 and deepseek-v4.1-flash models will be retired on 2027-01-22 at 00:00 (UTC+8)."
- 赠送清单只有 hy4-flash、hy4 和这两个旧模型（[成长计划指南](https://docs.cloudbase.net/en/ai/ai-inspire-plan-guide)），没有 1214。

## A. 必改：会扣费、报错或出假按钮

| # | 位置 | 问题 | 改法 |
|---|---|---|---|
| 1 | R3.2、design §8.1/§8.3 | 过期后不会报"已下线"，会自动转 1214 计费，可能花套餐资源点 | 到 `retireAt` 后两个模型置灰不可发；settings、session 里存的旧值在发请求前换成 `hy4-flash` 并提示；`ai.js` 内拦截 |
| 2 | design §10.1 | `getAppBaseInfo().theme` 只有 app.json `"darkmode":true` 才有值（[官方](https://developers.weixin.qq.com/miniprogram/dev/api/base/system/wx.getAppBaseInfo.html)）。"跟随系统"现在点了没用 | B1 在 app.json 加 `"darkmode": true` |
| 3 | R2.5、C1-5、C2 | 首页有"收藏的提示词"，但没有任务会产生 `prompt`/`image-prompt` 收藏，入口永远空 | C1-5：用户消息长按可收藏为 `prompt`。C2-2：画廊长按可收藏 `image-prompt` |
| 4 | design §8.3 | 按子串匹配会错判："generateText" 含 `rate` → E_RATE；网络 "offline" → 模型下线；`env`、`resource`、`exceed` 过宽 | 先看数字状态码；文字用 `\brate limit\b`、`model.*(offline\|not found\|not exist)`、`quota exceeded` 等；E_NET/E_TIMEOUT 排在前面；加这几条测试 |
| 5 | design §8.4 | 首包 30 秒超时就改调 `chat()`。推理慢时原请求还在跑，会扣两次。额度/审核/认证错误也会重发 | 超时只报 E_TIMEOUT，不降级，时限放到 60 秒。只有流式接口缺失或迭代器不可用才降级。流结束但没有文本 → E_EMPTY |
| 6 | C4-11 | qrcode-generator 默认不是 UTF-8（[源码](https://unpkg.com/qrcode-generator@1.4.4/qrcode.js)），中文二维码会乱码 | 设 `qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']`；加中文测试 |
| 7 | design §10.2 | custom-tab-bar 在 `.page` 外，拿不到 `.theme-*` 变量，颜色丢失 | 组件根节点加 `theme-{{theme}}`，组件 wxss 自带两套变量（或 `apply-shared` 引入全局类） |
| 8 | design §5.1 | `dl-icon` "按当前主题取色"，但没说主题从哪来，切主题后图标不变色 | 加属性 `theme`，C 组传 `{{theme}}`；`dl-empty/error/menu/toast` 同样传下去或订阅 `app.themeListeners` |
| 9 | R4.5/4.6、R8、C2-2 | 导入备份后的 `missingFile` 项、下载失败的远程图，"预览/保存相册"点了会失败 | `missingFile` 或过期：显示占位，只留复用提示词和删除。远程图保存前先下载；域名不合法时提示要添加的域名，并写进 README |
| 10 | §14 规则 5/7/6/10 | 检查必挂：`hy[0-9a-z-]*` 会命中 why 等单词；models.js 的 `deepseek-v4.1-flash-1214` 不在白名单 | 正则用 `\bhy(\d\|-image)[a-z0-9.-]*`；删掉 `replacement` 字段；规则 6/10 只扫源码，排除 README、`.kiro`、`utils/qrcode.js` |
| 11 | design §4 `$confirm` | `wx.showModal` 按钮文字超过 4 个字会失败（[官方](https://developers.weixin.qq.com/miniprogram/dev/api/ui/interaction/wx.showModal.html)） | 写明 `confirmText` ≤4 字，混入里截断；`fail` 时 resolve false |
| 12 | C4-8 | `wx.getRandomValues` 是异步回调（[官方](https://developers.weixin.qq.com/miniprogram/dev/api/device/crypto/wx.getRandomValues.html?lang=en)），按同步写会报错 | 页面先 await 取够字节，再传给纯函数 |

## B. 接口补齐（B 组开工前写死，否则 C1-C4 会打架）

| # | 缺什么 | 改法 |
|---|---|---|
| 13 | 导出写法没定 | 写明 CommonJS：`ai.js` 导出 `{chat,stream,image,saveImage,support,setMock,createAi}`；`storage.js` 导出 `{storage,createStorage}`；`usage.js` 导出 `{record,summary,reset}`。Node 里 require 时不得访问 `wx` |
| 14 | `format/base64/token/theme/clipboard` 没有函数名和签名 | 逐个列出；base64 写明非法输入抛什么（C4 要用） |
| 15 | 最近使用要长按删除（R9.5），storage 没有删除方法 | 加 `removeRecent(key)`，C3-1 任务加长按菜单 |
| 16 | `addFav`、`createSession` 写失败时返回什么不清楚（null 已表示重复） | 统一返回 `{ok,data?,code?}`；写明第 51 个会话怎么处理 |
| 17 | 对话是 tab 页，切走不会 onUnload，R3.11 落空 | 写明：切 tab 继续生成；小程序进后台时（onHide）停止并保存已出内容 |

## 查过、不用改

- 需求条目：request.md 和补充规则都有 R 号和任务号，缺口只有上面第 3、15 条。
- SDK：`createModel('cloudbase')`、`generateText`、`streamText({data})`、生图 `createModel({...})` 与[基础库 API](https://docs.cloudbase.net/en/ai/sdk-reference/wxExtendAi)、[生图文档](https://docs.cloudbase.net/en/ai/image-model/miniprogram)一致。

## 没查

- 没有开发者工具，真机行为未验证。
- 流式输出、隐私指引两个链接没有打开。
