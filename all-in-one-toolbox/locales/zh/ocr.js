// 中文文案：拍照识字（ocr）与拍照翻译（translate）
module.exports = {
  ocr: {
    navTitle: '拍照识字',
    title: '拍照或选图，识别图中的文字',
    desc: '适合纸质文档、招牌、说明书。图片会发送给云端模型识别，结果只保存在本机。',
    camera: '拍照', album: '从相册选',
    busy: '正在识别…', busyHint: '通常几秒到十几秒',
    resultTitle: '识别结果', copy: '复制结果', copied: '已复制', copyEmpty: '还没有可复制的结果',
    retake: '换一张', preview: '已选图片',
    failed: '识别失败，请重试',
    hint: '识别结果仅供参考，重要内容请人工核对；图片只用于本次识别，不上传到其他服务器。',
    imageLarge: '图片压缩后仍超过 2 MB，请换一张再试', imageFormat: '仅支持 JPG、PNG、WebP 图片',
    readFailed: '读取图片失败，请重试', pickFailed: '选择图片失败，请重试', unavailable: '当前微信版本不支持选图',
    noEnv: '还没配置云开发环境 ID：复制 config.example.js 为 config.js，填入你的环境 ID 后重新编译（见 README）',
    previewFailed: '图片已失效或无法打开'
  },
  translate: {
    navTitle: '拍照翻译',
    title: '拍照或选图，翻译图中的文字',
    desc: '先识别图中的文字，再翻译成你选的语言。图片会发送给云端模型，结果只保存在本机。',
    target: '翻译成', targetHint: '默认按界面语言选好，可随时切换',
    camera: '拍照', album: '从相册选',
    busy: '正在识别并翻译…', busyHint: '通常几秒到十几秒',
    resultTitle: '翻译结果', copy: '复制结果', copied: '已复制', copyEmpty: '还没有可复制的结果',
    retake: '换一张', retranslate: '换语言重译', preview: '已选图片',
    failed: '翻译失败，请重试',
    hint: '翻译仅供参考，重要内容请人工核对；图片只用于本次翻译，不上传到其他服务器。',
    imageLarge: '图片压缩后仍超过 2 MB，请换一张再试', imageFormat: '仅支持 JPG、PNG、WebP 图片',
    readFailed: '读取图片失败，请重试', pickFailed: '选择图片失败，请重试', unavailable: '当前微信版本不支持选图',
    noEnv: '还没配置云开发环境 ID：复制 config.example.js 为 config.js，填入你的环境 ID 后重新编译（见 README）',
    previewFailed: '图片已失效或无法打开'
  }
};
