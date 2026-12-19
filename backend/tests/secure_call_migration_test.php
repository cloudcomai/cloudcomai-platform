<?php
declare(strict_types=1);

if (getenv('CLOUDCOMAI_RUN_CALLING_MIGRATION_TEST') !== '1') {
    echo "secure_call_migration_test.php skipped (isolated CI database not enabled)\n";
    exit(0);
}

$host = getenv('CLOUDCOMAI_TEST_DB_HOST') ?: '127.0.0.1';
$password = getenv('CLOUDCOMAI_TEST_DB_PASSWORD') ?: '';
$database = 'cloudcomai_calling_ci_test';
$pdo = new PDO(
    "mysql:host={$host};dbname=mysql;charset=utf8mb4",
    'root',
    $password,
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
);

$pdo->exec("DROP DATABASE IF EXISTS {$database}");
$pdo->exec("CREATE DATABASE {$database} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$pdo->exec("USE {$database}");

$sql = (string)file_get_contents(__DIR__ . '/../sql/migrations/004_private_calling_backend.sql');
foreach (preg_split('/;\s*(?:\r?\n|$)/', $sql) as $statement) {
    $statement = trim($statement);
    if ($statement === '' || str_starts_with($statement, '--')) continue;
    $pdo->exec($statement);
}

$tables = $pdo->query(
    "SELECT TABLE_NAME FROM information_schema.TABLES
      WHERE TABLE_SCHEMA={$pdo->quote($database)}
        AND TABLE_NAME IN ('private_call_sessions','private_call_events')"
)->fetchAll(PDO::FETCH_COLUMN);
if (count($tables) !== 2) throw new RuntimeException('Calling migration did not create both isolated tables');

$sessionColumns = $pdo->query(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA={$pdo->quote($database)} AND TABLE_NAME='private_call_sessions'"
)->fetchAll(PDO::FETCH_COLUMN);
foreach (['chat_id','caller_id','recipient_id','call_type','status','idempotency_key_hash','request_hash','event_seq','expires_at'] as $column) {
    if (!in_array($column, $sessionColumns, true)) throw new RuntimeException("Missing private_call_sessions column: {$column}");
}

$eventColumns = $pdo->query(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA={$pdo->quote($database)} AND TABLE_NAME='private_call_events'"
)->fetchAll(PDO::FETCH_COLUMN);
foreach (['call_id','sender_id','sequence_no','event_type','payload_json'] as $column) {
    if (!in_array($column, $eventColumns, true)) throw new RuntimeException("Missing private_call_events column: {$column}");
}

$pdo->exec("DROP DATABASE {$database}");
echo "secure_call_migration_test.php passed\n";
