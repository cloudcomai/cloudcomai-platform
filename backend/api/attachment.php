<?php
require __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/group_attachment_access.php';
$user = auth_user();
$id = (int)($_GET['id'] ?? 0);
$preview = ($_GET['preview'] ?? '') === '1';
$thumbnail = ($_GET['thumbnail'] ?? '') === '1';
if ($id <= 0) fail('Invalid attachment', 400);

$st = db()->prepare('SELECT a.*,m.chat_id,m.sender_id,c.type AS chat_type FROM message_attachments a JOIN messages m ON m.id=a.message_id AND m.deleted_for_everyone=0 JOIN chats c ON c.id=m.chat_id WHERE a.id=? AND a.brand_id=? AND m.brand_id=? AND c.brand_id=?');
$st->execute([$id, current_brand_id(), current_brand_id(), current_brand_id()]);
$a = $st->fetch();
if (!$a) fail('Attachment not found', 404);
assert_visible_message((int)$a['message_id'], (int)$user['id']);

$member = db()->prepare('SELECT 1 FROM chat_members WHERE chat_id=? AND brand_id=? AND user_id=? AND status="active"');
$member->execute([(int)$a['chat_id'], current_brand_id(), $user['id']]);
if (!$member->fetch()) fail('Not a member', 403);

$cleared = db()->prepare('SELECT cleared_through_message_id FROM chat_user_states WHERE chat_id=? AND brand_id=? AND user_id=? LIMIT 1');
$cleared->execute([(int)$a['chat_id'], current_brand_id(), $user['id']]);
$clearedThrough = (int)($cleared->fetchColumn() ?: 0);
if ((int)$a['message_id'] <= $clearedThrough) fail('Attachment not found', 404);

$root = dirname(__DIR__);
if ($thumbnail) {
    $thumbnailPath = trim((string)($a['thumbnail_path'] ?? ''));
    if ($thumbnailPath === '') fail('Video thumbnail is not available', 404);
    $path = brand_attachment_absolute_path($thumbnailPath, $root);
    if ($path === null) fail('Video thumbnail file not found', 404);
    $mime = 'image/jpeg';
    header('Content-Type: ' . $mime);
    header('Cache-Control: private, max-age=3600');
    header('Content-Disposition: inline; filename="video-thumbnail.jpg"');
    header('X-Content-Type-Options: nosniff');
    header('Content-Length: ' . filesize($path));
    readfile($path);
    exit;
}

$path = brand_attachment_absolute_path((string)$a['storage_path'], $root);
if ($path === null) fail('Attachment file not found', 404);

$storedMime = strtolower(trim((string)$a['mime_type']));
$detectedMime = strtolower((string)((new finfo(FILEINFO_MIME_TYPE))->file($path) ?: ''));
$extension = strtolower((string)pathinfo((string)$a['original_filename'], PATHINFO_EXTENSION));
$mimeByExtension = [
    'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png',
    'webp' => 'image/webp', 'gif' => 'image/gif',
    'mp3' => 'audio/mpeg', 'm4a' => 'audio/mp4', 'aac' => 'audio/aac',
    'wav' => 'audio/wav', 'ogg' => 'audio/ogg',
    'mp4' => 'video/mp4', 'mov' => 'video/quicktime', 'webm' => 'video/webm', '3gp' => 'video/3gpp',
];
$mime = $detectedMime !== '' && $detectedMime !== 'application/octet-stream'
    ? $detectedMime
    : ($storedMime !== '' && $storedMime !== 'application/octet-stream'
        ? $storedMime
        : ($mimeByExtension[$extension] ?? 'application/octet-stream'));
$isImage = str_starts_with($mime, 'image/');
$isAudio = str_starts_with($mime, 'audio/');
$isVideo = str_starts_with($mime, 'video/');
if ($preview) {
    if (!$isImage && !$isAudio && !$isVideo) fail('Preview is not available for this file type', 400);
    $authorizedPreview = true;
} else {
    // Trusted User is directional: the sender explicitly trusts this recipient.
    // Therefore the receiver is authorized when sender -> receiver is trusted.
    $trustedSender = is_trusted_user((int)$a['sender_id'], (int)$user['id']);
    $authorizedPreview = (int)$a['sender_id'] === (int)$user['id'] || $a['download_policy'] === 'ALLOW' || $trustedSender;
    if (!$authorizedPreview && $a['download_policy'] === 'APPROVAL_REQUIRED') {
        $q = db()->prepare('SELECT 1 FROM attachment_download_requests WHERE attachment_id=? AND brand_id=? AND requester_id=? AND status="APPROVED"');
        $q->execute([$id, current_brand_id(), $user['id']]);
        $authorizedPreview = (bool)$q->fetch();
    }
}
if (!$preview && $a['chat_type'] === 'group') {
    // Active group owners and admins can download without sender approval or a
    // per-member/group grant. Regular members continue to follow group grants and
    // the attachment's download policy.
    if (group_attachment_is_admin_or_owner((int)$a['chat_id'], (int)$user['id'])) {
        $authorizedPreview = true;
    } else {
        $groupPermission = group_attachment_permission((int)$a['chat_id'], (int)$user['id'], 'download');
        if ($groupPermission !== null) $authorizedPreview = $groupPermission;
    }
}
if (!$authorizedPreview) fail($a['download_policy'] === 'VIEW_ONLY' ? 'Download is disabled for this attachment' : 'Download requires sender approval', 403);

header('Content-Type: ' . $mime);
header('Cache-Control: private, no-store');
header('Content-Disposition: ' . ($preview ? 'inline' : 'attachment') . '; filename="' . addcslashes(basename($a['original_filename']), '"\\') . '"');
header('X-Content-Type-Options: nosniff');
$size = filesize($path);
$start = 0;
$end = $size - 1;
header('Accept-Ranges: bytes');
if (isset($_SERVER['HTTP_RANGE'])) {
    if (!preg_match('/^bytes=(\d*)-(\d*)$/', trim($_SERVER['HTTP_RANGE']), $range) || ($range[1] === '' && $range[2] === '')) {
        header('Content-Range: bytes */' . $size);
        http_response_code(416);
        exit;
    }
    if ($range[1] === '') $start = max(0, $size - (int)$range[2]);
    else {
        $start = (int)$range[1];
        if ($range[2] !== '') $end = min($end, (int)$range[2]);
    }
    if ($start > $end || $start >= $size) {
        header('Content-Range: bytes */' . $size);
        http_response_code(416);
        exit;
    }
    http_response_code(206);
    header("Content-Range: bytes $start-$end/$size");
}
$remaining = $end - $start + 1;
header('Content-Length: ' . $remaining);
$handle = fopen($path, 'rb');
fseek($handle, $start);
while ($remaining > 0 && !feof($handle) && !connection_aborted()) {
    $chunk = fread($handle, min(65536, $remaining));
    if ($chunk === false || $chunk === '') break;
    echo $chunk;
    $remaining -= strlen($chunk);
}
fclose($handle);
exit;
