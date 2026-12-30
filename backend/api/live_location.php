<?php
require __DIR__ . '/../lib/bootstrap.php';
$user = auth_user();
$d = input();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);
$pdo = db();
$brandId = current_brand_id();
$action = (string)($d['action'] ?? 'start');
if ($action === 'start') {
    $chat = (int)($d['chat_id'] ?? 0);
    $lat = (float)($d['latitude'] ?? 999);
    $lng = (float)($d['longitude'] ?? 999);
    $seconds = (int)($d['duration_seconds'] ?? 900);
    if (abs($lat) > 90 || abs($lng) > 180 || !in_array($seconds, [900,3600,28800], true)) fail('Invalid location or duration');
    $membership = $pdo->prepare('SELECT c.id FROM chats c INNER JOIN chat_members cm ON cm.chat_id=c.id AND cm.brand_id=c.brand_id WHERE c.id=? AND c.brand_id=? AND cm.user_id=? AND cm.status="active" LIMIT 1');
    $membership->execute([$chat, $brandId, $user['id']]);
    if (!$membership->fetchColumn()) fail('Not a member', 403);
    $st = $pdo->prepare('INSERT INTO live_locations(brand_id,chat_id,user_id,latitude,longitude,started_at,last_update_at,expires_at,active) VALUES(?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL ? SECOND,1)');
    $st->execute([$brandId, $chat, $user['id'], $lat, $lng, $seconds]);
    out(['location_share_id'=>(int)$pdo->lastInsertId()], 201);
}
if ($action === 'stop') {
    $id = (int)($d['location_share_id'] ?? 0);
    $st = $pdo->prepare('UPDATE live_locations SET active=0,stopped_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=? AND user_id=?');
    $st->execute([$id, $brandId, $user['id']]);
    if ($st->rowCount() !== 1) fail('Location share not found', 404);
    out(['message'=>'Live location stopped']);
}
fail('Invalid action');
