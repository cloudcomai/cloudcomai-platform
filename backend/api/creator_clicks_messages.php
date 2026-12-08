<?php
declare(strict_types=1);

require __DIR__ . '/../lib/bootstrap.php';

$user = auth_user();
$userId = (int)$user['id'];
$pdo = db();
$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));

function cc_messages_blocked(PDO $pdo, int $a, int $b): bool {
    $st = $pdo->prepare('SELECT 1 FROM creator_clicks_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1');
    $st->execute([$a, $b, $b, $a]);
    if ($st->fetchColumn()) return true;
    $st = $pdo->prepare('SELECT 1 FROM user_blocks WHERE (user_id=? AND blocked_user_id=?) OR (user_id=? AND blocked_user_id=?) LIMIT 1');
    $st->execute([$a, $b, $b, $a]);
    return (bool)$st->fetchColumn();
}

function cc_messages_relationship(PDO $pdo, int $a, int $b): bool {
    $st = $pdo->prepare('SELECT 1
        FROM creator_clicks_follows f
        INNER JOIN creator_clicks_profiles p ON p.user_id=f.creator_id AND p.channel_deleted_at IS NULL
        INNER JOIN users ua ON ua.id=f.follower_id AND ua.account_status="active"
        WHERE (f.creator_id=? AND f.follower_id=?) OR (f.creator_id=? AND f.follower_id=?)
        LIMIT 1');
    $st->execute([$a, $b, $b, $a]);
    return (bool)$st->fetchColumn();
}

function cc_messages_thread(PDO $pdo, int $threadId, int $userId): array {
    $st = $pdo->prepare('SELECT t.*, CASE WHEN t.user_one_id=? THEN t.user_two_id ELSE t.user_one_id END AS peer_id
        FROM creator_clicks_message_threads t
        WHERE t.id=? AND (t.user_one_id=? OR t.user_two_id=?) LIMIT 1');
    $st->execute([$userId, $threadId, $userId, $userId]);
    $thread = $st->fetch();
    if (!$thread) fail('Creator Clicks conversation not found', 404);
    $peerId = (int)$thread['peer_id'];
    if (cc_messages_blocked($pdo, $userId, $peerId)) fail('This Creator Clicks conversation is unavailable', 403);
    return $thread;
}

function cc_messages_peer(PDO $pdo, int $peerId): array {
    $st = $pdo->prepare('SELECT u.id AS peer_id, u.name,
        p.display_name, p.channel_name, p.channel_avatar_path, p.avatar_path,
        p.user_id AS creator_profile_id
        FROM users u LEFT JOIN creator_clicks_profiles p
          ON p.user_id=u.id AND p.channel_deleted_at IS NULL
        WHERE u.id=? AND u.account_status="active" LIMIT 1');
    $st->execute([$peerId]);
    $peer = $st->fetch();
    if (!$peer) fail('Creator Clicks user is unavailable', 404);
    $peer['display_name'] = (string)($peer['channel_name'] ?: $peer['display_name'] ?: $peer['name']);
    $peer['avatar_kind'] = !empty($peer['channel_avatar_path']) ? 'channel' : 'creator';
    unset($peer['avatar_path'], $peer['channel_avatar_path'], $peer['creator_profile_id']);
    return $peer;
}

if ($method === 'GET') {
    $action = strtolower(trim((string)($_GET['action'] ?? 'inbox')));
    if ($action === 'inbox') {
        $st = $pdo->prepare('SELECT t.id AS thread_id,
            CASE WHEN t.user_one_id=? THEN t.user_two_id ELSE t.user_one_id END AS peer_id,
            m.id AS last_message_id, m.body AS last_message, m.sender_id AS last_sender_id,
            m.created_at AS last_message_at,
            (SELECT COUNT(*) FROM creator_clicks_messages unread
              WHERE unread.thread_id=t.id AND unread.sender_id<>? AND unread.read_at IS NULL) AS unread_count
          FROM creator_clicks_message_threads t
          LEFT JOIN creator_clicks_messages m ON m.id=t.last_message_id
          WHERE t.user_one_id=? OR t.user_two_id=?
          ORDER BY COALESCE(m.created_at,t.updated_at) DESC, t.id DESC LIMIT 100');
        $st->execute([$userId, $userId, $userId, $userId]);
        $threads = [];
        foreach ($st->fetchAll() as $row) {
            $peer = cc_messages_peer($pdo, (int)$row['peer_id']);
            $threads[] = array_merge($row, $peer, [
                'thread_id' => (int)$row['thread_id'],
                'unread_count' => (int)$row['unread_count'],
                'is_last_message_mine' => (int)($row['last_sender_id'] ?? 0) === $userId,
            ]);
        }
        out(['threads' => $threads]);
    }
    if ($action === 'messages') {
        $threadId = (int)($_GET['thread_id'] ?? 0);
        if ($threadId <= 0) fail('Conversation is required', 422);
        cc_messages_thread($pdo, $threadId, $userId);
        $beforeId = max(0, (int)($_GET['before_id'] ?? 0));
        $limit = max(1, min(100, (int)($_GET['limit'] ?? 50)));
        $sql = 'SELECT id, thread_id, sender_id, body, created_at, read_at FROM creator_clicks_messages WHERE thread_id=?';
        $params = [$threadId];
        if ($beforeId > 0) { $sql .= ' AND id < ?'; $params[] = $beforeId; }
        $sql .= ' ORDER BY id DESC LIMIT ' . $limit;
        $st = $pdo->prepare($sql);
        $st->execute($params);
        $messages = array_reverse($st->fetchAll());
        foreach ($messages as &$message) {
            $message['id'] = (int)$message['id'];
            $message['thread_id'] = (int)$message['thread_id'];
            $message['sender_id'] = (int)$message['sender_id'];
            $message['is_mine'] = $message['sender_id'] === $userId;
        }
        unset($message);
        out(['messages' => $messages]);
    }
    fail('Unsupported Creator Clicks Messages action', 422);
}

if ($method === 'POST') {
    $data = input();
    $action = strtolower(trim((string)($data['action'] ?? '')));
    if ($action === 'start') {
        $peerId = (int)($data['user_id'] ?? 0);
        if ($peerId <= 0 || $peerId === $userId) fail('Select another Creator Clicks user', 422);
        if (cc_messages_blocked($pdo, $userId, $peerId)) fail('Messaging is unavailable because one account has blocked the other', 403);
        if (!cc_messages_relationship($pdo, $userId, $peerId)) fail('Creator Clicks messages are available only between creators and their approved followers', 403);
        $one = min($userId, $peerId);
        $two = max($userId, $peerId);
        $st = $pdo->prepare('INSERT INTO creator_clicks_message_threads(user_one_id,user_two_id,created_at,updated_at) VALUES(?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)');
        $st->execute([$one, $two]);
        $threadId = (int)$pdo->lastInsertId();
        if ($threadId <= 0) {
            $lookup = $pdo->prepare('SELECT id FROM creator_clicks_message_threads WHERE user_one_id=? AND user_two_id=? LIMIT 1');
            $lookup->execute([$one, $two]);
            $threadId = (int)$lookup->fetchColumn();
        }
        out(['thread_id' => $threadId, 'peer' => cc_messages_peer($pdo, $peerId)], 201);
    }
    if ($action === 'send') {
        $threadId = (int)($data['thread_id'] ?? 0);
        $body = trim((string)($data['body'] ?? ''));
        if ($threadId <= 0) fail('Conversation is required', 422);
        if ($body === '' || (function_exists('mb_strlen') ? mb_strlen($body, 'UTF-8') : strlen($body)) > 2000) fail('Messages must contain 1–2000 characters', 422);
        $thread = cc_messages_thread($pdo, $threadId, $userId);
        $peerId = (int)$thread['peer_id'];
        if (!cc_messages_relationship($pdo, $userId, $peerId)) fail('You can no longer message this user because the Creator Clicks follow relationship has ended', 403);
        $pdo->beginTransaction();
        try {
            $st = $pdo->prepare('INSERT INTO creator_clicks_messages(thread_id,sender_id,body,created_at) VALUES(?,?,?,UTC_TIMESTAMP())');
            $st->execute([$threadId, $userId, $body]);
            $messageId = (int)$pdo->lastInsertId();
            $pdo->prepare('UPDATE creator_clicks_message_threads SET last_message_id=?,updated_at=UTC_TIMESTAMP() WHERE id=?')->execute([$messageId, $threadId]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
        out(['message' => ['id' => $messageId, 'thread_id' => $threadId, 'sender_id' => $userId, 'body' => $body, 'created_at' => gmdate('Y-m-d H:i:s'), 'is_mine' => true]], 201);
    }
    if ($action === 'read') {
        $threadId = (int)($data['thread_id'] ?? 0);
        if ($threadId <= 0) fail('Conversation is required', 422);
        cc_messages_thread($pdo, $threadId, $userId);
        $st = $pdo->prepare('UPDATE creator_clicks_messages SET read_at=UTC_TIMESTAMP() WHERE thread_id=? AND sender_id<>? AND read_at IS NULL');
        $st->execute([$threadId, $userId]);
        out(['updated' => $st->rowCount()]);
    }
    fail('Unsupported Creator Clicks Messages action', 422);
}

fail('Method not allowed', 405);
