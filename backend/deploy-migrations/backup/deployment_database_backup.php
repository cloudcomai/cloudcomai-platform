<?php
declare(strict_types=1);

/**
 * Shared-database deployment snapshots.
 *
 * The archive is a gzip-compressed JSONL stream of generated SQL statements.
 * It is written outside public_html. The format avoids parsing arbitrary SQL
 * delimiters when restoring trigger bodies.
 */
function deploymentDbEncryptionKey(string $secret): string {
    $secret = trim($secret);
    if (strlen($secret) < 32 || preg_match('/(?:GENERATE_|CHANGE_ME|YOUR_)/i', $secret)) {
        throw new RuntimeException('A real 32-character deployment database backup encryption key must be configured.');
    }
    if (!function_exists('sodium_crypto_secretstream_xchacha20poly1305_init_push')) {
        throw new RuntimeException('The PHP sodium extension is required for encrypted deployment database backups.');
    }
    return hash('sha256', $secret, true);
}

/** Empty explicitly selects a protected unencrypted snapshot; invalid non-empty keys fail closed. */
function deploymentDbEncryptionConfigured(string $secret): bool {
    if (trim($secret) === '') return false;
    deploymentDbEncryptionKey($secret);
    return true;
}

function deploymentDbWriteAll($stream, string $data): void {
    $offset = 0;
    $length = strlen($data);
    while ($offset < $length) {
        $written = fwrite($stream, substr($data, $offset));
        if ($written === false || $written === 0) throw new RuntimeException('Unable to write encrypted database backup data.');
        $offset += $written;
    }
}

function deploymentDbReadExact($stream, int $length): string {
    $data = '';
    while (strlen($data) < $length) {
        $chunk = fread($stream, $length - strlen($data));
        if ($chunk === false || $chunk === '') throw new RuntimeException('Encrypted database backup is truncated.');
        $data .= $chunk;
    }
    return $data;
}

function deploymentDbEncryptFile(string $source, string $destination, string $secret): void {
    $key = deploymentDbEncryptionKey($secret);
    $input = fopen($source, 'rb');
    $output = fopen($destination, 'wb');
    if ($input === false || $output === false) {
        if (is_resource($input)) fclose($input);
        if (is_resource($output)) fclose($output);
        sodium_memzero($key);
        throw new RuntimeException('Unable to initialize encrypted database backup output.');
    }
    @chmod($destination, 0600);
    try {
        [$state, $header] = sodium_crypto_secretstream_xchacha20poly1305_init_push($key);
        deploymentDbWriteAll($output, "CCDB-SNAPSHOT-1\0" . $header);
        do {
            $chunk = fread($input, 65536);
            if ($chunk === false) throw new RuntimeException('Unable to read compressed database snapshot.');
            $final = feof($input);
            if ($chunk === '' && !$final) continue;
            $tag = $final
                ? SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL
                : SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_MESSAGE;
            $ciphertext = sodium_crypto_secretstream_xchacha20poly1305_push($state, $chunk, '', $tag);
            deploymentDbWriteAll($output, pack('N', strlen($ciphertext)) . $ciphertext);
        } while (!$final);
        if (!fflush($output)) throw new RuntimeException('Unable to flush encrypted database snapshot.');
    } catch (Throwable $error) {
        @unlink($destination);
        throw $error;
    } finally {
        fclose($input);
        fclose($output);
        sodium_memzero($key);
    }
}

