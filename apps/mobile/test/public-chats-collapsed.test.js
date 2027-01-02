import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = fs.readFileSync(new URL('../src/components/PublicChatsList.js', import.meta.url), 'utf8');

test('favorites and both public room sections are expanded by default', () => {
  assert.ok(source.includes('[publicRoomsOpen, setPublicRoomsOpen] = useState(true)'));
  assert.ok(source.includes('[languageRoomsOpen, setLanguageRoomsOpen] = useState(true)'));
  assert.ok(source.includes('[favoritesOpen, setFavoritesOpen] = useState(true)'));
});
