import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');

test('latest chat message remains visible above media controls and composer', () => {
  assert.match(source, /messageArea: \{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' \}/);
  assert.match(source, /messageList: \{ flexGrow: 1, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 18, justifyContent: 'flex-end' \}/);
  assert.match(source, /onLayout=\{\(\) => \{ if \(keyboardVisibleRef\.current\) return;/);
  assert.match(source, /onContentSizeChange=\{\(\) => \{ if \(keyboardVisibleRef\.current\) return;/);
  assert.match(source, /placeholder="Type a message\.\.\."[^\n]*onFocus=\{\(\) => \{ keyboardVisibleRef\.current = true; \}\}/);
  assert.doesNotMatch(source, /EmojiPicker|emojiOpen|setEmojiOpen/);
  assert.match(source, /ref=\{composerInputRef\}/);
  assert.match(source, /composerInputRef\.current\?\.focus\?\.\(\)/);
  assert.match(source, /autoFocus onFocus=\{\(\) => \{ keyboardVisibleRef\.current = true; \}\} placeholder="Search messages and filenames"/);
  const listIndex = source.indexOf('<View style={[styles.messageArea, { backgroundColor: chatBackground ? \'transparent\' : theme.colors.background }]}>');
  const mediaIndex = source.indexOf('<MediaComposer chat={chat}', listIndex);
  const composerIndex = source.indexOf('<View style={[styles.composer', mediaIndex);
  assert.ok(listIndex >= 0 && mediaIndex > listIndex && composerIndex > mediaIndex);
});
