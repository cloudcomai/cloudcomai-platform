<?php
require __DIR__ . '/../lib/bootstrap.php';
require_enabled_brand();

$map = [
    'user' => 'users',
    'group' => 'groups'
];
$type = trim((string)($_GET['type'] ?? ''));
$id = (int)($_GET['id'] ?? 0);
if (!isset($map[$type]) || $id <= 0) { http_response_code(404); exit; }

$exists = db()->prepare($type === 'user'
    ? 'SELECT 1 FROM users WHERE id=? AND brand_id=? AND account_status="active" LIMIT 1'
    : 'SELECT 1 FROM chats WHERE id=? AND brand_id=? AND type="group" LIMIT 1');
$exists->execute([$id,current_brand_id()]);
if (!$exists->fetchColumn()) { http_response_code(404); exit; }
$folder = brand_upload_directory($map[$type]);
$files = glob($folder . '/' . $id . '.*') ?: [];
$path = null;
foreach ($files as $candidate) {
    if (is_file($candidate)) { $path = $candidate; break; }
}
if (!$path) { http_response_code(404); exit; }

$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = $finfo->file($path) ?: 'application/octet-stream';
header('Content-Type: ' . $mime);
header('Content-Length: ' . filesize($path));
header('Cache-Control: private, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');
readfile($path);
exit;
