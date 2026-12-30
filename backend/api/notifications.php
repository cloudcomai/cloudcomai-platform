<?php
require __DIR__ . '/../lib/bootstrap.php';
$user = auth_user();
if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'GET') fail('Method not allowed', 405);
$limit = max(1, min(100, (int)($_GET['limit'] ?? 50)));
$beforeId = max(0, (int)($_GET['before_id'] ?? 0));

// Alerts inbox contains screenshot alerts and only currently-pending friend-request alerts.
$alertFilter = "(LOWER(COALESCE(h.category,''))='system' AND JSON_UNQUOTE(JSON_EXTRACT(h.data_json,'$.event')) IN ('screenshot','friend_request','public_chat_block','public_chat_moderation') AND (JSON_UNQUOTE(JSON_EXTRACT(h.data_json,'$.event')) IN ('screenshot','public_chat_block','public_chat_moderation') OR EXISTS (SELECT 1 FROM friend_requests fr WHERE fr.id=CAST(JSON_UNQUOTE(JSON_EXTRACT(h.data_json,'$.request_id')) AS UNSIGNED) AND fr.brand_id=h.brand_id AND fr.recipient_id=h.user_id AND fr.status='pending')))";
$sql = 'SELECT id, category, title, body, data_json, read_at, created_at FROM notification_history h WHERE h.brand_id=? AND h.user_id=? AND h.read_at IS NULL AND ' . $alertFilter . ' AND ' . notification_visibility_sql();
$params = [current_brand_id(), $user['id']];
if ($beforeId > 0) { $sql .= ' AND id<?'; $params[] = $beforeId; }
$sql .= " ORDER BY id DESC LIMIT $limit";
$st = db()->prepare($sql);
$st->execute($params);
$items = array_map(static function (array $row): array {
    $decoded = !empty($row['data_json']) ? json_decode($row['data_json'], true) : null;
    unset($row['data_json']);
    $row['data'] = is_array($decoded) ? $decoded : [];
    return $row;
}, $st->fetchAll());
$count = db()->prepare('SELECT COUNT(*) FROM notification_history h WHERE h.brand_id=? AND h.user_id=? AND h.read_at IS NULL AND ' . $alertFilter . ' AND ' . notification_visibility_sql());
$count->execute([current_brand_id(), $user['id']]);
out(['notifications'=>$items,'unread_count'=>(int)$count->fetchColumn()]);
