// 中文文案：生图页
module.exports = {
  image: {
    navTitle: 'AI 生图', errorTitle: '暂时不能生图', loadFailed: '读取本地图片记录失败，请重试',
    promptTitle: '想画什么', clear: '清空', placeholder: '例如：示例公司开业海报，红色喜庆', styleLabel: '风格（可不选）', sizeLabel: '尺寸',
    sizeHelpTitle: '图片尺寸', sizeHelpBody: '比例决定图片的宽高：1:1 适合头像，3:4 和 9:16 适合竖图，4:3 和 16:9 适合横图。实际输出以模型结果为准。',
    generate: '生成图片', generating: '生成中…', retryGenerate: '重试生成', waitHint: '通常需要十几秒到一分钟。切到别的页面也会继续，生成好会放进画廊', slowHint: '已经等了一会儿，模型有点忙，还在继续等待…',
    retryTail: '，点上面的按钮重试', galleryTitle: '我的图片', galleryHint: '长按图片或点「···」操作', emptyTitle: '还没有图片', emptyDesc: '写一句描述，点「生成图片」', remoteTag: '12 小时内有效',
    emptyPrompt: '先写一句想要的画面吧', promptTooLong: '提示词最多 {n} 字', joiner: '，',
    missing: '图片文件不在本机', expired: '图片地址已过期',
    menuReuse: '复用提示词', menuCopy: '复制提示词', menuFav: '收藏提示词', menuUnfav: '取消收藏提示词', menuSave: '保存到相册', menuDelete: '删除',
    domainFail: '下载域名未配置：请在小程序后台「downloadFile 合法域名」添加 {host}，开发调试可勾选“不校验合法域名”', hostFallback: '图片所在域名', downloadFail: '图片下载失败，可能地址已过期或网络不通，请重试', recordFailed: '保存图片记录失败',
    done: '图片已生成', genFailed: '生成失败，请重试',
    lateTitle: '上一张可能还在生成', lateBody: '上一次请求超时后，服务端可能仍在生成并已扣额度，结果晚到会自动放进画廊。现在再生成会再扣一次额度，确定继续吗？', lateGo: '仍要生成',
    lateDoneUnsaved: '上次超时的图片生成好了，但没能存进画廊，请先保存到相册', lateDoneStored: '上次超时的图片生成好了，已放进画廊',
    unsavedToast: '图片已生成，但没能存进画廊，请先保存到相册',
    unsavedDomain: '图片已生成但没存到本机：请在小程序后台 downloadFile 合法域名添加 {host}。地址 12 小时内有效', unsavedHostFallback: '图片域名', unsavedQuota: '本机存储空间不足，图片只保留了临时地址（12 小时内有效），请删除一些旧图', unsavedOther: '图片已生成，但没能存到本机，地址 12 小时内有效',
    unsavedCard: '图片已生成，但没能存进画廊：{msg}。请先保存到相册{tail}', saveFailedFallback: '保存失败', remoteTail: '（地址 12 小时内有效）',
    unusable: '{notice}，可以复用提示词或删除', previewFailed: '预览失败', menuTitle: '图片操作', promptCopied: '提示词已复制', putInInput: '已放入输入框',
    favDone: '已收藏提示词', favFailed: '收藏失败', favRemoved: '已取消收藏',
    deleteTitle: '删除图片', deleteBody: '图片和提示词记录会一起删除，无法恢复。', noFile: '这张图没有可保存的文件', saveFailed: '保存失败，请重试', savedAlbum: '已保存到相册',
    permTitle: '需要相册权限', permBody: '请在设置里允许「保存到相册」，然后再试一次。', goSettings: '去设置'
  }
};
