<?php
declare(strict_types=1);

require __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/media_upload.php';

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
if (!in_array($method, ['GET','DELETE'], true)) fail('Method not allowed', 405);
$user = auth_user();
$viewerId = (int)$user['id'];
$ownerId = (int)($_GET['user_id'] ?? 0);
$kind = strtolower(trim((string)($_GET['kind'] ?? 'creator')));
if ($ownerId <= 0 || !in_array($kind, ['creator','channel','background'], true)) fail('Creator picture not found', 404);
$column = $kind === 'channel' ? 'channel_avatar_path' : ($kind === 'background' ? 'background_path' : 'avatar_path');
if ($method === 'DELETE') {
    if ($ownerId !== $viewerId) fail('You can only remove your own Creator Clicks image', 403);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $select = $pdo->prepare('SELECT ' . $column . ' AS filename FROM creator_clicks_profiles WHERE user_id=? AND channel_deleted_at IS NULL FOR UPDATE');
        $select->execute([$viewerId]);
        $current = $select->fetch();
        if (!$current) fail('Creator Clicks channel not found', 404);
        $filename = (string)($current['filename'] ?? '');
        $pdo->prepare('UPDATE creator_clicks_profiles SET ' . $column . '=NULL,updated_at=UTC_TIMESTAMP() WHERE user_id=? AND channel_deleted_at IS NULL')->execute([$viewerId]);
        if ($filename !== '' && basename($filename) === $filename && preg_match('/^[a-f0-9]{32}\\.(jpg|png|webp)$/i', $filename)) {
            $pdo->prepare('INSERT IGNORE INTO creator_clicks_media_cleanup(creator_id,filename,status,created_at) VALUES(?,?,"pending",UTC_TIMESTAMP())')->execute([$viewerId, $filename]);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
    out(['kind'=>$kind,'removed'=>true]);
}
$stmt = db()->prepare('SELECT ' . $column . ' AS filename FROM creator_clicks_profiles WHERE user_id=? AND channel_deleted_at IS NULL LIMIT 1');
$stmt->execute([$ownerId]);
$filename = basename((string)$stmt->fetchColumn());
if ($filename === '' || !preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/i', $filename)) fail('Creator picture not found', 404);
if ($viewerId !== $ownerId) {
    $profile = db()->prepare('SELECT profile_visibility FROM creator_clicks_profiles WHERE user_id=? AND channel_deleted_at IS NULL LIMIT 1');
    $profile->execute([$ownerId]);
    $visibility = (string)($profile->fetchColumn() ?: 'private');
    if ($visibility === 'private') {
        $follow = db()->prepare('SELECT 1 FROM creator_clicks_follows WHERE follower_id=? AND creator_id=? LIMIT 1');
        $follow->execute([$viewerId, $ownerId]);
        if (!$follow->fetchColumn()) fail('Creator picture is unavailable', 404);
    }
    $blocked = db()->prepare('SELECT 1 FROM creator_clicks_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1');
    $blocked->execute([$viewerId,$ownerId,$ownerId,$viewerId]);
    if ($blocked->fetchColumn()) fail('Creator picture is unavailable', 404);
    $userBlocked = db()->prepare('SELECT 1 FROM user_blocks WHERE (user_id=? AND blocked_user_id=?) OR (user_id=? AND blocked_user_id=?) LIMIT 1');
    $userBlocked->execute([$viewerId,$ownerId,$ownerId,$viewerId]);
    if ($userBlocked->fetchColumn()) fail('Creator picture is unavailable', 404);
}
$path = dirname(__DIR__) . '/uploads/creator-clicks/' . $ownerId . '/' . $filename;
if (!is_file($path)) fail('Creator picture is unavailable', 404);
$mime = cloudcomai_detect_mime_type($path);
if (!in_array($mime, ['image/jpeg','image/png','image/webp'], true)) fail('Creator picture type is invalid', 500);
header('Content-Type: ' . $mime);
header('Content-Length: ' . (string)filesize($path));
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
readfile($path);
exit;
