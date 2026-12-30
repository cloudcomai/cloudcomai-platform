<?php
declare(strict_types=1);
require_once __DIR__ . '/../lib/brand_context.php';
require __DIR__ . '/../lib/account_backup.php';

$config = ['app' => [
    'backup_encryption_key' => 'unit-test-key-with-at-least-32-characters',
    'brands' => [
        'cloudcomai' => ['id' => 1, 'enabled' => true, 'hosts' => ['localhost']],
        'texttora' => ['id' => 2, 'enabled' => true, 'hosts' => ['texttora.example']],
    ],
]];
function backup_check(bool $condition, string $message): void { if (!$condition) throw new RuntimeException($message); }
$plain = json_encode(['account_id' => 1, 'messages' => [['body' => 'Encrypted message 😀']]], JSON_THROW_ON_ERROR);
$encrypted = encrypt_backup($plain, 1);
backup_check(str_starts_with($encrypted, "CCAI-BACKUP-2\0"), 'New backups must use the brand-bound v2 format');
backup_check(decrypt_backup($encrypted, 1) === $plain, 'Encrypted backup did not round-trip');
$legacyIv = random_bytes(12); $legacyTag = '';
$legacyCipher = openssl_encrypt($plain, 'aes-256-gcm', backup_key(), OPENSSL_RAW_DATA, $legacyIv, $legacyTag, 'cloudcomai-backup:1', 16);
$legacyPayload = "CCAI-BACKUP-1\0" . $legacyIv . $legacyTag . $legacyCipher;
backup_check(decrypt_backup($legacyPayload, 1) === $plain, 'Legacy CloudComAI backup compatibility failed');
set_cli_brand_context('texttora');
try { decrypt_backup($encrypted, 1); throw new RuntimeException('CloudComAI v2 backup decrypted in TextTora'); }
catch (AccountBackupException $error) { backup_check($error->getCode() === 422, 'Cross-brand backup rejection returned an unexpected status'); }
try { decrypt_backup($legacyPayload, 1); throw new RuntimeException('Legacy CloudComAI backup decrypted in TextTora'); }
catch (AccountBackupException $error) { backup_check($error->getCode() === 422, 'Legacy cross-brand backup rejection returned an unexpected status'); }
$texttoraEncrypted = encrypt_backup($plain, 1);
backup_check(decrypt_backup($texttoraEncrypted, 1) === $plain, 'TextTora v2 backup did not round-trip');
set_cli_brand_context('cloudcomai');
try { decrypt_backup($texttoraEncrypted, 1); throw new RuntimeException('TextTora backup decrypted in CloudComAI'); }
catch (AccountBackupException $error) { backup_check($error->getCode() === 422, 'TextTora cross-brand backup rejection returned an unexpected status'); }
backup_check(!str_contains($encrypted, 'Encrypted message'), 'Backup contains plaintext');
backup_check(encrypt_backup($plain, 1) !== $encrypted, 'Backup reused encryption nonce');
$tampered = $encrypted; $tampered[strlen($tampered)-1] = chr(ord($tampered[strlen($tampered)-1]) ^ 1);
foreach ([[$encrypted, 2], [$tampered, 1], [substr($encrypted, 0, 30), 1]] as [$payload, $userId]) {
    try { decrypt_backup($payload, $userId); throw new RuntimeException('Invalid or cross-account backup decrypted'); }
    catch (AccountBackupException $error) { backup_check($error->getCode() === 422, 'Unexpected decryption failure'); }
}
$config['app']['backup_encryption_key'] = 'GENERATE_A_RANDOM_SECRET';
backup_check(!backup_configured(), 'Placeholder encryption key was accepted');
try { encrypt_backup($plain, 1); throw new RuntimeException('Missing backup key accepted'); }
catch (AccountBackupException $error) { backup_check($error->getCode() === 503, 'Missing backup key should fail clearly'); }
$now = strtotime('2026-09-15 12:00:00 UTC');
foreach (['daily'=>86400,'weekly'=>604800,'monthly'=>2592000] as $frequency=>$interval) {
    backup_check(backup_due(null, $frequency, $now), 'Initial scheduled backup is not due');
    backup_check(!backup_due(gmdate('Y-m-d H:i:s', $now-$interval+1), $frequency, $now), 'Scheduled backup ran early');
    backup_check(backup_due(gmdate('Y-m-d H:i:s', $now-$interval), $frequency, $now), 'Scheduled backup missed boundary');
}
backup_check(!backup_due(null, 'off', $now), 'Disabled schedule ran');
backup_check(backup_attachment_path('../config/config.php') === null, 'Attachment path escaped storage');
backup_check(brand_attachment_path_is_current('storage/attachments/legacy-file.jpg'), 'CloudComAI legacy attachment path was rejected');
backup_check(brand_attachment_path_is_current('storage/attachments/brand-1/file.jpg'), 'CloudComAI brand-1 attachment path was rejected');
backup_check(!brand_attachment_path_is_current('storage/attachments/brand-2/file.jpg'), 'CloudComAI accepted a TextTora attachment path');
set_cli_brand_context('texttora');
backup_check(brand_attachment_path_is_current('storage/attachments/brand-2/file.jpg'), 'TextTora attachment path was rejected');
backup_check(!brand_attachment_path_is_current('storage/attachments/legacy-file.jpg'), 'TextTora accepted an unscoped CloudComAI attachment path');
backup_check(!brand_attachment_path_is_current('storage/attachments/brand-1/file.jpg'), 'TextTora accepted a CloudComAI attachment path');
set_cli_brand_context('cloudcomai');
$attachmentTestRoot = sys_get_temp_dir() . '/cloudcomai-brand-attachment-' . bin2hex(random_bytes(6));
mkdir($attachmentTestRoot . '/storage/attachments/brand-1', 0755, true);
mkdir($attachmentTestRoot . '/storage/attachments/brand-2', 0755, true);
file_put_contents($attachmentTestRoot . '/storage/attachments/brand-1/cloud.jpg', 'cloud');
file_put_contents($attachmentTestRoot . '/storage/attachments/brand-2/text.jpg', 'text');
backup_check(brand_attachment_absolute_path('storage/attachments/brand-1/cloud.jpg', $attachmentTestRoot) !== null, 'CloudComAI attachment absolute path was rejected');
backup_check(brand_attachment_absolute_path('storage/attachments/brand-2/text.jpg', $attachmentTestRoot) === null, 'CloudComAI resolved a TextTora attachment path');
set_cli_brand_context('texttora');
backup_check(brand_attachment_absolute_path('storage/attachments/brand-2/text.jpg', $attachmentTestRoot) !== null, 'TextTora attachment absolute path was rejected');
backup_check(brand_attachment_absolute_path('storage/attachments/brand-1/cloud.jpg', $attachmentTestRoot) === null, 'TextTora resolved a CloudComAI attachment path');
set_cli_brand_context('cloudcomai');
@unlink($attachmentTestRoot . '/storage/attachments/brand-1/cloud.jpg');
@unlink($attachmentTestRoot . '/storage/attachments/brand-2/text.jpg');
@rmdir($attachmentTestRoot . '/storage/attachments/brand-1');
@rmdir($attachmentTestRoot . '/storage/attachments/brand-2');
@rmdir($attachmentTestRoot . '/storage/attachments');
@rmdir($attachmentTestRoot . '/storage');
@rmdir($attachmentTestRoot);
echo "Account backup encryption, account binding, corruption detection, configuration and scheduling tests passed\n";
