// 演示模式的全部文案与示例数据（中英双语）。
// 演示回复、提示条、配置说明页的文字都集中在这里，页面和 WXML 里不写死，方便后续统一抽取做国际化。
// 所有人名、公司均为虚构：张三、李四、示例公司。

const LANGS = ['zh', 'en'];

// 界面文案（提示条、配置说明页、演示相关提示）
const UI = {
  zh: {
    bannerText: '演示模式：回复为预置示例，未调用云开发',
    bannerAction: '如何开启真实 AI',
    setupTitle: '配置说明',
    setupModeLabel: '当前模式',
    modeDemo: '演示模式（未配置环境 ID）',
    modeReal: '真实模式（已配置环境 ID）',
    setupIntro: '没有配置云开发环境时，小程序自动进入演示模式：对话返回预置示例回复，生图返回本地占位图，不会消耗任何额度。',
    stepsTitle: '开启真实 AI 的步骤',
    steps: [
      '把项目根目录的 config.example.js 复制一份，命名为 config.js（该文件已被 .gitignore 忽略，不会被提交）。',
      '在 config.js 里填入自己的小程序 appid 和云开发环境 ID（envId）。',
      '把 project.config.json 里的 appid 改成自己的 AppID，微信开发者工具里不要用游客模式。',
      '在开发者工具中开通云开发，基础库调到 3.17.4 以上，重新编译。',
      '回到本页确认当前模式显示为「真实模式」，提示条会自动消失。'
    ],
    judgeTitle: '如何判断当前模式',
    judge: '环境 ID 为空，或仍是 your-xxx、<xxx> 之类的占位符，就是演示模式；填了真实环境 ID 即为真实模式。',
    quotaTitle: '额度说明',
    quota: '额度来源取决于调用方式：小程序基础库直接调用、小程序调云函数/云托管、云开发控制台，三类各有各的规则，请以云开发控制台显示为准，不要开通付费。',
    copyPath: '复制文件名',
    copied: '已复制 config.example.js',
    back: '返回',
    demoTag: '示例',
    clearDemo: '清除演示数据',
    clearDemoDone: '演示数据已清除',
    clearDemoNone: '没有可清除的演示数据',
    imageNote: '演示模式：这是本地占位图，不是 AI 生成的结果'
  },
  en: {
    bannerText: 'Demo mode: replies are canned examples, CloudBase is not called',
    bannerAction: 'How to enable real AI',
    setupTitle: 'Setup guide',
    setupModeLabel: 'Current mode',
    modeDemo: 'Demo mode (no environment ID configured)',
    modeReal: 'Real mode (environment ID configured)',
    setupIntro: 'Without a CloudBase environment the mini program starts in demo mode: chat returns canned replies, image generation returns a local placeholder, and no quota is used.',
    stepsTitle: 'Steps to enable real AI',
    steps: [
      'Copy config.example.js in the project root and name the copy config.js (it is listed in .gitignore and will not be committed).',
      'Fill in your own mini program appid and CloudBase environment ID (envId) in config.js.',
      'Change appid in project.config.json to your own AppID. Do not use guest mode in WeChat DevTools.',
      'Enable CloudBase in DevTools, set the base library to 3.17.4 or later, and recompile.',
      'Come back to this page and check the mode reads "Real mode". The banner then disappears.'
    ],
    judgeTitle: 'How to tell which mode is active',
    judge: 'If the environment ID is empty or still a placeholder such as your-xxx or <xxx>, the app is in demo mode. A real environment ID means real mode.',
    quotaTitle: 'About quota',
    quota: 'Quota rules depend on how the call is made: directly from the mini program base library, from the mini program through a cloud function or CloudBase Run, or from the CloudBase console. Each has its own rules. Check the CloudBase console and do not enable paid plans.',
    copyPath: 'Copy file name',
    copied: 'Copied config.example.js',
    back: 'Back',
    demoTag: 'Demo',
    clearDemo: 'Clear demo data',
    clearDemoDone: 'Demo data cleared',
    clearDemoNone: 'No demo data to clear',
    imageNote: 'Demo mode: this is a local placeholder, not an AI result'
  }
};

