export function isCreatorClicksImageFilename(filename) {
  return /^[a-f0-9]{32}\.(jpg|png|webp)$/i.test(String(filename || ''));
}

export function creatorClicksImageMimeType(filename) {
  const name = String(filename || '');
  if (/\.png$/i.test(name)) return 'image/png';
  if (/\.webp$/i.test(name)) return 'image/webp';
  return 'image/jpeg';
}
