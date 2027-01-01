// English strings: image page
module.exports = {
  image: {
    navTitle: 'AI Image', errorTitle: 'Image generation is unavailable', loadFailed: 'Could not read local image records. Please try again',
    promptTitle: 'What to draw', clear: 'Clear', placeholder: 'e.g. A red, festive opening poster for Example Co.', styleLabel: 'Style (optional)', sizeLabel: 'Size',
    sizeHelpTitle: 'Image sizes', sizeHelpBody: 'The ratio sets the width and height: 1:1 suits avatars, 3:4 and 9:16 suit portrait images, 4:3 and 16:9 suit landscape images. The actual output depends on the model.',
    generate: 'Generate image', generating: 'Generating…', retryGenerate: 'Retry', waitHint: 'This usually takes 10 to 60 seconds. It keeps running if you switch pages, and the result goes into the gallery', slowHint: 'It is taking a while. The model is busy and we are still waiting…',
    retryTail: '. Tap the button above to retry', galleryTitle: 'My images', galleryHint: 'Long press an image or tap "···" for actions', emptyTitle: 'No images yet', emptyDesc: 'Write a description and tap "Generate image"', remoteTag: 'Valid for 12 hours',
    emptyPrompt: 'Describe the picture you want first', promptTooLong: 'Prompts can have at most {n} characters', joiner: ', ',
    missing: 'Image file is not on this phone', expired: 'Image link has expired',
    menuReuse: 'Reuse prompt', menuCopy: 'Copy prompt', menuFav: 'Favorite prompt', menuUnfav: 'Remove favorite prompt', menuSave: 'Save to album', menuDelete: 'Delete',
    domainFail: 'Download domain is not configured. In the mini program admin console add {host} to the downloadFile legal domains. While debugging you can tick "Do not verify legal domains"', hostFallback: 'the image domain', downloadFail: 'Image download failed. The link may have expired or the network is down. Please retry', recordFailed: 'Could not save the image record',
    done: 'Image generated', genFailed: 'Generation failed. Please retry',
    lateTitle: 'Previous image may be on its way', lateBody: 'The last request timed out, but the server may still be generating it and has already charged quota. A late result is added to the gallery automatically. Generating again charges quota again. Continue?', lateGo: 'Generate anyway',
    lateDoneUnsaved: 'The timed-out image arrived, but it could not be added to the gallery. Save it to your album first', lateDoneStored: 'The timed-out image arrived and was added to the gallery',
    unsavedToast: 'The image was generated but could not be added to the gallery. Save it to your album first',
    unsavedDomain: 'Image generated but not saved on this phone. In the mini program admin console add {host} to the downloadFile legal domains. The link is valid for 12 hours', unsavedHostFallback: 'the image domain', unsavedQuota: 'Local storage is full, so only a temporary link was kept (valid for 12 hours). Delete some old images', unsavedOther: 'Image generated but could not be saved on this phone. The link is valid for 12 hours',
    unsavedCard: 'The image was generated but could not be added to the gallery: {msg}. Save it to your album first{tail}', saveFailedFallback: 'Save failed', remoteTail: ' (the link is valid for 12 hours)',
    unusable: '{notice}. You can reuse the prompt or delete it', previewFailed: 'Preview failed', menuTitle: 'Image actions', promptCopied: 'Prompt copied', putInInput: 'Put into the input box',
    favDone: 'Prompt favorited', favFailed: 'Could not favorite', favRemoved: 'Removed from favorites',
    deleteTitle: 'Delete image', deleteBody: 'The image and its prompt record are deleted together and cannot be restored.', noFile: 'This image has no file to save', saveFailed: 'Could not save. Please retry', savedAlbum: 'Saved to album',
    permTitle: 'Album permission needed', permBody: 'Please allow "Save to album" in Settings, then try again.', goSettings: 'Settings'
  }
};
