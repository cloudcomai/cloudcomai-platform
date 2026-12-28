<?php

require __DIR__ . '/../lib/bootstrap.php';

$user = auth_user();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

function privacy_boolean(array $data, string $key, bool $fallback): bool {
    if (!array_key_exists($key, $data)) return $fallback;
    $value = $data[$key];
    if (is_bool($value)) return $value;
    if ($value === 1 || $value === '1') return true;
    if ($value === 0 || $value === '0') return false;
    fail(str_replace('_', ' ', ucfirst($key)) . ' must be true or false');
}

function normalize_chat_backgrounds($value): array {
    if (!is_array($value)) fail('Chat backgrounds must be an object');
    $allowedScopes = ['all', 'private', 'group', 'chats'];
    foreach ($value as $scope => $background) {
        if (!in_array((string)$scope, $allowedScopes, true) || !is_array($background)) fail('Invalid chat background scope');
        if ($scope === 'chats') {
            foreach ($background as $chatId => $item) {
                if (!ctype_digit((string)$chatId) || (int)$chatId <= 0) fail('Invalid chat background chat id');
                validate_chat_background($item);
            }
        } else {
            validate_chat_background($background);
        }
    }
    $encoded = json_encode($value, JSON_UNESCAPED_SLASHES);
    if (!is_string($encoded) || strlen($encoded) > 3145728) fail('Chat backgrounds exceed the 3 MB limit', 413);
    return $value;
}
function validate_chat_background($background): void {
    if (!is_array($background)) fail('Invalid chat background');
    $type = $background['type'] ?? '';
    if ($type === 'solid') {
        if (!preg_match('/^#[0-9a-fA-F]{6}$/', (string)($background['color'] ?? ''))) fail('Invalid background colour');
        return;
    }
    if ($type === 'gradient') {
        $colors = $background['colors'] ?? null;
        if (!is_array($colors) || count($colors) < 2 || count($colors) > 6) fail('Invalid background gradient');
        foreach ($colors as $color) if (!preg_match('/^#[0-9a-fA-F]{6}$/', (string)$color)) fail('Invalid gradient colour');
        return;
    }
    if ($type === 'image') {
        $uri = (string)($background['dataUrl'] ?? $background['uri'] ?? '');
        $isDataUrl = preg_match('#^data:image/(?:png|jpeg|jpg|webp);base64,([A-Za-z0-9+/]+={0,2})$#i', $uri, $matches) === 1;
        $isHttpsUrl = preg_match('#^https://[^\\s]+$#i', $uri) === 1;
        if ((!$isDataUrl && !$isHttpsUrl) || strlen($uri) > 3145728 || ($isDataUrl && base64_decode($matches[1], true) === false)) fail('Background image must be a supported image under 3 MB');
        return;
    }
    fail('Unsupported chat background type');
}

function user_storage_summary(int $userId): array {
    $categories = [
        'images' => ['count' => 0, 'bytes' => 0],
        'audio' => ['count' => 0, 'bytes' => 0],
        'video' => ['count' => 0, 'bytes' => 0],
        'documents' => ['count' => 0, 'bytes' => 0],
    ];
    $st = db()->prepare(<<<'SQL'
        SELECT
            CASE
                WHEN m.type='voice' OR a.mime_type LIKE 'audio/%' THEN 'audio'
                WHEN m.type='video' OR a.mime_type LIKE 'video/%' THEN 'video'
                WHEN a.mime_type LIKE 'image/%' THEN 'images'
                ELSE 'documents'
            END AS category,
            COUNT(*) AS file_count,
            COALESCE(SUM(a.file_size),0) AS total_bytes
        FROM message_attachments a
        INNER JOIN messages m ON m.id=a.message_id AND m.brand_id=a.brand_id
        WHERE a.brand_id=? AND m.brand_id=? AND m.sender_id=? AND m.deleted_for_everyone=0
        GROUP BY category
    SQL);
    $st->execute([current_brand_id(),current_brand_id(),$userId]);
    foreach ($st->fetchAll() as $row) {
        $category = (string)$row['category'];
        if (!isset($categories[$category])) continue;
        $categories[$category] = ['count' => (int)$row['file_count'], 'bytes' => (int)$row['total_bytes']];
    }
    $totalFiles = array_sum(array_column($categories, 'count'));
    $totalBytes = array_sum(array_column($categories, 'bytes'));
    return ['total_files' => $totalFiles, 'total_bytes' => $totalBytes, 'categories' => $categories];
}

if ($method === 'GET') {
    $blocked = $pdo->prepare(<<<'SQL'
        SELECT u.id,u.name,u.user_id,b.created_at
        FROM user_blocks b
        INNER JOIN users u ON u.id=b.blocked_user_id AND u.brand_id=b.brand_id
        WHERE b.brand_id=? AND b.user_id=?
        ORDER BY LOWER(u.name),u.id
    SQL);
    $blocked->execute([current_brand_id(),$user['id']]);
    $blockedUsers = $blocked->fetchAll();
    foreach ($blockedUsers as &$blockedUser) $blockedUser['id'] = (int)$blockedUser['id'];
    unset($blockedUser);

    out([
        'settings' => user_privacy_settings((int)$user['id']),
        'blocked_users' => $blockedUsers,
        'storage' => user_storage_summary((int)$user['id']),
    ]);
}