// 对话演示回复。keywords 命中最后一条用户消息即采用；general 按轮转挑选
const CHAT_REPLIES = {
  code: {
    keywords: /代码|函数|编程|脚本|code|function|script|javascript|python|\bjs\b|bug/i,
    zh: '下面是一个把数组按字段分组的 JavaScript 示例：\n\n```js\n// 按 key 把列表分组\nfunction groupBy(list, key) {\n  return list.reduce((acc, item) => {\n    (acc[item[key]] = acc[item[key]] || []).push(item);\n    return acc;\n  }, {});\n}\n\nconst staff = [\n  { name: \'张三\', dept: \'行政部\' },\n  { name: \'李四\', dept: \'财务部\' },\n  { name: \'王五\', dept: \'行政部\' }\n];\nconsole.log(groupBy(staff, \'dept\'));\n```\n\n- 时间复杂度 O(n)\n- 不修改原数组\n\n> 这是演示模式的预置回复，不是模型实时生成的内容。',
    en: 'Here is a JavaScript example that groups an array by a field:\n\n```js\n// Group a list by key\nfunction groupBy(list, key) {\n  return list.reduce((acc, item) => {\n    (acc[item[key]] = acc[item[key]] || []).push(item);\n    return acc;\n  }, {});\n}\n\nconst staff = [\n  { name: \'Zhang San\', dept: \'Admin\' },\n  { name: \'Li Si\', dept: \'Finance\' },\n  { name: \'Wang Wu\', dept: \'Admin\' }\n];\nconsole.log(groupBy(staff, \'dept\'));\n```\n\n- Time complexity is O(n)\n- The original array is not modified\n\n> This is a canned reply from demo mode, not live model output.'
  },
  // 通用回复，按轮转选择（重新生成会换下一条）
  general: [
    {
      zh: '你好，我是演示模式下的助手。这里的回复都是预置的示例，用来展示界面效果。\n\n我可以演示这些排版：\n\n1. **加粗**和*斜体*\n2. 有序、无序列表\n3. 行内代码如 `config.js`\n\n要体验真实回答，请打开「配置说明」，按步骤填入自己的云开发环境 ID。',
      en: 'Hello, I am the assistant in demo mode. Every reply here is a canned example that shows how the interface looks.\n\nFormatting I can show:\n\n1. **Bold** and *italic* text\n2. Ordered and unordered lists\n3. Inline code such as `config.js`\n\nTo get real answers, open the setup guide and fill in your own CloudBase environment ID.'
    },
    {
      zh: '这是第二条示例回复，演示一段带表格和引用的内容：\n\n| 人员 | 事项 | 状态 |\n| --- | --- | --- |\n| 张三 | 整理示例公司考勤表 | 已完成 |\n| 李四 | 对接供应商 | 进行中 |\n\n> 演示数据均为虚构，不对应任何真实人员。\n\n点「重新生成」会轮换到下一条示例。',
      en: 'This is the second canned reply, showing a table and a quote:\n\n| Person | Task | Status |\n| --- | --- | --- |\n| Zhang San | Organize attendance sheet for Example Co. | Done |\n| Li Si | Follow up with the supplier | In progress |\n\n> All demo data is fictional and matches no real person.\n\nTap "Regenerate" to rotate to the next example.'
    },
    {
      zh: '第三条示例回复。一个简单的安排建议：\n\n- 上午：处理示例公司的邮件和审批\n- 中午：与李四确认下周会议室\n- 下午：整理张三提交的周报\n\n你也可以试试输入「写一段代码」，会看到带代码块的回复。',
      en: 'The third canned reply. A simple schedule suggestion:\n\n- Morning: handle email and approvals for Example Co.\n- Noon: confirm next week\'s meeting room with Li Si\n- Afternoon: review the weekly report from Zhang San\n\nTry typing "write some code" to see a reply with a code block.'
    }
  ]
};

