import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const platformSource = await readFile(new URL('../src/services/platform.js', import.meta.url), 'utf8');
const ringBellsSource = await readFile(new URL('../src/components/RingBellsStatus.js', import.meta.url), 'utf8');
const composerSource = await readFile(new URL('../src/components/MediaComposer.js', import.meta.url), 'utf8');
const appSource = await readFile(new URL('../App.js', import.meta.url), 'utf8');
const mediaSource = await readFile(new URL('../src/components/MediaMessage.js', import.meta.url), 'utf8');
const attachmentHookSource = await readFile(new URL('../src/hooks/useAttachmentUpload.js', import.meta.url), 'utf8');


test('profile and group image uploads use Expo File multipart parts to avoid unsupported FormDataPart errors', () => {
  assert.match(platformSource, /appendExpoFilePart/);
  assert.match(platformSource, /multipartPartMode:\s*'expo-file'/);
  assert.match(platformSource, /maxBytes:\s*12\s*\*\s*1024\s*\*\s*1024/);
});


test('chat attachment uploads use the shared multipart service and expose cancellation hooks', () => {
  const attachmentUpload = platformSource.match(/export const uploadAttachmentAsset=[^\n]+/)?.[0] || '';
  assert.match(attachmentUpload, /multipartPartMode='expo-file'/);
  assert.match(attachmentUpload, /ApiRoute\.UPLOAD_ATTACHMENT/);
  assert.match(attachmentUpload, /onProgress/);
  assert.match(attachmentUpload, /onCancelAvailable/);
  assert.match(platformSource, /const appendExpoFilePart =/);
  assert.match(platformSource, /form\.append\(fieldName,file\)/);
});

test('shared multipart contract covers image, voice, video and document attachments', () => {
  const attachmentUpload = platformSource.match(/export const uploadAttachmentAsset=[^\n]+/)?.[0] || '';
  assert.match(attachmentUpload, /ApiRoute\.UPLOAD_ATTACHMENT/);
  assert.match(attachmentUpload, /multipartPartMode='expo-file'/);
  assert.match(platformSource, /const appendNativeFilePart =/);
  assert.match(platformSource, /const appendExpoFilePart =/);
  assert.match(platformSource, /form\.append\(fieldName,file\)/);
  assert.match(composerSource, /uploadAttachmentAsset/);
  assert.match(composerSource, /type:\s*'voice'/);
  assert.match(composerSource, /type:\s*'video'/);
  assert.match(appSource, /useAttachmentUpload/);
});

test('voice and video uploads use native file parts with progress XHR', () => {
  assert.match(composerSource, /multipartPartMode:\s*'native'/);
  assert.match(composerSource, /type:\s*'voice'/);
  assert.match(composerSource, /type:\s*'video'/);
  assert.match(platformSource, /const appendNativeFilePart =/);
  assert.match(platformSource, /form\.append\(fieldName,\{uri:normalized\.uri,name:normalized\.name,type:normalized\.mimeType\}\)/);
  assert.match(platformSource, /onProgress,onCancelAvailable/);
  assert.match(platformSource, /xhr\.upload\.onprogress/);
  assert.match(platformSource, /xhr\.send\(formData\)/);
});

