const normalizePublicChatText = value => String(value ?? '')
  .normalize('NFKC')
  .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
  .replace(/hxxps?/gi, 'https')
  .replace(/\s*(?:\[dot\]|\(dot\)|\{dot\}|\bdot\b)\s*/gi, '.')
  .replace(/\s*(?:\[at\]|\(at\)|\{at\})\s*/gi, '@')
  .replace(/\s*\.\s*/g, '.')
  .replace(/\s*@\s*/g, '@')
  .replace(/\s*:\s*\/\s*\/\s*/g, '://');

export const getPublicChatContentViolation = value => {
  const text = normalizePublicChatText(value).trim();
  if (!text) return null;
  if (/\b[a-z0-9._%+-]+\s+at\s+[a-z0-9.-]+\.[a-z]{2,}\b/i.test(text) || /(?:^|[\s<])(?:mailto:)?[a-z0-9._%+-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+/i.test(text)) {
    return 'Email addresses are not allowed in Public Chats.';
  }
  if (/(?:https?:\/\/|ftp:\/\/|www\.)/i.test(text) || /\[[^\]]+\]\(\s*[^)]+\)/.test(text) || /<a\b[^>]*\bhref\s*=/i.test(text)) {
    return 'Links and website URLs are not allowed in Public Chats.';
  }
  if (/(?:^|[\s([{<])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?=$|[\s)\]}>/?#:.,!;])/i.test(text)) {
    return 'Website addresses and domains are not allowed in Public Chats.';
  }
  return null;
};
