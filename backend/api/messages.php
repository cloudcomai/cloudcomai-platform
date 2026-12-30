<?php

require __DIR__ . '/../lib/bootstrap.php';

$user = auth_user();
$method = $_SERVER['REQUEST_METHOD'];

require_once __DIR__ . '/../lib/message_payload.php';
require_once __DIR__ . '/../lib/public_chat_content.php';
require_once __DIR__ . '/../lib/mentions.php';

if ($method === 'GET') {
    $chatId = (int)($_GET['chat_id'] ?? 0);
    $after = (int)($_GET['after_id'] ?? 0);
    $requestedAfter = $after;
    $syncFrom = max(1, (int)($_GET['sync_from_id'] ?? 1));
    $since = (string)($_GET['updated_after'] ?? '');
    if (!preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $since)) $since = gmdate('Y-m-d H:i:s');
    $syncedAt = gmdate('Y-m-d H:i:s');
    $search = trim((string)($_GET['q'] ?? ''));
    if ($chatId <= 0) fail('Chat id is required');
    if (strlen($search) > 120) $search = substr($search, 0, 120);
    $aroundId = (int)($_GET['around_id'] ?? 0);
    $beforeId = (int)($_GET['before_id'] ?? 0);

    $membershipQuery = db()->prepare('SELECT COALESCE(cus.cleared_through_message_id,0) AS cleared_through_message_id FROM chat_members cm LEFT JOIN chat_user_states cus ON cus.chat_id=cm.chat_id AND cus.brand_id=cm.brand_id AND cus.user_id=cm.user_id WHERE cm.chat_id=? AND cm.brand_id=? AND cm.user_id=? AND cm.status="active"');
    $membershipQuery->execute([$chatId,current_brand_id(), $user['id']]);
    $membership = $membershipQuery->fetch();
    if (!$membership) fail('Not a member', 403);
    $clearedThrough = (int)$membership['cleared_through_message_id'];

    // Expire temporary group-wide attachment access on the first chat sync after
    // the deadline and publish one system message for all active group members.
    $pdo = db();
    $chatTypeQuery = $pdo->prepare('SELECT type,owner_id FROM chats WHERE id=? AND brand_id=? LIMIT 1');
    $chatTypeQuery->execute([$chatId,current_brand_id()]);
    $chatInfo = $chatTypeQuery->fetch();
    if ($chatInfo && $chatInfo['type'] === 'group') {
        $expire = $pdo->prepare('UPDATE group_attachment_access SET revoked_at=UTC_TIMESTAMP(),updated_at=UTC_TIMESTAMP() WHERE chat_id=? AND brand_id=? AND grant_scope="group" AND member_id=0 AND (download_enabled=1 OR forward_enabled=1) AND expires_at IS NOT NULL AND expires_at<=UTC_TIMESTAMP() AND revoked_at IS NULL');
        $expire->execute([$chatId,current_brand_id()]);
        if ($expire->rowCount() > 0) {
            $pdo->prepare('INSERT INTO messages(brand_id,chat_id,sender_id,type,body,created_at) VALUES(?,?, ?, "system", ?, UTC_TIMESTAMP())')
                ->execute([current_brand_id(),$chatId, (int)$chatInfo['owner_id'], 'Download and forwarding access closed. The temporary group attachment access period has expired.']);
        }
    }
    $after = max($after, $clearedThrough);
    if ($aroundId > 0) {
        $contextSql = <<<'SQL'
            SELECT m.id,m.chat_id,m.sender_id,m.type,m.body,m.reply_to_message_id,m.edit_count,m.edited_at,m.created_at,m.expires_at,u.name AS sender_name,COALESCE(ucp.font_color,'default') AS sender_font_color,
                   CASE WHEN c.type='public' AND m.sender_id<>? AND NOT EXISTS (SELECT 1 FROM friend_requests fr WHERE fr.brand_id=c.brand_id AND fr.status='accepted' AND ((fr.requester_id=? AND fr.recipient_id=m.sender_id) OR (fr.requester_id=m.sender_id AND fr.recipient_id=?))) THEN 1 ELSE 0 END AS show_profile,
                   CASE WHEN COALESCE(rus.hidden,0)=0 AND hidden_reply.user_id IS NULL THEN r.body ELSE NULL END AS reply_to_text,
                   CASE WHEN COALESCE(rus.hidden,0)=0 AND hidden_reply.user_id IS NULL THEN ru.name ELSE NULL END AS reply_to_sender_name
            FROM messages m LEFT JOIN users u ON u.id=m.sender_id AND u.brand_id=m.brand_id LEFT JOIN user_chat_preferences ucp ON ucp.user_id=m.sender_id AND ucp.brand_id=m.brand_id INNER JOIN chats c ON c.id=m.chat_id AND c.brand_id=m.brand_id
            LEFT JOIN messages r ON r.id=m.reply_to_message_id AND r.brand_id=m.brand_id AND r.deleted_for_everyone=0 AND (r.expires_at IS NULL OR r.expires_at>UTC_TIMESTAMP())
            LEFT JOIN users ru ON ru.id=r.sender_id AND ru.brand_id=r.brand_id AND ru.brand_id=r.brand_id LEFT JOIN public_chat_hidden_users hidden_reply ON c.type='public' AND hidden_reply.brand_id=c.brand_id AND hidden_reply.user_id=? AND hidden_reply.hidden_user_id=r.sender_id LEFT JOIN message_user_states rus ON rus.message_id=r.id AND rus.brand_id=r.brand_id AND rus.user_id=?
            LEFT JOIN message_user_states mus ON mus.message_id=m.id AND mus.brand_id=m.brand_id AND mus.user_id=?
            WHERE m.brand_id=? AND m.chat_id=? AND m.id>? AND COALESCE(mus.hidden,0)=0 AND (m.expires_at IS NULL OR m.expires_at>UTC_TIMESTAMP()) AND NOT (c.type='public' AND EXISTS (SELECT 1 FROM public_chat_hidden_users h WHERE h.brand_id=c.brand_id AND h.user_id=? AND h.hidden_user_id=m.sender_id))
            ORDER BY m.id DESC LIMIT 101
        SQL;
        $st=$pdo->prepare($contextSql);$st->execute([$user['id'],$user['id'],$user['id'],$user['id'],$user['id'],$user['id'],current_brand_id(),$chatId,$clearedThrough,$user['id']]);$older=$st->fetchAll();
        $targetFound=false;foreach($older as $row){if((int)$row['id']===$aroundId){$targetFound=true;break;}}
        if(!$targetFound){$target=$pdo->prepare(str_replace('m.id>?','m.id=?',$contextSql));$target->execute([$user['id'],$user['id'],$user['id'],$user['id'],$user['id'],$user['id'],current_brand_id(),$chatId,$aroundId,$user['id']]);$targetRow=$target->fetch();if(!$targetRow)fail('Message not found',404);$older[]=$targetRow;}
        $older=array_reverse($older);
        $newerSql=str_replace(['m.id>?','ORDER BY m.id DESC LIMIT 101'],['m.id>?','ORDER BY m.id ASC LIMIT 101'],$contextSql);$newer=$pdo->prepare($newerSql);$newer->execute([$user['id'],$user['id'],$user['id'],$user['id'],$user['id'],$user['id'],current_brand_id(),$chatId,$aroundId,$user['id']]);
        $messages=array_merge($older,$newer->fetchAll());$unique=[];foreach($messages as $row)$unique[(int)$row['id']]=$row;$messages=array_values($unique);usort($messages,static fn($a,$b)=>(int)$a['id']<=>(int)$b['id']);
        hydrate_message_state($messages,(int)$user['id']);hydrate_message_attachments($messages);hydrate_message_polls($messages,(int)$user['id']);out(['messages'=>$messages,'removed_ids'=>[],'synced_at'=>$syncedAt,'search_query'=>'','screenshot_alerts'=>[]]);
    }

    $sql = <<<'SQL'
        SELECT m.id,m.chat_id,m.sender_id,m.type,m.body,m.reply_to_message_id,m.edit_count,m.edited_at,m.created_at,m.expires_at,
               u.name AS sender_name,COALESCE(ucp.font_color,'default') AS sender_font_color,
               CASE WHEN c.type="public" AND m.sender_id<>? AND NOT EXISTS (
                   SELECT 1 FROM friend_requests fr
                   WHERE fr.brand_id=c.brand_id AND fr.status="accepted"
                     AND ((fr.requester_id=? AND fr.recipient_id=m.sender_id) OR (fr.requester_id=m.sender_id AND fr.recipient_id=?))
               ) THEN 1 ELSE 0 END AS show_profile,
               CASE WHEN COALESCE(rus.hidden,0)=0 THEN r.body ELSE NULL END AS reply_to_text,
               CASE WHEN COALESCE(rus.hidden,0)=0 THEN ru.name ELSE NULL END AS reply_to_sender_name
        FROM messages m
        LEFT JOIN users u ON u.id=m.sender_id AND u.brand_id=m.brand_id
        LEFT JOIN user_chat_preferences ucp ON ucp.user_id=m.sender_id AND ucp.brand_id=m.brand_id
        INNER JOIN chats c ON c.id=m.chat_id AND c.brand_id=m.brand_id
        LEFT JOIN messages r ON r.id=m.reply_to_message_id AND r.brand_id=m.brand_id AND r.id>? AND r.deleted_for_everyone=0 AND (r.expires_at IS NULL OR r.expires_at>UTC_TIMESTAMP())
        LEFT JOIN users ru ON ru.id=r.sender_id AND ru.brand_id=r.brand_id
        LEFT JOIN public_chat_hidden_users hidden_reply ON c.type='public' AND hidden_reply.brand_id=c.brand_id AND hidden_reply.user_id=? AND hidden_reply.hidden_user_id=r.sender_id
        LEFT JOIN message_user_states rus ON rus.message_id=r.id AND rus.brand_id=r.brand_id AND rus.user_id=?
        LEFT JOIN message_user_states mus ON mus.message_id=m.id AND mus.brand_id=m.brand_id AND mus.user_id=?
        WHERE m.brand_id=? AND m.chat_id=? AND m.id>?
          AND COALESCE(mus.hidden,0)=0
          AND NOT (c.type='public' AND EXISTS (SELECT 1 FROM public_chat_hidden_users h WHERE h.brand_id=c.brand_id AND h.user_id=? AND h.hidden_user_id=m.sender_id))
          AND (m.expires_at IS NULL OR m.expires_at>UTC_TIMESTAMP())
    SQL;
    $params = [$user['id'], $user['id'], $user['id'], $clearedThrough, $user['id'], $user['id'], $user['id'], current_brand_id(),$chatId, $after, $user['id']];
    if ($search !== '') {
        $sql .= ' AND (m.body LIKE ? OR EXISTS (SELECT 1 FROM message_attachments ma WHERE ma.brand_id=m.brand_id AND ma.message_id=m.id AND ma.original_filename LIKE ?))';
        $like = '%' . $search . '%';
        $params[] = $like;
        $params[] = $like;
        $sql .= ' ORDER BY m.id DESC LIMIT 100';
    } elseif ($beforeId > 0) {
        $sql .= ' AND m.id < ? ORDER BY m.id DESC LIMIT 21';
        $params[] = $beforeId;
    } elseif ($requestedAfter === 0) {
        $sql .= ' ORDER BY m.id DESC LIMIT 21';
    } else {
        $sql .= ' ORDER BY m.id ASC LIMIT 200';
    }
    $st = db()->prepare($sql);
    $st->execute($params);
    $messages = $st->fetchAll();
    $hasMoreOlder = false;
    if ($search === '') {
        if ($beforeId > 0 || $requestedAfter === 0) {
            $hasMoreOlder = count($messages) > 20;
            if ($hasMoreOlder) array_pop($messages);
            $messages = array_reverse($messages);
        }
    } else {
        $messages = array_reverse($messages);
    }
    $removedIds = [];
    if ($search === '' && $requestedAfter > 0) {
        // Synchronize edits separately so they cannot consume the new-message page.
        $updatesSql = str_replace('m.id>?', 'm.id>=? AND m.id<=? AND m.edited_at>=?', $sql);
        $updates = db()->prepare(str_replace(' LIMIT 200', '', $updatesSql));
        $updates->execute([$user['id'],$user['id'],$user['id'],$clearedThrough,$user['id'],$user['id'],$user['id'],current_brand_id(),$chatId,max($clearedThrough,$syncFrom-1),$requestedAfter,$since,$user['id']]);
        $messages = array_merge($updates->fetchAll(), $messages);
        $removed = db()->prepare('SELECT m.id FROM messages m INNER JOIN chats c ON c.id=m.chat_id AND c.brand_id=m.brand_id LEFT JOIN message_user_states mus ON mus.message_id=m.id AND mus.brand_id=m.brand_id AND mus.user_id=? WHERE m.brand_id=? AND m.chat_id=? AND m.id>=? AND m.id<=? AND (COALESCE(mus.hidden,0)=1 OR m.id<=? OR m.expires_at<=UTC_TIMESTAMP() OR (c.type="public" AND EXISTS (SELECT 1 FROM public_chat_hidden_users h WHERE h.brand_id=c.brand_id AND h.user_id=? AND h.hidden_user_id=m.sender_id)))');
        $removed->execute([$user['id'],current_brand_id(),$chatId,$syncFrom,$requestedAfter,$clearedThrough,$user['id']]);
        $removedIds = array_map('intval', $removed->fetchAll(PDO::FETCH_COLUMN));
        $purged = db()->prepare('SELECT message_id FROM message_deletions WHERE brand_id=? AND chat_id=? AND message_id>=? AND message_id<=?');
        $purged->execute([current_brand_id(),$chatId,$syncFrom,$requestedAfter]);
        $removedIds = array_values(array_unique(array_merge($removedIds, array_map('intval', $purged->fetchAll(PDO::FETCH_COLUMN)))));
    }
    hydrate_message_state($messages,(int)$user['id']);
    hydrate_message_attachments($messages);
    hydrate_message_polls($messages, (int)$user['id']);
    $screenshotAlerts = [];
    if ($search === '' && user_privacy_settings((int)$user['id'])['screenshot_alerts']) {
        $alerts = db()->prepare('SELECT id,body FROM notification_history WHERE brand_id=? AND user_id=? AND read_at IS NULL AND created_at>=? AND JSON_UNQUOTE(JSON_EXTRACT(data_json,"$.event"))="screenshot" AND CAST(JSON_UNQUOTE(JSON_EXTRACT(data_json,"$.chat_id")) AS UNSIGNED)=? ORDER BY id LIMIT 20');
        $alerts->execute([current_brand_id(), $user['id'], $since, $chatId]);
        $screenshotAlerts = $alerts->fetchAll();
    }
    out(['messages' => $messages, 'removed_ids' => $removedIds, 'synced_at' => $syncedAt, 'search_query' => $search, 'screenshot_alerts' => $screenshotAlerts, 'has_more_older' => $hasMoreOlder, 'oldest_message_id' => $messages ? (int)$messages[0]['id'] : 0]);
}

