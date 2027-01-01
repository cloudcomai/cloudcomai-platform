<?php
declare(strict_types=1);

/**
 * Isolated Phase 5 calling control/signaling endpoint.
 *
 * This endpoint is not used by existing web/mobile clients. It shares the
 * fail-closed calling configuration used by the disabled UI foundation.
 * Keep CALLING_ENABLED and CALLING_BACKEND_READY false until full end-to-end
 * media, notification, TURN, and security validation has been approved.
 */
require __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/call_feature_flags.php';

$user = auth_user();
$pdo = db();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    fail('Method not allowed', 405);
}

$data = input();
$action = strtolower(trim((string)($data['action'] ?? '')));
$callingFlags = call_feature_flags();
if (!$callingFlags['CALLING_ENABLED'] || !$callingFlags['CALLING_BACKEND_READY']) {
    fail('Calling backend is disabled', 503);
}
$userId = (int)$user['id'];
$brandId = current_brand_id();

function call_require_id(int $id, string $label): int {
    if ($id <= 0) fail($label . ' is required', 400);
    return $id;
}

function call_load_session(PDO $pdo, int $callId): array {
    $st = $pdo->prepare('SELECT * FROM private_call_sessions WHERE id=? AND brand_id=? LIMIT 1 FOR UPDATE');
    $st->execute([$callId, current_brand_id()]);
    $call = $st->fetch();
    if (!$call) fail('Call not found', 404);
    return $call;
}

function call_assert_participant(array $call, int $userId): void {
    if ((int)$call['caller_id'] !== $userId && (int)$call['recipient_id'] !== $userId) {
        fail('You are not a participant in this call', 403);
    }
}

function call_assert_private_chat(PDO $pdo, int $chatId, int $callerId, int $recipientId): void {
    $st = $pdo->prepare(
        'SELECT c.id
           FROM chats c
           INNER JOIN chat_members caller_member
             ON caller_member.chat_id=c.id AND caller_member.brand_id=c.brand_id AND caller_member.user_id=? AND caller_member.status="active"
           INNER JOIN chat_members recipient_member
             ON recipient_member.chat_id=c.id AND recipient_member.brand_id=c.brand_id AND recipient_member.user_id=? AND recipient_member.status="active"
          WHERE c.id=? AND c.brand_id=? AND c.type="private"
          LIMIT 1'
    );
    $st->execute([$callerId, $recipientId, $chatId, current_brand_id()]);
    if (!$st->fetchColumn()) fail('An active private chat between these users is required', 403);
    if (users_block_state($callerId, $recipientId)['blocked']) {
        fail('Calling is unavailable because one participant has blocked the other', 403);
    }
}

function call_mark_missed_if_expired(PDO $pdo, array &$call): void {
    if ($call['status'] === 'ringing' && strtotime((string)$call['expires_at'] . ' UTC') <= time()) {
        $pdo->prepare(
            'UPDATE private_call_sessions
                SET status="missed",ended_at=UTC_TIMESTAMP(),end_reason="timeout"
              WHERE id=? AND brand_id=? AND status="ringing" AND expires_at<=UTC_TIMESTAMP()'
        )->execute([(int)$call['id'], current_brand_id()]);
        $call['status'] = 'missed';
    }
}

function call_public_state(array $call): array {
    return [
        'call_id' => (int)$call['id'],
        'chat_id' => (int)$call['chat_id'],
        'caller_id' => (int)$call['caller_id'],
        'recipient_id' => (int)$call['recipient_id'],
        'type' => (string)$call['call_type'],
        'status' => (string)$call['status'],
        'created_at' => (string)$call['created_at'],
        'accepted_at' => $call['accepted_at'],
        'ended_at' => $call['ended_at'],
        'expires_at' => (string)$call['expires_at'],
        'duration_seconds' => $call['duration_seconds'] === null ? null : (int)$call['duration_seconds'],
        'end_reason' => $call['end_reason'],
        'event_seq' => (int)$call['event_seq'],
    ];
}

