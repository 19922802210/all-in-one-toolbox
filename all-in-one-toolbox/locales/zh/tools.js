// 中文文案：工具箱首页与可见工具（单位换算、字数统计、货币换算）；工具名称和说明在 cfg.js 的 toolsCfg 分区
module.exports = {
  tl: {
    navTitle: '工具箱', searchPlaceholder: '搜索单位、字数或货币', emptyTitle: '没有找到工具', emptyDesc: '换个关键词试试，比如「单位」「货币」', clearSearch: '清除搜索',
    foot: '单位换算和字数统计在本地完成；货币换算需要获取汇率'
  },
  tool_unit: {
    from: '从', to: '到', swap: '⇅ 交换', inputPlaceholder: '输入数字', outputPlaceholder: '结果，也可以直接输入', hint: '上下两个框都能输入，改哪边就算另一边；结果保留 12 位有效数字',
    copyEmpty: '请先输入要换算的数字', length: '长度', weight: '重量', temperature: '温度',
    mm: '毫米', cm: '厘米', m: '米', km: '千米', in: '英寸', ft: '英尺', yd: '码', mi: '英里', chi: '市尺', li: '市里',
    mg: '毫克', g: '克', kg: '千克', t: '吨', jin: '斤', liang: '两', lb: '磅', oz: '盎司', C: '摄氏度 ℃', F: '华氏度 ℉', K: '开尔文 K',
    enterNumber: '请输入数字', onlyNumber: '只能输入数字，例如 12.5 或 -3', tooBig: '数字太大了', pickCategory: '请选择换算类型', pickUnit: '请选择单位', belowZero: '温度不能低于绝对零度（-273.15℃）'
  },
  tool_wordcount: {
    placeholder: '在这里输入或粘贴文字，下面实时统计', emptyHint: '还没有内容，下面的数字都是 0', hint: '字符数按看到的字计，组合表情（如 👨‍👩‍👧）、国旗、带声调的字母都算 1 个；末尾的一个换行不另算一行；英文词包含数字和 don\'t 这类写法',
    copyStats: '复制统计结果', copyEmpty: '请先输入要统计的文字', copied: '已复制统计结果', inputLabel: '输入文字',
    chars: '字符数', charsNoSpace: '不含空格', cjk: '中文字', words: '英文词', lines: '行数', paragraphs: '段落数', bytes: 'UTF-8 字节'
  },
  tool_currency: {
    amountLabel: '输入金额', amountPlaceholder: '输入金额', targetLabel: '同时换算', noData: '暂无数据',
    rateMeta: '{source} · 汇率日期 {date}', disclaimer: '仅供参考，实际交易汇率和费用以服务商为准。',
    copyResult: '复制结果', refresh: '更新汇率', copied: '已复制', noCopy: '暂无可复制的结果', copyRateDate: '汇率日期：{date}',
    cacheSource: '离线缓存', remoteSource: 'Frankfurter 参考汇率',
    noNetwork: '无法联网更新汇率：请先检查网络。若一直失败，请到微信公众平台「开发管理 → 开发设置 → 服务器域名」把 https://api.frankfurter.dev 加入 request 合法域名', cacheSaveFailed: '汇率已更新，但缓存保存失败',
    staleCache: '更新失败，已继续使用上次缓存（请留意日期）。若一直失败，请确认微信小程序后台已在 request 合法域名中加入 https://api.frankfurter.dev', noRates: '暂无汇率：请联网后重试。若一直失败，请到微信公众平台把 https://api.frankfurter.dev 加入 request 合法域名',
    names: {
      CNY: 'CNY 人民币', USD: 'USD 美元', EUR: 'EUR 欧元', JPY: 'JPY 日元', HKD: 'HKD 港元', GBP: 'GBP 英镑',
      AUD: 'AUD 澳元', CAD: 'CAD 加元', CHF: 'CHF 瑞士法郎', SGD: 'SGD 新加坡元', KRW: 'KRW 韩元', NZD: 'NZD 新西兰元'
    }
  }
};
