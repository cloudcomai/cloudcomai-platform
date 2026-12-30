import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const viteConfig = fs.readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8');
const deploymentWorkflow = fs.readFileSync(new URL('../../../.github/workflows/deploy-godaddy.yml', import.meta.url), 'utf8');

test('web build injects selected brand metadata and brand-specific public assets into static HTML', () => {
  assert.match(viteConfig, /resolveBrand\(process\.env\.VITE_APP_BRAND \|\| 'cloudcomai'\)/);
  assert.match(viteConfig, /brand\.web\.title/);
  assert.match(viteConfig, /brand\.web\.icons\.favicon/);
  assert.match(viteConfig, /brands\/\$\{brand\.id\}\/site\.webmanifest/);
  assert.match(deploymentWorkflow, /export VITE_APP_BRAND="\$brand"/);
  assert.match(deploymentWorkflow, /build_frontend cloudcomai "\$CLOUDCOMAI_API_URL"/);
  assert.match(deploymentWorkflow, /build_frontend texttora "\$TEXTTORA_API_URL"/);
  assert.ok(deploymentWorkflow.includes('VITE_SUPPORT_EMAIL: ${{ vars.VITE_SUPPORT_EMAIL }}'));
});