if ($method === 'POST') {
    $data = input();
    $mentionIds = normalize_mention_user_ids($data['mention_user_ids'] ?? []);
    $chatId = (int)($data['chat_id'] ?? 0);
    $type = (string)($data['type'] ?? 'text');
    $body = trim((string)($data['body'] ?? ''));
    $reply = (int)($data['reply_to_message_id'] ?? 0);
    $clientId = $data['client_message_id'] ?? ($_SERVER['HTTP_X_IDEMPOTENCY_KEY'] ?? null);
    if ($clientId !== null && (!is_string($clientId) || !preg_match('/^[a-zA-Z0-9_-]{8,96}$/D',$clientId))) fail('Invalid client message id',422);
    if (strlen($body)>60000) fail('Message is too long',422);
    if (!in_array($type, ['text', 'location'], true)) fail('Unsupported message type');
    if ($body === '' && $type === 'text') fail('Message is empty');

    if ($type === 'location') {
        if (!isset($data['latitude'], $data['longitude']) || !is_numeric($data['latitude']) || !is_numeric($data['longitude'])) fail('A valid location is required');
        $latitude = (float)$data['latitude'];
        $longitude = (float)$data['longitude'];
        if (abs($latitude) > 90 || abs($longitude) > 180) fail('A valid location is required');
        $label = trim((string)($data['label'] ?? 'Shared location'));
        if ($label === '') $label = 'Shared location';
        if (strlen($label) > 120) $label = substr($label, 0, 120);
        $body = json_encode(['latitude' => $latitude, 'longitude' => $longitude, 'label' => $label], JSON_UNESCAPED_SLASHES);
    }

    $membershipQuery = db()->prepare('SELECT c.type AS chat_type,c.retention_seconds,COALESCE(cus.cleared_through_message_id,0) AS cleared_through_message_id FROM chats c INNER JOIN chat_members cm ON cm.chat_id=c.id AND cm.brand_id=c.brand_id LEFT JOIN chat_user_states cus ON cus.chat_id=c.id AND cus.brand_id=c.brand_id AND cus.user_id=cm.user_id WHERE c.id=? AND c.brand_id=? AND cm.brand_id=c.brand_id AND cm.user_id=? AND cm.status="active"');
    $membershipQuery->execute([$chatId,current_brand_id(), $user['id']]);
    $membership = $membershipQuery->fetch();
    if (!$membership) fail('Not a member', 403);
    if ($membership['chat_type'] === 'public' && $type === 'text') {
        $violation = public_chat_content_violation($body);
        if ($violation !== null) fail($violation, 422);
    }
    if ($mentionIds && !in_array($membership['chat_type'], ['group', 'public'], true)) fail('@Mentions are available only in group chats and public rooms', 422);
    assert_chat_allows_messages($chatId, (int)$user['id']);
    if ($reply) {
        if ($reply <= (int)$membership['cleared_through_message_id']) fail('Invalid reply target');
        $replyQuery = db()->prepare('SELECT r.id FROM messages r INNER JOIN chats rc ON rc.id=r.chat_id AND rc.brand_id=r.brand_id LEFT JOIN message_user_states mus ON mus.message_id=r.id AND mus.brand_id=r.brand_id AND mus.user_id=? WHERE r.id=? AND r.brand_id=? AND r.chat_id=? AND r.deleted_for_everyone=0 AND COALESCE(mus.hidden,0)=0 AND (r.expires_at IS NULL OR r.expires_at>UTC_TIMESTAMP()) AND NOT (rc.type="public" AND EXISTS (SELECT 1 FROM public_chat_hidden_users h WHERE h.brand_id=rc.brand_id AND h.user_id=? AND h.hidden_user_id=r.sender_id))');
        $replyQuery->execute([$user['id'], $reply,current_brand_id(), $chatId, $user['id']]);
        if (!$replyQuery->fetch()) fail('Invalid reply target');
    }
    $expires = $membership['retention_seconds'] ? gmdate('Y-m-d H:i:s', time() + (int)$membership['retention_seconds']) : null;
    $createdAt = gmdate('Y-m-d H:i:s');
    $pdo = db();
    try {
        $pdo->beginTransaction();
        if ($clientId !== null) {
            // Preserve the legacy retry fingerprint for messages without mentions,
            // while making a changed recipient set conflict under the same idempotency key.
            $fingerprintPayload = [$chatId,$type,$body,$reply];
            if ($mentionIds) $fingerprintPayload[] = $mentionIds;
            $fingerprint=hash('sha256',json_encode($fingerprintPayload));
            $requestInsert=$pdo->prepare('INSERT IGNORE INTO message_send_requests(brand_id,user_id,client_id,request_hash) VALUES(?,?,?,?)');
            $requestInsert->execute([current_brand_id(),$user['id'],$clientId,$fingerprint]);
            $requestWasInserted = $requestInsert->rowCount() === 1;
            $request=$pdo->prepare('SELECT request_hash,message_id FROM message_send_requests WHERE brand_id=? AND user_id=? AND client_id=? FOR UPDATE');
            $request->execute([current_brand_id(),$user['id'],$clientId]); $existing=$request->fetch();
            if (!$existing || !hash_equals($existing['request_hash'],$fingerprint)) { $pdo->rollBack(); fail('This retry key belongs to a different message',409); }
            if (!$requestWasInserted && $existing['message_id'] === null) { $pdo->rollBack(); fail('This message was already sent and is no longer available',409); }
            if ($existing['message_id']) {
                $found=$pdo->prepare('SELECT m.id,m.chat_id,m.sender_id,m.type,m.body,m.created_at,m.expires_at,m.reply_to_message_id,u.name AS sender_name,COALESCE(ucp.font_color,\'default\') AS sender_font_color FROM messages m INNER JOIN users u ON u.id=m.sender_id AND u.brand_id=m.brand_id LEFT JOIN user_chat_preferences ucp ON ucp.user_id=m.sender_id AND ucp.brand_id=m.brand_id WHERE m.id=? AND m.brand_id=? AND m.deleted_for_everyone=0 AND (m.expires_at IS NULL OR m.expires_at>UTC_TIMESTAMP())');
                $found->execute([$existing['message_id'],current_brand_id()]); $replayed=$found->fetch();
                if (!$replayed) { $pdo->rollBack(); fail('This message was already sent and is no longer available',409); }
                assert_visible_message((int)$replayed['id'],(int)$user['id']);
                $pdo->commit();
                $replayed['client_message_id']=$clientId; $replayed['attachments']=[];
                out(['message'=>$replayed,'replayed'=>true],201);
            }
        }
        $st = $pdo->prepare('INSERT INTO messages(brand_id,chat_id,sender_id,type,body,reply_to_message_id,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?)');
        $st->execute([current_brand_id(),$chatId,$user['id'],$type,$body,$reply ?: null,$expires,$createdAt]);
        $messageId = (int)$pdo->lastInsertId();
        if ($clientId !== null) $pdo->prepare('UPDATE message_send_requests SET message_id=? WHERE brand_id=? AND user_id=? AND client_id=?')->execute([$messageId,current_brand_id(),$user['id'],$clientId]);
        $pdo->prepare('UPDATE chat_user_states SET hidden=0,updated_at=UTC_TIMESTAMP() WHERE chat_id=? AND brand_id=? AND user_id=?')->execute([$chatId,current_brand_id(), $user['id']]);
        reconcile_message_mentions($messageId, $chatId, (int)$user['id'], $mentionIds);
        create_chat_notifications($chatId, (int)$user['id'], (string)$user['name'], $type === 'location' ? 'Shared a location' : $body, $messageId);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('Message creation failed: ' . $error->getMessage());
        fail('Unable to send message', 500);
    }

    $created = db()->prepare('SELECT m.id,m.chat_id,m.sender_id,m.type,m.body,m.reply_to_message_id,m.edit_count,m.edited_at,m.created_at,m.expires_at,u.name AS sender_name,COALESCE(ucp.font_color,\'default\') AS sender_font_color,r.body AS reply_to_text,ru.name AS reply_to_sender_name FROM messages m INNER JOIN users u ON u.id=m.sender_id AND u.brand_id=m.brand_id LEFT JOIN user_chat_preferences ucp ON ucp.user_id=m.sender_id AND ucp.brand_id=m.brand_id LEFT JOIN messages r ON r.id=m.reply_to_message_id AND r.brand_id=m.brand_id AND r.deleted_for_everyone=0 LEFT JOIN users ru ON ru.id=r.sender_id AND ru.brand_id=r.brand_id WHERE m.id=? AND m.brand_id=?');
    $created->execute([$messageId,current_brand_id()]);
    $message = $created->fetch();
    out(['message' => [
        'client_message_id'=>$clientId,'id'=>(int)$message['id'],'chat_id'=>(int)$message['chat_id'],'sender_id'=>(int)$message['sender_id'],'sender_name'=>$message['sender_name'],'sender_font_color'=>$message['sender_font_color'] ?? 'default',
        'type'=>$message['type'],'body'=>$message['body'],'reply_to_message_id'=>$message['reply_to_message_id'] !== null ? (int)$message['reply_to_message_id'] : null,
        'reply_to_text'=>$message['reply_to_text'],'reply_to_sender_name'=>$message['reply_to_sender_name'],'created_at'=>$message['created_at'],'attachments'=>[],
    ]], 201);
}

