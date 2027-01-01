// 中文文案：公共、tabBar、存储与备份错误、AI 错误码、格式化
module.exports = {
  common: {
    appName: '综合工具箱',
    tabHome: '首页', tabChat: '对话', tabImage: '生图', tabTools: '工具箱', tabMine: '我的',
    emptyTitle: '这里还是空的', errorTitle: '出错了', retry: '重试', errorCode: '错误码：',
    ok: '确定', cancel: '取消', confirmTitle: '请确认', copy: '复制', copied: '已复制', copyFailed: '复制失败',
    delete: '删除', deleted: '已删除', clear: '清空', close: '关闭', save: '保存', back: '返回', fav: '收藏', faved: '已收藏', unfav: '取消收藏',
    opFailed: '操作失败', saveFailed: '保存失败', deleteFailed: '删除失败', saveToAlbum: '保存到相册', albumDenied: '没有相册权限，请在设置里允许「保存到相册」', albumFailed: '保存到相册失败', savedAlbum: '已保存到相册',
    readLocalFailed: '读取本地数据失败，请重试', result: '结果', copyResult: '复制结果',
    themeSystem: '跟随系统', themeLight: '浅色', themeDark: '深色', langAuto: '跟随系统', langZh: '中文', langEn: 'English', sep: '；',
    kv: '{k}：{v}', withCode: '{msg}（{code}）', codeFallback: '代码', generating: '（生成中）', copyCode: '复制代码'
  },
  storage: {
    tooBig: '内容太大，存不下', noSpace: '存储空间不足，请清理历史', removeFailed: '删除失败',
    newSession: '新对话', sessionFull: '会话已满 {n} 个，请先删除旧会话', sessionMissing: '会话不存在',
    favEmpty: '没有可收藏的内容', favDup: '已经收藏过了', favFull: '收藏已满 300 条，请先删除一些',
    imageMissing: '图片记录不存在', draftTooLong: '草稿太长', unknownScope: '未知的清理范围',
    aux: { recent: '最近使用', draft: '草稿', usage: '用量统计', noSpace: '存储空间不足，{what}没能保存，可到「设置」清理历史或画廊', tooBig: '{what}太长，没能保存' }
  },
  backupCheck: {
    notBackup: '不是本工具箱的备份文件', schema: '备份版本不支持', tooBig: '备份超过 5MB',
    settingsMissing: '设置缺失', customPrompts: '自定义提示词格式错误', lang: '语言设置格式错误', sessions: '会话格式错误', messages: '消息格式错误',
    favs: '收藏格式错误', gallery: '画廊格式错误', recent: '最近使用格式错误', usage: '用量格式错误', drafts: '草稿格式错误',
    allInvalid: '备份里的条目全部格式异常，已拒绝导入', rollbackFailed: '；回滚也没有完全成功，有 {n} 项数据没能恢复，请不要清除小程序数据，重新导入一次备份或重启后再查看',
    shareUnsupported: '当前版本不支持分享文件，请用复制', writeFailed: '写文件失败', readFailed: '读取文件失败',
    stageNoSpace: '存储空间不足：导入时要临时多占一份备份大小的空间。可先到「设置」清理画廊或历史后再试',
    stageNoSpaceUntouched: '存储空间不足：导入时要临时多占一份备份大小的空间。原数据没有改动，可先到「设置」清理画廊或历史后再试',
    customPromptDefault: '自定义',
    stageMismatch: '暂存的数据读回来和备份不一致（{key}），已放弃导入',
    commitNoSpace: '存储空间不足，替换成新数据时写入失败',
    recoverDone: '上次导入备份被中断，已自动完成', recoverFailTitle: '上次导入没有完成',
    recoverFailBody: '存储空间不足，还有 {n} 项数据没写进去。请到「我的 → 设置」清理画廊或历史，下次打开小程序会继续完成；也可以到「数据备份」重新导入。'
  },
  errors: {
    E_SDK_MISSING: '当前微信基础库太旧，请升级微信，或把开发者工具基础库调到 3.17.4 以上',
    E_MODEL_OFFLINE: '这个模型已下线或不可用，请换一个模型',
    E_QUOTA: '额度用完了或资源不足，请到云开发控制台查看资源包（不要开通付费）',
    E_RATE: '请求太频繁，请稍等几秒再试',
    E_MODERATION: '内容没通过安全审核，请换个说法',
    E_AUTH: '云开发环境未就绪：请确认填了自己的 AppID（游客模式不行）',
    E_NO_ENV: '还没配置云开发环境 ID：复制 config.example.js 为 config.js，填入你的环境 ID 后重新编译（见 README）',
    E_PARAM: '参数不被接受，请在设置里恢复默认温度',
    E_TIMEOUT: '等太久了，可能网络慢或模型忙，请重试',
    E_NET: '网络不通，请检查网络后重试',
    E_SERVER: '服务暂时出错，请稍后重试',
    E_EMPTY: '模型没有返回内容，请重试或换个说法',
    E_STREAM_SHAPE: '请求已发出，但返回格式不是流式，为避免重复扣费没有自动重发。可以稍后手动重试',
    E_IDLE: '长时间没有收到新内容，已中断，前面收到的部分已保留',
    E_IMAGE_TIMEOUT: '等了很久还没出图。服务端可能还在生成，并可能已经扣了额度；结果晚到会自动存进画廊，建议先等几分钟再决定是否重试',
    E_STORAGE: '本地存储空间不足，请到设置清理历史',
    E_UNKNOWN: '出了点问题，请重试'
  },
  fmt: {
    morning: '早上好', noon: '中午好', afternoon: '下午好', evening: '晚上好',
    weekday: '星期{d}', weekdays: ['日', '一', '二', '三', '四', '五', '六'],
    div1: '100000000', unit1: '{n} 亿', digits1: '2', div2: '10000', unit2: '{n} 万', digits2: '1', div3: '0', unit3: '{n}', digits3: '0',
    base64Invalid: '不是有效的 Base64 文本',
    base64BadChar: '含有 Base64 不允许的字符「{c}」（第 {n} 个字符）', base64Mixed: '标准写法（+ /）和 URL 安全写法（- _）混在了一起', base64PadPos: '= 只能出现在末尾，而且最多两个',
    base64PadLen: '带 = 填充时总长度应是 4 的倍数，可能复制时少了或多了字符', base64Len: '长度不对（去掉 = 后长度除以 4 余 1），可能复制时少了字符', base64NotUtf8: '解码出的内容不是 UTF-8 文字'
  },
  menu: { cancel: '取消' }
};
