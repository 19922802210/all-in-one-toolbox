// 文案工坊模板：恰为 12 个指定模板
// 字段 placeholder 里的人名、公司只用假数据（张三、李四、示例公司），不放真实个人信息
// 字段 type：text 单行 | textarea 多行 | select 单选（options 为可选项）
const text = (key, label, placeholder, required = true) => ({ key, label, type: 'text', required, placeholder });
const area = (key, label, placeholder, required = true) => ({ key, label, type: 'textarea', required, placeholder });
const select = (key, label, options, required = true) => ({ key, label, type: 'select', required, options, placeholder: '' });

// 取字段值：空值返回 fallback
const v = (values, key, fallback = '无') => {
  const s = String((values && values[key]) || '').trim();
  return s || fallback;
};

const TEMPLATES = [
  {
    id: 'weekly', name: '工作周报', category: '办公', icon: 'doc', desc: '把本周做的事整理成条理清楚的周报',
    fields: [
      text('name', '姓名', '例如：张三'),
      text('dept', '部门 / 岗位', '例如：示例公司 行政部'),
      area('done', '本周完成', '例如：整理了 3 月考勤表；对接了供应商李四'),
      area('plan', '下周计划', '例如：完成设备盘点；组织一次安全培训'),
      area('issue', '问题与需要协调', '例如：仓库钥匙需要补配一把', false),
      select('style', '风格', ['简洁', '详细'])
    ],
    buildPrompt: (x) => `请帮我写一份工作周报，风格${v(x, 'style', '简洁')}。\n姓名：${v(x, 'name')}\n部门/岗位：${v(x, 'dept')}\n本周完成：${v(x, 'done')}\n下周计划：${v(x, 'plan')}\n问题与需要协调：${v(x, 'issue')}\n要求：分「本周完成、下周计划、问题与协调」三部分，用条目列出，不编造我没提供的事项。`
  },
  {
    id: 'notice', name: '通知公告', category: '办公', icon: 'doc', desc: '起草正式、清楚的内部通知',
    fields: [
      text('title', '通知主题', '例如：关于清明节放假安排的通知'),
      text('audience', '通知对象', '例如：示例公司全体员工'),
      area('content', '要点内容', '例如：4 月 4 日至 6 日放假，4 月 7 日正常上班'),
      text('time', '时间 / 截止时间', '例如：4 月 3 日 18:00 前', false),
      text('issuer', '发布部门', '例如：示例公司行政部')
    ],
    buildPrompt: (x) => `请起草一份正式的通知公告。\n主题：${v(x, 'title')}\n对象：${v(x, 'audience')}\n要点：${v(x, 'content')}\n时间要求：${v(x, 'time')}\n发布部门：${v(x, 'issuer')}\n要求：标题、正文、落款齐全，语气正式简洁，不添加我没提供的具体数字和日期。`
  },
  {
    id: 'safety', name: '安全检查报告', category: '办公', icon: 'doc', desc: '把现场检查记录写成规范的检查报告',
    fields: [
      text('site', '检查地点', '例如：示例公司一号仓库'),
      text('date', '检查日期', '例如：2026 年 3 月 12 日'),
      text('inspector', '检查人', '例如：李四'),
      area('found', '发现的问题', '例如：灭火器过期 2 个；消防通道堆放纸箱'),
      area('measure', '整改要求', '例如：3 日内更换灭火器并清理通道', false)
    ],
    buildPrompt: (x) => `请根据检查记录写一份安全检查报告。\n检查地点：${v(x, 'site')}\n检查日期：${v(x, 'date')}\n检查人：${v(x, 'inspector')}\n发现的问题：${v(x, 'found')}\n整改要求：${v(x, 'measure', '请根据问题给出建议的整改措施，并注明是建议')}\n要求：包含检查概况、问题清单（逐条）、整改措施和复查要求，措辞客观，不夸大。`
  },
  {
    id: 'schedule', name: '排班说明', category: '办公', icon: 'calendar', desc: '写给团队看的排班安排说明',
    fields: [
      text('period', '排班周期', '例如：4 月 1 日至 4 月 7 日'),
      text('team', '班组 / 岗位', '例如：示例公司前台组'),
      area('staff', '人员与班次', '例如：张三 早班；李四 晚班；周日轮休'),
      area('rule', '排班规则与注意事项', '例如：换班需提前一天报备', false)
    ],
    buildPrompt: (x) => `请写一份排班说明，发给团队成员看。\n周期：${v(x, 'period')}\n班组：${v(x, 'team')}\n人员与班次：${v(x, 'staff')}\n规则与注意事项：${v(x, 'rule')}\n要求：先给总体说明，再用表格或条目列出每个人的班次，最后写注意事项；语气友好清楚。`
  },
  {
    id: 'minutes', name: '会议纪要', category: '办公', icon: 'doc', desc: '把零散记录整理成纪要和待办',
    fields: [
      text('topic', '会议主题', '例如：三月份运营例会'),
      text('time', '时间 / 地点', '例如：3 月 5 日 10:00，示例公司会议室'),
      text('people', '参会人', '例如：张三、李四'),
      area('notes', '会议记录（可以很乱）', '例如：张三说库存偏高；李四提出下月促销；决定周五前出方案')
    ],
    buildPrompt: (x) => `请把下面的会议记录整理成会议纪要。\n主题：${v(x, 'topic')}\n时间/地点：${v(x, 'time')}\n参会人：${v(x, 'people')}\n记录：${v(x, 'notes')}\n要求：分「会议概况、讨论要点、决议、待办事项（负责人和期限）」，记录里没提到的负责人或期限写「待定」，不要编造。`
  },
  {
    id: 'leave', name: '请假条', category: '办公', icon: 'doc', desc: '生成得体的请假条',
    fields: [
      text('name', '姓名', '例如：张三'),
      select('kind', '假别', ['事假', '病假', '年假', '调休']),
      text('range', '请假时间', '例如：3 月 10 日至 3 月 11 日，共 2 天'),
      area('reason', '请假原因', '例如：家中有事需要处理'),
      text('to', '收件人', '例如：示例公司人事部 李四', false)
    ],
    buildPrompt: (x) => `请写一份请假条。\n姓名：${v(x, 'name')}\n假别：${v(x, 'kind', '事假')}\n时间：${v(x, 'range')}\n原因：${v(x, 'reason')}\n收件人：${v(x, 'to', '部门负责人')}\n要求：格式规范，语气礼貌，包含工作交接的一句话安排；不要写我没提供的细节。`
  },
  {
    id: 'summary', name: '工作总结', category: '办公', icon: 'doc', desc: '阶段性工作总结，有成绩也有反思',
    fields: [
      text('period', '总结周期', '例如：2026 年第一季度'),
      text('role', '岗位', '例如：示例公司 采购专员'),
      area('result', '主要成果', '例如：完成 12 家供应商评估；采购成本下降 3%'),
      area('lack', '不足与反思', '例如：合同归档不及时', false),
      area('plan', '后续打算', '例如：建立供应商档案；优化下单流程', false)
    ],
    buildPrompt: (x) => `请帮我写一份工作总结。\n周期：${v(x, 'period')}\n岗位：${v(x, 'role')}\n主要成果：${v(x, 'result')}\n不足与反思：${v(x, 'lack')}\n后续打算：${v(x, 'plan')}\n要求：分「工作回顾、主要成果、不足与反思、下一步计划」，语言务实，数字只用我给的。`
  },
  {
    id: 'moments', name: '朋友圈文案', category: '营销', icon: 'sparkle', desc: '为活动、新品、日常配一段文案',
    fields: [
      text('topic', '内容主题', '例如：示例公司周年庆，全场 8 折'),
      select('tone', '语气', ['轻松', '文艺', '商务', '幽默']),
      select('size', '长度', ['短（50 字内）', '中（100 字左右）', '长（200 字左右）']),
      text('words', '想带上的关键词', '例如：感谢有你、限时三天', false)
    ],
    buildPrompt: (x) => `请写 3 条不同的朋友圈文案。\n主题：${v(x, 'topic')}\n语气：${v(x, 'tone', '轻松')}\n长度：${v(x, 'size', '中（100 字左右）')}\n关键词：${v(x, 'words')}\n要求：每条风格有区别，可适当加表情，不夸大宣传，不使用「最」「第一」等绝对化用语。`
  },
  {
    id: 'ptitle', name: '商品标题', category: '营销', icon: 'sparkle', desc: '按平台习惯生成多个商品标题',
    fields: [
      text('product', '商品名称', '例如：示例公司 保温杯 500ml'),
      area('feature', '卖点', '例如：316 不锈钢；保温 12 小时；防漏'),
      select('platform', '平台', ['淘宝', '拼多多', '京东', '小红书', '抖音']),
      text('crowd', '目标人群', '例如：上班族、学生', false)
    ],
    buildPrompt: (x) => `请为商品写 8 个标题。\n商品：${v(x, 'product')}\n卖点：${v(x, 'feature')}\n平台：${v(x, 'platform', '淘宝')}\n目标人群：${v(x, 'crowd')}\n要求：符合该平台的标题风格和长度习惯，突出卖点，不使用违禁词和绝对化用语，卖点只用我提供的。`
  },
  {
    id: 'video', name: '短视频脚本', category: '营销', icon: 'sparkle', desc: '分镜头的短视频脚本',
    fields: [
      text('topic', '视频主题', '例如：示例公司新店开业探店'),
      select('time', '时长', ['15 秒', '30 秒', '60 秒']),
      area('point', '想突出的内容', '例如：环境干净；店长张三亲自迎宾；开业优惠'),
      text('audience', '目标观众', '例如：附近的上班族', false)
    ],
    buildPrompt: (x) => `请写一个短视频脚本。\n主题：${v(x, 'topic')}\n时长：${v(x, 'time', '30 秒')}\n想突出：${v(x, 'point')}\n观众：${v(x, 'audience')}\n要求：用表格列出「镜头序号、画面、台词/旁白、时长」，开头 3 秒要有吸引点，结尾有行动号召。`
  },
  {
    id: 'translate', name: '中英翻译', category: '语言', icon: 'type', desc: '中英互译，保留语气',
    fields: [
      area('text', '要翻译的内容', '例如：感谢您的来信，李四会在两个工作日内回复您。'),
      select('dir', '方向', ['自动识别', '中译英', '英译中']),
      text('scene', '使用场景', '例如：商务邮件', false)
    ],
    buildPrompt: (x) => `请翻译下面的内容，方向：${v(x, 'dir', '自动识别')}（自动识别时，中文译成英文，其他语言译成中文）。\n使用场景：${v(x, 'scene')}\n内容：\n${v(x, 'text')}\n要求：保持原文语气和格式，只输出译文；有歧义的词在末尾用一行括号说明。`
  },
  {
    id: 'polish', name: '文章润色', category: '语言', icon: 'type', desc: '让文字更通顺、更正式或更简洁',
    fields: [
      area('text', '原文', '例如：我们公司最近搞了个活动，大家都来参加吧，有好多奖品。'),
      select('goal', '润色方向', ['更通顺', '更正式', '更简洁', '更生动']),
      text('keep', '需要保留的内容', '例如：活动名称《示例公司开放日》', false)
    ],
    buildPrompt: (x) => `请润色下面的文字，方向：${v(x, 'goal', '更通顺')}。\n需要保留：${v(x, 'keep')}\n原文：\n${v(x, 'text')}\n要求：保持原意，不添加原文没有的事实；先给润色后的全文，再用 2 到 3 条说明主要改了什么。`
  }
];

const CATEGORIES = ['办公', '营销', '语言'];

// 生成温度（2026-12 第二轮，L11）：按模板类型给默认值，不跟随设置页的「对话参数」。
// 办公文书要求稳定、不编造，取 0.5；营销文案需要多给几种说法，取 0.9；
// 翻译要忠实原文，取 0.3；润色在保留原意的前提下改写，取 0.5。
const CATEGORY_TEMPERATURE = { 办公: 0.5, 营销: 0.9, 语言: 0.5 };
const TEMPLATE_TEMPERATURE = { translate: 0.3 };
const DEFAULT_TEMPERATURE = 0.7;
TEMPLATES.forEach((t) => {
  if (typeof t.temperature !== 'number') {
    t.temperature = TEMPLATE_TEMPERATURE[t.id] !== undefined ? TEMPLATE_TEMPERATURE[t.id]
      : CATEGORY_TEMPERATURE[t.category] !== undefined ? CATEGORY_TEMPERATURE[t.category] : DEFAULT_TEMPERATURE;
  }
});

const getTemplate = (id) => TEMPLATES.find((t) => t.id === id) || null;

module.exports = { TEMPLATES, CATEGORIES, getTemplate, DEFAULT_TEMPERATURE };
