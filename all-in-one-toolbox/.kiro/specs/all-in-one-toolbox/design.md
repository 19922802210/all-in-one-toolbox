# 设计文档：综合工具箱

本文件写死：目录、页面路由、公共组件接口、存储结构、AI 服务接口、错误码表、主题与 tabBar 机制、视觉规范、防重复点击、SDK 结论。C 组只调用这里的接口，不改公共文件。
标记「未核实」= 官方文档没写或本次没查到，必须按给出的降级方案实现。

## 1. 总体原则

- 原生小程序。页面逻辑尽量放 `pages/x/logic.js`（纯函数，无 `wx`），`index.js` 只做绑定，便于 Node 测试。
- 公共能力只有 B 组能改：`app.*`、`custom-tab-bar/`、`components/`、`utils/`、`services/`、`config/models.js|tools.js|image-options.js`。
- 云开发只用 `wx.cloud.init` 与 `wx.cloud.extend.AI`（基础库自带，无需 npm、无云函数）。
- 所有注释中文。所有示例数据用假数据（张三、李四、示例公司）。

## 2. 目录树（最终形态）

```
all-in-one-toolbox/
├─ app.js / app.json / app.wxss / sitemap.json
├─ project.config.json            # 不写 appid（导入时在弹窗填）；libVersion: 3.17.4
├─ package.json                   # 仅 scripts: test、check、pack；无依赖
├─ .gitignore  README.md
├─ config/
│  ├─ models.js                   # B：模型清单（见 §8.1）
│  ├─ tools.js                    # B：工具注册表（id/名称/路径/图标/关键词）
│  ├─ image-options.js            # B：风格预设、尺寸预设
│  ├─ chat-presets.js             # C1：系统提示词预设、快捷 chips
│  └─ copy-templates.js           # C2：12+ 文案模板定义
├─ custom-tab-bar/ index.{js,json,wxml,wxss}   # B
├─ components/                    # B（全部）
│  ├─ aio-icon/  aio-toast/  aio-loading/  aio-empty/  aio-error/
│  ├─ aio-menu/  aio-markdown/  aio-skeleton/
├─ utils/                         # B（全部，除 qrcode.js 归 C4）
│  ├─ page.js        # createPage 页面混入（主题/tabBar/$toast/$lock…）
│  ├─ guard.js       # 防重复点击（纯函数）
│  ├─ theme.js       # 主题解析与应用
│  ├─ storage.js     # 存储封装（createStorage(adapter) + 默认实例）
│  ├─ markdown.js    # Markdown 解析（纯函数）→ AST
│  ├─ token.js       # Token 估算（纯函数）
│  ├─ base64.js      # UTF-8 安全 Base64（纯函数）
│  ├─ format.js      # 日期/数字/文件大小/问候语（纯函数）
│  ├─ icons.js       # 内联 SVG 图标表与 data URI 生成（纯函数）
│  ├─ clipboard.js   # copy(text) 封装
│  ├─ backup.js      # 备份构建/校验/应用（纯函数 + 薄 wx 层）
│  └─ qrcode.js      # C4：qrcode-generator（MIT）单文件，来源见 README
├─ services/         # B
│  ├─ ai-core.js     # 纯函数：消息构建、事件解析、错误映射、请求体构造
│  ├─ ai.js          # 对外接口：chat/stream/image/saveImage/setMock
│  └─ usage.js       # 用量记录/汇总（纯函数 + storage）
├─ pages/
│  ├─ home/            # C3  tab 0
│  ├─ chat/            # C1  tab 1   index + logic.js + 页内组件 session-drawer/
│  ├─ image/           # C2  tab 2
│  ├─ tools/           # C4  tab 3   工具箱首页 index
│  │  ├─ timestamp/ json/ wordcount/ textlines/ case/ url/ base64/
│  │  └─ password/ datediff/ unit/ qrcode/     （各含 index.{js,json,wxml,wxss} + logic.js）
│  ├─ mine/            # C3  tab 4
│  ├─ copy/            # C2  文案工坊列表 index；copy/editor/ 表单+结果
│  ├─ favorites/ usage/ about/ settings/ backup/   # C3
├─ scripts/ check.js  pack.js  # D
└─ test/            # B/C/D 各自纯函数测试：node --test
```

## 3. 页面路由（app.json 一次注册全部，B 先放占位页）

| 路由 | 说明 | 归属 | tab |
|---|---|---|---|
| pages/home/index | 首页 | C3 | 0 |
| pages/chat/index | AI 对话 | C1 | 1 |
| pages/image/index | AI 生图 | C2 | 2 |
| pages/tools/index | 工具箱首页（11 个入口宫格+搜索） | C4 | 3 |
| pages/mine/index | 我的 | C3 | 4 |
| pages/copy/index | 文案工坊模板列表 | C2 | |
| pages/copy/editor/index | 填表+生成+结果（参数 `id`=模板 id） | C2 | |
| pages/favorites/index | 收藏（参数 `type` 可选） | C3 | |
| pages/usage/index | 用量统计 | C3 | |
| pages/about/index | 关于 | C3 | |
| pages/settings/index | 设置（主题/默认模型/轮数/温度/清理缓存） | C3 | |
| pages/backup/index | 数据备份/恢复 | C3 | |
| pages/tools/timestamp/index … pages/tools/qrcode/index | 11 个工具子页 | C4 | |

工具 id 与路径：`timestamp json wordcount textlines case url base64 password datediff unit qrcode` → `pages/tools/<id>/index`。
会话抽屉 = `pages/chat` 页内组件（`pages/chat/session-drawer/`），不单独成页。
占位页 B 须包含：`createPage`、标题、`aio-empty`「开发中」；C 组替换时不得改 `app.json`。若 C 需要新增页面，必须 `question` 上报 B/D，不得自己改。

app.json 要点：`"window"` 默认浅色导航栏；`"tabBar": {"custom": true, "list": [5 项只含 pagePath/text]}`；`"networkTimeout": {"request": 600000}`（流式长连接，官方建议）；`"style": "v2"`；`"lazyCodeLoading": "requiredComponents"`；全局 `usingComponents` 注册全部 `dl-*` 组件；**不设置** `__usePrivacyCheck__`（见 §12.6）。`"sitemapLocation": "sitemap.json"`。

