<?php
declare(strict_types=1);
require_once __DIR__ . '/user_validation.php';
require_once __DIR__ . '/notifications.php';
require_once __DIR__ . '/sessions.php';
require_once __DIR__ . '/mfa.php';
require_once __DIR__ . '/brand_context.php';

$configFile = __DIR__ . '/../config/config.php';
if (!file_exists($configFile)) {
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode(['message' => 'Backend is not configured. Copy config.example.php to config.php.']);
    exit;
}
$config = require $configFile;

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin && in_array($origin, $config['app']['allowed_origins'], true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Idempotency-Key, X-Request-Id');
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
header('Content-Type: application/json; charset=utf-8');
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }

function db(): PDO {
    global $config;
    static $pdo;
    if (!$pdo) {
        $d = $config['db'];
        $dsn = "mysql:host={$d['host']};dbname={$d['name']};charset={$d['charset']}";
        $pdo = new PDO($dsn, $d['user'], $d['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $brandKey = current_brand_key();
        $brandId = current_brand_id();
        $brandDefinition = configured_brands()[$brandKey] ?? [];
        if (!filter_var($brandDefinition['enabled'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            fail('This application is not available yet', 503);
        }
        $brandScope = $pdo->prepare('SET @cloudcomai_brand_id = ?');
        $brandScope->execute([$brandId]);
        $brandGate = $pdo->prepare('SELECT enabled FROM brands WHERE id=? AND brand_key=? LIMIT 1');
        $brandGate->execute([$brandId, $brandKey]);
        if ((int)$brandGate->fetchColumn() !== 1) {
            fail('This application is not available yet', 503);
        }
    }
    return $pdo;
}
function input(): array {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw ?: '{}', true);
    return is_array($data) ? $data : [];
}
function out(array $data, int $status = 200): never {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $message, int $status = 400): never { out(['message' => $message], $status); }
function queue_user_notification(int $userId, string $category, string $title, string $body, array $data = [], bool $deliverPush = true): int {
    $pdo = db();
    $text = trim($body);
    $text = function_exists('mb_substr') ? mb_substr($text, 0, 500) : substr($text, 0, 500);
    $insert = $pdo->prepare('INSERT INTO notification_history (brand_id, user_id, category, title, body, data_json, created_at) VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())');
    $brandId = current_brand_id();
    $insert->execute([$brandId, $userId, $category, $title, $text, json_encode($data, JSON_UNESCAPED_SLASHES)]);
    $notificationId = (int)$pdo->lastInsertId();
    $preferences = notification_preferences($userId);
    if ($deliverPush && $preferences['enabled'] && ($preferences[$category] ?? true) && (($data['chat_type'] ?? '') !== 'group' || $preferences['group'])) {
        $devices = $pdo->prepare('SELECT id FROM notification_devices WHERE brand_id=? AND user_id=? AND revoked_at IS NULL');
        $devices->execute([$brandId, $userId]);
        $queue = $pdo->prepare('INSERT IGNORE INTO notification_delivery_queue (brand_id, notification_id, device_id) VALUES (?, ?, ?)');
        foreach ($devices->fetchAll(PDO::FETCH_COLUMN) as $deviceId) $queue->execute([$brandId, $notificationId, (int)$deviceId]);
    }
    return $notificationId;
}
function create_chat_notifications(int $chatId, int $senderId, string $senderName, string $body, int $messageId): void {
    $chat = db()->prepare('SELECT type FROM chats WHERE id=? AND brand_id=? LIMIT 1');
    $chat->execute([$chatId,current_brand_id()]);
    $chatType = $chat->fetchColumn();
    $kind = db()->prepare('SELECT type FROM messages WHERE id=? AND brand_id=?');
    $kind->execute([$messageId,current_brand_id()]);
    $category = in_array($kind->fetchColumn(), ['attachment','voice','video'], true) ? 'attachment' : ($chatType === 'group' ? 'group' : 'message');
    $st = db()->prepare('SELECT cm.user_id FROM chat_members cm WHERE cm.chat_id=? AND cm.brand_id=? AND cm.user_id<>? AND cm.status="active" AND (?<>"public" OR NOT EXISTS (SELECT 1 FROM public_chat_hidden_users h WHERE h.brand_id=cm.brand_id AND h.user_id=cm.user_id AND h.hidden_user_id=?))');
    $st->execute([$chatId, current_brand_id(), $senderId, (string)$chatType, $senderId]);
    $text = trim($body); if ($text === '') $text = 'Sent you an attachment';
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $recipientId) {
        $mute = db()->prepare('SELECT notifications_muted FROM chat_user_states WHERE chat_id=? AND brand_id=? AND user_id=? LIMIT 1');
        $mute->execute([$chatId, current_brand_id(), (int)$recipientId]);
        $muted = (bool)$mute->fetchColumn();
        queue_user_notification((int)$recipientId, $category, $senderName, $text, [
            'category' => $category,
            'chat_id' => $chatId,
            'chat_type' => $chatType,
            'message_id' => $messageId,
        ], !$muted);
    }
}
function user_privacy_settings(int $userId): array {
    $st = db()->prepare('SELECT hide_online_status,media_auto_download,screenshot_alerts FROM user_privacy_settings WHERE brand_id=? AND user_id=? LIMIT 1');
    $st->execute([current_brand_id(),$userId]);
    $row = $st->fetch() ?: [];
    $backgroundStmt = db()->prepare('SELECT backgrounds_json FROM user_chat_backgrounds WHERE brand_id=? AND user_id=? LIMIT 1');
    $backgroundStmt->execute([current_brand_id(),$userId]);
    $backgroundRaw = $backgroundStmt->fetchColumn();
    $chatBackgrounds = is_string($backgroundRaw) ? json_decode($backgroundRaw, true) : null;
    if (!is_array($chatBackgrounds)) $chatBackgrounds = [];
    $visibility = db()->prepare('SELECT share_email,share_mobile,share_age,share_gender FROM profile_visibility WHERE brand_id=? AND user_id=?');
    $visibility->execute([current_brand_id(),$userId]);
    return array_merge(array_map('boolval',array_merge(['share_email'=>0,'share_mobile'=>0,'share_age'=>1,'share_gender'=>1],$visibility->fetch() ?: [])), [
        'hide_online_status' => (bool)($row['hide_online_status'] ?? false),
        'media_auto_download' => (bool)($row['media_auto_download'] ?? false),
        'screenshot_alerts' => !array_key_exists('screenshot_alerts', $row) || (bool)$row['screenshot_alerts'],
        'chat_backgrounds' => $chatBackgrounds,
    ]);
}
function users_block_state(int $viewerId, int $otherUserId): array {
    $st = db()->prepare('SELECT user_id,blocked_user_id FROM user_blocks WHERE brand_id=? AND ((user_id=? AND blocked_user_id=?) OR (user_id=? AND blocked_user_id=?))');
    $st->execute([current_brand_id(),$viewerId, $otherUserId, $otherUserId, $viewerId]);
    $blockedByMe = false;
    $blockedMe = false;
    foreach ($st->fetchAll() as $row) {
        if ((int)$row['user_id'] === $viewerId) $blockedByMe = true;
        if ((int)$row['user_id'] === $otherUserId) $blockedMe = true;
    }
    return ['blocked_by_me' => $blockedByMe, 'blocked_me' => $blockedMe, 'blocked' => $blockedByMe || $blockedMe];
}
function is_trusted_user(int $ownerUserId, int $trustedUserId): bool {
    if ($ownerUserId <= 0 || $trustedUserId <= 0 || $ownerUserId === $trustedUserId) return false;
    if (users_block_state($ownerUserId, $trustedUserId)['blocked']) return false;
    $st = db()->prepare('SELECT 1 FROM trusted_users WHERE brand_id=? AND owner_user_id=? AND trusted_user_id=? LIMIT 1');
    $st->execute([current_brand_id(),$ownerUserId, $trustedUserId]);
    return (bool)$st->fetchColumn();
}
function assert_chat_allows_messages(int $chatId, int $userId): void {
    $st = db()->prepare('SELECT c.type,cm.user_id FROM chats c LEFT JOIN chat_members cm ON cm.chat_id=c.id AND cm.brand_id=c.brand_id AND cm.user_id<>? AND cm.status="active" WHERE c.id=? AND c.brand_id=? LIMIT 1');
    $st->execute([$userId, $chatId, current_brand_id()]); $chat=$st->fetch();
    if (!$chat) return;
    if ($chat['type']==='public') {
        $rs=db()->prepare("SELECT blocked_until,status FROM public_chat_restrictions WHERE chat_id=? AND brand_id=? AND user_id=? LIMIT 1");
        $rs->execute([$chatId,current_brand_id(),$userId]); $restriction=$rs->fetch();
        if ($restriction && in_array($restriction['status'],['active','extended'],true) && $restriction['blocked_until'] && strtotime($restriction['blocked_until'])>time()) {
            fail('Your access to this public chat room is temporarily restricted until '.$restriction['blocked_until'].' UTC.',403);
        }
        if ($restriction && $restriction['blocked_until'] && strtotime($restriction['blocked_until'])<=time()) {
            db()->prepare("UPDATE public_chat_restrictions SET status='expired',updated_at=UTC_TIMESTAMP() WHERE chat_id=? AND brand_id=? AND user_id=? AND status IN ('active','extended')")->execute([$chatId,current_brand_id(),$userId]);
        }
        return;
    }
    if ($chat['type'] !== 'private') return;
    if (users_block_state($userId, (int)$chat['user_id'])['blocked']) fail('Messages are unavailable because this contact is blocked',403);
}
function token_for(int $userId, int $sessionVersion = 0): string {
    global $config;
    require_enabled_brand();
    $payload = $userId . '|' . time() . '|' . bin2hex(random_bytes(12)) . '|' . $sessionVersion . '|' . current_brand_key();
    $sig = hash_hmac('sha256', $payload, $config['app']['token_secret']);
    $token = base64_encode($payload . '|' . $sig);
    record_user_session($token,$userId,time());
    return $token;
}
function assert_visible_message(int $messageId, int $userId): void {
    $st = db()->prepare('SELECT m.id FROM messages m INNER JOIN chats c ON c.id=m.chat_id INNER JOIN chat_members cm ON cm.chat_id=m.chat_id AND cm.brand_id=c.brand_id AND cm.user_id=? AND cm.status="active" LEFT JOIN chat_user_states cus ON cus.chat_id=m.chat_id AND cus.brand_id=m.brand_id AND cus.user_id=cm.user_id LEFT JOIN message_user_states mus ON mus.message_id=m.id AND mus.brand_id=m.brand_id AND mus.user_id=cm.user_id WHERE m.id=? AND c.brand_id=? AND m.brand_id=c.brand_id AND m.brand_id=? AND m.id>COALESCE(cus.cleared_through_message_id,0) AND COALESCE(mus.hidden,0)=0 AND m.deleted_for_everyone=0 AND (m.expires_at IS NULL OR m.expires_at>UTC_TIMESTAMP()) AND NOT (c.type="public" AND EXISTS (SELECT 1 FROM public_chat_hidden_users h WHERE h.brand_id=m.brand_id AND h.user_id=? AND h.hidden_user_id=m.sender_id))');
    $st->execute([$userId, $messageId, current_brand_id(), current_brand_id(), $userId]);
    if (!$st->fetch()) fail('Message not found', 404);
}
function auth_user(): array {
    global $config;
    $header = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';

    if ($header === '' && function_exists('getallheaders')) {
        $headers = getallheaders();
        if (is_array($headers)) {
            $header = $headers['Authorization']
                ?? $headers['authorization']
                ?? '';
        }
    }
    if (!preg_match('/Bearer\s+(.+)/i', $header, $m)) fail('Authentication required', 401);
    $decoded = base64_decode($m[1], true);
    if (!$decoded) fail('Invalid token', 401);
    $parts = explode('|', $decoded);
    // Legacy tokens have no brand claim and are accepted only for CloudComAI.
    $tokenBrand = 'cloudcomai';
    if (count($parts) === 4) {
        [$uid,$issued,$nonce,$sig] = $parts;
        $sessionVersion = '0';
    } elseif (count($parts) === 5) {
        [$uid,$issued,$nonce,$sessionVersion,$sig] = $parts;
    } elseif (count($parts) === 6) {
        [$uid,$issued,$nonce,$sessionVersion,$tokenBrand,$sig] = $parts;
    } else {
        fail('Invalid token', 401);
    }
    require_enabled_brand();
    if (!hash_equals(current_brand_key(), $tokenBrand)) fail('Session belongs to a different application', 401);
    $payload = implode('|', array_slice($parts, 0, -1));
    $expected = hash_hmac('sha256', $payload, $config['app']['token_secret']);
    if (!hash_equals($expected, $sig)) fail('Invalid token', 401);
    if (!ctype_digit($uid) || !ctype_digit($issued) || (int)$issued > time()+60) fail('Invalid token',401);
    if ((int)$issued < time() - 60*60*24*30) fail('Token expired', 401);
    if (!ctype_digit($sessionVersion)) fail('Invalid token', 401);
    $st = db()->prepare('SELECT u.id, u.user_id, u.name, u.email, u.mobile, u.gender, u.account_status, u.brand_id, COALESCE(s.session_version,0) AS session_version FROM users u LEFT JOIN user_session_versions s ON s.user_id=u.id AND s.brand_id=u.brand_id WHERE u.id=? AND u.brand_id=?');
    $st->execute([(int)$uid,current_brand_id()]);
    $user = $st->fetch();
    if (!$user || $user['account_status'] !== 'active') fail('Account unavailable', 401);
    if ((int)$user['brand_id'] !== current_brand_id()) fail('Account unavailable', 401);
    if ((int)$sessionVersion !== (int)$user['session_version']) fail('Password changed. Please sign in again.', 401);
    $session = record_user_session($m[1],(int)$user['id'],(int)$issued);
    $GLOBALS['authenticated_session_id'] = $session['id'];
    unset($user['session_version']);
    return $user;
}
function chat_retention_seconds(string $chatType): int {
    global $config;

    $fallbacks = [
        'private' => 30 * 24 * 60 * 60,
        'group' => 30 * 24 * 60 * 60,
        'public' => 4 * 60 * 60,
    ];

    if (!array_key_exists($chatType, $fallbacks)) {
        throw new InvalidArgumentException("Unsupported chat type for retention: {$chatType}");
    }

    $configured = $config['app']['retention'][$chatType] ?? null;
    if (is_numeric($configured)) {
        $seconds = (int)$configured;
        if ($seconds > 0) return $seconds;
    }

    return $fallbacks[$chatType];
}
function normalize_mobile_identifier(string $mobile): string {
    $mobile = trim($mobile);
    if ($mobile === '') return '';
    $normalized = preg_replace('/[\s().-]+/', '', $mobile);
    return is_string($normalized) ? $normalized : $mobile;
}
function random_token(int $bytes=32): string { return rtrim(strtr(base64_encode(random_bytes($bytes)), '+/', '-_'), '='); }