function deploymentDbDecryptFile(string $source, string $destination, string $secret): void {
    $key = deploymentDbEncryptionKey($secret);
    $input = fopen($source, 'rb');
    $output = fopen($destination, 'wb');
    if ($input === false || $output === false) {
        if (is_resource($input)) fclose($input);
        if (is_resource($output)) fclose($output);
        sodium_memzero($key);
        throw new RuntimeException('Unable to initialize encrypted database restore.');
    }
    @chmod($destination, 0600);
    try {
        $magic = deploymentDbReadExact($input, strlen("CCDB-SNAPSHOT-1\0"));
        if ($magic !== "CCDB-SNAPSHOT-1\0") throw new RuntimeException('Unknown encrypted database backup format.');
        $header = deploymentDbReadExact($input, SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_HEADERBYTES);
        $state = sodium_crypto_secretstream_xchacha20poly1305_init_pull($header, $key);
        if ($state === false) throw new RuntimeException('Encrypted database backup header is invalid.');
        $finalSeen = false;
        while (true) {
            $first = fread($input, 1);
            if ($first === false) throw new RuntimeException('Unable to read encrypted database backup.');
            if ($first === '' && feof($input)) break;
            if ($first === '') continue;
            $length = unpack('Nlength', $first . deploymentDbReadExact($input, 3))['length'];
            if ($length < SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_ABYTES || $length > 65536 + SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_ABYTES) {
                throw new RuntimeException('Encrypted database backup contains an invalid chunk length.');
            }
            $ciphertext = deploymentDbReadExact($input, $length);
            $opened = sodium_crypto_secretstream_xchacha20poly1305_pull($state, $ciphertext);
            if ($opened === false) throw new RuntimeException('Encrypted database backup authentication failed.');
            [$plaintext, $tag] = $opened;
            deploymentDbWriteAll($output, $plaintext);
            if ($tag === SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL) {
                $finalSeen = true;
                if (fread($input, 1) !== '') throw new RuntimeException('Encrypted database backup contains trailing data.');
                break;
            }
        }
        if (!$finalSeen) throw new RuntimeException('Encrypted database backup is missing its final authentication tag.');
        if (!fflush($output)) throw new RuntimeException('Unable to flush decrypted database snapshot.');
    } catch (Throwable $error) {
        @unlink($destination);
        throw $error;
    } finally {
        fclose($input);
        fclose($output);
        sodium_memzero($key);
    }
}

function deploymentDbQuoteIdentifier(string $value): string {
    return '`' . str_replace('`', '``', $value) . '`';
}

