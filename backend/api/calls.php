<?php
require __DIR__ . '/../lib/bootstrap.php';
$user = auth_user();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);
$d = input();
$pdo = db();
$brandId = current_brand_id();
$action = (string)($d['action'] ?? 'start');
if ($action === 'start') {
    $recipient = (int)($d['recipient_id'] ?? 0);
    $type = (string)($d['type'] ?? 'audio');
    if (!in_array($type, ['audio', 'video'], true) || $recipient < 1) fail('Invalid call');
    $recipientCheck = $pdo->prepare('SELECT id FROM users WHERE id=? AND brand_id=? AND account_status="active" LIMIT 1');
    $recipientCheck->execute([$recipient, $brandId]);
    if (!$recipientCheck->fetchColumn()) fail('Recipient not found', 404);
    $session = random_token(24);
    $st = $pdo->prepare('INSERT INTO calls(brand_id,caller_id,recipient_id,type,status,session_token_hash,created_at,expires_at) VALUES(?,?,?,?, "ringing",SHA2(?,256),UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 2 MINUTE)');
    $st->execute([$brandId, $user['id'], $recipient, $type, $session]);
    out(['call_id'=>(int)$pdo->lastInsertId(),'signaling_token'=>$session,'status'=>'ringing'], 201);
}
if (in_array($action, ['accept','decline','end'], true)) {
    $id = (int)($d['call_id'] ?? 0);
    $status = $action === 'accept' ? 'accepted' : ($action === 'decline' ? 'declined' : 'ended');
    $st = $pdo->prepare('UPDATE calls SET status=?,updated_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=? AND (caller_id=? OR recipient_id=?)');
    $st->execute([$status, $id, $brandId, $user['id'], $user['id']]);
    if ($st->rowCount() !== 1) fail('Call not found', 404);
    out(['status'=>$status]);
}
fail('Invalid action');
