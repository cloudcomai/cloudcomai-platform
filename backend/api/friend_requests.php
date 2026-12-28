<?php
declare(strict_types=1);

require __DIR__ . '/../lib/bootstrap.php';

$viewer = auth_user();
$viewerId = (int)$viewer['id'];
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $targetId = (int)($_GET['user_id'] ?? $_GET['id'] ?? 0);
    if ($targetId > 0) {
        if ($targetId === $viewerId) out(['relationship' => ['status' => 'self']]);
        if (users_block_state($viewerId, $targetId)['blocked']) fail('This profile is unavailable', 403);
        out(['relationship' => relationship_for_users($viewerId, $targetId)]);
    }

    $incoming = db()->prepare('
        SELECT fr.id,fr.requester_id AS user_id,fr.created_at,u.name,u.user_id AS username
        FROM friend_requests fr
        INNER JOIN users u ON u.id=fr.requester_id AND u.brand_id=fr.brand_id AND u.account_status="active"
        WHERE fr.brand_id=? AND fr.recipient_id=? AND fr.status="pending"
          AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.brand_id=fr.brand_id AND b.user_id=? AND b.blocked_user_id=fr.requester_id)
        ORDER BY fr.id DESC
    ');
    $incoming->execute([current_brand_id(),$viewerId,$viewerId]);
    $outgoing = db()->prepare('
        SELECT fr.id,fr.recipient_id AS user_id,fr.created_at,u.name,u.user_id AS username
        FROM friend_requests fr
        INNER JOIN users u ON u.id=fr.recipient_id AND u.brand_id=fr.brand_id AND u.account_status="active"
        WHERE fr.brand_id=? AND fr.requester_id=? AND fr.status="pending"
        ORDER BY fr.id DESC
    ');
    $outgoing->execute([current_brand_id(),$viewerId]);
    out(['incoming' => $incoming->fetchAll(), 'outgoing' => $outgoing->fetchAll()]);
}

if ($method !== 'POST') fail('Method not allowed', 405);

$input = input();
$action = strtolower(trim((string)($input['action'] ?? '')));
if (!in_array($action, ['send','accept','decline','block','cancel'], true)) fail('Unsupported friend request action', 400);

if ($action === 'send') {
    $targetId = (int)($input['user_id'] ?? $input['target_user_id'] ?? 0);
    if ($targetId <= 0) fail('User id is required');
    if ($targetId === $viewerId) fail('You cannot send a friend request to yourself', 400);

    $userStmt = db()->prepare('SELECT id,name FROM users WHERE id=? AND brand_id=? AND account_status="active" LIMIT 1');
    $userStmt->execute([$targetId,current_brand_id()]);
    $targetUser = $userStmt->fetch();
    if (!$targetUser) fail('User not found', 404);

    if (users_block_state($viewerId, $targetId)['blocked']) fail('This user is blocked', 403);

    $state = relationship_for_users($viewerId, $targetId);
    if ($state['status'] === 'accepted') fail('You are already friends', 409);
    if ($state['status'] === 'pending') fail($state['direction'] === 'incoming' ? 'This user has already sent you a friend request' : 'Friend request already sent', 409);

    $pdo = db();
    try {
        $pdo->beginTransaction();
        $insert = $pdo->prepare('INSERT INTO friend_requests (brand_id,requester_id,recipient_id,status) VALUES (?,?,?,"pending")');
        $insert->execute([current_brand_id(),$viewerId, $targetId]);
        $requestId = (int)$pdo->lastInsertId();
        queue_user_notification(
            $targetId,
            'system',
            'New friend request',
            ($viewer['name'] ?: 'A ' . current_brand_name() . ' user') . ' wants to add you as a friend/contact.',
            [
                'event' => 'friend_request',
                'request_id' => $requestId,
                'user_id' => $viewerId,
            ]
        );
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }

    out(['request' => [
        'id' => $requestId,
        'status' => 'pending',
        'direction' => 'outgoing',
        'user_id' => $targetId,
    ]], 201);
}

