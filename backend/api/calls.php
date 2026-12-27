<?php
declare(strict_types=1);

require __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/call_feature_flags.php';

$user = auth_user();
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') fail('Method not allowed', 405);

$data = input();
$action = (string)($data['action'] ?? 'start');
$pdo = db();

if ($action === 'start') {
    $recipientId = (int)($data['recipient_id'] ?? 0);
    $type = (string)($data['type'] ?? 'audio');

    // No call session, signaling token, notification or media resource may be
    // created until the secure private-chat calling stack is explicitly ready.
    if (!call_feature_enabled($type)) fail('Calling is coming soon.', 403);
    if ($recipientId < 1 || $recipientId === (int)$user['id']) fail('A valid receiver is required.');

    // This legacy endpoint is intentionally not enabled by the current release.
    // A future activation must first bind calls to a verified one-to-one chat.
    fail('Calling backend is not available in this release.', 503);
}

$callId = (int)($data['call_id'] ?? 0);
if ($callId < 1) fail('A valid call id is required.');

if ($action === 'accept') {
    $lookup = $pdo->prepare('SELECT type FROM calls WHERE id=? AND recipient_id=? AND status="ringing" AND expires_at>UTC_TIMESTAMP() LIMIT 1');
    $lookup->execute([$callId, (int)$user['id']]);
    $call = $lookup->fetch();
    if (!$call) fail('Incoming call not found or expired.', 404);
    if (!call_feature_enabled((string)$call['type'])) fail('Calling is coming soon.', 403);

    $update = $pdo->prepare('UPDATE calls SET status="accepted",updated_at=UTC_TIMESTAMP() WHERE id=? AND recipient_id=? AND status="ringing" AND expires_at>UTC_TIMESTAMP()');
    $update->execute([$callId, (int)$user['id']]);
    if ($update->rowCount() !== 1) fail('Call is no longer available.', 409);
    out(['status' => 'accepted']);
}

if ($action === 'decline') {
    $update = $pdo->prepare('UPDATE calls SET status="declined",updated_at=UTC_TIMESTAMP() WHERE id=? AND recipient_id=? AND status="ringing"');
    $update->execute([$callId, (int)$user['id']]);
    if ($update->rowCount() !== 1) fail('Incoming call not found.', 404);
    out(['status' => 'declined']);
}

if ($action === 'end') {
    // Termination remains available while calling is disabled so stale sessions
    // can be cleaned up safely after an emergency feature shutdown.
    $update = $pdo->prepare('UPDATE calls SET status="ended",updated_at=UTC_TIMESTAMP() WHERE id=? AND (caller_id=? OR recipient_id=?) AND status IN ("ringing","accepted")');
    $update->execute([$callId, (int)$user['id'], (int)$user['id']]);
    if ($update->rowCount() !== 1) fail('Call not found or already ended.', 404);
    out(['status' => 'ended']);
}

fail('Invalid call action.');
