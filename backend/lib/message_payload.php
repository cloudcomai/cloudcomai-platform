<?php
declare(strict_types=1);
require_once __DIR__ . '/group_attachment_access.php';

function hydrate_message_attachments(array &$messages): void {
    if (!$messages) return;
    $viewer = auth_user();
    $chatId = (int)($messages[0]['chat_id'] ?? 0);
    $chatTypeStmt = db()->prepare('SELECT type FROM chats WHERE id=? AND brand_id=? LIMIT 1');
    $chatTypeStmt->execute([$chatId,current_brand_id()]);
    $isGroupChat = $chatTypeStmt->fetchColumn() === 'group';
    $groupAdminOrOwner = $isGroupChat && group_attachment_is_admin_or_owner($chatId, (int)$viewer['id']);
    $groupDownloadPermission = $isGroupChat && !$groupAdminOrOwner ? group_attachment_permission($chatId, (int)$viewer['id'], 'download') : null;
    $groupForwardPermission = $isGroupChat && !$groupAdminOrOwner ? group_attachment_permission($chatId, (int)$viewer['id'], 'forward') : null;
    $ids = array_values(array_filter(array_map(fn($message) => (int)($message['id'] ?? 0), $messages)));
    if (!$ids) return;
    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $st = db()->prepare("SELECT id,message_id,original_filename,mime_type,file_size,thumbnail_path,width,height,duration_seconds,download_policy FROM message_attachments WHERE brand_id=? AND message_id IN ($placeholders) ORDER BY id ASC");
    $st->execute(array_merge([current_brand_id()],$ids));
    $attachments = [];
    foreach ($st->fetchAll() as $attachment) {
        $attachments[(int)$attachment['message_id']][] = $attachment;
    }
    foreach ($messages as &$message) {
        $messageAttachments = [];
        $messageIsFromViewer = (int)($message['sender_id'] ?? 0) === (int)$viewer['id'];
        $trustedSender = !$messageIsFromViewer
            && is_trusted_user((int)$message['sender_id'], (int)$viewer['id']);
        $groupDownloadBlocked = $isGroupChat && !$groupAdminOrOwner && $groupDownloadPermission === false;
        $groupForwardBlocked = $isGroupChat && !$groupAdminOrOwner && $groupForwardPermission === false;
        foreach ($attachments[(int)$message['id']] ?? [] as $attachment) {
            $messageAttachments[] = [
                'id' => (int)$attachment['id'],
                'name' => $attachment['original_filename'],
                'mime_type' => $attachment['mime_type'],
                'file_size' => (int)$attachment['file_size'],
                'thumbnail_available' => !empty($attachment['thumbnail_path']),
                'width' => $attachment['width'] !== null ? (int)$attachment['width'] : null,
                'height' => $attachment['height'] !== null ? (int)$attachment['height'] : null,
                'duration_seconds' => $attachment['duration_seconds'] !== null ? (float)$attachment['duration_seconds'] : null,
                'download_policy' => $trustedSender ? 'ALLOW' : $attachment['download_policy'],
                'sender_trusted' => $trustedSender,
                'group_download_blocked' => $groupDownloadBlocked,
                'group_forward_blocked' => $groupForwardBlocked,
            ];
        }
        $message['attachments'] = $messageAttachments;
        $message['attachment'] = $messageAttachments[0] ?? null;
    }
    unset($message);
}

