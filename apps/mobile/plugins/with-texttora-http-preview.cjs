const fs = require('node:fs');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

module.exports = config => {
  if (process.env.CLOUDCOMAI_BRAND !== 'texttora' || process.env.CLOUDCOMAI_NATIVE_BUILD !== 'preview') {
    return config;
  }

  config = withAndroidManifest(config, mod => {
    const application = mod.modResults.manifest.application?.[0];
    if (!application) throw new Error('Android manifest application element was not found.');
    application.$ = application.$ || {};
    application.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    delete application.$['android:usesCleartextTraffic'];
    return mod;
  });

  return withDangerousMod(config, ['android', async mod => {
    const xmlDirectory = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    fs.mkdirSync(xmlDirectory, { recursive: true });
    fs.writeFileSync(path.join(xmlDirectory, 'network_security_config.xml'), [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<network-security-config>',
      '  <base-config cleartextTrafficPermitted="false" />',
      '  <domain-config cleartextTrafficPermitted="true">',
      '    <domain includeSubdomains="false">www.texttora.com</domain>',
      '  </domain-config>',
      '</network-security-config>',
      '',
    ].join('\n'));
    return mod;
  }]);
};
