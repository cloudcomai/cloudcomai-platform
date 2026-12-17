import * as SecureStore from 'expo-secure-store';
import { CHAT_THEME_IDS, CHAT_THEMES, DEFAULT_CHAT_THEME_ID, resolveChatTheme } from './chatThemeDefinitions';
import { setGlobalTheme } from './globalTheme';
import { platformApi } from './platform';
import { mergeBackgroundPreference } from './chatBackgroundResolver';
export { CHAT_THEME_IDS, CHAT_THEMES, DEFAULT_CHAT_THEME_ID, resolveChatTheme };
const KEY='cloudcomai.chat.theme.v2';
const mergeBackgrounds = (local = {}, remote = {}) => {
  if (remote && typeof remote === 'object' && !Array.isArray(remote) && Object.keys(remote).length === 0) return {};
  const merged = { ...remote, ...local };
  for (const scope of ['all', 'private', 'group']) {
    const value = mergeBackgroundPreference(local?.[scope], remote?.[scope]);
    if (value) merged[scope] = value;
    else delete merged[scope];
  }
  const chatIds = new Set([...Object.keys(remote?.chats || {}), ...Object.keys(local?.chats || {})]);
  if (chatIds.size) {
    merged.chats = {};
    for (const id of chatIds) {
      const value = mergeBackgroundPreference(local?.chats?.[id], remote?.chats?.[id]);
      if (value) merged.chats[id] = value;
    }
  } else {
    delete merged.chats;
  }
  return merged;
};
const localBackgrounds = backgrounds => {
  const result = { ...(backgrounds || {}) };
  for (const scope of ['all', 'private', 'group']) {
    const item = result[scope];
    if (item?.type === 'image' && item.uri) { const { dataUrl, ...localItem } = item; result[scope] = localItem; }
  }
  if (result.chats) {
    result.chats = Object.fromEntries(Object.entries(result.chats).map(([id, item]) => {
      if (item?.type !== 'image' || !item.uri) return [id, item];
      const { dataUrl, ...localItem } = item;
      return [id, localItem];
    }));
  }
  return result;
};
const normalize = value => ({ ...(value && typeof value === 'object' ? value : {}), id: CHAT_THEMES[value?.id] ? value.id : DEFAULT_CHAT_THEME_ID, selected: Boolean(value?.selected) });
export async function hasChatThemeSelection(){ try { return Boolean(await SecureStore.getItemAsync(KEY)); } catch { return false; } }
export async function getChatThemeSettings(){ let local={id:DEFAULT_CHAT_THEME_ID,selected:false}; try { const raw=await SecureStore.getItemAsync(KEY); if(raw) local={...normalize(JSON.parse(raw)),selected:true}; } catch {} try { const response=await platformApi.getPrivacySettings(); const backgrounds=response?.data?.settings?.chat_backgrounds; if(backgrounds&&typeof backgrounds==='object'&&!Array.isArray(backgrounds)){ local={...local,backgrounds:mergeBackgrounds(local.backgrounds,backgrounds)}; } } catch {} setGlobalTheme(local.id); return local; }
export async function setChatThemeSettings(settings){ let previous={id:DEFAULT_CHAT_THEME_ID,selected:false}; try { const raw=await SecureStore.getItemAsync(KEY); if(raw) previous={...normalize(JSON.parse(raw)),...JSON.parse(raw)}; } catch {} const next={...previous,...normalize({ ...previous, ...(settings || {}), selected:true }),...(settings||{}),selected:true}; if(Object.prototype.hasOwnProperty.call(settings||{},'backgrounds')){ const response=await platformApi.updatePrivacySettings({chat_backgrounds:next.backgrounds||{}}); next.backgrounds=response?.data?.settings?.chat_backgrounds||next.backgrounds||{}; } const localNext={...next,backgrounds:localBackgrounds(next.backgrounds)}; await SecureStore.setItemAsync(KEY,JSON.stringify(localNext)); setGlobalTheme(next.id); return next; }
export async function resetChatThemeSettings(){ const next={id:DEFAULT_CHAT_THEME_ID,selected:true}; await SecureStore.setItemAsync(KEY,JSON.stringify(next)); setGlobalTheme(next.id); return next; }
