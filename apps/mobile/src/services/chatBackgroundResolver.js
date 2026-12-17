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

export function mergeBackgroundPreference(local, remote) {
  if (!isUsableBackground(local)) return isUsableBackground(remote) ? remote : null;
  if (!isUsableBackground(remote)) return local;
  const localTime = timestampOf(local);
  const remoteTime = timestampOf(remote);
  if (localTime !== null && remoteTime !== null && localTime !== remoteTime) {
    return localTime > remoteTime ? local : remote;
  }
  if (localTime !== null && remoteTime === null) return local;
  if (remoteTime !== null && localTime === null) return remote;
  // At equal/absent timestamps the server is authoritative, but retain the
  // device-local image URI so offline rendering still works.
  if (local.type === 'image' && remote.type === 'image' && local.uri) {
    return { ...local, ...remote, uri: local.uri, dataUrl: remote.dataUrl || local.dataUrl };
  }
  return remote;
}

export function mergeBackgroundMap(local = {}, remote = {}) {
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
}

export { isUsableBackground };