## 4. 页面骨架与页面混入（utils/page.js）

每个页面 wxml 的固定骨架：

```xml
<view class="page {{themeClass}}">
  <view class="page-inner">
    <!-- 内容 -->
  </view>
  <aio-toast id="aio-toast" />
  <aio-menu id="aio-menu" />
  <aio-loading id="aio-loading" mode="overlay" />
</view>
```

页面 js 固定写法：

```js
const { createPage } = require('../../utils/page');
createPage({ tabIndex: 1 /* 非 tab 页省略 */, data: {...}, onLoad(){}, ... });
```

`createPage(options)` 返回增强后的 Page 选项并调用 `Page()`。注入内容：

| 注入 | 类型 | 说明 |
|---|---|---|
| data.theme / data.themeClass | 字符串 | `'light'|'dark'` / `'theme-light'|'theme-dark'`，onLoad 与每次 onShow 同步 |
| onShow 包装 | 钩子 | 先同步主题→`theme.apply()`→若有 `tabIndex` 调 `getTabBar().setData({selected, theme})`→再调用页面自己的 onShow |
| onUnload 包装 | 钩子 | 注销主题监听→若页面定义 `onLeave` 则调用（用于停止流式）→再调页面 onUnload |
| `$toast(text, type='info', duration=2000)` | 方法 | type: success/error/info/warn |
| `$loading(show, text)` | 方法 | 全屏遮罩 loading |
| `$menu({title, items})` | 方法→Promise<string|null> | 打开长按/操作菜单，返回选中 key，取消返回 null |
| `$confirm({title, content, confirmText, danger})` | 方法→Promise<boolean> | 基于 `wx.showModal`；`confirmText` ≤4 字（超出混入里截断，否则接口失败）；`fail` 时 resolve false |
| `$copy(text, okText)` | 方法→Promise<boolean> | 调 `utils/clipboard.copy`，失败时 `$toast` 错误 |
| `$lock(key, asyncFn)` | 方法→Promise | 防重复点击，见 §9 |
| `$go(url)` | 方法 | `navigateTo`，对 tab 路由用 `switchTab`；200ms 内重复调用忽略 |
| `$fail(err, fallback)` | 方法 | 把 AiError/普通错误转成 `$toast` 错误文案（含错误码） |

onShow/onUnload 由混入包装，C 组页面照常写自己的 `onShow/onUnload`，不要覆盖 `data.theme*`。

## 5. 公共组件接口（B 实现，C 只调用）

所有组件样式只用 CSS 变量（§10），不写死颜色。组件 `options: {styleIsolation: 'apply-shared'}`，`multipleSlots` 按需。

### 5.1 aio-icon
| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| name | String | '' | 图标名（见 §10.5 清单） |
| size | Number | 40 | rpx |
| color | String | 'text' | `text|text-2|text-3|primary|danger|success|on-primary` 或 `#RRGGBB`；组件按当前主题取色 |
| theme | String | 'light' | `'light'|'dark'`，页面必须传 `theme="{{theme}}"` |
事件：无。`aio-empty`、`aio-error`、`aio-loading`、`aio-skeleton`、`aio-markdown` 同样有 `theme` 属性并要求页面传入；`aio-menu`、`aio-toast` 由混入在调用时传入（`open({..., theme})`、`show({..., theme})`）。

### 5.2 aio-toast
方法（`selectComponent('#aio-toast')`）：`show({text, type, duration})`、`hide()`。新提示替换旧提示。type 对应图标与色。无属性、无事件。

### 5.3 aio-loading
| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| show | Boolean | false | |
| text | String | '' | |
| mode | String | 'inline' | `overlay`（全屏半透明遮罩，挡住点击）/ `inline` |
方法：`open(text)`、`close()`。

### 5.4 aio-empty
| 属性 | 类型 | 默认 |
|---|---|---|
| icon | String | 'inbox' |
| title | String | '这里还是空的' |
| desc | String | '' |
| actionText | String | '' （空则不显示按钮） |
事件：`action`（点击按钮，无 detail）。

### 5.5 aio-error
| 属性 | 类型 | 默认 |
|---|---|---|
| icon | String | 'alert' |
| title | String | '出错了' |
| code | String | '' （显示为「错误码：xxx」） |
| desc | String | '' （人话提示） |
| retryText | String | '重试' |
| showRetry | Boolean | true |
事件：`retry`（无 detail）。

### 5.6 aio-menu
| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| title | String | '' | 可选标题 |
| items | Array | [] | `[{key, text, icon?, danger?, disabled?}]` |
方法：`open({title, items}) → Promise<key|null>`（页面通过 `$menu` 调用）。事件：`select`（detail `{key}`）、`close`。底部弹出、遮罩点击关闭、带安全区。
长按菜单标准项：`copy 复制`、`fav 收藏`/`unfav 取消收藏`、`delete 删除（danger）`。

### 5.7 aio-markdown
| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| content | String | '' | Markdown 源文本 |
| streaming | Boolean | false | true 时未闭合代码块按「进行中」渲染，末尾显示光标 |
事件：`copycode`（detail `{code, lang}`；组件内部已调用 `utils/clipboard.copy`，事件仅用于页面统计/提示）、`taplink`（detail `{url, text}`；小程序无法直接打开外链，组件默认复制链接并触发事件）。
渲染支持：标题 h1–h4、段落、有序/无序列表（两级）、引用、代码块（等宽、语言标签、复制按钮）、表格（`scroll-view scroll-x`）、分隔线、行内粗体/斜体/行内代码/链接。不支持：嵌套块（引用中的列表）、HTML、图片（原样显示文字）。`shortcut: 简版解析器，复杂嵌套不支持，需要时再换成成熟解析器`。
解析入口：`utils/markdown.js` → `parse(src, {streaming}) → Block[]`（§6）。C2/C3 只想显示文本时也应优先用 `aio-markdown`。

### 5.8 aio-skeleton
属性：`rows`(Number, 3)、`image`(Boolean, false，显示方形图块)、`ratio`(String '1:1')。纯 CSS 动画。

## 6. Markdown AST（utils/markdown.js，纯函数）

