// 中文文案：对话页（chat）与会话抽屉（drawer）
module.exports = {
  chat: {
    navTitle: 'AI 对话', newTitle: '新对话', noMessages: '还没有消息', loadFailedTitle: '读取对话失败', loadFailed: '读取本地对话失败，请重试',
    emptyTitle: '有什么可以帮你', emptyDesc: '点一个快捷提问，或直接在下面输入', placeholder: '问点什么…', drawPlaceholder: '描述想画的画面，例如：示例公司开业海报，红色喜庆',
    drawToggle: '画图', drawOn: '画图中', drawHint: '画图模式：发送后会生成图片并直接出现在对话里', drawGenerating: '正在画图…', drawSlow: '模型有点忙，还在继续等…',
    drawFailed: '生成失败，请重试', drawSaveFailed: '图片已生成，但没能存到本机，请重试', drawEmpty: '先描述一下想画什么',
    thinking: '思考中…', degraded: '当前环境不支持流式，已整段返回', interrupted: '已中断：长时间没有收到新内容，已保留收到的部分',
    stopped: '已停止（服务端可能仍在生成）', stoppedEmpty: '，没有生成内容', retry: '重试', export: '导出', copy: '复制', copied: '已复制',
    regenerate: '重新生成', fav: '收藏', faved: '已收藏', favAdded: '已收藏', favRemoved: '已取消收藏', favPrompt: '已收藏为提示词', favFailed: '收藏失败',
    saveToAlbum: '保存到相册', saveImage: '保存图片', imageGone: '图片已失效或无法打开',
    exportDocx: '导出 Word', exportXlsx: '导出 Excel', exportPdf: '导出 PDF', exportGenerating: '正在生成', exportSend: '发送文件', exportOpen: '打开并保存',
    exportSendFailed: '发送取消或失败', exportOpenFailed: '打开失败', exportUnsupported: '当前微信版本不支持此操作', exportFailed: '导出失败，请检查云函数和字体配置',
    sessions: '会话', sessionFull: '会话已满 50 个，请先删除旧会话', createFailed: '新建失败', createSessionFailed: '新建会话失败',
    pickModel: '选择模型', modelHint: '切换后立即对下一次请求生效，并记住你的选择。',
    settingsTitle: '对话设置', systemPrompt: '系统提示词', customTitle: '自定义提示词（{n}/5）', namePlaceholder: '名称（10 字内，可不填）',
    textPlaceholder: '例如：你是一位耐心的客服，回答先道歉再给方案', saveUse: '保存并选用', customFull: '已有 5 个自定义提示词，删掉一个才能再加。',
    roundsLabel: '上下文轮数：{n} 轮', roundsHint: '每次请求只带最近这么多轮问答，越多越耗额度。',
    tempLabel: '温度：{t}', tempHint: '越低越稳，越高越发散。个别模型不接受时会自动去掉温度重试。',
    modelReplaced: '{from} 已下线，已改用 {to}', modelRetired: '该模型已下线，不能选择',
    deleteSession: '删除会话', deleteSessionBody: '会话里的所有消息会一起删除，无法恢复。', deleted: '已删除',
    cleanupPartial: '图片缓存未能清理', deleteMsg: '删除消息', deleteMsgBody: '这条消息会从本会话中删除。', stopFirst: '正在生成，请先停止',
    codeCopied: '代码已复制', linkCopied: '链接已复制，可到浏览器打开', linkCopyFailed: '复制链接失败',
    promptSaved: '已保存并选用', deletePrompt: '删除提示词', deletePromptBody: '删除后使用它的会话会改用通用助手。',
    myMsg: '我的消息', assistantReply: '助手回复', menuCopy: '复制', menuFav: '收藏', menuFavPrompt: '收藏为提示词', menuUnfav: '取消收藏', menuDelete: '删除', menuSave: '保存到相册',
    trimmed: '消息超过 200 条，已丢弃最旧的', storageFull: '存储空间不足，这条消息没能保存，请到「设置」清理历史或画廊', saveFailed: '保存失败', settingsSaveFailed: '设置没能保存',
    promptEmpty: '提示词内容不能为空', promptTooLong: '提示词最多 {n} 字', promptLimit: '自定义提示词最多 {n} 个', customName: '自定义{n}', genFailed: '生成失败，请重试',
    parseTitle: '解析文档', parseNote: '文件将上传至你的云开发环境提取文字，并在解析后尝试删除云端副本。提取内容会随对话发送给模型。', parsing: '正在解析', parseFailed: '文档解析失败，请检查云函数部署、文件格式或重试',
    imageSaveFailed: '图片保存失败，请重试', filePickerTitle: '选择聊天文件', filePickerNote: '微信会打开聊天文件列表供你选择文件，这只是读取文件，不会把文件转发给任何人。', filePickerContinue: '继续选择', filePickerCancel: '取消',
    emoji: '表情',
    att: {
      add: '添加附件', emoji: '表情', photo: '选择图片', camera: '拍照', video: '选择视频', file: '选择文件',
      remove: '移除', unavailable: '当前微信版本不支持此入口', imageLarge: '图片超过 2 MB，请压缩后重试',
      imageFormat: '仅支持 JPG、PNG、WebP 图片', readFailed: '读取失败，请重试',
      imageReady: '图片已选；发送至混元后保存在本机对话', imageModel: '图片需要混元 4 或混元 4 Flash，请先切换模型',
      imageRetry: '图片问题暂不支持重新生成，请重新选择图片再发送', fileReady: '已读取文本：',
      textLarge: '文本文件超过 64 KB，请拆分后重试', encoding: '仅支持 UTF-8 文本文件',
      fileUnsupported: '目前仅解析 UTF-8 文本文件（txt、md、csv、json、xml、log）。PDF、DOC、DOCX、XLSX 尚未接入解析服务，未发送给模型。',
      videoUnsupported: '当前不读取视频，也不抽帧或发送封面；尚未接入视频模型。'
    }
  },
  drawer: {
    title: '会话', newChat: '新对话', empty: '还没有会话，发一条消息会自动创建',
    rename: '重命名', renameHint: '输入新名称（30 字以内）', nameEmpty: '名称不能为空', renameFailed: '重命名失败',
    delete: '删除', sessionMenu: '会话', menuRename: '重命名', menuDelete: '删除'
  }
};
