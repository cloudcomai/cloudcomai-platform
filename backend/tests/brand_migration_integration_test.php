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
    $admin->exec("CREATE TABLE otp_challenges (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        challenge_hash CHAR(64) NOT NULL,
        user_id BIGINT UNSIGNED NULL,
        purpose VARCHAR(40) NOT NULL,
        destination_email VARCHAR(190) NULL,
        destination_mobile VARCHAR(30) NULL,
        otp_hash CHAR(64) NOT NULL,
        attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
        expires_at DATETIME NOT NULL,
        consumed_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_otp_challenges_hash (challenge_hash)
    ) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE password_reset_tokens (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        token_hash CHAR(64) NOT NULL,
        expires_at DATETIME NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        used_at DATETIME NULL,
        UNIQUE KEY uq_password_reset_token_hash (token_hash)
    ) ENGINE=InnoDB");
    $admin->exec("INSERT INTO otp_challenges (challenge_hash,user_id,purpose,otp_hash,expires_at) VALUES (REPEAT('a',64),1,'registration',REPEAT('b',60),UTC_TIMESTAMP()+INTERVAL 5 MINUTE)");
    $admin->exec("INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) VALUES (1,REPEAT('c',64),UTC_TIMESTAMP()+INTERVAL 30 MINUTE)");
    $admin->exec("CREATE TABLE trusted_login_devices (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        token_hash CHAR(64) NOT NULL,
        device_label VARCHAR(160) NOT NULL,
        created_at DATETIME NOT NULL,
        last_used_at DATETIME NOT NULL,
        revoked_at DATETIME NULL,
        UNIQUE KEY uq_trusted_login_devices_token (token_hash)
    ) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE user_sessions (
        id CHAR(32) NOT NULL PRIMARY KEY,
        token_hash CHAR(64) NOT NULL,
        user_id BIGINT UNSIGNED NOT NULL,
        device_label VARCHAR(160) NOT NULL,
        created_at DATETIME NOT NULL,
        last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        revoked_at DATETIME NULL,
        UNIQUE KEY uq_user_sessions_token (token_hash)
    ) ENGINE=InnoDB");

    $migration = (string)file_get_contents(__DIR__ . '/../database/migrations/042_multi_brand_identity_foundation.sql');
    $admin->exec($migration);
    $admin->exec($migration); // Re-running must not duplicate columns, indexes, or constraints.
    $recoveryMigration = (string)file_get_contents(__DIR__ . '/../database/migrations/043_brand_scoped_recovery_and_otp.sql');
    $admin->exec($recoveryMigration);
    $admin->exec($recoveryMigration);
    $sessionMigration = (string)file_get_contents(__DIR__ . '/../database/migrations/044_brand_scoped_sessions.sql');
    $admin->exec($sessionMigration);
    $admin->exec($sessionMigration);

    // Legacy notification data is migrated into the CloudComAI partition.
    $admin->exec("CREATE TABLE notification_devices (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,platform ENUM('ANDROID','IOS') NOT NULL,token VARCHAR(512) NOT NULL,revoked_at DATETIME NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY uq_notification_device_token (token)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE notification_history (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,category ENUM('message','group','attachment','system') NOT NULL,title VARCHAR(160) NOT NULL,body VARCHAR(500) NOT NULL,data_json JSON NULL,read_at DATETIME NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE notification_delivery_queue (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,notification_id BIGINT UNSIGNED NOT NULL,device_id BIGINT UNSIGNED NOT NULL,status ENUM('PENDING','SENT','FAILED') NOT NULL DEFAULT 'PENDING',attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,ticket_id VARCHAR(128) NULL,last_error VARCHAR(500) NULL,available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,UNIQUE KEY uq_notification_delivery (notification_id,device_id)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE user_notification_preferences (user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,enabled TINYINT(1) NOT NULL DEFAULT 1,message TINYINT(1) NOT NULL DEFAULT 1,`group` TINYINT(1) NOT NULL DEFAULT 1,attachment TINYINT(1) NOT NULL DEFAULT 1,`system` TINYINT(1) NOT NULL DEFAULT 1) ENGINE=InnoDB");
    $admin->exec("INSERT INTO notification_devices(user_id,platform,token) VALUES(1,'ANDROID','same-push-token')");
    $admin->exec("INSERT INTO notification_history(user_id,category,title,body) VALUES(1,'system','Legacy','Legacy notification')");
    $admin->exec("INSERT INTO notification_delivery_queue(notification_id,device_id) VALUES(1,1)");
    $admin->exec("INSERT INTO user_notification_preferences(user_id,enabled) VALUES(1,0)");
    $notificationMigration = (string)file_get_contents(__DIR__ . '/../database/migrations/045_brand_scoped_notifications.sql');
    $admin->exec($notificationMigration);
    $admin->exec($notificationMigration);

    // Legacy notification rows must be backfilled to CloudComAI and remain reusable
    // independently in TextTora after migration.
    $admin->exec("CREATE TABLE notification_devices (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,platform ENUM('ANDROID','IOS') NOT NULL,token VARCHAR(512) NOT NULL,revoked_at DATETIME NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY uq_notification_device_token (token)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE notification_history (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,category ENUM('message','group','attachment','system') NOT NULL,title VARCHAR(160) NOT NULL,body VARCHAR(500) NOT NULL,data_json JSON NULL,read_at DATETIME NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE notification_delivery_queue (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,notification_id BIGINT UNSIGNED NOT NULL,device_id BIGINT UNSIGNED NOT NULL,status ENUM('PENDING','SENT','FAILED') NOT NULL DEFAULT 'PENDING',attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,ticket_id VARCHAR(128) NULL,last_error VARCHAR(500) NULL,available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,UNIQUE KEY uq_notification_delivery (notification_id,device_id)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE user_notification_preferences (user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,enabled TINYINT(1) NOT NULL DEFAULT 1,message TINYINT(1) NOT NULL DEFAULT 1,`group` TINYINT(1) NOT NULL DEFAULT 1,attachment TINYINT(1) NOT NULL DEFAULT 1,`system` TINYINT(1) NOT NULL DEFAULT 1) ENGINE=InnoDB");
    $admin->exec("INSERT INTO notification_devices(user_id,platform,token) VALUES(1,'ANDROID','same-push-token')");
    $admin->exec("INSERT INTO notification_history(user_id,category,title,body) VALUES(1,'system','Legacy','Legacy notification')");
    $admin->exec("INSERT INTO notification_delivery_queue(notification_id,device_id) VALUES(1,1)");
    $admin->exec("INSERT INTO user_notification_preferences(user_id,enabled) VALUES(1,0)");
    $notificationMigration = (string)file_get_contents(__DIR__ . '/../database/migrations/045_brand_scoped_notifications.sql');
    $admin->exec($notificationMigration);
    $admin->exec($notificationMigration);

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

    $otpBrand = (int)$admin->query("SELECT brand_id FROM otp_challenges WHERE challenge_hash=REPEAT('a',64)")->fetchColumn();
    $resetBrand = (int)$admin->query("SELECT brand_id FROM password_reset_tokens WHERE token_hash=REPEAT('c',64)")->fetchColumn();
    check($otpBrand === 1, 'Existing OTP challenges must be backfilled to CloudComAI.');
    check($resetBrand === 1, 'Existing password reset tokens must be backfilled to CloudComAI.');
    $admin->exec("INSERT INTO otp_challenges (brand_id,challenge_hash,user_id,purpose,otp_hash,expires_at) VALUES (2,REPEAT('d',64),2,'registration',REPEAT('e',60),UTC_TIMESTAMP()+INTERVAL 5 MINUTE)");
    $admin->exec("INSERT INTO password_reset_tokens (brand_id,user_id,token_hash,expires_at) VALUES (2,2,REPEAT('f',64),UTC_TIMESTAMP()+INTERVAL 30 MINUTE)");
    check((int)$admin->query("SELECT COUNT(*) FROM otp_challenges WHERE challenge_hash=REPEAT('d',64) AND brand_id=2")->fetchColumn() === 1, 'TextTora OTP challenges must support a separate brand partition.');
    check((int)$admin->query("SELECT COUNT(*) FROM password_reset_tokens WHERE token_hash=REPEAT('f',64) AND brand_id=2")->fetchColumn() === 1, 'TextTora password reset tokens must support a separate brand partition.');
    check((int)$admin->query("SELECT brand_id FROM notification_devices WHERE token='same-push-token'")->fetchColumn() === 1, 'Legacy push devices must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM notification_history WHERE title='Legacy'")->fetchColumn() === 1, 'Legacy notification history must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM notification_delivery_queue WHERE notification_id=1")->fetchColumn() === 1, 'Legacy notification deliveries must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM user_notification_preferences WHERE user_id=1")->fetchColumn() === 1, 'Legacy notification preferences must be backfilled to CloudComAI.');
    $admin->exec("INSERT INTO notification_devices (brand_id,user_id,platform,token) VALUES (2,2,'ANDROID','same-push-token')");
    $admin->exec("INSERT INTO user_notification_preferences (brand_id,user_id,enabled) VALUES (2,2,1)");
    check((int)$admin->query("SELECT COUNT(*) FROM notification_devices WHERE token='same-push-token'")->fetchColumn() === 2, 'Push token registration must be independently scoped by brand.');
    check((int)$admin->query("SELECT enabled FROM user_notification_preferences WHERE brand_id=2 AND user_id=2")->fetchColumn() === 1, 'TextTora notification preferences must be independent.');
    check((int)$admin->query("SELECT brand_id FROM notification_devices WHERE token='same-push-token'")->fetchColumn() === 1, 'Legacy push devices must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM notification_history WHERE title='Legacy'")->fetchColumn() === 1, 'Legacy notification history must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM notification_delivery_queue WHERE notification_id=1")->fetchColumn() === 1, 'Legacy notification deliveries must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM user_notification_preferences WHERE user_id=1")->fetchColumn() === 1, 'Legacy notification preferences must be backfilled to CloudComAI.');
    $admin->exec("INSERT INTO notification_devices (brand_id,user_id,platform,token) VALUES (2,2,'ANDROID','same-push-token')");
    $admin->exec("INSERT INTO user_notification_preferences (brand_id,user_id,enabled) VALUES (2,2,1)");
    check((int)$admin->query("SELECT COUNT(*) FROM notification_devices WHERE token='same-push-token'")->fetchColumn() === 2, 'Push token registration must be independently scoped by brand.');
    check((int)$admin->query("SELECT enabled FROM user_notification_preferences WHERE brand_id=2 AND user_id=2")->fetchColumn() === 1, 'TextTora notification preferences must be independent.');
    $admin->exec("INSERT INTO trusted_login_devices (brand_id,user_id,token_hash,device_label,created_at,last_used_at) VALUES (2,2,REPEAT('1',64),'TextTora device',UTC_TIMESTAMP(),UTC_TIMESTAMP())");
    $admin->exec("INSERT INTO user_sessions (id,token_hash,brand_id,user_id,device_label,created_at,expires_at) VALUES (REPEAT('2',32),REPEAT('3',64),2,2,'TextTora session',UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 1 DAY)");
    check((int)$admin->query("SELECT brand_id FROM trusted_login_devices WHERE token_hash=REPEAT('1',64)")->fetchColumn() === 2, 'Trusted login devices must retain their brand partition.');
    check((int)$admin->query("SELECT brand_id FROM user_sessions WHERE token_hash=REPEAT('3',64)")->fetchColumn() === 2, 'Sessions must retain their brand partition.');
    $brand = $admin->query("SELECT enabled FROM brands WHERE brand_key='texttora'")->fetchColumn();
    check((int)$brand === 0, 'TextTora must remain disabled by default.');
    echo "brand_migration_integration_test.php passed\n";
} finally {
    $admin->exec("DROP DATABASE IF EXISTS `$database`");
}