if ($action === 'start') {
    $chatId = call_require_id((int)($data['chat_id'] ?? 0), 'chat_id');
    $recipientId = call_require_id((int)($data['recipient_id'] ?? 0), 'recipient_id');
    $type = (string)($data['type'] ?? 'audio');
    if ($recipientId === $userId) fail('You cannot call yourself', 400);
    if (!in_array($type, ['audio','video'], true)) fail('Call type must be audio or video', 400);
    if (!call_feature_enabled($type)) fail('This call type is disabled', 503);

    $rawKey = trim((string)($_SERVER['HTTP_X_IDEMPOTENCY_KEY'] ?? ''));
    if (!preg_match('/^[A-Za-z0-9._:-]{16,128}$/', $rawKey)) {
        fail('A valid X-Idempotency-Key header is required', 400);
    }
    $keyHash = hash('sha256', $rawKey);
    $requestHash = hash('sha256', json_encode([$chatId,$recipientId,$type], JSON_UNESCAPED_SLASHES));

    call_assert_private_chat($pdo, $chatId, $userId, $recipientId);
    $target = $pdo->prepare('SELECT id FROM users WHERE id=? AND brand_id=? AND account_status="active" LIMIT 1');
    $target->execute([$recipientId, $brandId]);
    if (!$target->fetchColumn()) fail('Recipient is unavailable', 404);

    try {
        $pdo->beginTransaction();

        $rate = $pdo->prepare('SELECT COUNT(*) FROM private_call_sessions WHERE brand_id=? AND caller_id=? AND created_at>=UTC_TIMESTAMP()-INTERVAL 5 MINUTE');
        $rate->execute([$brandId, $userId]);
        if ((int)$rate->fetchColumn() >= 10) {
            $pdo->rollBack();
            fail('Too many call attempts. Please wait before trying again.', 429);
        }

        // Serialize starts for both participants, including the no-active-call case.
        $lockUsers = $pdo->prepare('SELECT id FROM users WHERE brand_id=? AND id IN (?,?) ORDER BY id FOR UPDATE');
        $lockUsers->execute([$brandId, min($userId,$recipientId), max($userId,$recipientId)]);
        $lockUsers->fetchAll();

        $existing = $pdo->prepare('SELECT * FROM private_call_sessions WHERE brand_id=? AND caller_id=? AND idempotency_key_hash=? LIMIT 1 FOR UPDATE');
        $existing->execute([$brandId, $userId, $keyHash]);
        $prior = $existing->fetch();
        if ($prior) {
            if (!hash_equals((string)$prior['request_hash'], $requestHash)) {
                $pdo->rollBack();
                fail('Idempotency key was already used for a different request', 409);
            }
            $pdo->commit();
            out(['call' => call_public_state($prior), 'replayed' => true]);
        }

        $active = $pdo->prepare(
            'SELECT id FROM private_call_sessions
              WHERE brand_id=? AND (caller_id IN (?,?) OR recipient_id IN (?,?))
                AND (status="accepted" OR (status="ringing" AND expires_at>UTC_TIMESTAMP()))
              LIMIT 1 FOR UPDATE'
        );
        $active->execute([$brandId, $userId,$userId]);
        if ($active->fetchColumn()) {
            $pdo->rollBack();
            fail('A participant already has an active call', 409);
        }

        $insert = $pdo->prepare(
            'INSERT INTO private_call_sessions
                (brand_id,chat_id,caller_id,recipient_id,call_type,status,idempotency_key_hash,request_hash,created_at,expires_at)
             VALUES (?,?,?,?,?,"ringing",?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 45 SECOND)'
        );
        $insert->execute([$brandId,$chatId,$userId,$recipientId,$type,$keyHash,$requestHash]);
        $callId = (int)$pdo->lastInsertId();
        $call = call_load_session($pdo, $callId);
        $pdo->commit();
        out(['call' => call_public_state($call), 'replayed' => false], 201);
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($error instanceof RuntimeException) throw $error;
        error_log('secure_calls start failed: ' . $error->getMessage());
        fail('Unable to start call', 500);
    }
}

