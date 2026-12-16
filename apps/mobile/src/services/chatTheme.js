import * as SecureStore from 'expo-secure-store';
import { CHAT_THEME_IDS, CHAT_THEMES, DEFAULT_CHAT_THEME_ID, resolveChatTheme } from './chatThemeDefinitions';
import { setGlobalTheme } from './globalTheme';
import { platformApi } from './platform';
export { CHAT_THEME_IDS, CHAT_THEMES, DEFAULT_CHAT_THEME_ID, resolveChatTheme };
const KEY='cloudcomai.chat.theme.v2';
const normalize = value => ({ ...(value && typeof value === 'object' ? value : {}), id: CHAT_THEMES[value?.id] ? value.id : DEFAULT_CHAT_THEME_ID, selected: Boolean(value?.selected) });
export async function hasChatThemeSelection(){ try { return Boolean(await SecureStore.getItemAsync(KEY)); } catch { return false; } }
export async function getChatThemeSettings(){ let local={id:DEFAULT_CHAT_THEME_ID,selected:false}; try { const raw=await SecureStore.getItemAsync(KEY); if(raw) local={...normalize(JSON.parse(raw)),selected:true}; } catch {} try { const response=await platformApi.getPrivacySettings(); const backgrounds=response?.data?.settings?.chat_backgrounds; if(backgrounds&&typeof backgrounds==='object'&&Object.keys(backgrounds).length){ local={...local,backgrounds}; } } catch {} setGlobalTheme(local.id); return local; }
export async function setChatThemeSettings(settings){ let previous={id:DEFAULT_CHAT_THEME_ID,selected:false}; try { const raw=await SecureStore.getItemAsync(KEY); if(raw) previous={...normalize(JSON.parse(raw)),...JSON.parse(raw)}; } catch {} const next={...previous,...normalize({ ...previous, ...(settings || {}), selected:true }),...(settings||{}),selected:true}; if(Object.prototype.hasOwnProperty.call(settings||{},'backgrounds')){ const response=await platformApi.updatePrivacySettings({chat_backgrounds:next.backgrounds||{}}); next.backgrounds=response?.data?.settings?.chat_backgrounds||next.backgrounds||{}; } const localNext={...next}; delete localNext.backgrounds; await SecureStore.setItemAsync(KEY,JSON.stringify(localNext)); setGlobalTheme(next.id); return next; }
export async function resetChatThemeSettings(){ const next={id:DEFAULT_CHAT_THEME_ID,selected:true}; await SecureStore.setItemAsync(KEY,JSON.stringify(next)); setGlobalTheme(next.id); return next; }