$requestId = (int)($input['request_id'] ?? 0);
if ($requestId <= 0) fail('Request id is required');

$requestStmt = db()->prepare('SELECT id,requester_id,recipient_id,status FROM friend_requests WHERE id=? AND brand_id=? LIMIT 1');
$requestStmt->execute([$requestId,current_brand_id()]);
$request = $requestStmt->fetch();
if (!$request) fail('Friend request not found', 404);

if ($action === 'accept' || $action === 'decline' || $action === 'block') {
    if ((int)$request['recipient_id'] !== $viewerId) fail('Only the recipient can respond to this friend request', 403);
    if ($request['status'] !== 'pending') fail('This friend request is no longer pending', 409);
    if (users_block_state($viewerId, (int)$request['requester_id'])['blocked']) fail('This user is blocked', 403);

    if ($action === 'accept') {
        $update = db()->prepare('UPDATE friend_requests SET status="accepted",responded_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=? AND recipient_id=? AND status="pending"');
        $update->execute([$requestId,current_brand_id(), $viewerId]);
        out(['relationship' => ['status' => 'accepted', 'direction' => 'incoming', 'request_id' => $requestId]]);
    }

    if ($action === 'decline') {
        $update = db()->prepare('UPDATE friend_requests SET status="declined",responded_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=? AND recipient_id=? AND status="pending"');
        $update->execute([$requestId,current_brand_id(), $viewerId]);
        out(['relationship' => ['status' => 'declined', 'direction' => 'incoming', 'request_id' => $requestId]]);
    }

    db()->beginTransaction();
    try {
        $block = db()->prepare('INSERT IGNORE INTO user_blocks (brand_id,user_id,blocked_user_id) VALUES (?,?,?)');
        $block->execute([current_brand_id(),$viewerId,(int)$request['requester_id']]);
        $update = db()->prepare('UPDATE friend_requests SET status="blocked",responded_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=? AND recipient_id=? AND status="pending"');
        $update->execute([$requestId,current_brand_id(), $viewerId]);
        db()->commit();
    } catch (Throwable $error) {
        if (db()->inTransaction()) db()->rollBack();
        throw $error;
    }
    out(['relationship' => ['status' => 'blocked', 'direction' => 'incoming', 'request_id' => $requestId]]);
}

if ($action === 'cancel') {
    if ((int)$request['requester_id'] !== $viewerId) fail('Only the requester can cancel this friend request', 403);
    if ($request['status'] !== 'pending') fail('This friend request is no longer pending', 409);
    db()->prepare('UPDATE friend_requests SET status="cancelled",responded_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=? AND requester_id=? AND status="pending"')->execute([$requestId,current_brand_id(), $viewerId]);
    out(['relationship' => ['status' => 'cancelled', 'direction' => 'outgoing', 'request_id' => $requestId]]);
}

fail('Unsupported friend request action', 400);

function relationship_for_users(int $viewerId, int $targetId): array {
    $stmt = db()->prepare('
        SELECT id,status,requester_id,recipient_id
        FROM friend_requests
        WHERE brand_id=? AND ((requester_id=? AND recipient_id=?) OR (requester_id=? AND recipient_id=?))
        ORDER BY id DESC
        LIMIT 1
    ');
    $stmt->execute([current_brand_id(),$viewerId,$targetId,$targetId,$viewerId]);
    $row = $stmt->fetch();
    if (!$row) return ['status' => 'none'];
    if ((string)$row['status'] === 'blocked' && !users_block_state($viewerId, $targetId)['blocked']) return ['status' => 'none'];
    return [
        'status' => (string)$row['status'],
        'direction' => (int)$row['requester_id'] === $viewerId ? 'outgoing' : 'incoming',
        'request_id' => (int)$row['id'],
    ];
}