```
Block = { type:'heading', level:1-4, inline:Inline[] }
      | { type:'paragraph', inline:Inline[] }
      | { type:'list', ordered:boolean, items:[{ inline:Inline[], children?:Item[] , index:number }] }
      | { type:'quote', inline:Inline[] }
      | { type:'code', lang:string, text:string, open:boolean }   // open=流式中未闭合
      | { type:'table', align:('left'|'center'|'right')[], head:Inline[][], rows:Inline[][][] }
      | { type:'hr' }
Inline = { t:'text'|'b'|'i'|'code'|'link', text:string, url?:string }
```
规则：以行为单位；``` 开启/关闭代码块；表格需 `|` 行 + 分隔行 `---`；单元格内行内格式；未知语法按段落文本处理；输入 `null/undefined` 返回 `[]`。测试用例至少覆盖：各块类型、流式未闭合代码块、表格对齐、空输入、`**` 未闭合不抛错。

## 7. 存储（utils/storage.js）

### 7.1 接口
`createStorage(adapter)`，`adapter = {get(key), set(key,val), remove(key), keys()}`，默认实例 `storage` 绑定 `wx.*StorageSync`（try/catch）。所有写入返回 `{ok:true}` 或 `{ok:false, code:'E_STORAGE'|'E_TOO_BIG', message}`，不抛异常、不静默丢数据。

通用：`get(key, def)`、`set(key, val)`、`remove(key)`、`byteSize(val)`（UTF-8 字节数）。
单 key 软上限 800KB：超出时消息类按「丢最旧」裁剪并在结果里返回 `trimmed:n`；其他类返回 `E_TOO_BIG`。

领域接口（均在 `storage` 上）：

| 分组 | 方法 |
|---|---|
| 设置 | `getSettings()`、`patchSettings(partial)` → 合并默认值后保存 |
| 会话 | `listSessions()`（按 updatedAt 倒序）、`createSession({model,promptId,title?})→session`、`renameSession(id,title)`、`deleteSession(id)`（同时删消息 key）、`getMessages(id)`、`saveMessages(id, msgs)`（>200 条丢最旧，返回 `{ok, trimmed}`）、`touchSession(id, patch)` |
| 收藏 | `listFavs(type?)`、`addFav({type,title,content,meta?})→{ok,data?,code?}`（重复 `E_DUP`，满 300 `E_LIMIT`）、`removeFav(id)`、`isFav(type,content)` |
| 写返回值 | `createSession` 也返回 `{ok,data?,code?}`；已有 50 个会话时第 51 个返回 `E_LIMIT`（不自动删旧，页面提示先删）；最近使用另有 `removeRecent(key)` |
| 画廊 | `listGallery()`、`addGallery(item)`（>100 丢最旧并返回被丢项的 `path` 供调用方 `removeSavedFile`）、`removeGallery(id)→item` |
| 最近使用 | `pushRecent({key,type,title,path})`（按 key 去重，≤20）、`listRecent(n=6)` |
| 草稿 | `getDraft(name)`、`setDraft(name, val)`（文案表单、对话输入框草稿） |
| 清理 | `clear(scope)`，scope ∈ `chat|gallery|usage|favs|recent|drafts|all-data`（`all-data` 不含设置） |

### 7.2 key 与结构（前缀 `dl:`）

| key | 结构 | 上限 |
|---|---|---|
| `dl:settings` | `{v:1, theme:'system'|'light'|'dark', model:'hy4-flash', rounds:6, temperature:0.7, promptId:'general', customPrompts:[{id,name,text}]}` | customPrompts ≤5，text ≤2000 字 |
| `dl:sessions` | `[{id, title, model, promptId, updatedAt, count, preview}]` | ≤50 个 |
| `dl:s:<sessionId>` | `[{id, role:'user'|'assistant', content, ts, model?, degraded?, stopped?, error?}]` | ≤200 条 |
| `dl:favs` | `[{id, type:'reply'|'prompt'|'copy'|'image-prompt', title, content, ts, meta?}]` | ≤300 条 |
| `dl:gallery` | `[{id, prompt, size, path, remoteUrl?, persisted:boolean, expiresAt?, width, height, ts}]` | ≤100 张 |
| `dl:usage` | `{v:1, since:ts, total:{calls,promptTokens,completionTokens,tokens,images}, byModel:{[model]:{calls,promptTokens,completionTokens,tokens,images,estimatedCalls}}}` | — |
| `dl:recent` | `[{key,type:'tool'|'page'|'copy',title,path,ts}]` | ≤20 |
| `dl:draft:<name>` | 任意 JSON（如 `copy:weekly` 表单值） | 每个 ≤50KB |

收藏去重键：`type + '\u0000' + content.trim()`；收藏 `id` = `f_<ts36>_<rand4>`。会话 `id` = `s_<ts36>_<rand4>`。
图片文件：用 `saveFile` 永久保存（路径以 `wxfile://` 开头）；保存失败时不自动删用户旧图，`saveImage` 返回 `persisted:false, reason:'quota'`，页面提示用户自己删（`saveFile` 总额度未核实）。
`wx.setStorageSync` 单 key 1MB、总 10MB（官方限制，A 未逐条重查，按保守值设计）。

### 7.3 备份（utils/backup.js）
```
Backup = { app:'all-in-one-toolbox', schema:1, appVersion, exportedAt, 
           data:{ settings, sessions, messages:{[id]:Msg[]}, favs, usage, recent, gallery(去掉 path/remoteUrl，加 missingFile:true), drafts } }
```
- `buildBackup(storage, {appVersion, now}) → Backup`（纯函数 + 注入 storage）
- `validateBackup(obj) → {ok, errors[], summary:{sessions,messages,favs,gallery,...}}`：检查 app/schema、各字段类型与上限、文本总大小 ≤ 5MB。
- `applyBackup(storage, backup) → {ok, error?}`：先取旧数据快照；逐 key 写入；任一失败回滚快照。
- 薄 wx 层 `exportToFile()`（`wx.getFileSystemManager().writeFileSync(USER_DATA_PATH/…json)`+`wx.shareFileMessage`，不可用则降级「复制 JSON」）与 `readFromChosenFile()`（`wx.chooseMessageFile({type:'file', extension:['json']})`）。`shareFileMessage` 基础库版本与限制 **未核实**，降级见上。大 JSON 复制到剪贴板的长度上限 **未核实**，页面提示「内容多时请用文件方式」。