test('profile image upload uses the same supported Expo File multipart contract', () => {
  const mediaUpload = platformSource.match(/export const uploadMediaAsset=[^\n]+/)?.[0] || '';
  assert.match(mediaUpload, /ApiRoute\.MEDIA_UPLOAD/);
  assert.match(mediaUpload, /fieldName:\s*'image'/);
  assert.match(mediaUpload, /multipartPartMode:\s*'expo-file'/);
  assert.match(mediaUpload, /fallbackMime:\s*'image\/jpeg'/);
  assert.doesNotMatch(platformSource, /File\.fromUri\(/);
});

test('multipart fallback preserves MIME type and filename instead of unsupported data formats', () => {
  assert.match(platformSource, /blob\.slice\(0,\s*blob\.size,\s*normalized\.mimeType\)/);
  assert.match(platformSource, /form\.append\(fieldName,\s*typedBlob,\s*normalized\.name\)/);
  assert.match(platformSource, /fileBlob\.slice\(0,\s*fileBlob\.size,\s*file\.mimeType\)/);
  assert.match(platformSource, /form\.append\(key,fileBlob\.type===file\.mimeType\?fileBlob:fileBlob\.slice\(0,fileBlob\.size,file\.mimeType\),file\.name\)/);
});

test('mobile uploads use native FormData file parts for Android content/file URIs', () => {
  assert.match(platformSource, /new FormDataCtor\(\)/);
  assert.match(platformSource, /isNativeFileUri\s*=\s*uri\s*=>\s*\/\^\(content\|file\)/);
  assert.match(platformSource, /form\.append\(fieldName,\s*\{\s*uri:\s*normalized\.uri,\s*name:\s*normalized\.name,\s*type:\s*normalized\.mimeType\s*\}\)/);
  assert.match(platformSource, /body:\s*formData/);
  assert.doesNotMatch(platformSource, /UploadType\.MULTIPART/);
});

test('mobile uploads preserve MIME metadata and filename for native and Blob parts', () => {
  assert.match(platformSource, /original_filename:\s*parameters\.original_filename\s*\|\|\s*normalized\.name/);
  assert.match(platformSource, /blob\.slice\(0,\s*blob\.size,\s*normalized\.mimeType\)/);
  assert.match(platformSource, /form\.append\(fieldName,\s*typedBlob,\s*normalized\.name\)/);
});

test('mobile multi-attachment uploads enforce the 60 MB total request limit before building multipart data', () => {
  assert.match(platformSource, /totalBytes > 60 \* 1024 \* 1024/);
  assert.match(platformSource, /Select no more than 60 MB total across all files at a time/);
  assert.match(platformSource, /xhr\.timeout=600000/);
  assert.match(platformSource, /maxBatchBytes=60\*1024\*1024/);
  assert.match(platformSource, /const allAssets=\[asset,/);
  assert.match(platformSource, /Your internet may be working/);
});

test('media upload reports progress, server errors and retry without creating a message on client failure', () => {
  assert.match(platformSource, /xhr\.onload=\(\)=>\{/);
  assert.match(platformSource, /xhr\.ontimeout=\(\)=>/);
  assert.match(composerSource, /setUploadError/);
  assert.match(composerSource, /Retry/);
  assert.match(composerSource, /onMessage\(data\.message\)/);
});

test('Ring Bell media posting uses the shared upload route and exposes retry/success states', () => {
  assert.match(ringBellsSource, /ApiRoute\.STORY_MEDIA_UPLOAD/);
  assert.match(ringBellsSource, /maxBytes:\s*50\s*\*\s*1024\s*\*\s*1024/);
  assert.match(ringBellsSource, /Media posted successfully\./);
  assert.match(ringBellsSource, /Retry upload/);
  assert.match(ringBellsSource, /mediaPostError/);
  assert.match(ringBellsSource, /upload\?\.data\?\.filename/);
});


test('chat attachment preview uses the native Modal and dismisses after Send', () => {
  assert.ok(appSource.includes('  Modal,\n'));
  assert.match(appSource, /onRequestClose=\{\(\) => \{ if\(uploading\) cancelUpload\(\); else setAttachmentDraft\(null\); \}\}/);
  assert.match(appSource, /sendAttachment\(attachmentDraft/);
});

test('chat attachment upload is owned by useAttachmentUpload with progress and cancellation wired into the preview modal', () => {
  assert.match(appSource, /import \{ useAttachmentUpload \} from ['"]\.\/src\/hooks\/useAttachmentUpload['"]/);
  assert.match(appSource, /chatId: chat\.id/);
  assert.match(appSource, /onMessage: onMediaMessage/);
  assert.match(attachmentHookSource, /onProgress: progress => setAttachmentProgress\(progress\)/);
  assert.match(attachmentHookSource, /onCancelAvailable: cancel =>/);
  assert.match(attachmentHookSource, /multipartPartMode: attachmentDraft\.multipartPartMode \|\| 'native'/);
  assert.match(appSource, /onRequestClose=\{\(\) => \{ if\(uploading\) cancelUpload\(\); else setAttachmentDraft\(null\); \}\}/);
  assert.match(appSource, /if\(uploading\)\{ cancelUpload\(\); \} else \{ setAttachmentDraft\(null\); setAttachmentError\(''\); \}/);
  assert.match(appSource, /disabled=\{uploading\}/);
  assert.match(appSource, /Sending attachment… Please wait\./);
  assert.match(appSource, /ActivityIndicator color="#3157d5"/);
});

test('mobile attachment service exposes an active XHR cancellation handle and normalizes cancelled uploads', () => {
  assert.match(platformSource, /activeAttachmentUploadCancel/);
  assert.match(platformSource, /onCancelAvailable/);
  assert.match(platformSource, /xhr\.abort\(\)/);
  assert.match(platformSource, /code:'UPLOAD_CANCELLED'/);
  assert.match(platformSource, /finally\{activeAttachmentUploadCancel=null;onCancelAvailable\?\.\(null\);\}/);
});

test('video media preview keeps Cancel enabled during upload and wires cancellation to the active upload', () => {
  assert.match(composerSource, /cancelActiveAttachmentUpload/);
  assert.match(composerSource, /onCancelAvailable/);
  assert.match(composerSource, /accessibilityLabel=\{busy === 'upload' \? 'Cancel media upload' : 'Cancel media'\}/);
  assert.match(composerSource, /accessibilityState=\{\{ disabled: false \}\}/);
  assert.match(composerSource, /if \(busy === 'upload'\) \{ cancelRequested\.current = true; cancelActiveAttachmentUpload\(\); \}/);
  assert.match(composerSource, /error\?\.code === 'UPLOAD_CANCELLED'/);
});

test('attachment cancel action stays enabled and visibly active while uploading', () => {
  assert.match(appSource, /accessibilityLabel=\{uploading \? 'Cancel attachment upload' : 'Cancel attachment'\}/);
  assert.match(appSource, /accessibilityState=\{\{ disabled: false \}\}/);
  assert.match(appSource, /uploading && styles\.cancelTextActive/);
  assert.match(appSource, /if\(uploading\)\{ cancelUpload\(\); \}/);
});

test('mobile attachment hook clears the draft after UPLOAD_CANCELLED and does not report a cancellation as an upload error', async () => {
  assert.match(attachmentHookSource, /error\?\.code === 'UPLOAD_CANCELLED'/);
  assert.match(attachmentHookSource, /clearDraft\?\.\(\)/);
  assert.match(attachmentHookSource, /setAttachmentError\(''\)/);
  assert.match(attachmentHookSource, /cancelActiveAttachmentUpload\(\)/);
});


test('chat attachment chooser provides working camera, photo library and document actions with explicit close controls', () => {
  assert.match(appSource, /setAttachmentMenuOpen\(true\)/);
  assert.match(appSource, /requestCameraPermissionsAsync/);
  assert.match(appSource, /requestMediaLibraryPermissionsAsync/);
  assert.match(appSource, /launchCameraAsync/);
  assert.match(appSource, /launchImageLibraryAsync/);
  assert.match(appSource, /DocumentPicker\.getDocumentAsync/);
  assert.match(appSource, /multipartPartMode:\s*'native'/);
  assert.match(appSource, /accessibilityLabel="Close attachment menu"/);
  assert.match(appSource, />Cancel<\/Text>/);
  assert.match(appSource, /onRequestClose=\{\(\) => setAttachmentMenuOpen\(false\)\}/);
});

test('chat attachment chooser validates file availability and 60 MB limit before preview/upload', () => {
  assert.match(appSource, /const validateAttachment = asset =>/);
  assert.match(appSource, /size > 60 \* 1024 \* 1024/);
  assert.match(appSource, /Attachments cannot exceed 60 MB/);
  assert.match(appSource, /selected file is empty or its size could not be determined/);
});


test('attachment previews use a stable on-device cache and avoid repeated server downloads', () => {
  assert.match(platformSource, /cloudcomai-attachment-previews/);
  assert.match(platformSource, /attachment\.updated_at\|\|attachment\.created_at\|\|attachment\.file_size/);
  assert.match(platformSource, /if\(file\.exists&&Number\(file\.size\|\|0\)>0\)return file/);
  assert.doesNotMatch(platformSource, /\$\{Number\(attachment\.id\)\}-\$\{Date\.now\(\)\}/);
});


test('attachment chooser matches the native dialog format while retaining PR 121 close behavior', () => {
  assert.match(appSource, /Choose where the attachment should come from\./);
  assert.match(appSource, /accessibilityLabel="Close attachment menu"/);
  assert.match(appSource, /accessibilityLabel="Close attachment menu backdrop"/);
  assert.match(appSource, /onPress=\{event => event\.stopPropagation\(\)\}/);
  assert.match(appSource, /attachmentMenuActions: \{ flexDirection: 'row'/);
  for (const action of ['Voice attachment','Photo gallery attachment','Video clip attachment','Record video attachment','Document or file attachment','Location attachment']) assert.match(appSource, new RegExp('accessibilityLabel="' + action + '"'));
  assert.doesNotMatch(appSource, /attachmentMenuOptionText/);
  assert.match(appSource, /attachmentMenuIconWrap/);
  assert.match(appSource, /attachmentMenuActions: \{ flexDirection: 'row', flexWrap: 'wrap'/);
  assert.match(appSource, /attachmentActionsRef\.current\.onVoice/);
  assert.match(appSource, /attachmentActionsRef\.current\.onDocuments/);
  assert.match(appSource, /attachmentMenuCard: \{ width: '100%', maxWidth: 420/);
  assert.match(composerSource, /mediaKind === 'images' \? \['images'\] : \['videos'\]/);
  assert.match(composerSource, /onActionsReady/);
  assert.match(composerSource, /allowsMultipleSelection: true/);
  assert.match(composerSource, /selectionLimit: 10/);
  assert.doesNotMatch(appSource, /Supported documents: PDF, TXT, Word, Excel and PowerPoint/);
});


test('chat composer remains a bottom footer while messages load', () => {
  assert.match(appSource, /messageArea: \{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' \}/);
  assert.match(appSource, /<View style=\{\[styles\.messageArea,[\s\S]*?\]\}>\s*\{chatBackground\?\.type === 'image'[\s\S]*?\{loading \?/);
  assert.match(appSource, /<ImageBackground pointerEvents="none"/);
  assert.match(appSource, /<FlatList\s+style=\{\{ flex: 1, backgroundColor: 'transparent', zIndex: 1, elevation: 1 \}\}\s+ref=\{listRef\}/);
  assert.match(appSource, /contentContainerStyle=\{\[styles\.messageList, \{ backgroundColor: 'transparent' \}\]\}/);
  const mediaFooter = appSource.indexOf('<View style={styles.mediaComposerFooter}>');
  const composerStart = appSource.indexOf('<View style={[styles.composer', mediaFooter);
  const keyboardEnd = appSource.indexOf('</KeyboardAvoidingView>', composerStart);
  assert.ok(mediaFooter >= 0 && composerStart > mediaFooter && keyboardEnd > composerStart);
  const composer = appSource.slice(composerStart, keyboardEnd);
  assert.match(composer, /accessibilityLabel="Add attachment"/);
  assert.match(composer, /placeholder="Type a message\.\.\."/);
  assert.match(composer, />Send<\/Text>/);
  assert.doesNotMatch(composer, /emojiToggle|Choose message font color/);
  assert.match(composer, /color: theme/);
  assert.match(appSource, /mediaComposerFooter: \{ flexShrink: 0 \}/);
  assert.match(appSource, /composer: \{ flexShrink: 0, flexDirection: 'row'/);
  assert.doesNotMatch(appSource, /CHAT_FONT_COLORS|fontColorOpen|CHAT_FONT_COLOR/);
});

test('voice/video upload does not require expo-file-system File construction to succeed for Android content URIs', () => {
  assert.match(platformSource, /try\{itemFile=new File\(item\.uri\);\}catch\{\}/);
  assert.match(platformSource, /Math\.max\(reportedSize,localSize\)/);
  assert.match(platformSource, /isNativeFileUri\(item\.uri\)/);
});

test('attachment picker passes the draft setter into the upload hook', () => {
  assert.match(appSource, /uploadAttachment\(validateAttachment\(picked\.assets\[0\]\), setAttachmentDraft\)/);
  assert.match(appSource, /uploadAttachment\(\{ \.\.\.documentAsset, multipartPartMode: 'native' \}, setAttachmentDraft\)/);
});

test('image and video pickers do not access iOS-only enums on Android', () => {
  assert.match(appSource, /Platform\.OS === 'ios' && ImagePicker\.UIImagePickerPreferredAssetRepresentationMode/);
  assert.match(composerSource, /Platform\.OS === 'ios' && ImagePicker\.UIImagePickerControllerQualityType/);
});

test('attachment rendering keeps image, video and document preview paths intact', () => {
  assert.match(mediaSource, /kind === 'video'/);
  assert.match(mediaSource, /kind === 'image'/);
  assert.match(mediaSource, /styles\.documentCard/);
  assert.match(mediaSource, /downloadAttachmentPreview\(attachment\)/);
  assert.match(mediaSource, /AttachmentApproval attachment=\{attachment\}/);
});

test('attachment cancellation regression remains covered without changing the upload service contract', () => {
  assert.match(platformSource, /export const cancelActiveAttachmentUpload/);
  assert.match(platformSource, /activeAttachmentUploadCancel=cancel/);
  assert.match(platformSource, /code:'UPLOAD_CANCELLED'/);
  assert.match(appSource, /cancelUpload\(\)/);
  assert.match(composerSource, /cancelActiveAttachmentUpload\(\)/);
});

test('mobile attachment actions use a two-column responsive layout with accessible touch targets', () => {
  assert.match(appSource, /attachmentMenuActions: \{ flexDirection: 'row', flexWrap: 'wrap'/);
  assert.match(appSource, /attachmentMenuOption: \{ width: '47%', minHeight: 82/);
  assert.match(appSource, /attachmentMenuIconWrap/);
  assert.doesNotMatch(appSource, /attachmentMenuOptionText/);
});

test('mobile chat backgrounds resolve private/group scopes and render image, solid and smooth gradient layers behind messages', () => {
  assert.match(appSource, /const chatScope = chat\.isGroup \|\| chat\.isPublic \|\| chat\.type === 'group' \|\| chat\.type === 'public' \? 'group' : 'private'/);
  assert.match(appSource, /interpolateChatGradient\(chatBackground\.colors\)/);
  assert.match(appSource, /steps = 48/);
  assert.match(appSource, /chatGradientStops\.map\(\(color, index\)/);
  assert.match(appSource, /backgroundColor: 'transparent', zIndex: 1/);
  assert.match(appSource, /position: 'relative', overflow: 'hidden'/);
});
