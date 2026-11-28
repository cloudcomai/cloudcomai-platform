import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { assertBackupConnection } from '../src/utils/accountBackup.js';

const api = fs.readFileSync(new URL('../../../packages/api-client/src/cloudcomai-api.js', import.meta.url), 'utf8');
const ui = fs.readFileSync(new URL('../src/components/PrivacySettings.js', import.meta.url), 'utf8');
const contract = fs.readFileSync(new URL('../../../backend/api-contract.json', import.meta.url), 'utf8');

test('mobile account backup exposes cloud backup and restore API methods', () => {
  assert.match(api, /getAccountBackupStatus/);
  assert.match(api, /updateAccountBackupSettings/);
  assert.match(api, /createAccountBackup/);
  assert.match(api, /restoreAccountBackup/);
  assert.match(contract, /v1\/users\/backup/);
  const backupRoute = JSON.parse(contract).routes['v1/users/backup'];
  assert.deepEqual(backupRoute.methods, ['GET', 'POST', 'PUT']);
  assert.equal(backupRoute.handler, 'backup.php');
});

test('account backup UI separates cloud backup from JSON export', () => {
  for (const label of ['Chat Backup', 'BACK UP NOW', 'Automatic backup', 'Daily', 'Weekly', 'Monthly', 'Include videos', 'Backup over Wi-Fi only', 'Restore backup', 'Export account data']) assert.match(ui, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(ui, /Preparing backup/);
  assert.match(ui, /Creating encrypted backup/);
  assert.match(ui, /Backup completed/);
});


test('manual backups enforce connection and Wi-Fi preferences', () => {
  assert.doesNotThrow(() => assertBackupConnection({ wifi_only: true }, { type: 'WIFI', isConnected: true, isInternetReachable: true }));
  assert.throws(() => assertBackupConnection({ wifi_only: true }, { type: 'CELLULAR', isConnected: true }), /Wi-Fi/);
  assert.throws(() => assertBackupConnection({}, { type: 'UNKNOWN', isConnected: true }), /Wi-Fi/);
  assert.doesNotThrow(() => assertBackupConnection({ wifi_only: false }, { type: 'CELLULAR', isConnected: true }));
  assert.throws(() => assertBackupConnection({ wifi_only: false }, { type: 'WIFI', isConnected: false }), /internet/);
  assert.throws(() => assertBackupConnection({ wifi_only: false }, { type: 'WIFI', isConnected: true, isInternetReachable: false }), /internet/);
});
