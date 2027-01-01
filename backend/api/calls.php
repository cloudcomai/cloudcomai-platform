<?php
declare(strict_types=1);

require __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/call_feature_flags.php';

$user = auth_user();
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') fail('Method not allowed', 405);

$data = input();
$action = (string)($data['action'] ?? 'start');

if ($action === 'start') {
    $type = (string)($data['type'] ?? 'audio');
    if (!call_feature_enabled($type)) fail('Calling is coming soon.', 403);

    // Never issue legacy signaling tokens or create calls through this endpoint.
    // All new calling work must use the secure private-chat endpoint.
    fail('Legacy calling endpoint is disabled.', 503);
}

if ($action === 'accept') {
    // Legacy calls cannot be accepted. Secure private calling has its own
    // authenticated, private-chat-bound lifecycle endpoint.
    fail('Legacy calling endpoint is disabled.', 503);
}

if (in_array($action, ['decline', 'end'], true)) {
    $pdo = db();
    $brandId = current_brand_id();
    // Keep cleanup available for any stale legacy sessions. Scope by brand and
    // participant so cleanup cannot affect another brand's call records.
    $id = (int)($data['call_id'] ?? 0);
    $status = $action === 'decline' ? 'declined' : 'ended';
    $st = $pdo->prepare(
        'UPDATE calls SET status=?,updated_at=UTC_TIMESTAMP()
          WHERE id=? AND brand_id=? AND (caller_id=? OR recipient_id=?)'
    );
    $st->execute([$status, $id, $brandId, $user['id'], $user['id']]);
    if ($st->rowCount() !== 1) fail('Call not found', 404);
    out(['status' => $status]);
}

fail('Invalid action');
