// 中文文案：工具箱首页与 11 个工具（工具名称和说明在 cfg.js 的 tools 分区）
module.exports = {
  tl: {
    navTitle: '工具箱', searchPlaceholder: '搜索工具，例如 json、二维码', emptyTitle: '没有找到工具', emptyDesc: '换个关键词试试，比如「编码」「时间」', clearSearch: '清除搜索',
    foot: '全部在手机本地完成，不联网、不上传'
  },
  tool_timestamp: {
    tsTitle: '时间戳 → 日期', tsHint: '按位数自动识别：10 位秒、13 位毫秒、16 位微秒、19 位纳秒；换算到毫秒时向下取整', tsPlaceholder: '例如 1700000000',
    dtTitle: '日期 → 时间戳', dtHint: '不带时区按手机本地时区计算，时间可省略；也可以贴回上面的 UTC 时间（如 2025-01-02T03:04:05.123Z、+08:00）', dtPlaceholder: '例如 2025-01-02 03:04:05', now: '现在',
    recognized: '识别为', unitSec: '秒', unitMs: '毫秒', unitUs: '微秒', unitNs: '纳秒', local: '本地时间', utc: 'UTC 时间', zone: '按时区', zoneLocal: '本机时区',
    empty: '请先输入时间戳', notNumber: '时间戳只能是数字，例如 1700000000 或 1700000000000', tooBig: '数字太大，超出了可表示的日期范围',
    emptyDate: '请先输入日期时间', badFormat: '格式不对，请写成 2025-01-02 03:04:05（时间可省略，可带 .123 毫秒和 Z、+08:00 时区）', notExist: '这个日期时间不存在，请检查月份、日期和时分秒', badZone: '时区写法不对，应在 -14:00 到 +14:00 之间，分钟不超过 59'
  },
  tool_json: {
    inputLabel: '输入 JSON', placeholder: '在这里粘贴 JSON 文本', indent2: '缩进 2 空格', indent4: '缩进 4 空格', indentTab: '缩进 Tab', format: '格式化', minify: '压缩', check: '校验',
    hint: '数字和字符串按原文保留，超过 16 位的大整数不会丢精度，重复的键也不会被合并（会提示）；开头的 BOM 会自动去掉', noResult: '还没有可用的结果', copyEmpty: '还没有可复制的结果，请先格式化或压缩',
    empty: '请先输入或粘贴 JSON', position: '第 {line} 行第 {col} 列：{reason}。附近原文：{near}', invalid: '这段文本不是合法的 JSON', valid: 'JSON 合法', minified: '已压缩', formatted: '已格式化',
    sumArray: '（数组，{n} 项）', sumObject: '（对象，{n} 个属性）', sumValue: '（单个值）',
    unexpectedEnd: '文本意外结束', unexpectedChar: '出现了意外的字符「{c}」',
    errUnicode: '\\u 后面需要 4 位十六进制数', errEscape: '不认识的转义写法，反斜杠后只能是 " \\ / b f n r t u', errNewline: '字符串里不能直接换行，请写成 \\n', errControl: '字符串里不能直接写控制字符（如 Tab），请写成 \\t 等转义', errStringEnd: '字符串没有结束的引号', errNumber: '数字写法不对', errMinus: '负号后面需要数字', errLeadingZero: '数字不能以 0 开头（例如 01），需要的话写成字符串 "01"', errDecimal: '小数点后面需要数字', errDepth: '嵌套层数太多（超过 500 层）',
    errKeyQuote: '这里需要用双引号括起来的属性名，{d}', errKeyBare: '属性名必须用双引号括起来，例如 "name"', errColon: '属性名后面需要冒号「:」，{d}', errCommaObj: '这里需要逗号「,」或右花括号「}」，{d}', errCommaArr: '这里需要逗号「,」或右方括号「]」，{d}', errTrailing: '内容在这里应该已经结束，{d}', errTrailingComma: '最后一项后面多了一个逗号「,」，请删掉', needValue: '这里需要一个值（字符串、数字、对象、数组、true、false 或 null），{d}', errParse: '无法解析',
    expEnd: '文本意外结束，可能少了右括号或引号', expSingleQuote: 'JSON 的字符串和属性名要用双引号「"」，不能用单引号', expComment: 'JSON 不支持注释，请删掉 // 或 /* */ 注释', expFullSpace: '这里有一个全角空格，请换成普通空格或删掉', expBom: '这里有一个看不见的 BOM 字符（U+FEFF），请删掉', expCnPunct: '这里是中文标点「{c}」，JSON 要用英文标点', expNonStd: 'JSON 不支持 {w}，可以改成 null 或字符串',
    noteSep: '；', bomRemoved: '已去掉开头看不见的 BOM 字符（U+FEFF）', duplicates: '有 {n} 处重复的键：{list}{more}，已全部原样保留；很多程序读取时只保留最后一个', dupItem: '「{k}」（第 {line} 行）', dupSep: '、', dupMore: ' 等', unsafeNumber: '含超出 JS 精度的数字，已按原文保留'
  },
  tool_wordcount: {
    placeholder: '在这里输入或粘贴文字，下面实时统计', emptyHint: '还没有内容，下面的数字都是 0', hint: '字符数按看到的字计，组合表情（如 👨‍👩‍👧）、国旗、带声调的字母都算 1 个；末尾的一个换行不另算一行；英文词包含数字、带重音的字母和 don\'t 这类写法',
    copyStats: '复制统计结果', copyEmpty: '请先输入要统计的文字', copied: '已复制统计结果', inputLabel: '输入文字',
    chars: '字符数', charsNoSpace: '不含空格', cjk: '中文字', words: '英文词', lines: '行数', paragraphs: '段落数', bytes: 'UTF-8 字节'
  },
  tool_textlines: {
    inputLabel: '每行一条', placeholder: '每行写一条，例如客户名单', hint: '中文按拼音排序，数字按大小（第2条 排在 第10条 前面）；末尾的一个换行不算一行', run: '开始处理', emptyOut: '处理后没有剩下内容', copyEmpty: '还没有可复制的结果，请先点「开始处理」',
    optTrim: '去首尾空格', optRemoveEmpty: '去空行', optDedupe: '去重（保留首次出现）', optIgnoreCase: '去重忽略大小写', sortNone: '不排序', sortAsc: '正序', sortDesc: '倒序',
    note: '处理前 {before} 行，处理后 {after} 行，去掉 {removed} 行', empty: '请先输入要处理的文本，每行一条'
  },
  tool_case: {
    inputLabel: '输入文字', placeholder: '例如 hello world 或 getUserName', modeLabel: '转换方式', run: '转换', hint: '驼峰、下划线、短横线会逐行处理；字母和数字以外的字符（空格、_ - . / 标点、表情）都当作分隔符，中文按文字保留', copyEmpty: '还没有可复制的结果，请先点「转换」',
    upper: '全大写', lower: '全小写', title: '首字母大写', camel: '小驼峰', pascal: '大驼峰', snake: '下划线', kebab: '短横线', empty: '请先输入要转换的文字', noMode: '请选择一种转换方式', noWords: '没有可转换的字母或数字（命名风格只保留文字和数字，符号会被去掉）'
  },
  tool_url: {
    inputLabel: '输入文本', placeholder: '例如 https://example.com/搜索?q=张三', modeLabel: '模式', hint: '参数值模式用于 ?a=这里 的内容；整条网址模式只转义中文和空格等', encode: '编码', decode: '解码',
    modeComponent: '参数值（全部转义）', modeFull: '整条网址（保留 : / ? & =）', noResult: '还没有可用的结果', copyEmpty: '还没有可复制的结果，请先编码或解码',
    empty: '请先输入要处理的文本', badEncoding: '这段文本不是有效的 URL 编码，可能有不完整的 %XX，或编码的不是 UTF-8 文字', cannotEncode: '文本里有无法编码的字符（例如不成对的表情符号），请检查后重试', failed: '处理失败，请检查输入',
    plusSpace: '解码时把 + 当作空格', plusHint: '表单提交和多数网站的查询串用 + 表示空格，默认打开。原文里的加号编码后是 %2B，不受影响；如果要解码的内容里 + 就是加号本身（例如整条网址模式编码过的文本），请关掉',
    badAt: '这段文本不是有效的 URL 编码：第 {n} 个字符「{frag}」处，{why}', whyHex: '% 后面应该是两位十六进制数', whyUtf8: '这组 %XX 拼不成合法的 UTF-8 文字'
  },
  tool_base64: {
    inputLabel: '输入文本', placeholder: '例如 你好，世界 或 5L2g5aW9', hint: '支持中文和表情（UTF-8）。解码时可粘贴带换行的 Base64，标准写法和 URL 安全写法（- _）都认，末尾的 = 可以省略，data:...;base64, 前缀会自动去掉', encode: '编码', encodeUrl: '编码（URL 安全）', decode: '解码',
    noResult: '还没有可用的结果', copyEmpty: '还没有可复制的结果，请先编码或解码', empty: '请先输入要处理的文本',
    decodeFailed: '解码失败：{why}', noteText: '共 {n} 字节，按 UTF-8 解码', noteBinary: '解码结果不是 UTF-8 文字（可能是图片等二进制数据），已按十六进制显示，共 {n} 字节', noteCut: '，只显示前 {max} 字节'
  },
  tool_password: {
    length: '长度：{n} 位', lengthPre: '长度：', lengthPost: ' 位', include: '包含', hint: '每个选中的类型至少出现一次。易混淆字符指 O 0 o I l 1 |', generate: '生成密码', resultLabel: '结果（长按可选中）', strength: '强度：',
    copyPwd: '复制密码', another: '换一个', foot: '密码只在本机生成，不保存、不上传。随机数来自系统安全随机数接口，拿不到时不会生成', copyFirst: '请先点「生成密码」',
    optLower: '小写字母', optUpper: '大写字母', optDigit: '数字', optSymbol: '符号', optNoAmbiguous: '排除易混淆字符',
    strengthText: '{label}（约 {bits} 位）', noApi: '当前微信版本没有系统安全随机数接口（wx.getRandomValues），为避免生成能被猜到的密码，没有生成。请升级微信后再试', apiFailed: '系统安全随机数获取失败，没有生成密码，请再点一次', apiFailedWhy: '系统安全随机数获取失败（{why}），没有生成密码，请再点一次', shortBytes: '返回的随机数长度不对',
    levelWeak: '弱', levelFair: '一般', levelGood: '较强', levelStrong: '很强',
    errRandom: '随机数不够用', lengthRange: '长度需要是 {min} 到 {max} 之间的整数', pickType: '请至少选择一种字符类型', noRandom: '没有拿到随机数，请重试', randomShort: '随机数不够用，请再点一次生成'
  },
  tool_datediff: {
    startLabel: '开始日期', endLabel: '结束日期', pickDate: '点这里选择日期', today: '今天', includeEnd: '把结束日也算进去', autoHint: '选好两个日期后自动计算',
    hint: '工作日按周一至周五计算，没有排除法定节假日和调休', copy: '复制结果', copyFirst: '请先选择开始和结束日期',
    reversed: '开始日期晚于结束日期，已按相反顺序计算', days: '相差天数', weeks: '相差周数', ymd: '年月日', workdays: '工作日',
    daysV: '{n} 天', weeksV: '{w} 周 {d} 天', ymdV: '{y} 年 {m} 个月 {d} 天', workdaysV: '{n} 天',
    pickBoth: '请选择开始日期和结束日期', badDate: '日期格式不对，请用 2025-01-02 这样的写法（年份 1000 年以后）',
    textRange: '{start} 到 {end}{rev}', textRev: '（开始晚于结束，已按相反顺序计算）', textDays: '相差 {n} 天', textWeeks: '约 {w} 周 {d} 天', textYmd: '{y} 年 {m} 个月 {d} 天', textWork: '工作日 {n} 天（周一至周五，未排除法定节假日）'
  },
  tool_unit: {
    from: '从', to: '到', swap: '⇅ 交换', inputPlaceholder: '输入数字', outputPlaceholder: '结果，也可以直接输入', hint: '上下两个框都能输入，改哪边就算另一边；结果保留 12 位有效数字',
    copyEmpty: '请先输入要换算的数字', length: '长度', weight: '重量', temperature: '温度',
    mm: '毫米', cm: '厘米', m: '米', km: '千米', in: '英寸', ft: '英尺', yd: '码', mi: '英里', chi: '市尺', li: '市里',
    mg: '毫克', g: '克', kg: '千克', t: '吨', jin: '斤', liang: '两', lb: '磅', oz: '盎司', C: '摄氏度 ℃', F: '华氏度 ℉', K: '开尔文 K',
    enterNumber: '请输入数字', onlyNumber: '只能输入数字，例如 12.5 或 -3', tooBig: '数字太大了', pickCategory: '请选择换算类型', pickUnit: '请选择单位', belowZero: '温度不能低于绝对零度（-273.15℃）'
  },
  tool_qrcode: {
    inputLabel: '二维码内容', placeholder: '网址、文字、电话都可以，支持中文', levelLabel: '纠错等级', hint: '等级越高越耐脏污，但图案越密；一般选 M', make: '生成二维码', save: '保存到相册', copyContent: '复制内容',
    emptyHint: '生成后在这里显示二维码，可保存到相册', levelL: 'L 约 7%', levelM: 'M 约 15%', levelQ: 'Q 约 25%', levelH: 'H 约 30%',
    long: '内容有 {n} 个字符，超过 {max}，二维码会非常密，手机可能扫不出来，建议缩短', empty: '请先输入要生成二维码的内容', tooLong: '内容太长：约 {n} 字节，超过 {lv} 级的容量（最多约 {max} 字节，一个汉字占 3 字节）。请缩短内容，或把纠错等级调低（L 容量最大）', genFailed: '生成失败：{msg}',
    noCanvas: '没有找到画布', canvasNotReady: '画布没有准备好，请稍后再点一次', info: '版本 {v}，{s} × {s} 格', makeFirst: '请先生成二维码', saved: '已保存到相册', permTitle: '需要相册权限', permBody: '保存二维码需要「添加到相册」的权限，请在设置里允许后再试。', goSettings: '去设置', saveFailed: '保存失败，请重试',
    copyEmpty: '还没有内容可复制', contentCopied: '已复制内容'
  }
};