if ($action === 'incoming') {
    $pdo->prepare(
        'UPDATE private_call_sessions
            SET status="missed",ended_at=UTC_TIMESTAMP(),end_reason="timeout"
          WHERE brand_id=? AND recipient_id=? AND status="ringing" AND expires_at<=UTC_TIMESTAMP()'
     )->execute([$brandId, $userId]);
    $st = $pdo->prepare(
        'SELECT p.* FROM private_call_sessions p
          INNER JOIN chat_members caller_member ON caller_member.chat_id=p.chat_id AND caller_member.brand_id=p.brand_id AND caller_member.user_id=p.caller_id AND caller_member.status="active"
          INNER JOIN chat_members recipient_member ON recipient_member.chat_id=p.chat_id AND recipient_member.brand_id=p.brand_id AND recipient_member.user_id=p.recipient_id AND recipient_member.status="active"
          INNER JOIN users caller_user ON caller_user.id=p.caller_id AND caller_user.brand_id=p.brand_id AND caller_user.account_status="active"
          INNER JOIN users recipient_user ON recipient_user.id=p.recipient_id AND recipient_user.brand_id=p.brand_id AND recipient_user.account_status="active"
          WHERE p.brand_id=? AND p.recipient_id=? AND p.status="ringing" AND p.expires_at>UTC_TIMESTAMP()
            AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.brand_id=p.brand_id AND ((b.user_id=p.caller_id AND b.blocked_user_id=p.recipient_id) OR (b.user_id=p.recipient_id AND b.blocked_user_id=p.caller_id)))
          ORDER BY p.id DESC LIMIT 20'
    );
    $st->execute([$brandId, $userId]);
    $calls = array_map('call_public_state', $st->fetchAll());
    out(['calls' => $calls]);
}

if ($action === 'status' || $action === 'accept' || $action === 'decline' || $action === 'end') {
    $callId = call_require_id((int)($data['call_id'] ?? 0), 'call_id');
    try {
        $pdo->beginTransaction();
        $call = call_load_session($pdo, $callId);
        call_assert_participant($call, $userId);
        call_assert_private_chat($pdo, (int)$call['chat_id'], (int)$call['caller_id'], (int)$call['recipient_id']);
        call_mark_missed_if_expired($pdo, $call);

        if ($action === 'status') {
            $pdo->commit();
            out(['call' => call_public_state($call)]);
        }

        if ($action === 'accept' || $action === 'decline') {
            if ((int)$call['recipient_id'] !== $userId) {
                $pdo->rollBack();
                fail('Only the recipient can respond to this call', 403);
            }
            if ($call['status'] === 'missed') {
                $pdo->commit();
                fail('This call has expired', 410);
            }
            if ($call['status'] !== 'ringing') {
                $pdo->rollBack();
                fail('This call is no longer ringing', 409);
            }
            if (strtotime((string)$call['expires_at'] . ' UTC') <= time()) {
                $pdo->commit();
                fail('This call has expired', 410);
            }
            if ($action === 'accept') {
                $update = $pdo->prepare('UPDATE private_call_sessions SET status="accepted",accepted_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=? AND status="ringing" AND expires_at>UTC_TIMESTAMP()');
                $update->execute([$callId, $brandId]);
                if ($update->rowCount() !== 1) {
                    $pdo->rollBack();
                    fail('Call state changed; refresh and try again', 409);
                }
                $call = call_load_session($pdo, $callId);
            } else {
                $update = $pdo->prepare('UPDATE private_call_sessions SET status="declined",ended_at=UTC_TIMESTAMP(),end_reason="declined" WHERE id=? AND brand_id=? AND status="ringing" AND expires_at>UTC_TIMESTAMP()');
                $update->execute([$callId, $brandId]);
                if ($update->rowCount() !== 1) {
                    $pdo->rollBack();
                    fail('Call state changed; refresh and try again', 409);
                }
                $call = call_load_session($pdo, $callId);
            }
            $pdo->commit();
            out(['call' => call_public_state($call)]);
        }

        if (!in_array($call['status'], ['ringing','accepted'], true)) {
            $pdo->commit();
            out(['call' => call_public_state($call), 'already_finished' => true]);
        }
        $reason = (string)($data['reason'] ?? 'normal');
        if (!in_array($reason, ['normal','cancelled','failed','timeout'], true)) $reason = 'normal';
        $update = $pdo->prepare(
            'UPDATE private_call_sessions
                SET status="ended",ended_at=UTC_TIMESTAMP(),end_reason=?,
                    duration_seconds=CASE WHEN accepted_at IS NULL THEN 0 ELSE TIMESTAMPDIFF(SECOND,accepted_at,UTC_TIMESTAMP()) END
              WHERE id=? AND brand_id=? AND status IN ("ringing","accepted")'
        );
        $update->execute([$reason,$callId,$brandId]);
        $call = call_load_session($pdo, $callId);
        $pdo->commit();
        out(['call' => call_public_state($call)]);
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($error instanceof RuntimeException) throw $error;
        error_log('secure_calls lifecycle failed: ' . $error->getMessage());
        fail('Unable to update call', 500);
    }
}

