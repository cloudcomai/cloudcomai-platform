<?php
declare(strict_types=1);

if (getenv('CLOUDCOMAI_RUN_DB_TESTS') !== '1') {
    fwrite(STDERR, "Set CLOUDCOMAI_RUN_DB_TESTS=1 to run the MySQL brand migration integration test.\n");
    exit(1);
}

$password = getenv('CLOUDCOMAI_TEST_DB_PASSWORD') ?: '';
$database = 'cloudcomai_brand_' . bin2hex(random_bytes(6));
$admin = new PDO('mysql:host=127.0.0.1;charset=utf8mb4', 'root', $password, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
function check(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

try {
    $admin->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $admin->exec("USE `$database`");
    $admin->exec("CREATE TABLE users (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(30) NULL,
        email VARCHAR(190) NULL,
        mobile VARCHAR(30) NULL,
        password_hash VARCHAR(255) NOT NULL,
        UNIQUE KEY user_id (user_id),
        UNIQUE KEY email (email),
        UNIQUE KEY mobile (mobile)
    ) ENGINE=InnoDB");
    $admin->exec("INSERT INTO users (user_id,email,mobile,password_hash) VALUES ('same-id','same@example.test','+15550000001','test-hash')");

    $migration = (string)file_get_contents(__DIR__ . '/../database/migrations/042_multi_brand_identity_foundation.sql');
    $admin->exec($migration);
    $admin->exec($migration); // Re-running must not duplicate columns, indexes, or constraints.

    $legacy = $admin->query("SELECT brand_id FROM users WHERE email='same@example.test'")->fetchColumn();
    check((int)$legacy === 1, 'Existing accounts must be backfilled to CloudComAI.');

    $admin->exec("INSERT INTO users (brand_id,user_id,email,mobile,password_hash) VALUES (2,'same-id','same@example.test','+15550000001','texttora-hash')");
    $count = (int)$admin->query("SELECT COUNT(*) FROM users WHERE email='same@example.test'")->fetchColumn();
    check($count === 2, 'The same email/mobile/User ID must be independently reusable in another brand.');

    $duplicateRejected = false;
    try {
        $admin->exec("INSERT INTO users (brand_id,user_id,email,mobile,password_hash) VALUES (1,'same-id','same@example.test','+15550000001','duplicate')");
    } catch (PDOException $error) {
        $duplicateRejected = $error->getCode() === '23000';
    }
    check($duplicateRejected, 'Duplicate account identifiers within one brand must be rejected.');

    $brand = $admin->query("SELECT enabled FROM brands WHERE brand_key='texttora'")->fetchColumn();
    check((int)$brand === 0, 'TextTora must remain disabled by default.');
    echo "brand_migration_integration_test.php passed\n";
} finally {
    $admin->exec("DROP DATABASE IF EXISTS `$database`");
}