## 8. AI 服务（services/ai.js + services/ai-core.js）

### 8.1 模型清单（config/models.js，B 写死）
```js
[
 { id:'hy4-flash', name:'混元 4 Flash', tag:'快', desc:'日常问答、改写、翻译，响应快', default:true },
 { id:'hy4', name:'混元 4', tag:'强', desc:'复杂分析、长文写作、需要更强推理时用' },
 { id:'deepseek-v4.1-flash', name:'DeepSeek V4.1 Flash', tag:'', desc:'代码与逻辑推理，中英文都稳', retireAt:'2027-01-22T00:00:00+08:00' },
 { id:'deepseek-v4.1-flash-1017', name:'DeepSeek V4.1 Flash 1017', tag:'', desc:'固定版本，结果更可复现', retireAt:'2027-01-22T00:00:00+08:00' }
]
```
`name` 为界面展示名，调用只用 `id`。不得出现 hy3、hy4-preview。已下线判断函数 `modelStatus(id, now) → 'ok'|'soon'|'retired'` 放纯函数。`resolveModel(id, now) → {model, replaced}`：`retired` 或未知 id → `hy4-flash`。`ai.js` 每次请求前调用它并回调 `onModelReplaced`，retired 模型永远不会发出去。

### 8.2 对外接口（services/ai.js）

```
chat({model, messages, temperature?, timeoutMs=60000}) 
  → Promise<{ text, usage:{promptTokens,completionTokens,totalTokens,estimated:boolean}, model }>

stream({model, messages, temperature?, onText(delta, fullText), onDegrade?(reason), timeoutMs=60000(首包), onModelReplaced?(from, to)})
  → { done: Promise<{ text, usage, model, stopped:boolean, degraded:boolean }>, stop(): void }

image({prompt, size='1024x1024', seed?, timeoutMs=150000, onSlow?()})   // onSlow 在 90 秒触发
  → Promise<{ url, width, height, size, prompt, usage? }>

saveImage(url) → Promise<{ path, persisted:boolean, reason? }>   // downloadFile + saveFile；失败 persisted=false, path=url

support() → { text:boolean, image:boolean, sdkVersion:string, reason?:string }   // 检查 wx.cloud.extend.AI 与基础库
setMock(null | true | { chat?(req), stream?(req, emit), image?(req) })           // Node 测试用
createAi({ wx, usage, now, sleep })  // 注入式工厂；默认导出 = createAi(真实依赖)
```
失败一律 reject `AiError`（§8.3）。每次成功/部分成功（停止）调用自动 `usage.record(...)`，页面不要重复记。

`ai-core.js` 纯函数：
- `buildMessages({systemPrompt, history, userText, rounds})`：取 history 里最近 `rounds` 轮（一轮=一问一答；末尾若是未回答的 user 也保留），system 在最前，userText 在最后；过滤 error/空内容消息。
- `buildChatRequest(model, messages, temperature)` → `{model, messages, temperature?}`；`buildStreamInput(...)` → `{data:{model,messages,temperature?}}`。
- `extractText(res)`：取 `res.choices[0].message.content`；缺失抛 `E_EMPTY`。
- `extractUsage(res)`：有 `usage.prompt_tokens/completion_tokens/total_tokens` 用之；否则 `estimateUsage(messages, text)`，`estimated:true`。
- `buildImageRequest(prompt, size, seed)` → `{model:'hy-image-v3.5-preview', size?, seed?, messages:[{role:'user', content:[{type:'text', text:prompt}]}]}`。
- `extractImage(res)` → `{url,width,height}`；缺失抛 `E_EMPTY`；`res.error` 存在则抛带 code 的错误。
- `normalizeError(e, ctx) → AiError`。
- `isParamError(e)`：判断是否「温度/参数不被接受」。

### 8.3 错误码 → 人话表（normalizeError）
SDK 抛出的原始错误对象形状 **未核实**（可能有 `errCode/errMsg/code/message/statusCode`）。匹配策略：① 先看数字状态码（statusCode/status/code：401/403→E_AUTH，422→E_MODERATION，429→E_RATE，400→E_PARAM，5xx→E_SERVER）；② 再看文字，顺序固定为 SDK_MISSING → TIMEOUT → NET → QUOTA → RATE → MODEL_OFFLINE → MODERATION → AUTH → PARAM → SERVER；③ 文字只用整词/短语正则（`\brate limit\b`、`quota exceeded`、`model.*(offline|retired|not found|not exist)` 等），不许裸子串 `rate`/`env`/`resource`/`exceed`/`offline`。下表「命中特征」按此理解。

| code | 命中特征（任一） | 人话提示 | 可重试 |
|---|---|---|---|
| E_SDK_MISSING | `wx.cloud.extend` 不存在、`createModel is not a function`、`cannot read ... 'AI'` | 当前微信基础库太旧，请把开发者工具基础库调到 3.17.4 或更高，手机微信升级到最新版 | 否 |
| E_MODEL_OFFLINE | 含 `offline`/`retired`/`下线`/`model not found`/`not exist` | 这个模型已下线或不可用，请到「设置」换一个模型 | 否 |
| E_QUOTA | `quota`/`insufficient`/`balance`/`resource`/`额度`/`欠费`/`余额`/`exceed` 且非 rate | 额度用完了或资源不足，请到云开发控制台查看资源包，不要开通付费 | 否 |
| E_RATE | `429`/`rate`/`too many`/`concurren` | 请求太频繁，请稍等几秒再试 | 是 |
| E_MODERATION | `422`/`moderation`/`sensitive`/`审核`/`违规` | 内容没通过安全审核，请换个说法 | 否 |
| E_AUTH | `401`/`403`/`unauthorized`/`forbidden`/`env`/`not init`/`login` | 云开发环境未就绪：请确认已填自己的 AppID（不能用游客模式）、环境 ID 正确 | 否 |
| E_PARAM | `400`/`invalid`/`parameter`/`temperature` | 参数不被接受（已自动重试过）。请到设置恢复默认温度 | 否 |
| E_TIMEOUT | 客户端超时计时器、`timeout`/`timed out` | 等太久了，可能网络慢或模型忙，请重试 | 是 |
| E_NET | `request:fail`/`network`/`fail to connect`/`offline`/`ECONN` | 网络不通，请检查网络后重试 | 是 |
| E_SERVER | `500`/`502`/`503`/`504`/`server` | 服务暂时出错，请稍后重试（若一直出现，记下错误码） | 是 |
| E_EMPTY | 响应无文本/无图片 | 模型没有返回内容，请重试或换个说法 | 是 |
| E_STORAGE | 写入本地失败 | 本地存储空间不足，请到设置清理历史 | 否 |
| E_UNKNOWN | 其他 | 出了点问题（错误码 E_UNKNOWN），请重试 | 是 |