function hydrate_message_polls(array &$messages, int $userId): void {
    if (!$messages) return;
    $messageIds = [];
    foreach ($messages as $message) {
        if (($message['type'] ?? '') !== 'poll') continue;
        $messageId = (int)($message['id'] ?? 0);
        if ($messageId > 0) $messageIds[] = $messageId;
    }
    if (!$messageIds) return;

    // Legacy poll messages can exist in private chats from before poll creation
    // was restricted to group/public chats. Normalize those records to plain text
    // before clients render them so an old poll can never invoke the poll renderer.
    $messageMarks = implode(',', array_fill(0, count($messageIds), '?'));
    $chatTypes = db()->prepare("SELECT m.id,c.type FROM messages m INNER JOIN chats c ON c.id=m.chat_id AND c.brand_id=m.brand_id WHERE m.brand_id=? AND m.id IN ($messageMarks)");
    $chatTypes->execute(array_merge([current_brand_id()],$messageIds));
    $privatePollIds = [];
    foreach ($chatTypes->fetchAll() as $row) {
        if ((string)$row['type'] !== 'group' && (string)$row['type'] !== 'public') {
            $privatePollIds[(int)$row['id']] = true;
        }
    }
    foreach ($messages as &$message) {
        if (($message['type'] ?? '') === 'poll' && isset($privatePollIds[(int)$message['id']])) {
            $message['type'] = 'text';
            $message['body'] = 'Poll';
            $message['poll_id'] = null;
            $message['poll'] = null;
        }
    }
    unset($message);

    $pollIds = [];
    foreach ($messages as $message) {
        if (($message['type'] ?? '') !== 'poll') continue;
        $meta = json_decode((string)($message['body'] ?? ''), true);
        $pollId = (int)($meta['poll_id'] ?? 0);
        if ($pollId > 0) $pollIds[] = $pollId;
    }
    $pollIds = array_values(array_unique($pollIds));
    if (!$pollIds) return;
    $pollMarks = implode(',', array_fill(0, count($pollIds), '?'));
    $pollQuery = db()->prepare("SELECT p.id,p.question,p.closes_at,po.id AS option_id,po.option_text,po.display_order,COUNT(pv.user_id) AS votes,MAX(CASE WHEN pv.user_id=? THEN 1 ELSE 0 END) AS selected FROM polls p INNER JOIN poll_options po ON po.poll_id=p.id AND po.brand_id=p.brand_id LEFT JOIN poll_votes pv ON pv.option_id=po.id AND pv.poll_id=p.id AND pv.brand_id=p.brand_id WHERE p.brand_id=? AND p.id IN ($pollMarks) GROUP BY p.id,p.question,p.closes_at,po.id,po.option_text,po.display_order ORDER BY p.id ASC,po.display_order ASC,po.id ASC");
    $pollQuery->execute(array_merge([$userId,current_brand_id()], $pollIds));
    $pollRows = [];
    foreach ($pollQuery->fetchAll() as $row) $pollRows[(int)$row['id']][] = $row;
    foreach ($messages as &$message) {
        if (($message['type'] ?? '') !== 'poll') continue;
        $meta = json_decode((string)($message['body'] ?? ''), true);
        $pollId = (int)($meta['poll_id'] ?? 0);
        $rows = $pollRows[$pollId] ?? [];
        if (!$rows) continue;
        $options = [];
        foreach ($rows as $row) $options[] = ['id'=>(int)$row['option_id'],'text'=>$row['option_text'],'votes'=>(int)$row['votes'],'selected'=>(bool)$row['selected']];
        $message['poll_id'] = $pollId;
        $message['poll'] = ['id'=>$pollId,'question'=>$rows[0]['question'],'options'=>$options,'expires_at'=>$rows[0]['closes_at']];
    }
    unset($message);
}

function hydrate_message_state(array &$messages, int $userId): void {
    if (!$messages) return;
    $ids=array_map(static fn($m)=>(int)$m['id'],$messages);
    $marks=implode(',',array_fill(0,count($ids),'?'));
    $keys=db()->prepare("SELECT message_id,client_id FROM message_send_requests WHERE brand_id=? AND user_id=? AND message_id IN ($marks)");
    $keys->execute(array_merge([current_brand_id(),$userId],$ids));
    $clientIds=$keys->fetchAll(PDO::FETCH_KEY_PAIR);
    $saved=db()->prepare("SELECT message_id FROM saved_messages WHERE brand_id=? AND user_id=? AND message_id IN ($marks)");
    $saved->execute(array_merge([current_brand_id(),$userId],$ids));
    $savedIds=array_flip($saved->fetchAll(PDO::FETCH_COLUMN));
    foreach ($messages as &$message) {
        $message['saved']=isset($savedIds[$message['id']]);
        $message['client_message_id']=$clientIds[$message['id']] ?? null;
    }
    unset($message);

    $groupMarks=implode(',',array_fill(0,count($ids),'?'));
    $groupProfile = db()->prepare("SELECT m.id FROM messages m INNER JOIN chats c ON c.id=m.chat_id AND c.brand_id=m.brand_id WHERE m.brand_id=? AND m.id IN ($groupMarks) AND c.type=\"group\" AND m.sender_id<>? AND NOT EXISTS (SELECT 1 FROM friend_requests fr WHERE fr.brand_id=c.brand_id AND fr.status=\"accepted\" AND ((fr.requester_id=? AND fr.recipient_id=m.sender_id) OR (fr.requester_id=m.sender_id AND fr.recipient_id=?)))");
    $groupProfile->execute(array_merge([current_brand_id()],$ids,[$userId,$userId,$userId]));
    $groupProfileIds=array_flip(array_map('intval',$groupProfile->fetchAll(PDO::FETCH_COLUMN)));
    foreach ($messages as &$message) {
        if (isset($groupProfileIds[(int)$message['id']])) $message['show_profile']=1;
        elseif (!array_key_exists('show_profile', $message)) $message['show_profile']=0;
    }
    unset($message);
}
