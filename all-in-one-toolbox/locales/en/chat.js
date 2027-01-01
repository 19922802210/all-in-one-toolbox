// English strings: chat page (chat) and session drawer (drawer)
module.exports = {
  chat: {
    navTitle: 'AI Chat', newTitle: 'New chat', noMessages: 'No messages yet', loadFailedTitle: 'Could not load chat', loadFailed: 'Could not read local chats. Please retry',
    emptyTitle: 'How can I help?', emptyDesc: 'Tap a quick prompt, or type below', placeholder: 'Ask something…', drawPlaceholder: 'Describe the image, e.g. a red festive poster for Example Co.',
    drawToggle: 'Draw', drawOn: 'Drawing', drawHint: 'Draw mode: your message generates an image right in this chat', drawGenerating: 'Painting…', drawSlow: 'The model is busy; still waiting…',
    drawFailed: 'Could not generate the image. Please retry', drawSaveFailed: 'The image was generated but could not be saved on this device. Please retry', drawEmpty: 'Describe what you want to draw first',
    thinking: 'Thinking…', degraded: 'Streaming is not supported here; the whole reply came back at once', interrupted: 'Interrupted: no new content for a long time; what arrived is kept above',
    stopped: 'Stopped (the server may still be generating)', stoppedEmpty: ', nothing was generated', retry: 'Retry', export: 'Export', copy: 'Copy', copied: 'Copied',
    regenerate: 'Regenerate', fav: 'Favorite', faved: 'Favorited', favAdded: 'Favorited', favRemoved: 'Removed from favorites', favPrompt: 'Saved as a prompt favorite', favFailed: 'Could not favorite',
    saveToAlbum: 'Save to album', saveImage: 'Save image', imageGone: 'The image expired or cannot be opened',
    exportDocx: 'Export Word', exportXlsx: 'Export Excel', exportPdf: 'Export PDF', exportGenerating: 'Generating', exportSend: 'Send file', exportOpen: 'Open and save',
    exportSendFailed: 'Sending cancelled or failed', exportOpenFailed: 'Could not open', exportUnsupported: 'This WeChat version does not support this action', exportFailed: 'Export failed; check the cloud function and font configuration',
    sessions: 'Chats', sessionFull: 'You already have 50 chats. Delete an old one first', createFailed: 'Could not create', createSessionFailed: 'Could not create a chat',
    pickModel: 'Choose model', modelHint: 'Applies to the next request right away, and your choice is remembered.',
    settingsTitle: 'Chat settings', systemPrompt: 'System prompt', customTitle: 'Custom prompts ({n}/5)', namePlaceholder: 'Name (max 10 chars, optional)',
    textPlaceholder: 'e.g. You are a patient support agent; apologize first, then give a solution', saveUse: 'Save and use', customFull: 'You already have 5 custom prompts. Delete one to add another.',
    roundsLabel: 'Context rounds: {n}', roundsHint: 'Each request carries only this many recent rounds; more rounds use more quota.',
    tempLabel: 'Temperature: {t}', tempHint: 'Lower is steadier, higher is more varied. If a model rejects it, it is dropped and retried.',
    modelReplaced: '{from} is retired; switched to {to}', modelRetired: 'This model is retired and cannot be selected',
    deleteSession: 'Delete chat', deleteSessionBody: 'All messages in this chat will be deleted together and cannot be restored.', deleted: 'Deleted',
    cleanupPartial: 'Some image cache could not be cleaned up', deleteMsg: 'Delete message', deleteMsgBody: 'This message will be removed from this chat.', stopFirst: 'Generating; stop first',
    codeCopied: 'Code copied', linkCopied: 'Link copied; open it in a browser', linkCopyFailed: 'Could not copy the link',
    promptSaved: 'Saved and selected', deletePrompt: 'Delete prompt', deletePromptBody: 'Chats using it will fall back to the general assistant.',
    myMsg: 'My message', assistantReply: 'Assistant reply', menuCopy: 'Copy', menuFav: 'Favorite', menuFavPrompt: 'Favorite as prompt', menuUnfav: 'Unfavorite', menuDelete: 'Delete', menuSave: 'Save to album',
    trimmed: 'More than 200 messages; the oldest were dropped', storageFull: 'Storage is full: this message was not saved. Clear history or gallery in Settings', saveFailed: 'Save failed', settingsSaveFailed: 'Settings were not saved',
    promptEmpty: 'Prompt text cannot be empty', promptTooLong: 'A prompt can have at most {n} characters', promptLimit: 'At most {n} custom prompts', customName: 'Custom {n}', genFailed: 'Generation failed. Please retry',
    parseTitle: 'Parse document', parseNote: 'The file is uploaded to your own CloudBase environment to extract text, and the cloud copy is deleted afterwards. The extracted text is sent to the model with your message.', parsing: 'Parsing', parseFailed: 'Document parsing failed. Check the cloud function deployment and file format, or retry',
    imageSaveFailed: 'Could not save the image. Please retry', filePickerTitle: 'Choose a chat file', filePickerNote: 'WeChat opens your chat file list so you can pick a file. This only reads the file and never forwards it to anyone.', filePickerContinue: 'Continue', filePickerCancel: 'Cancel',
    emoji: 'Emoji',
    att: {
      add: 'Add attachment', emoji: 'Emoji', photo: 'Choose image', camera: 'Camera', video: 'Choose video', file: 'Choose file',
      remove: 'Remove', unavailable: 'This feature is unavailable in this WeChat version', imageLarge: 'Image exceeds 2 MB; compress it and try again',
      imageFormat: 'Only JPG, PNG and WebP images are supported', readFailed: 'Could not read the file',
      imageReady: 'Image selected; sent to Hunyuan and saved locally in chat', imageModel: 'Images require Hunyuan 4 or Hunyuan 4 Flash; switch models first',
      imageRetry: 'Image regeneration is unavailable; select the image and send it again', fileReady: 'Text read: ',
      textLarge: 'Text file exceeds 64 KB; split it and try again', encoding: 'Only UTF-8 text files are supported',
      fileUnsupported: 'Only UTF-8 text files (txt, md, csv, json, xml, log) are parsed. PDF, DOC, DOCX and XLSX need a parser service and are not sent to the model.',
      videoUnsupported: 'Video is not read, sampled or sent. A video model is not connected.'
    }
  },
  drawer: {
    title: 'Chats', newChat: 'New chat', empty: 'No chats yet. Sending a message creates one',
    rename: 'Rename', renameHint: 'Enter a new name (max 30 chars)', nameEmpty: 'Name cannot be empty', renameFailed: 'Rename failed',
    delete: 'Delete', sessionMenu: 'Chat', menuRename: 'Rename', menuDelete: 'Delete'
  }
};