if ($method === 'PUT') {
    $data = input();
    $current = user_privacy_settings((int)$user['id']);
    $settings = [
        'hide_online_status' => privacy_boolean($data, 'hide_online_status', $current['hide_online_status']),
        'media_auto_download' => privacy_boolean($data, 'media_auto_download', $current['media_auto_download']),
        'screenshot_alerts' => privacy_boolean($data, 'screenshot_alerts', $current['screenshot_alerts']),
    ];
    foreach (['share_email','share_mobile','share_age','share_gender'] as $key) $settings[$key] = privacy_boolean($data,$key,$current[$key]);
    $backgroundsProvided = array_key_exists('chat_backgrounds', $data);
    $chatBackgrounds = $backgroundsProvided ? normalize_chat_backgrounds($data['chat_backgrounds']) : ($current['chat_backgrounds'] ?? []);
    $settings['chat_backgrounds'] = $chatBackgrounds;
    $pdo->beginTransaction();
    $pdo->prepare('INSERT INTO profile_visibility(brand_id,user_id,share_email,share_mobile,share_age,share_gender) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE share_email=VALUES(share_email),share_mobile=VALUES(share_mobile),share_age=VALUES(share_age),share_gender=VALUES(share_gender)')->execute([current_brand_id(),$user['id'],(int)$settings['share_email'],(int)$settings['share_mobile'],(int)$settings['share_age'],(int)$settings['share_gender']]);
    $st = $pdo->prepare(<<<'SQL'
        INSERT INTO user_privacy_settings(brand_id,user_id,hide_online_status,media_auto_download,screenshot_alerts,updated_at)
        VALUES(?,?,?,?,?,UTC_TIMESTAMP())
        ON DUPLICATE KEY UPDATE
            hide_online_status=VALUES(hide_online_status),
            media_auto_download=VALUES(media_auto_download),
            screenshot_alerts=VALUES(screenshot_alerts),
            updated_at=UTC_TIMESTAMP()
    SQL);
    $st->execute([
        current_brand_id(),
        $user['id'],
        $settings['hide_online_status'] ? 1 : 0,
        $settings['media_auto_download'] ? 1 : 0,
        $settings['screenshot_alerts'] ? 1 : 0,
    ]);
    if ($backgroundsProvided) {
        $backgroundJson = json_encode($chatBackgrounds, JSON_UNESCAPED_SLASHES);
        $backgroundStmt = $pdo->prepare('INSERT INTO user_chat_backgrounds(brand_id,user_id,backgrounds_json,updated_at) VALUES(?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE backgrounds_json=VALUES(backgrounds_json),updated_at=UTC_TIMESTAMP()');
        $backgroundStmt->execute([current_brand_id(),$user['id'], $backgroundJson]);
    }
    $pdo->commit();
    out(['settings' => $settings]);
}

if ($method === 'POST') {
    $data = input();
    $blockedUserId = (int)($data['user_id'] ?? 0);
    if ($blockedUserId <= 0 || $blockedUserId === (int)$user['id']) fail('A valid contact is required');
    $target = $pdo->prepare('SELECT id,name,user_id FROM users WHERE id=? AND brand_id=? AND account_status="active" LIMIT 1');
    $target->execute([$blockedUserId,current_brand_id()]);
    $blockedUser = $target->fetch();
    if (!$blockedUser) fail('Contact not found', 404);

    $pdo->beginTransaction();
    try {
        $pdo->prepare('INSERT IGNORE INTO user_blocks(brand_id,user_id,blocked_user_id,created_at) VALUES(?,?,?,UTC_TIMESTAMP())')->execute([current_brand_id(),$user['id'], $blockedUserId]);
        $pdo->prepare('UPDATE friend_requests SET status="blocked",responded_at=UTC_TIMESTAMP() WHERE brand_id=? AND status="pending" AND ((requester_id=? AND recipient_id=?) OR (requester_id=? AND recipient_id=?))')->execute([current_brand_id(),$user['id'],$blockedUserId,$blockedUserId,$user['id']]);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }

    out(['blocked_user' => [
        'id' => (int)$blockedUser['id'],
        'name' => $blockedUser['name'],
        'user_id' => $blockedUser['user_id'],
    ]], 201);
}

if ($method === 'DELETE') {
    $blockedUserId = (int)($_GET['user_id'] ?? 0);
    if ($blockedUserId <= 0) fail('Blocked contact id is required');
    $st = $pdo->prepare('DELETE FROM user_blocks WHERE brand_id=? AND user_id=? AND blocked_user_id=?');
    $st->execute([current_brand_id(),$user['id'], $blockedUserId]);
    out(['message' => 'Contact unblocked', 'user_id' => $blockedUserId]);
}

fail('Method not allowed', 405);