if ($action === 'signal') {
    $callId = call_require_id((int)($data['call_id'] ?? 0), 'call_id');
    $eventType = (string)($data['event_type'] ?? '');
    if (!in_array($eventType, ['offer','answer','ice_candidate'], true)) fail('Invalid signaling event type', 400);
    $payload = $data['payload'] ?? null;
    if (!is_array($payload)) fail('Signaling payload must be an object', 400);
    $encoded = json_encode($payload, JSON_UNESCAPED_SLASHES);
    if (!is_string($encoded) || strlen($encoded) > 16384) fail('Signaling payload is too large or invalid', 413);

    try {
        $pdo->beginTransaction();
        $call = call_load_session($pdo, $callId);
        call_assert_participant($call, $userId);
        call_assert_private_chat($pdo, (int)$call['chat_id'], (int)$call['caller_id'], (int)$call['recipient_id']);
        call_mark_missed_if_expired($pdo, $call);
        if ($call['status'] === 'missed') {
            $pdo->commit();
            fail('Call is no longer available for signaling', 410);
        }
        if (!in_array($call['status'], ['ringing','accepted'], true)) {
            $pdo->rollBack();
            fail('Call is not available for signaling', 409);
        }
        if ($eventType === 'offer' && ((int)$call['caller_id'] !== $userId || !in_array($call['status'], ['ringing','accepted'], true))) {
            $pdo->rollBack();
            fail('Only the caller may send the initial offer while the call is ringing or accepted', 403);
        }
        if ($eventType === 'answer' && ((int)$call['recipient_id'] !== $userId || $call['status'] !== 'accepted')) {
            $pdo->rollBack();
            fail('Only the recipient may send the answer after accepting', 403);
        }
        $rate = $pdo->prepare('SELECT COUNT(*) FROM private_call_events WHERE brand_id=? AND sender_id=? AND created_at>=UTC_TIMESTAMP()-INTERVAL 1 MINUTE');
        $rate->execute([$brandId, $userId]);
        if ((int)$rate->fetchColumn() >= 120) {
            $pdo->rollBack();
            fail('Signaling rate limit exceeded', 429);
        }

        $pdo->prepare('UPDATE private_call_sessions SET event_seq=event_seq+1 WHERE id=? AND brand_id=?')->execute([$callId, $brandId]);
        $seqStmt = $pdo->prepare('SELECT event_seq FROM private_call_sessions WHERE id=? AND brand_id=?');
        $seqStmt->execute([$callId, $brandId]);
        $sequence = (int)$seqStmt->fetchColumn();
        $insert = $pdo->prepare(
            'INSERT INTO private_call_events(brand_id,call_id,sender_id,sequence_no,event_type,payload_json,created_at)
             VALUES(?,?,?,?,?,?,UTC_TIMESTAMP())'
        );
        $insert->execute([$brandId,$callId,$userId,$sequence,$eventType,$encoded]);
        $pdo->commit();
        out(['accepted' => true, 'sequence' => $sequence], 201);
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($error instanceof RuntimeException) throw $error;
        error_log('secure_calls signaling failed: ' . $error->getMessage());
        fail('Unable to store signaling event', 500);
    }
}

if ($action === 'events') {
    $callId = call_require_id((int)($data['call_id'] ?? 0), 'call_id');
    $after = max(0, (int)($data['after_sequence'] ?? 0));
    $call = call_load_session($pdo, $callId);
    call_assert_participant($call, $userId);
    call_assert_private_chat($pdo, (int)$call['chat_id'], (int)$call['caller_id'], (int)$call['recipient_id']);
    $st = $pdo->prepare(
        'SELECT sequence_no,event_type,payload_json,created_at
           FROM private_call_events
          WHERE brand_id=? AND call_id=? AND sender_id<>? AND sequence_no>?
          ORDER BY sequence_no ASC LIMIT 100'
    );
    $st->execute([$brandId,$callId,$userId,$after]);
    $events = [];
    foreach ($st->fetchAll() as $row) {
        $events[] = [
            'sequence' => (int)$row['sequence_no'],
            'event_type' => (string)$row['event_type'],
            'payload' => json_decode((string)$row['payload_json'], true),
            'created_at' => (string)$row['created_at'],
        ];
    }
    out(['events' => $events]);
}

fail('Unsupported calling action', 400);
