<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/account_backup.php';

$processed = 0;
foreach (configured_brands() as $brandKey => $definition) {
    if (!brand_is_enabled((string)$brandKey)) continue;
    set_cli_brand_context((string)$brandKey);
    $brandId = current_brand_id();
    $query = db()->prepare("SELECT s.user_id,s.automatic_frequency,s.include_videos,b.last_backup_at
        FROM account_backup_settings s
        INNER JOIN users u ON u.id=s.user_id AND u.brand_id=s.brand_id AND u.account_status='active'
        LEFT JOIN account_backups b ON b.brand_id=s.brand_id AND b.user_id=s.user_id
        WHERE s.brand_id=? AND s.automatic_frequency<>'off' AND u.email_verified=1 AND u.email IS NOT NULL");
    $query->execute([$brandId]);
    $rows = $query->fetchAll();
    foreach ($rows as $row) {
        if (!backup_due($row['last_backup_at'], $row['automatic_frequency'])) continue;
        try {
            create_backup((int)$row['user_id'], (bool)$row['include_videos']);
            $processed++;
        } catch (Throwable $error) {
            error_log('Automatic backup failed for brand ' . $brandKey . ' user ' . (int)$row['user_id'] . ': ' . $error->getMessage());
        }
    }
}
echo 'Processed ' . $processed . " automatic backups.\n";
