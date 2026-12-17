const isUsableBackground = value => {
  if (!value || typeof value !== 'object') return false;
  if (value.type === 'solid') return typeof value.color === 'string' && value.color.trim().length > 0;
  if (value.type === 'gradient') return Array.isArray(value.colors) && value.colors.length >= 2 && value.colors.every(color => typeof color === 'string' && color.trim().length > 0);
  if (value.type === 'image') return typeof (value.dataUrl || value.uri) === 'string' && (value.dataUrl || value.uri).length > 0;
  return false;
};

const timestampOf = value => {
  const raw = value?.updatedAt;
  if (raw === null || raw === undefined || raw === '') return null;
  const timestamp = Number(raw);
  return Number.isFinite(timestamp) && timestamp >= 0 ? timestamp : null;
};

const newerOrMoreSpecific = (specific, global) => {
  if (!isUsableBackground(specific)) return isUsableBackground(global) ? global : null;
  if (!isUsableBackground(global)) return specific;
  const specificTime = timestampOf(specific);
  const globalTime = timestampOf(global);
  if (specificTime === null && globalTime !== null) return global;
  if (specificTime !== null && globalTime === null) return specific;
  // Equal or absent timestamps resolve to the narrower scope deterministically.
  return specificTime === null || specificTime >= globalTime ? specific : global;
};

export function resolveChatBackground(backgrounds, chat, fallback = null) {
  const values = backgrounds && typeof backgrounds === 'object' ? backgrounds : {};
  const scope = chat?.isGroup || chat?.isPublic || chat?.type === 'group' || chat?.type === 'public' ? 'group' : 'private';
  const perChat = values.chats?.[String(chat?.id ?? '')];
  if (isUsableBackground(perChat)) return perChat;
  const scoped = newerOrMoreSpecific(values[scope], values.all);
  if (scoped) return scoped;
  if (isUsableBackground(fallback)) return fallback;
  return null;
}

export { isUsableBackground };