function deploymentDbBackup(PDO $pdo, string $home, string $databaseName, string $brandKey, string $encryptionSecret, bool $pruneOld = true): array {
    $directory = rtrim($home, '/') . '/deployment-database-backups';
    if (!is_dir($directory) && !mkdir($directory, 0750, true) && !is_dir($directory)) {
        throw new RuntimeException('Unable to create protected database backup directory.');
    }
    @chmod($directory, 0700);
    $stamp = gmdate('Ymd-His') . '-' . bin2hex(random_bytes(4));
    $encrypted = deploymentDbEncryptionConfigured($encryptionSecret);
    $name = 'shared-db-' . $stamp . '.jsonl.gz' . ($encrypted ? '.enc' : '');
    $path = $directory . '/' . $name;
    $plainPath = $path . '.tmp.gz';
    $stream = gzopen($plainPath, 'wb9');
    if ($stream === false) throw new RuntimeException('Unable to open temporary database backup archive.');
    @chmod($plainPath, 0600);
    $tables = [];
    $rowsWritten = 0;
    $transactionStarted = false;
    $write = static function (array $record) use ($stream): void {
        $line = json_encode($record, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR) . "\n";
        if (gzwrite($stream, $line) !== strlen($line)) throw new RuntimeException('Unable to write complete database backup record.');
    };
    try {
        $objects = $pdo->query('SHOW FULL TABLES')->fetchAll(PDO::FETCH_NUM);
        foreach ($objects as $object) {
            if (strtoupper((string)($object[1] ?? '')) !== 'BASE TABLE') {
                throw new RuntimeException('Database backup refuses unsupported views; no snapshot was created.');
            }
            $tables[] = (string)$object[0];
        }
        $unsupported = (int)$pdo->query("SELECT
            (SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE()) +
            (SELECT COUNT(*) FROM information_schema.EVENTS WHERE EVENT_SCHEMA = DATABASE())")->fetchColumn();
        if ($unsupported > 0) throw new RuntimeException('Database backup refuses databases containing stored routines or events.');
        sort($tables, SORT_STRING);
        $engineQuery = $pdo->prepare("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?");
        foreach ($tables as $table) {
            $engineQuery->execute([$table]);
            if (strtoupper((string)$engineQuery->fetchColumn()) !== 'INNODB') {
                throw new RuntimeException("Database backup requires InnoDB tables; {$table} uses an unsupported engine.");
            }
        }
        $pdo->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
        $pdo->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');
        $transactionStarted = true;
        foreach ($tables as $table) {
            $quoted = deploymentDbQuoteIdentifier($table);
            $createRow = $pdo->query("SHOW CREATE TABLE {$quoted}")->fetch(PDO::FETCH_ASSOC);
            $createSql = (string)($createRow['Create Table'] ?? '');
            if ($createSql === '') throw new RuntimeException("Unable to read table definition for {$table}.");
            $write(['type' => 'create_table', 'sql' => $createSql]);
            $columnRows = $pdo->prepare('SELECT COLUMN_NAME, DATA_TYPE, EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION');
            $columnRows->execute([$table]);
            $columns = array_values(array_filter($columnRows->fetchAll(PDO::FETCH_ASSOC), static fn(array $column): bool => preg_match('/(?:VIRTUAL|STORED)\\s+GENERATED/i', (string)$column['EXTRA']) !== 1));
            $columnNames = array_map(static fn(array $c): string => (string)$c['COLUMN_NAME'], $columns);
            $binaryTypes = ['binary','varbinary','tinyblob','blob','mediumblob','longblob','bit','geometry','point','linestring','polygon','multipoint','multilinestring','multipolygon','geometrycollection'];
            $binary = [];
            foreach ($columns as $column) $binary[(string)$column['COLUMN_NAME']] = in_array(strtolower((string)$column['DATA_TYPE']), $binaryTypes, true);
            if ($columnNames === []) throw new RuntimeException("Table {$table} has no exportable columns.");
            $selectColumns = implode(', ', array_map('deploymentDbQuoteIdentifier', $columnNames));
            $select = $pdo->query("SELECT {$selectColumns} FROM {$quoted}");
            while ($row = $select->fetch(PDO::FETCH_ASSOC)) {
                $values = [];
                foreach ($columnNames as $column) {
                    $value = $row[$column];
                    if ($value === null) { $values[] = 'NULL'; continue; }
                    $hex = bin2hex((string)$value);
                    $values[] = $binary[$column] ? ('0x' . $hex) : ("CONVERT(0x{$hex} USING utf8mb4)");
                }
                $columnSql = implode(', ', array_map('deploymentDbQuoteIdentifier', $columnNames));
                $write(['type' => 'insert', 'sql' => "INSERT INTO {$quoted} ({$columnSql}) VALUES (" . implode(', ', $values) . ')']);
                $rowsWritten++;
            }
        }
        $triggers = $pdo->query('SHOW TRIGGERS')->fetchAll(PDO::FETCH_ASSOC);
        foreach ($triggers as $trigger) {
            $triggerName = (string)$trigger['Trigger'];
            $statement = $pdo->query('SHOW CREATE TRIGGER ' . deploymentDbQuoteIdentifier($triggerName))->fetch(PDO::FETCH_ASSOC);
            $create = (string)($statement['SQL Original Statement'] ?? '');
            if ($create === '') throw new RuntimeException("Unable to read trigger definition for {$triggerName}.");
            $create = preg_replace('/\sDEFINER\s*=\s*[^ ]+\s*/i', ' ', $create) ?? $create;
            $write(['type' => 'create_trigger', 'sql' => $create]);
        }
        if ($transactionStarted && $pdo->inTransaction()) $pdo->commit();
        $transactionStarted = false;
    } catch (Throwable $error) {
        if ($transactionStarted && $pdo->inTransaction()) $pdo->rollBack();
        gzclose($stream);
        @unlink($plainPath);
        @unlink($path);
        throw $error;
    }
    if (!gzclose($stream)) { @unlink($plainPath); throw new RuntimeException('Unable to finalize temporary database backup archive.'); }
    if ($encrypted) {
        try { deploymentDbEncryptFile($plainPath, $path, $encryptionSecret); }
        finally { @unlink($plainPath); }
    } else {
        if (!rename($plainPath, $path)) {
            @unlink($plainPath);
            throw new RuntimeException('Unable to finalize unencrypted database backup archive.');
        }
        @chmod($path, 0600);
    }
    $verificationPath = tempnam($directory, '.database-backup-verify-');
    if ($verificationPath === false) { @unlink($path); throw new RuntimeException('Unable to create a protected backup verification file.'); }
    @chmod($verificationPath, 0600);
    try {
        if ($encrypted) deploymentDbDecryptFile($path, $verificationPath, $encryptionSecret);
        elseif (!copy($path, $verificationPath)) throw new RuntimeException('Unable to read unencrypted database backup for verification.');
        $verifiedTables = deploymentDbValidateArchive($verificationPath);
        if ($verifiedTables !== count($tables)) throw new RuntimeException('Database backup verification table count does not match the snapshot.');
    } catch (Throwable $error) {
        @unlink($path);
        throw $error;
    } finally { @unlink($verificationPath); }
    $size = filesize($path);
    $checksum = hash_file('sha256', $path);
    if ($size === false || $size <= 0 || $checksum === false) { @unlink($path); throw new RuntimeException('Database backup verification failed.'); }
    $metadata = [
        'format' => 3,
        'backup' => $name,
        'encrypted' => $encrypted,
        'database_fingerprint' => hash('sha256', $databaseName),
        'brand_requested' => $brandKey,
        'created_at' => gmdate('c'),
        'archive_bytes' => $size,
        'archive_sha256' => $checksum,
        'table_count' => count($tables),
        'row_count' => $rowsWritten,
    ];
    $metadataPath = $path . '.json';
    $json = json_encode($metadata, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    if (file_put_contents($metadataPath, $json, LOCK_EX) !== strlen($json)) {
        @unlink($path); @unlink($metadataPath);
        throw new RuntimeException('Unable to write database backup metadata.');
    }
    @chmod($metadataPath, 0600);
    if ($pruneOld) {
        $archives = array_values(array_filter(
            glob($directory . '/shared-db-*.jsonl.gz*') ?: [],
            static fn(string $file): bool => preg_match('/\.jsonl\.gz(?:\.enc)?$/', $file) === 1
        ));
        usort($archives, static fn(string $a, string $b): int => filemtime($b) <=> filemtime($a));
        foreach (array_slice($archives, 5) as $old) { @unlink($old); @unlink($old . '.json'); }
    }
    return ['backup' => $name, 'size' => $size, 'sha256' => $checksum, 'tables' => count($tables), 'rows' => $rowsWritten, 'encrypted' => $encrypted];
}

function deploymentDbApplyArchive(PDO $pdo, string $archivePath): void {
    $stream = gzopen($archivePath, 'rb');
    if ($stream === false) throw new RuntimeException('Database backup archive cannot be opened.');
    $tables = $pdo->query('SHOW FULL TABLES')->fetchAll(PDO::FETCH_NUM);
    foreach ($tables as $object) {
        if (strtoupper((string)($object[1] ?? '')) !== 'BASE TABLE') throw new RuntimeException('Restore refuses unsupported database views.');
    }
    $pdo->exec('SET FOREIGN_KEY_CHECKS=0');
    try {
        foreach ($tables as $object) $pdo->exec('DROP TABLE IF EXISTS ' . deploymentDbQuoteIdentifier((string)$object[0]));
        while (($line = gzgets($stream)) !== false) {
            $record = json_decode($line, true, 512, JSON_THROW_ON_ERROR);
            $type = (string)($record['type'] ?? '');
            $sql = (string)($record['sql'] ?? '');
            if ($sql === '' || !in_array($type, ['create_table','insert','create_trigger'], true)) {
                throw new RuntimeException('Database backup contains an invalid record.');
            }
            $pdo->exec($sql);
        }
    } finally {
        gzclose($stream);
        $pdo->exec('SET FOREIGN_KEY_CHECKS=1');
    }
}

function deploymentDbValidateArchive(string $archivePath): int {
    $stream = gzopen($archivePath, 'rb');
    if ($stream === false) throw new RuntimeException('Database backup archive cannot be opened.');
    $tables = 0;
    $records = 0;
    try {
        while (($line = gzgets($stream)) !== false) {
            $record = json_decode($line, true, 512, JSON_THROW_ON_ERROR);
            $type = (string)($record['type'] ?? '');
            $sql = ltrim((string)($record['sql'] ?? ''));
            if ($sql === '') throw new RuntimeException('Database backup contains an empty SQL record.');
            if ($type === 'create_table' && preg_match('/^CREATE\\s+TABLE\\b/i', $sql)) $tables++;
            elseif ($type === 'insert' && preg_match('/^INSERT\\s+INTO\\b/i', $sql)) {}
            elseif ($type === 'create_trigger' && preg_match('/^CREATE\\s+(?:DEFINER\\s*=\\s*[^ ]+\\s+)?TRIGGER\\b/i', $sql)) {}
            else throw new RuntimeException('Database backup contains an invalid SQL record.');
            $records++;
        }
        if ($records === 0 || $tables === 0) {
            throw new RuntimeException('Database backup archive is incomplete or empty.');
        }
    } finally {
        gzclose($stream);
    }
    return $tables;
}

function deploymentDbRestore(PDO $pdo, string $home, string $databaseName, string $backupName, string $encryptionSecret): array {
    if (!preg_match('/^shared-db-[0-9]{8}-[0-9]{6}-[a-f0-9]{8}\.jsonl\.gz(?:\.enc)?$/', $backupName)) {
        throw new RuntimeException('Invalid database backup identifier.');
    }
    $directory = rtrim($home, '/') . '/deployment-database-backups';
    $path = $directory . '/' . $backupName;
    $metadataPath = $path . '.json';
    if (!is_file($path) || !is_readable($path) || !is_file($metadataPath) || !is_readable($metadataPath)) {
        throw new RuntimeException('Requested database backup was not found.');
    }
    $metadata = json_decode((string)file_get_contents($metadataPath), true, 512, JSON_THROW_ON_ERROR);
    $format = (int)($metadata['format'] ?? 0);
    $encrypted = $format === 2 ? true : (($metadata['encrypted'] ?? null) === true);
    if (!in_array($format, [2, 3], true) ||
        !hash_equals($backupName, (string)($metadata['backup'] ?? '')) ||
        !hash_equals(hash('sha256', $databaseName), (string)($metadata['database_fingerprint'] ?? '')) ||
        !hash_equals((string)($metadata['archive_sha256'] ?? ''), (string)hash_file('sha256', $path)) ||
        (int)($metadata['archive_bytes'] ?? -1) !== (int)filesize($path) ||
        str_ends_with($backupName, '.enc') !== $encrypted) {
        throw new RuntimeException('Database backup verification or target database validation failed.');
    }
    $restorePath = tempnam($directory, '.database-restore-');
    if ($restorePath === false) throw new RuntimeException('Unable to create a protected temporary restore file.');
    @chmod($restorePath, 0600);
    try {
        if ($encrypted) deploymentDbDecryptFile($path, $restorePath, $encryptionSecret);
        elseif (!copy($path, $restorePath)) throw new RuntimeException('Unable to read unencrypted database backup.');
        $validatedTables = deploymentDbValidateArchive($restorePath);
        if ($validatedTables !== (int)($metadata['table_count'] ?? -1)) throw new RuntimeException('Database backup table count does not match its metadata.');
    } catch (Throwable $error) { @unlink($restorePath); throw $error; }
    // Preserve the pre-restore state so an interrupted restore can be recovered.
    $emergency = deploymentDbBackup($pdo, $home, $databaseName, 'recovery', $encryptionSecret, false);
    try {
        deploymentDbApplyArchive($pdo, $restorePath);
        $restoredObjects = $pdo->query('SHOW FULL TABLES')->fetchAll(PDO::FETCH_NUM);
        if (count($restoredObjects) !== (int)($metadata['table_count'] ?? -1)) {
            throw new RuntimeException('Restored table count does not match the verified snapshot.');
        }
        $restoredRows = 0;
        foreach ($restoredObjects as $object) {
            if (strtoupper((string)($object[1] ?? '')) !== 'BASE TABLE') throw new RuntimeException('Restored database contains an unexpected non-table object.');
            $restoredRows += (int)$pdo->query('SELECT COUNT(*) FROM ' . deploymentDbQuoteIdentifier((string)$object[0]))->fetchColumn();
        }
        if ($restoredRows !== (int)($metadata['row_count'] ?? -1)) {
            throw new RuntimeException('Restored row count does not match the verified snapshot.');
        }
    } catch (Throwable $restoreError) {
        try {
            $emergencyPath = $directory . '/' . $emergency['backup'];
            $emergencyPlain = tempnam($directory, '.database-emergency-restore-');
            if ($emergencyPlain === false) throw new RuntimeException('Unable to create emergency recovery workspace.');
            @chmod($emergencyPlain, 0600);
            try {
                $emergencyMetadata = json_decode((string)file_get_contents($emergencyPath . '.json'), true, 512, JSON_THROW_ON_ERROR);
                if (($emergencyMetadata['encrypted'] ?? true) === true) deploymentDbDecryptFile($emergencyPath, $emergencyPlain, $encryptionSecret);
                elseif (!copy($emergencyPath, $emergencyPlain)) throw new RuntimeException('Unable to read unencrypted emergency recovery snapshot.');
                deploymentDbValidateArchive($emergencyPlain);
                deploymentDbApplyArchive($pdo, $emergencyPlain);
            } finally { @unlink($emergencyPlain); }
        } catch (Throwable $recoveryError) {
            @unlink($restorePath);
        throw new RuntimeException('Database restore failed and emergency recovery also failed: ' . $recoveryError->getMessage(), 0, $restoreError);
        }
        @unlink($restorePath);
        throw new RuntimeException('Database restore failed; the pre-restore database was recovered.', 0, $restoreError);
    }
    @unlink($restorePath);
    return ['backup' => $backupName, 'emergency_backup' => $emergency['backup'], 'tables' => (int)($metadata['table_count'] ?? 0)];
}