if ($method === 'DELETE') {
    $messageId = (int)($_GET['id'] ?? 0);
    $scope = strtolower(trim((string)($_GET['scope'] ?? 'self')));
    if ($messageId <= 0) fail('Message id is required');
    if (!in_array($scope, ['self', 'everyone'], true)) fail('Delete scope must be self or everyone');

    $messageQuery = db()->prepare('SELECT m.id,m.chat_id,m.sender_id,m.type,m.body,m.created_at,CASE WHEN m.created_at<=UTC_TIMESTAMP() AND m.created_at>=DATE_SUB(UTC_TIMESTAMP(), INTERVAL 8 HOUR) THEN 1 ELSE 0 END AS within_delete_window FROM messages m INNER JOIN chat_members cm ON cm.chat_id=m.chat_id AND cm.brand_id=m.brand_id AND cm.user_id=? AND cm.status="active" WHERE m.id=? AND m.brand_id=? AND m.deleted_for_everyone=0 LIMIT 1');
    $messageQuery->execute([$user['id'], $messageId,current_brand_id()]);
    $message = $messageQuery->fetch();
    if (!$message) fail('Message not found', 404);

    if ($scope === 'self') {
        deactivate_message_mentions($messageId, (int)$user['id']);
        $st = db()->prepare('INSERT INTO message_user_states(brand_id,message_id,user_id,hidden) VALUES(?,?,?,1) ON DUPLICATE KEY UPDATE hidden=1');
        $st->execute([current_brand_id(),$messageId, $user['id']]);
        db()->prepare('DELETE FROM saved_messages WHERE brand_id=? AND user_id=? AND message_id=?')->execute([current_brand_id(),$user['id'],$messageId]);
        db()->prepare('DELETE q FROM notification_delivery_queue q INNER JOIN notification_history n ON n.id=q.notification_id AND n.brand_id=q.brand_id WHERE n.brand_id=? AND n.user_id=? AND CAST(JSON_UNQUOTE(JSON_EXTRACT(n.data_json,"$.message_id")) AS UNSIGNED)=?')->execute([current_brand_id(),$user['id'],$messageId]);
        db()->prepare('DELETE FROM notification_history WHERE brand_id=? AND user_id=? AND CAST(JSON_UNQUOTE(JSON_EXTRACT(data_json,"$.message_id")) AS UNSIGNED)=?')->execute([current_brand_id(),$user['id'],$messageId]);
        out(['message' => 'Message deleted for you', 'message_id' => $messageId, 'scope' => 'self']);
    }

    if ((int)$message['sender_id'] !== (int)$user['id']) fail('Only the sender can delete this message for everyone', 403);
    if ((int)($message['within_delete_window'] ?? 0) !== 1) {
        fail('Delete for everyone is available only within 8 hours. You can still delete this message for yourself.', 403);
    }
    $attachmentQuery = db()->prepare('SELECT storage_path FROM message_attachments WHERE brand_id=? AND message_id=?');
    $attachmentQuery->execute([current_brand_id(),$messageId]);
    $attachmentPaths = $attachmentQuery->fetchAll(PDO::FETCH_COLUMN);
    $pollId = 0;
    if ($message['type'] === 'poll') {
        $pollBody = json_decode((string)$message['body'], true);
        $pollId = (int)($pollBody['poll_id'] ?? 0);
    }

    $pdo = db();
    try {
        $pdo->beginTransaction();
        $pdo->prepare('DELETE FROM attachment_download_requests WHERE brand_id=? AND attachment_id IN (SELECT id FROM message_attachments WHERE brand_id=? AND message_id=?)')->execute([current_brand_id(),current_brand_id(),$messageId]);
        $pdo->prepare('DELETE FROM message_attachments WHERE brand_id=? AND message_id=?')->execute([current_brand_id(),$messageId]);
        $pdo->prepare('DELETE FROM saved_messages WHERE brand_id=? AND message_id=?')->execute([current_brand_id(),$messageId]);
        $pdo->prepare('DELETE FROM message_user_states WHERE brand_id=? AND message_id=?')->execute([current_brand_id(),$messageId]);
        deactivate_message_mentions($messageId);
        if ($pollId > 0) {
            $pdo->prepare('DELETE FROM poll_votes WHERE brand_id=? AND poll_id=?')->execute([current_brand_id(),$pollId]);
            $pdo->prepare('DELETE FROM poll_options WHERE brand_id=? AND poll_id=?')->execute([current_brand_id(),$pollId]);
            $pdo->prepare('DELETE FROM polls WHERE brand_id=? AND id=?')->execute([current_brand_id(),$pollId]);
        }
        $pdo->prepare('UPDATE messages SET body=?,deleted_for_everyone=1,edited_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=?')->execute(['Text has been deleted by sender', $messageId,current_brand_id()]);
        $pdo->prepare('DELETE q FROM notification_delivery_queue q INNER JOIN notification_history n ON n.id=q.notification_id AND n.brand_id=q.brand_id WHERE q.brand_id=? AND CAST(JSON_UNQUOTE(JSON_EXTRACT(n.data_json,"$.message_id")) AS UNSIGNED)=?')->execute([current_brand_id(),$messageId]);
        $pdo->prepare('DELETE FROM notification_history WHERE brand_id=? AND CAST(JSON_UNQUOTE(JSON_EXTRACT(data_json,"$.message_id")) AS UNSIGNED)=?')->execute([current_brand_id(),$messageId]);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('messages.php DELETE error: ' . $error->getMessage());
        fail('Unable to delete message', 500);
    }

    $storageRoot = dirname(__DIR__);
    foreach ($attachmentPaths as $attachmentPath) {
        $path = brand_attachment_absolute_path((string)$attachmentPath, $storageRoot);
        if ($path !== null) @unlink($path);
    }
    out(['message' => 'Message deleted for everyone', 'message_id' => $messageId, 'scope' => 'everyone']);
}

fail('Method not allowed', 405);
