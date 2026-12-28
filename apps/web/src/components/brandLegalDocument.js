export function formatBrandLegalDocument(sourceText, brand) {
  const canonicalUrl = String(brand?.web?.canonicalUrl || '').trim();
  let content = String(sourceText || '');
  if (canonicalUrl) {
    let hostname;
    try {
      hostname = new URL(canonicalUrl).hostname;
    } catch {
      throw new Error('Brand canonicalUrl must be a valid absolute URL.');
    }
    content = content.replace(/(https?:\\/\\/|www\\.)cloudcomai\\.com/gi, `$1${hostname}`);
  }
  const brandName = String(brand?.name || 'CloudComAI');
  content = content.replace(/(?<!@)CloudComAI/gi, brandName);
  const supportEmail = String(brand?.legal?.supportEmail || 'support@cloudcomai.com');
  return content.replaceAll('support@cloudcomai.com', supportEmail);
}
