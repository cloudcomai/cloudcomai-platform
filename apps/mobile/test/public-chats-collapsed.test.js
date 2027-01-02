import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = fs.readFileSync(new URL('../src/components/PublicChatsList.js', import.meta.url), 'utf8');

test('favorites and both public room sections are expanded by default', () => {
  assert.match(source, /\\[publicRoomsOpen, setPublicRoomsOpen\\] = useState\\(true\\)/);
  assert.match(source, /\\[languageRoomsOpen, setLanguageRoomsOpen\\] = useState\\(true\\)/);
  assert.match(source, /\\[favoritesOpen, setFavoritesOpen\\] = useState\\(true\\)/);
});
