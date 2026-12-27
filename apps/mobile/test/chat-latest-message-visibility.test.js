import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');

test('chat message list fills the available area and scrolls to the latest message when appropriate', () => {
  assert.match(source, /messageArea: \{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' \}/);
  assert.match(source, /messageList: \{ flexGrow: 1,[^}]*justifyContent: 'flex-end' \}/);
  assert.match(source, /maintainVisibleContentPosition=\{\{ minIndexForVisible: 0 \}\}/);
  assert.match(source, /onLayout=\{\(\) => \{ if \(keyboardVisibleRef\.current\) return;/);
  assert.match(source, /onContentSizeChange=\{\(\) => \{ if \(keyboardVisibleRef\.current\) return;/);
  assert.match(source, /if \(atBottomRef\.current && !searchActive\)/);
  assert.match(source, /const atBottom = distanceFromBottom < 100/);
  assert.match(source, /scrollToEnd\?\.\(\{ animated: false \}\)/);
});

test('keyboard and older-message loading preserve the users current reading position', () => {
  assert.match(source, /Keyboard\.addListener\('keyboardDidShow'/);
  assert.match(source, /Keyboard\.addListener\('keyboardDidHide'/);
  assert.match(source, /if \(contentOffset\.y < olderLoadThreshold && !searchActive\) loadOlderMessages\(\)/);
  assert.match(source, /maintainVisibleContentPosition=\{\{ minIndexForVisible: 0 \}\}/);
  assert.match(source, /behavior=\{Platform\.OS === 'ios' \? 'padding' : 'height'\}/);
  assert.match(source, /placeholder="Type a message\.\.\."[^\n]*multiline onFocus=/);
});

test('message list, media controls and composer remain ordered as separate flex siblings', () => {
  const messageAreaStart = source.indexOf('<View style={[styles.messageArea,');
  const listStart = source.indexOf('<FlatList', messageAreaStart);
  const messageAreaEnd = source.indexOf('</View>', listStart);
  const mediaFooter = source.indexOf('<View style={styles.mediaComposerFooter}>', messageAreaEnd);
  const composerStart = source.indexOf('<View style={[styles.composer', mediaFooter);
  const keyboardAvoidingEnd = source.indexOf('</KeyboardAvoidingView>', composerStart);
  assert.ok(messageAreaStart >= 0 && listStart > messageAreaStart && messageAreaEnd > listStart);
  assert.ok(mediaFooter > messageAreaEnd && composerStart > mediaFooter && keyboardAvoidingEnd > composerStart);
  assert.match(source, /mediaComposerFooter: \{ flexShrink: 0 \}/);
  assert.match(source, /composer: \{ flexShrink: 0, flexDirection: 'row'/);
  assert.match(source, /chatKeyboard: \{ flex: 1 \}/);
});


test('scroll-to-latest keeps the keyboard open and completes scrolling after Android keyboard resize', () => {
  assert.match(source, /keyboardShouldPersistTaps="always"/);
  assert.match(source, /keyboardDismissMode="none"/);
  assert.match(source, /const scrollToLatestMessage = \(animated = true\) =>/);
  assert.match(source, /requestAnimationFrame\(\(\) => \{/);
  assert.match(source, /setTimeout\(\(\) => listRef\.current\?\.scrollToEnd\?\.\(\{ animated: false \}\), 300\)/);
  assert.match(source, /onPress=\{\(\) => \{\s*scrollToLatestMessage\(true\);/);
});