`AiError = { name:'AiError', code, message(人话), hint?, retryable, raw(原始 message，截 200 字，不含任何密钥) }`。界面格式：`message`＋「错误码：code」（aio-error 的 `code`/`desc`）。

### 8.4 流式实现（写死）
官方写法（见 §12）：
```js
const model = wx.cloud.extend.AI.createModel('cloudbase');
const res = await model.streamText({ data: { model, messages, temperature } }); // 参数放在 data 里
const it = res.textStream[Symbol.asyncIterator]();   // 手动迭代，不依赖 for await 编译
for (;;) { const {value, done} = await it.next(); if (done) break; ... }
```
- 使用 `textStream`（官方：`textStream` 与 `eventStream` 不能同时消费）。官方文档未写流式 `usage`，故流式用量 **一律估算**（`estimated:true`）；`eventStream` 里是否带 usage 未核实，不依赖。
- 首包超时：`timeoutMs`（60 秒）内没有第一个 chunk → 只报 `E_TIMEOUT`，**不降级**（原请求还在跑，重发会扣两次）。
- 降级：只有 `streamText` 不存在或 `textStream` 迭代器不可用时 → 调 `onDegrade(reason)` 并改用 `chat()`，`degraded:true`。额度/审核/认证等错误原样抛出。流结束却没有文本 → `E_EMPTY`。已收到部分内容后出错 → 保留已有文本，结果 `error` 记录到该条消息（不再降级重发，避免重复扣费）。
- 停止：官方 `streamText` **没有 abort 参数**（未核实 wx 版）。`stop()` 设置标记：丢弃后续 chunk、调用 `it.return?.()`（有则调，错误忽略）、结果 `stopped:true`、保留已生成文本。界面文案：「已停止（服务端可能仍在生成）」。
- 页面离开：切 tab 不停（对话页是 tab 页）；小程序进后台（`wx.onAppHide`，混入调 `onLeave`）或页面卸载时调 `task.stop()` 并保存已出内容。
- 节流：`onText` 回调在 ai.js 内部合并，最多 80ms 一次。
- 温度：流式 `data.temperature`、整段 `generateText({temperature})` 均在请求对象内（js-sdk 类型：`temperature/top_p` 为请求顶层字段；小程序基础库文档只说「各模型参数不同」，**未核实**所有模型都接受）。出现 `isParamError` 时去掉 `temperature` 重试一次，并在内存标记 `temperatureSupported[model]=false` 本次启动不再带。README 注明。

### 8.5 生图实现（写死）
```js
const m = wx.cloud.extend.AI.createModel({
  modelName: 'hy-image-v3.5-preview',
  modelPath: 'cloudbase/wand/hunyuan-image/v35-generation',
  extractPath: 'choices.0.delta.image' });
const res = await m.generateText({ model:'hy-image-v3.5-preview', size:'1024x1024', messages:[{role:'user',content:[{type:'text',text:prompt}]}] });
const img = res.choices[0].delta.image; // {url,width,height}; url 有效 12 小时
```
- `extractPath` 官方生图示例固定为 `choices.0.delta.image`，**官方说明「always」**；返回值是 `res.choices[0].delta.image`（两种写法文档同时出现，ai-core 同时兼容：先取 `res.choices[0].delta.image`，没有再看 `res` 本身是否有 `url`）。
- `size`：官方参数 `${宽}x${高}`，宽高 [256, 8192]，面积不超过 4096x4096；设置后强制该尺寸。`generate_max_pixels` 仅在未设 `size` 时有效。
- 超时：官方只给出服务端「生成较慢（4K 更久）」，客户端超时未给。本项目：90 秒调 `onSlow`，150 秒抛 `E_TIMEOUT`（仅客户端放弃等待，服务端可能仍扣额度）。
- 返回的是同步结果，无 fileID。URL 12 小时有效：`saveImage` 用 `wx.downloadFile`→`wx.saveFile`。`downloadFile` 受「downloadFile 合法域名」限制，图片域名**未知（未核实）**：开发者工具勾选「不校验合法域名」；体验版真机若失败，`saveImage` 返回 `persisted:false` 并保留远程 URL；`<image src>` 显示网络图不受域名限制（官方说明）。
- 隐私：保存相册用 `wx.saveImageToPhotosAlbum`（需「相册（仅写入）」声明，见 §12.6）。
- 不做图生图（需求未要求，且需云存储上传）。

### 8.6 用量（services/usage.js）
`record({model, kind:'text'|'image', promptTokens, completionTokens, estimated})`、`summary() → {total, byModel[], since}`、`reset()`、`estimateTokens(text)`（utils/token.js：中日韩字符每字 ≈1，其余字符每 4 个 ≈1，向上取整；消息每条 +4）。生图 `images+1`、`tokens` 不计。界面一律标「估算」。

### 8.7 mock
`setMock(true)` 返回固定假数据（chat 返回「这是示例回复：张三的周报…」；stream 每 30ms 吐 3 个字；image 返回内置 1x1 data URL 或本地占位图路径）。`setMock({...})` 可注入失败（如抛 `{message:'quota exceeded'}`）验证错误映射。mock 状态下不触碰 `wx`。

## 9. 防重复点击（utils/guard.js + 页面混入）
- `throttle(fn, wait=500)`：前沿触发，用于同步点击（跳转、切换）。
- `createLocker()` → `lock(key, asyncFn) → Promise|undefined`：同 key 在执行中再次调用返回 `undefined`（不执行）；`finally` 必释放；页面混入的 `$lock` 同时 `setData({['locks.'+key]: true/false})`，wxml 用 `disabled="{{locks.send}}"`、`loading="{{locks.send}}"`。
- 约定 lock key：`send`、`generate`、`save`、`copy`、`delete`、`export`、`import`、`clear`。
- 所有发送/生成/保存/删除/导入/导出/清理按钮必须通过 `$lock`；`$go` 自带 200ms 防抖。
- 测试：并发调用 3 次只执行 1 次；fn 抛错后锁释放；不同 key 互不影响。

