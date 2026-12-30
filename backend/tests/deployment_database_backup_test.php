<?php
declare(strict_types=1);

if (getenv('CLOUDCOMAI_RUN_DB_TESTS') !== '1') {
    fwrite(STDERR, "Set CLOUDCOMAI_RUN_DB_TESTS=1 to run the deployment database backup test.\n");
    exit(1);
}
require_once __DIR__ . '/../deploy-migrations/backup/deployment_database_backup.php';
$password = getenv('CLOUDCOMAI_TEST_DB_PASSWORD') ?: '';
$admin = new PDO('mysql:host=127.0.0.1;charset=utf8mb4', 'root', $password, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db = 'cloudcomai_deploy_backup_' . bin2hex(random_bytes(5));
$otherDb = $db . '_other';
$home = sys_get_temp_dir() . '/cloudcomai-deploy-db-' . bin2hex(random_bytes(5));
$secret = 'unit-test-deployment-database-backup-secret';
function deployment_backup_check(bool $ok, string $message): void { if (!$ok) throw new RuntimeException($message); }
try {
    $admin->exec("CREATE DATABASE `{$db}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $pdo = new PDO("mysql:host=127.0.0.1;dbname={$db};charset=utf8mb4", 'root', $password, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $pdo->exec("CREATE TABLE entries (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, body TEXT NOT NULL, payload VARBINARY(32) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB");
    $pdo->exec("CREATE TABLE audit (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, entry_id BIGINT UNSIGNED NOT NULL) ENGINE=InnoDB");
    $pdo->exec("CREATE TRIGGER entries_after_insert AFTER INSERT ON entries FOR EACH ROW INSERT INTO audit(entry_id) VALUES (NEW.id)");
    $insert = $pdo->prepare('INSERT INTO entries(body,payload,created_at) VALUES (?,?,?)');
    $insert->execute(['before snapshot 😀', "\0\xffbinary", '2025-01-01 12:00:00']);
    $snapshot = deploymentDbBackup($pdo, $home, $db, 'cloudcomai', $secret);
    deployment_backup_check($snapshot['tables'] === 2 && $snapshot['rows'] === 2 && $snapshot['encrypted'] === true, 'Encrypted backup metadata did not report the expected tables, rows and mode.');
    $encryptedArchive = $home . '/deployment-database-backups/' . $snapshot['backup'];
    deployment_backup_check(str_ends_with($snapshot['backup'], '.enc') && !str_contains((string)file_get_contents($encryptedArchive), 'before snapshot'), 'Database backup was not encrypted at rest.');
    try { deploymentDbRestore($pdo, $home, $db, $snapshot['backup'], 'wrong-encryption-secret-that-is-long-enough'); throw new RuntimeException('Encrypted backup accepted an incorrect key.'); }
    catch (RuntimeException $error) { deployment_backup_check(str_contains($error->getMessage(), 'authentication failed'), 'Incorrect encryption key failed for an unexpected reason.'); }
    $insert->execute(['after snapshot', 'changed', '2026-01-01 12:00:00']);
    $pdo->exec('CREATE TABLE should_disappear (id INT PRIMARY KEY) ENGINE=InnoDB');
    $restored = deploymentDbRestore($pdo, $home, $db, $snapshot['backup'], $secret);
    deployment_backup_check($restored['backup'] === $snapshot['backup'], 'Restore returned the wrong snapshot.');
    deployment_backup_check((int)$pdo->query('SELECT COUNT(*) FROM entries')->fetchColumn() === 1, 'Restore did not return the original application rows.');
    deployment_backup_check((string)$pdo->query('SELECT body FROM entries WHERE id=1')->fetchColumn() === 'before snapshot 😀', 'UTF-8 content did not round-trip.');
    deployment_backup_check($pdo->query('SELECT payload FROM entries WHERE id=1')->fetchColumn() === "\0\xffbinary", 'Binary content did not round-trip.');
    deployment_backup_check((string)$pdo->query('SELECT created_at FROM entries WHERE id=1')->fetchColumn() === '2025-01-01 12:00:00', 'Default-generated timestamp column did not round-trip.');
    deployment_backup_check((int)$pdo->query('SELECT COUNT(*) FROM audit')->fetchColumn() === 1, 'Trigger side effects were not restored to the snapshot.');
    $triggerCount = $pdo->prepare("SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=? AND TRIGGER_NAME='entries_after_insert'");
    $triggerCount->execute([$db]);
    deployment_backup_check((int)$triggerCount->fetchColumn() === 1, 'Trigger definition was not restored.');
    $insert->execute(['trigger restored', 'ok', '2026-01-02 12:00:00']);
    deployment_backup_check((int)$pdo->query('SELECT COUNT(*) FROM audit')->fetchColumn() === 2, 'Restored trigger did not execute.');

    $pdo->exec('CREATE VIEW unsupported_view AS SELECT id FROM entries');
    try { deploymentDbBackup($pdo, $home, $db, 'cloudcomai', $secret); throw new RuntimeException('Backup unexpectedly accepted a view.'); }
    catch (RuntimeException $error) { deployment_backup_check(str_contains($error->getMessage(), 'unsupported views'), 'Unsupported view failed for an unexpected reason.'); }
    $pdo->exec('DROP VIEW unsupported_view');

    $admin->exec("CREATE DATABASE `{$otherDb}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $other = new PDO("mysql:host=127.0.0.1;dbname={$otherDb};charset=utf8mb4", 'root', $password, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $other->exec('CREATE TABLE untouched (id INT PRIMARY KEY) ENGINE=InnoDB');
    try { deploymentDbRestore($other, $home, $otherDb, $snapshot['backup'], $secret); throw new RuntimeException('Restore accepted a backup for another database.'); }
    catch (RuntimeException $error) { deployment_backup_check(str_contains($error->getMessage(), 'target database'), 'Cross-database restore failed for an unexpected reason.'); }
    deployment_backup_check((int)$other->query('SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME="untouched"')->fetchColumn() === 1, 'Rejected cross-database restore modified the target database.');
    $admin->exec("DROP DATABASE `{$otherDb}`");

    // Empty configuration explicitly permits a private, unencrypted backup.
    $plainEntryCount = (int)$pdo->query('SELECT COUNT(*) FROM entries')->fetchColumn();
    $plainSnapshot = deploymentDbBackup($pdo, $home, $db, 'cloudcomai', '');
    deployment_backup_check($plainSnapshot['encrypted'] === false && str_ends_with($plainSnapshot['backup'], '.jsonl.gz'), 'Missing encryption key did not select the unencrypted backup mode.');
    $backupDirectory = $home . '/deployment-database-backups';
    deployment_backup_check((fileperms($backupDirectory) & 0777) === 0700, 'Unencrypted backup directory permissions are not private.');
    $plainArchive = $backupDirectory . '/' . $plainSnapshot['backup'];
    deployment_backup_check((fileperms($plainArchive) & 0777) === 0600, 'Unencrypted backup file permissions are not private.');
    $plainMetadata = json_decode((string)file_get_contents($plainArchive . '.json'), true, 512, JSON_THROW_ON_ERROR);
    deployment_backup_check(($plainMetadata['encrypted'] ?? null) === false && ($plainMetadata['format'] ?? null) === 3, 'Unencrypted backup metadata did not identify its format and encryption state.');
    $plainInsert = $pdo->prepare('INSERT INTO entries(body,payload,created_at) VALUES (?,?,?)');
    $plainInsert->execute(['after unencrypted snapshot', 'plain', '2026-02-01 12:00:00']);
    $plainRestored = deploymentDbRestore($pdo, $home, $db, $plainSnapshot['backup'], '');
    deployment_backup_check($plainRestored['backup'] === $plainSnapshot['backup'], 'Unencrypted restore returned the wrong snapshot.');
    deployment_backup_check((int)$pdo->query('SELECT COUNT(*) FROM entries')->fetchColumn() === $plainEntryCount, 'Unencrypted restore did not restore the original rows.');
    try { deploymentDbBackup($pdo, $home, $db, 'cloudcomai', 'CHANGE_ME_invalid_short'); throw new RuntimeException('Invalid configured encryption key silently downgraded to unencrypted mode.'); }
    catch (RuntimeException $error) { deployment_backup_check(str_contains($error->getMessage(), '32-character'), 'Invalid configured encryption key failed for an unexpected reason.'); }
    echo "Deployment database encrypted/unencrypted backup, restore, integrity, UTF-8/binary rows, trigger recovery and cross-database protections passed.\n";
} finally {
    $admin->exec("DROP DATABASE IF EXISTS `{$otherDb}`");
    $admin->exec("DROP DATABASE IF EXISTS `{$db}`");
    if (is_dir($home)) {
        $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($home, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
        foreach ($files as $file) { $file->isDir() ? @rmdir($file->getPathname()) : @unlink($file->getPathname()); }
        @rmdir($home);
    }
}