// 文案工坊演示结果。match 命中模板提示词开头的短语；文案模板提示词均为中文，故只有中文
const COPY_RESULTS = [
  { id: 'weekly', match: /工作周报/, text: '**工作周报**\n\n姓名：张三　部门：示例公司 行政部\n\n**一、本周完成**\n- 整理 3 月考勤表并核对完毕\n- 对接供应商李四，确认办公用品报价\n\n**二、下周计划**\n- 完成设备盘点\n- 组织一次安全培训\n\n**三、问题与协调**\n- 仓库钥匙需要补配一把\n\n（演示模式示例，非模型生成）' },
  { id: 'notice', match: /通知公告/, text: '**关于清明节放假安排的通知**\n\n全体员工：\n\n根据国家规定并结合示例公司实际，现将清明节放假安排通知如下：\n\n1. 放假时间：4 月 4 日至 4 月 6 日，共 3 天。\n2. 4 月 7 日（周一）正常上班。\n3. 放假期间请各部门做好安全检查，值班人员由行政部张三统一安排。\n\n特此通知。\n\n示例公司行政部' },
  { id: 'email', match: /工作邮件/, text: '**主题：关于下周产品评审会议的安排**\n\n李四经理，您好：\n\n下周三下午 14:00 将在 3 号会议室召开产品评审会议，预计 1 小时，请您确认能否参加。\n\n如有时间冲突，请告知可选时段，我来协调。\n\n谢谢。\n\n张三\n示例公司 行政部' },
  { id: 'event', match: /活动策划/, text: '**活动策划方案：示例公司春季员工团建**\n\n**一、活动目标**\n增进部门沟通，提升团队凝聚力。\n\n**二、参与人群**\n示例公司全体员工，约 40 人。\n\n**三、流程安排**\n- 09:00 集合出发\n- 10:30 分组破冰游戏\n- 12:00 午餐\n- 14:00 拓展项目\n- 17:00 返程\n\n**四、预算与分工**\n预算由行政部张三汇总，物资由李四负责采购。' },
  { id: 'minutes', match: /会议纪要/, text: '**会议纪要**\n\n- 主题：第二季度工作安排\n- 参会人：张三、李四、王五\n\n**一、讨论要点**\n1. 季度目标按月拆分\n2. 采购流程简化为两级审批\n\n**二、待办事项**\n| 事项 | 负责人 | 期限 |\n| --- | --- | --- |\n| 输出采购新流程 | 李四 | 本周五 |\n| 汇总各部门预算 | 张三 | 下周三 |' },
  { id: 'leave', match: /请假条/, text: '**请假条**\n\n尊敬的领导：\n\n我是示例公司行政部员工张三，因家中有事需请事假 2 天（具体日期以申请为准），期间工作已与同事李四交接完毕。\n\n恳请批准。\n\n申请人：张三' },
  { id: 'summary', match: /工作总结/, text: '**季度工作总结**\n\n**主要成果**\n- 完成示例公司全年固定资产盘点\n- 办公用品采购成本较上季度下降\n\n**不足与反思**\n- 流程文档更新不及时\n\n**下阶段计划**\n- 与李四协作完善采购制度\n- 建立月度巡检机制' },
  { id: 'moments', match: /朋友圈文案/, text: '**文案 1（轻松）**\n周末来示例公司的小店坐坐，咖啡的香气刚刚好。\n\n**文案 2（简洁）**\n新品上架，欢迎品尝。\n\n**文案 3（走心）**\n每一份用心，都值得被看见。谢谢每一位老朋友。' },
  { id: 'ptitle', match: /商品写 8 个标题/, text: '1. 示例公司同款 保温杯 大容量 316 不锈钢\n2. 316 不锈钢保温杯 24 小时长效保温\n3. 办公室必备 便携保温水杯\n4. 大容量保温杯 男女通用 防漏盖\n5. 简约保温杯 送礼自用两相宜\n6. 316 食品级内胆 保温杯 耐用不串味\n7. 通勤随手杯 轻量保温 一手可握\n8. 新款保温杯 冷热双用 开盖即饮' },
  { id: 'video', match: /短视频脚本/, text: '**短视频脚本（30 秒）**\n\n| 镜头 | 画面 | 台词/字幕 |\n| --- | --- | --- |\n| 1（0-5 秒）| 特写：打开杯盖，热气升起 | 一杯热水，也是仪式感 |\n| 2（5-15 秒）| 办公桌场景，张三端起杯子 | 通勤、开会，一杯随身 |\n| 3（15-25 秒）| 倒水、旋盖、倒置不漏 | 防漏设计，放心装包 |\n| 4（25-30 秒）| 产品全景加标语 | 示例公司，温暖每一天 |' },
  { id: 'translate', match: /翻译下面的内容/, text: '**译文（演示）**\n\nThank you for your support. We will send the meeting notes to everyone by Friday.\n\n> 演示模式不做真实翻译，此为固定示例。' },
  { id: 'polish', match: /润色下面的文字/, text: '**润色后**\n\n感谢各位同事本季度的辛勤付出。在大家的共同努力下，示例公司顺利完成了各项重点工作，下一阶段我们将继续保持，稳步推进。\n\n**修改说明**\n- 理顺了长句，去掉重复表述\n- 保留了原文的感谢语气' }
];

// 无模板命中时的文案兜底
const COPY_FALLBACK = '**演示结果**\n\n这是文案工坊在演示模式下的预置示例。配置自己的云开发环境后，这里会显示模型根据你填写的内容生成的成稿。\n\n示例：张三在示例公司负责行政工作，近期与李四对接了办公用品采购。';

