import { defineConfig } from 'vite';
import { resolveBrand } from '../../packages/brand-config/src/index.js';

function brandHtmlPlugin() {
  let base = '/';
  return {
    name: 'cloudcomai-brand-html',
    configResolved(config) { base = config.base || '/'; },
    transformIndexHtml(html) {
      const brand = resolveBrand(process.env.VITE_APP_BRAND || 'cloudcomai');
      const asset = path => `${base}${String(path || '').replace(/^\/+/, '')}`;
      const replacements = [
        [/<title>[^<]*<\/title>/, `<title>${brand.web.title}</title>`],
        [/name="description" content="[^"]*"/, `name="description" content="${brand.description}"`],
        [/name="theme-color" content="[^"]*"/, `name="theme-color" content="${brand.themeColor}"`],
        [/property="og:title" content="[^"]*"/, `property="og:title" content="${brand.web.title}"`],
        [/property="og:description" content="[^"]*"/, `property="og:description" content="${brand.description}"`],
        [/property="og:image" content="[^"]*"/, `property="og:image" content="${asset(brand.web.socialImage)}"`],
        [/name="twitter:title" content="[^"]*"/, `name="twitter:title" content="${brand.web.title}"`],
        [/name="twitter:description" content="[^"]*"/, `name="twitter:description" content="${brand.description}"`],
        [/name="twitter:image" content="[^"]*"/, `name="twitter:image" content="${asset(brand.web.socialImage)}"`],
        [/rel="icon" href="[^"]*" sizes="any"/, `rel="icon" href="${asset(brand.web.icons.favicon)}" sizes="any"`],
        [/rel="icon" type="image\/png" sizes="32x32" href="[^"]*"/, `rel="icon" type="image/png" sizes="32x32" href="${asset(brand.web.icons.favicon32)}"`],
        [/rel="icon" type="image\/png" sizes="16x16" href="[^"]*"/, `rel="icon" type="image/png" sizes="16x16" href="${asset(brand.web.icons.favicon16)}"`],
        [/rel="apple-touch-icon" sizes="180x180" href="[^"]*"/, `rel="apple-touch-icon" sizes="180x180" href="${asset(brand.web.icons.apple)}"`],
        [/rel="manifest" href="[^"]*"/, `rel="manifest" href="${asset(`brands/${brand.id}/site.webmanifest`)}"`],
      ];
      return replacements.reduce((output, [pattern, value]) => output.replace(pattern, value), html);
    },
  };
}

export default defineConfig({
  plugins: [brandHtmlPlugin()],
});
