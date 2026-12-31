# B 组公共接口一页纸

C 组只调用，不改公共文件。完整签名见 `all-in-one-toolbox/.kiro/specs/all-in-one-toolbox/design.md` §4、§5、§7、§8、§15。

## 页面

```js
const { createPage } = require('../../utils/page');
createPage({ tabIndex: 1 /* 非 tab 页省略 */, data: {}, onLoad() {}, onLeave() { /* 停止生成并保存 */ } });
```

混入提供：`$toast $loading $menu $confirm $copy $lock $go $fail`。wxml 骨架见 design §4，所有 `dl-*` 组件都要传 `theme="{{theme}}"`。
`$confirm` 的 `confirmText` 最多 4 个字。`onLeave` 在页面卸载和小程序进后台时调用，切 tab 不调用。

## 存储与 AI

```js
const { storage } = require('../../utils/storage');
const r = storage.addFav({ type: 'prompt', content: '示例' }); // { ok, data?, code? }
const ai = require('../../services/ai');
const task = ai.stream({ model, messages, onText: (delta, full) => {} });
task.done.then((res) => {}); task.stop();
```

- 写操作统一返回 `{ok, data?, code?}`，`code` 为 `E_DUP/E_LIMIT/E_TOO_BIG/E_STORAGE/E_EMPTY/E_NOT_FOUND`。
- AI 失败 reject `AiError`（`code/message/retryable`），页面用 `$fail(e)`。
- 选中的模型已到 `retireAt` 时，`ai.js` 会换成 `hy4-flash` 并回调 `onModelReplaced(from, to)`，页面提示用户。
- 随机密码：`wx.getRandomValues` 是异步回调，页面先取够字节再传给纯函数。

## 未核实

真机行为、SDK 原始错误对象形状、流式是否带 usage、温度参数是否全模型接受。