// 首次启动预置的示例会话。session 带 demo:true，切换真实模式后可一键清除
const DEMO_SESSIONS = {
  zh: [
    {
      title: '示例：整理本周周报',
      messages: [
        { role: 'user', content: '帮我整理张三这周的周报：对接了供应商李四，整理了考勤表。' },
        { role: 'assistant', content: '好的，整理如下：\n\n**本周完成**\n- 对接供应商李四，确认报价\n- 整理考勤表并核对\n\n**下周计划**\n- 待补充\n\n（演示模式预置内容）' }
      ]
    },
    {
      title: '示例：示例公司团建方案',
      messages: [
        { role: 'user', content: '给示例公司 40 人写一个一天团建的流程。' },
        { role: 'assistant', content: '一天团建建议流程：\n\n1. 09:00 集合出发\n2. 10:30 破冰游戏\n3. 12:00 午餐\n4. 14:00 拓展项目\n5. 17:00 返程\n\n预算可请李四汇总。' }
      ]
    },
    {
      title: '示例：写一段代码',
      messages: [
        { role: 'user', content: '写一段代码，把员工按部门分组。' },
        { role: 'assistant', content: '```js\nfunction groupBy(list, key) {\n  return list.reduce((acc, x) => ((acc[x[key]] = acc[x[key]] || []).push(x), acc), {});\n}\n```\n\n传入员工列表和 `dept` 即可。' }
      ]
    }
  ],
  en: [
    {
      title: 'Demo: draft a weekly report',
      messages: [
        { role: 'user', content: 'Help me organize Zhang San\'s weekly report: followed up with supplier Li Si and tidied the attendance sheet.' },
        { role: 'assistant', content: 'Here is the draft:\n\n**Done this week**\n- Followed up with supplier Li Si on the quote\n- Tidied and checked the attendance sheet\n\n**Next week**\n- To be added\n\n(Canned content from demo mode)' }
      ]
    },
    {
      title: 'Demo: team outing for Example Co.',
      messages: [
        { role: 'user', content: 'Write a one-day outing schedule for 40 people at Example Co.' },
        { role: 'assistant', content: 'Suggested schedule:\n\n1. 09:00 Meet and depart\n2. 10:30 Icebreaker games\n3. 12:00 Lunch\n4. 14:00 Team activities\n5. 17:00 Return\n\nLi Si can total the budget.' }
      ]
    },
    {
      title: 'Demo: write some code',
      messages: [
        { role: 'user', content: 'Write code that groups staff by department.' },
        { role: 'assistant', content: '```js\nfunction groupBy(list, key) {\n  return list.reduce((acc, x) => ((acc[x[key]] = acc[x[key]] || []).push(x), acc), {});\n}\n```\n\nPass the staff list and `dept`.' }
      ]
    }
  ]
};

// 画廊示例图片卡片：图片文件在 assets/demo/，由 scripts/gen-demo-assets.js 生成
const DEMO_IMAGES = [
  { file: '/assets/demo/demo-1.png', zh: '示例：橙色日落下的办公室', en: 'Demo: an office at orange sunset' },
  { file: '/assets/demo/demo-2.png', zh: '示例：蓝色海边的咖啡店', en: 'Demo: a coffee shop by the blue sea' },
  { file: '/assets/demo/demo-3.png', zh: '示例：绿色草地上的野餐', en: 'Demo: a picnic on green grass' },
  { file: '/assets/demo/demo-4.png', zh: '示例：紫色星空下的帐篷', en: 'Demo: a tent under a purple sky' }
];

const IMAGE_SIZE = { width: 384, height: 384 };

// 取界面语言：系统语言以 zh 开头用中文，否则英文；读不到时用中文
function detectLang(getWx) {
  try {
    const w = getWx ? getWx() : typeof wx !== 'undefined' ? wx : null;
    const info = w && (w.getAppBaseInfo ? w.getAppBaseInfo() : w.getSystemInfoSync());
    const lang = info && info.language;
    if (!lang) return 'zh';
    return /^zh/i.test(lang) ? 'zh' : 'en';
  } catch (e) {
    return 'zh';
  }
}

const ui = (lang) => UI[LANGS.includes(lang) ? lang : 'zh'];

module.exports = { LANGS, UI, CHAT_REPLIES, COPY_RESULTS, COPY_FALLBACK, DEMO_SESSIONS, DEMO_IMAGES, IMAGE_SIZE, detectLang, ui };