## 10. 主题、tabBar、视觉规范

### 10.1 主题机制
- 设置 `theme ∈ system|light|dark`。`utils/theme.js`：`resolve(pref, systemTheme) → 'light'|'dark'`（纯函数）、`apply(theme)`：`wx.setNavigationBarColor`（浅：前景黑、背景 `#FFF7EE`；深：前景白、背景 `#15110E`）、`wx.setBackgroundColor`（顶/底/窗口同背景色）、`wx.setBackgroundTextStyle`。
- `app.globalData.theme` 保存当前主题；`app.setTheme(pref)`：保存设置→resolve→写 globalData→通知所有已注册页面（`app.themeListeners`，混入在 onLoad 注册、onUnload 注销）→`apply()`→更新 tabBar。
- 跟随系统：读 `wx.getAppBaseInfo().theme`（不存在则读 `wx.getSystemInfoSync().theme`，再不行按浅色）；app.json 必须设 `"darkmode": true`，否则 `getAppBaseInfo().theme` 没有值（[官方](https://developers.weixin.qq.com/miniprogram/dev/api/base/system/wx.getAppBaseInfo.html)）。另注册 `wx.onThemeChange`，每次 `onShow` 再 resolve 一次兜底。
- 根节点：每页 `<view class="page theme-light|theme-dark">`；CSS 变量定义在 `app.wxss` 的 `.theme-light{}`/`.theme-dark{}`；`page{background:#FFF7EE}` 仅作首屏底色，真实背景由 `.page` 铺满（`min-height:100vh`）并由 `setBackgroundColor` 覆盖过度滚动区域。

### 10.2 自定义 tabBar
- `app.json`: `tabBar.custom=true`，list 5 项（home/chat/image/tools/mine），文字 首页/对话/生图/工具箱/我的。
- tabBar 在 `.page` 之外：组件根节点必须加 `theme-{{theme}}`，变量放 `styles/theme.wxss`，app.wxss 与组件 wxss 都 `@import` 它。
- `custom-tab-bar/index`：`data:{selected, theme, list:[{path,text,icon}]}`；点击 `wx.switchTab({url:'/'+path})`（带 `$lock` 级防抖 200ms）；选中项图标用 `--primary`，未选 `--text-3`；选中项有小胶囊底色 `--primary-soft` 与轻微上浮动效。
- 每个 tab 页 `createPage({tabIndex: n})`，由混入在 `onShow` 调 `this.getTabBar().setData({selected:n, theme})`。
- 样式：固定底部，高度 `100rpx + env(safe-area-inset-bottom)`，背景 `--card`，顶部 1px `--border`，大屏限宽 640px 居中。tab 页内容容器 `padding-bottom: calc(140rpx + env(safe-area-inset-bottom))`。

### 10.3 大屏适配
`.page-inner{max-width:640px;margin:0 auto;padding:0 32rpx;}`（px 限宽，rpx 在 iPad/PC 会随屏放大，所以限宽必须用 px）。`@media (min-width:640px)` 下字号基准保持。输入栏、tabBar、抽屉同步限宽；弹层内容限宽 640px。

### 10.4 色板（CSS 变量；B 写进 app.wxss）

| 变量 | 浅色 | 深色 |
|---|---|---|
| --bg | #FFF7EE | #15110E |
| --bg-2 | #FFEFDD | #1D1814 |
| --card | #FFFFFF | #241E19 |
| --text | #2A2118 | #F6EEE6 |
| --text-2 | #6F5F50 | #B7A99A |
| --text-3 | #A6978A | #7C6F63 |
| --primary | #FF7A1A | #FF8A33 |
| --primary-2（按下） | #E8650B | #FFA05A |
| --primary-soft | #FFE9D3 | #3A2616 |
| --on-primary | #2A1500 | #2A1500 |
| --border | #F1E2D2 | #3A2F27 |
| --danger | #E5484D | #FF6B70 |
| --success | #2EA36B | #4CC38A |
| --warn | #E9A23B | #F2B24F |
| --code-bg | #2B2520 | #120E0B |
| --code-text | #FBEBDD | #F3E4D4 |
| --bubble-user | #FF7A1A | #FF8A33 |
| --bubble-ai | #FFFFFF | #2C241E |
| --mask | rgba(42,33,24,.45) | rgba(0,0,0,.6) |
| --shadow | 0 8rpx 28rpx rgba(255,122,26,.12) | 0 8rpx 28rpx rgba(0,0,0,.45) |
| --shadow-lg | 0 16rpx 48rpx rgba(120,70,20,.18) | 0 16rpx 48rpx rgba(0,0,0,.6) |

主色按钮文字用 `--on-primary`（深棕，保证橙底对比度；白字在橙底上对比度不足）。

### 10.5 形状、字号、间距、动效、图标
- 圆角：卡片 28rpx；按钮 20rpx（主要按钮高 88rpx）；输入框 20rpx；底部弹层上圆角 36rpx；气泡 28rpx（用户气泡右下 8rpx，助手气泡左下 8rpx）；chip/胶囊 999rpx；代码块 20rpx。
- 字号：标题 40/34/30rpx 粗；正文 30rpx，行高 1.6；辅助 26rpx；说明 24rpx。代码 26rpx 等宽（`font-family: Menlo, Consolas, monospace`）。
- 间距 8rpx 栅格：8/16/24/32/48。页内边距 32rpx，卡片内边距 28rpx，卡片间距 24rpx。
- 动效变量：`--t-fast:120ms`、`--t-base:220ms`、`--ease:cubic-bezier(.2,.8,.2,1)`。
  - 按压：`.press:active{transform:scale(.96);opacity:.9}`；
  - 页面进入：`@keyframes pageIn` 260ms，opacity 0→1 + translateY(16rpx)→0（挂 `.page-inner`）；
  - 弹层：遮罩淡入 180ms，面板上滑 240ms；toast 淡入上浮 180ms；
  - 骨架屏：`shimmer` 1.4s linear infinite；
  - 打字机光标：1s 闪烁；
  - 主题切换：`.page` 背景/文字 `transition: background-color 220ms, color 220ms`。
- 图标：内联 SVG，viewBox 24x24，`fill:none; stroke-width:1.8; stroke-linecap/linejoin:round`，统一线性风格；`utils/icons.js` 保存 `{name: '<path d=…/>'}`，`iconUri(name, hexColor)` 返回 `data:image/svg+xml;base64,…`（base64 用 `utils/base64.js`，避免 wxss 中 `#` 与引号转义问题）；`aio-icon` 用 `background-image` 渲染。图标清单（B 必须全画）：home chat image toolbox user sparkle copy trash star star-fill send stop refresh plus menu edit check close download share clock qr code link lock key calendar ruler type text doc inbox alert wifi-off moon sun settings chevron-right chevron-down image-plus wand palette backup info filter search folder.
- 图标不依赖外链图片；全仓库 wxml/wxss 不得出现 `http://`、`https://` 的图片地址（静态自检）。

## 11. 页面状态约定
每个异步/列表页必须具备三态：
`loading`（`aio-skeleton` 或 `aio-loading inline`）、`empty`（`aio-empty`，带下一步动作）、`error`（`aio-error`，带重试）。标准 data 字段：`state: 'loading'|'ready'|'empty'|'error'`、`errorInfo:{code,message}`。

## 12. SDK 结论与来源（A 本次实际查阅；动态页改用 unpkg 类型声明与英文静态页）

| 项 | 结论 | 来源 |
|---|---|---|
| 初始化 | `wx.cloud.init({env})` 后才可用 `wx.cloud.extend.AI` | [微信文档 extend.AI](https://developers.weixin.qq.com/miniprogram/dev/wxcloudservice/wxcloud/guide/extensions/extend/ai.html?lang=en) |
| 文本最低基础库 | 3.15.1（微信文档）；CloudBase 文档称 3.7.1 起存在 `wx.cloud.extend.AI`。取更严的 3.15.1 | 同上；[基础库 API](https://docs.cloudbase.net/en/ai/sdk-reference/wxExtendAi) |
| 生图最低基础库 | 3.17.4 | [成长计划指南](https://docs.cloudbase.net/en/ai/ai-inspire-plan-guide)、[生图-小程序](https://docs.cloudbase.net/en/ai/image-model/miniprogram) |
| createModel(文本) | `createModel("cloudbase")`，cloudbase 是唯一支持的文本模型组 | 成长计划指南 |
| generateText | 参数直接是 `{model, messages, ...}`（平铺）；返回 OpenAI 风格：`choices[0].message.content`、`usage.prompt_tokens/completion_tokens/total_tokens` | 基础库 API |
| streamText | 参数包在 `data` 里：`streamText({data:{model,messages}})`；可选 `onText/onEvent/onFinish`；返回 `{textStream, eventStream}`（异步迭代器）；二者不能同时消费；结束以循环结束或 `[DONE]` 判断 | 基础库 API；[流式输出](https://developers.weixin.qq.com/minigame/dev/wxcloud/guide/ai/IntegratingLLM/StreamOutput.html?lang=en) |
| 温度等参数 | 文档只说「各模型参数不同，按模型传」；js-sdk 3.13.0 类型声明里 `temperature`、`top_p` 是请求顶层字段（`data` 内对应同名）。**小程序基础库是否全接受：未核实**，用 §8.4 的去参重试降级 | [@cloudbase/js-sdk 类型](https://unpkg.com/@cloudbase/js-sdk@3.13.0/ai/dist/type.d.ts) |
| 中止 | 文档未提供 abort（js-sdk 的 `abortSignal` 属于 node/web 的 ReactModel，小程序基础库**未核实**）。降级：丢弃后续 chunk | [ReactModel 类型](https://unpkg.com/@cloudbase/js-sdk@3.13.0/ai/dist/models/model.d.ts) |
| 流式 usage | 文档未说明；`textStream` 只有文本。降级：估算 | 流式输出文档 |
| 流式超时/离开页面 | 官方建议 `app.json` 设 `networkTimeout.request=600000`；离开页面请求不会自动停止，应在 onUnload 处理 | 流式输出文档 |
| 赠送额度覆盖模型 | hy4-flash、hy4、deepseek-v4.1-flash、deepseek-v4.1-flash-1017 | 成长计划指南 |
| 额度来源 | 2026-12-24 起仅认：小程序基础库、小程序调云函数/云托管、云开发控制台 | 成长计划指南 |
| 模型下线 | deepseek-v4.1-flash 与 -1017 于 2027-01-22 00:00(UTC+8) 下线，替代 deepseek-v4.1-flash-1214（不在赠送清单，是否扣赠送额度未核实）；hy3、hy4-preview 已/将下线（不要用） | [更新日志](https://docs.cloudbase.net/en/changelog)、[新模型公告](https://docs.cloudbase.net/en/ai/ai-inspire-plan-new-models-2026-11)、[11 月变更](https://docs.cloudbase.net/en/changelog/updates/ai-models-2026-11) |
| 生图 createModel | `createModel({modelName:'hy-image-v3.5-preview', modelPath:'cloudbase/wand/hunyuan-image/v35-generation', extractPath:'choices.0.delta.image'})`；调用方法是 `generateText({model, messages, size?, seed?, session?, footnote?, generate_max_pixels?, resize_max_pixels?, use_search_tool?})` | [生图-小程序](https://docs.cloudbase.net/en/ai/image-model/miniprogram) |
| 生图返回 | `res.choices[0].delta.image = {url,width,height,source,tool_call_id}`；URL 有效 12 小时；同步返回；无 fileID | [Hy-Image-3.5-preview](https://docs.cloudbase.net/en/ai/image-model/hy-image-3.5-preview) |
| 生图尺寸 | `size` = `${w}x${h}`，宽高 256–8192，面积 ≤ 4096x4096；`generate_max_pixels` 仅无 size 时生效（1048576/2359296/4194304） | 同上 |
| 生图错误码（HTTP） | 400 参数、401 认证、422 内容审核、429 并发超限、500 服务器 | 同上 |
| 生图超时 | 官方只说明云函数侧建议 900 秒（4K 更久）；小程序侧客户端超时**未核实**，本项目自定 150 秒 | 同上 |
| downloadFile | 受「downloadFile 合法域名」限制；`<image>` 显示网络图不受限；图片域名**未核实** | 生图-小程序 |
| 个人主体 | 使用 extend.AI 的 AI 问答需「深度合成」类目，官方写明个人主体不可用 → 仅体验版自用，不能正式发布 | 微信文档 extend.AI（FAQ 4.1） |
| 隐私声明 | 「剪切板（wx.setClipboardData/getClipboardData）」「相册（仅写入）（wx.saveImageToPhotosAlbum）」「选中的照片/文件（chooseMedia/chooseMessageFile）」均为隐私接口，需在隐私保护指引声明 | [隐私指引说明](https://developers.weixin.qq.com/miniprogram/dev/framework/user-privacy/miniprogram-intro.html) |
| 个人主体是否必须配隐私授权 | 社区说法：仅当 `app.json` 设 `__usePrivacyCheck__:true` 时才强制启用检查；**官方正文未直接查到，未核实**。策略：不设该开关；README 排错写明 | 微信开放社区（未直接引用） |
| 二维码库 | `qrcode-generator` 1.4.4，作者 Kazuhiko Arase，MIT，单文件 qrcode.js（约 56KB），带 CommonJS 导出 | [unpkg](https://unpkg.com/qrcode-generator@1.4.4/qrcode.js)、[package.json](https://unpkg.com/qrcode-generator@1.4.4/package.json) |
| 本机开发者工具 | 只读检查：未发现微信开发者工具（C/D/F/G 盘常见路径、进程、PATH 均无；仅有微信桌面版）。因此无法导入验证，WXML 渲染、真机行为全部标「未验证」 | 本机检查 |

### 12.6 隐私声明清单（README 排错用）
需要在小程序后台「设置→服务内容声明→用户隐私保护指引」勾选：剪切板、相册（仅写入）、选中的照片或文件（备份导入用 chooseMessageFile）。若真机报「privacy」类错误：补声明并重新提交体验版。

## 13. 纯函数模块与测试清单（node --test）

| 模块 | 必测点 |
|---|---|
| utils/markdown.js | §6 全部用例 |
| utils/guard.js | §9 测试 |
| utils/storage.js（内存 adapter） | 会话上限 200/50、收藏去重与上限、画廊上限返回被丢项、`E_TOO_BIG`、clear 范围、byteSize |
| utils/backup.js | build→validate→apply 往返；损坏 JSON、错版本、超大文本；回滚 |
| utils/token.js、format.js、base64.js、theme.js | 中英混合估算；日期问候；UTF-8 往返与非法输入；resolve 矩阵 |
| services/ai-core.js | buildMessages 轮数裁剪；extract*；normalizeError 全表；isParamError |
| services/ai.js（mock+注入 wx） | 流式成功/停止/首包前失败降级/中途失败保留文本；温度去参重试；用量写入；image 超时 |
| pages/*/logic.js | 各 C 组自带测试：工具逻辑、文案校验、会话标题推导、尺寸/风格拼接 |
| scripts/check.js | 对故意制造的坏样例（缺方法的 wxml、含密钥字样）能报错 |

## 14. 静态自检规则（scripts/check.js，D 实现）
1. app.json `pages` 每项 4 个文件齐全（js/json/wxml/wxss）；`usingComponents` 路径存在。
2. WXML 事件绑定：提取 `bind|catch|mut-bind|capture-bind|capture-catch` 后的属性值（排除 `{{}}`），页面须在对应 js 中存在同名方法（对象方法/属性）；组件须在 `methods` 中存在；报告「文件:行 绑定名」。
3. 组件事件：页面对 `dl-*` 标签使用的 `bind:xxx` 必须是该组件 `triggerEvent('xxx')` 过的事件。
4. wxml/wxss 无 `http(s)://` 图片地址。
5. 全仓库（排除 `test/`、`.kiro/`、`node_modules`、README 的说明段）无：`AppSecret`、`secret`、`api[_-]?key`、`access_token`、`sk-[A-Za-z0-9]{16,}`、`password\s*[:=]\s*['"][^'"]+`、`Bearer\s+[A-Za-z0-9]`。
6. 环境 ID 字符串仅出现在 `app.js`。
7. 模型名白名单：源码中匹配 `\bhy(\d|-image)[a-z0-9.-]*` / `\bdeepseek-[a-z0-9.\-]+` 的串必须在白名单内（含 hy-image-v3.5-preview）；出现 `hy3`、`hy4-preview` 报错。
规则 5、6、7、10 只扫源码：排除 README、`.kiro/`、`test/`、`utils/qrcode.js`。
8. 每个页面 wxml 含 `themeClass`；每个 tab 页 js 含 `tabIndex`。
9. 假按钮检查：wxml 里 `<button>`/带 `bindtap` 的元素都有绑定（规则 2 覆盖），且 `bindtap=""` 空值报错。
10. 假数据检查：不得出现手机号/身份证号/邮箱正则命中（演示数据用张三/李四/示例公司）。
11. 输出：每条规则通过/失败与计数；任一失败退出码 1。

## 15. 接口签名（写死，CommonJS，Node 里 require 时不访问 wx）

| 模块 | 导出 |
|---|---|
| services/ai.js | `{chat, stream, image, saveImage, support, setMock, createAi}` |
| services/usage.js | `{record, summary, reset, createUsage}` |
| utils/storage.js | `{storage, createStorage}` |
| utils/format.js | `{greeting(date), formatDate(ts), formatDateTime(ts), weekday(date), formatNumber(n), formatSize(bytes)}` |
| utils/base64.js | `{encode(str), decode(b64)}`；非法输入 decode 抛 `Error`，`err.code='E_BASE64'`（含非法 UTF-8） |
| utils/token.js | `{estimateTokens(text), estimateMessages(messages)}` |
| utils/theme.js | `{resolve(pref, systemTheme), systemTheme(), apply(theme)}` |
| utils/clipboard.js | `{copy(text) → Promise<boolean>}` |
| utils/guard.js | `{throttle(fn, wait), createLocker()}` |
| utils/icons.js | `{ICONS, iconUri(name, hex)}` |
| utils/markdown.js | `{parse(src, opts), parseInline(str)}` |
| utils/backup.js | `{buildBackup, validateBackup, applyBackup, exportToFile, readFromChosenFile}` |
