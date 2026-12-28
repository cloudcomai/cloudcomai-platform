<?php
declare(strict_types=1);

require __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/group_attachment_access.php';
require_once __DIR__ . '/../lib/forward_permissions.php';
$user = auth_user();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);
$input = input();
$messageId = (int)($input['message_id'] ?? 0);
$chatIds = $input['chat_ids'] ?? [];
if ($messageId <= 0) fail('Message id is required', 422);
if (!is_array($chatIds)) fail('chat_ids must be an array', 422);
$chatIds = array_values(array_unique(array_filter(array_map(static fn($id) => (int)$id, $chatIds), static fn($id) => $id > 0)));
if (!$chatIds) fail('Select at least one destination', 422);
if (count($chatIds) > 50) fail('You can forward to at most 50 chats at once', 422);
assert_visible_message($messageId, (int)$user['id']);

$sourceStmt = db()->prepare('SELECT m.id,m.chat_id,m.sender_id,m.type,m.body,m.expires_at,c.type AS chat_type,ma.id AS attachment_id,ma.original_filename,ma.stored_filename,ma.storage_path,ma.thumbnail_filename,ma.thumbnail_path,ma.mime_type,ma.file_size,ma.width,ma.height,ma.duration_seconds,ma.download_policy FROM messages m INNER JOIN chats c ON c.id=m.chat_id AND c.brand_id=m.brand_id INNER JOIN chat_members source_member ON source_member.chat_id=m.chat_id AND source_member.brand_id=m.brand_id AND source_member.user_id=? AND source_member.status="active" LEFT JOIN message_user_states mus ON mus.message_id=m.id AND mus.brand_id=m.brand_id AND mus.user_id=? LEFT JOIN message_attachments ma ON ma.message_id=m.id AND ma.brand_id=m.brand_id WHERE m.id=? AND m.brand_id=? AND m.deleted_for_everyone=0 AND COALESCE(mus.hidden,0)=0 AND (m.expires_at IS NULL OR m.expires_at>UTC_TIMESTAMP()) LIMIT 1');
$sourceStmt->execute([$user['id'], $user['id'], $messageId,current_brand_id()]);
$source = $sourceStmt->fetch();
if (!$source) fail('Message not found or no longer available', 404);
$hasAttachment = !empty($source['attachment_id']);
if (!$hasAttachment && !in_array($source['type'], ['text', 'forwarded_text'], true)) fail('This message type cannot be forwarded', 422);
if (!$hasAttachment && trim((string)$source['body']) === '') fail('The selected message is empty', 422);
if ($hasAttachment) {
    $groupAdminOrOwner = $source['chat_type'] === 'group'
        && group_attachment_is_admin_or_owner((int)$source['chat_id'], (int)$user['id']);

    // Group owners/admins follow the same bypass as the download endpoint: no
    // sender approval or explicit group grant is required. All other members
    // retain the existing group forward grant and per-attachment approval checks.
    if (!$groupAdminOrOwner) {
        $groupPermission = $source['chat_type'] === 'group'
            ? group_attachment_permission((int)$source['chat_id'], (int)$user['id'], 'forward')
            : null;
        if ($groupPermission === false) fail('Group owner has disabled forwarding for you', 403);
        if ($groupPermission !== true && (int)$source['sender_id'] !== (int)$user['id'] && $source['download_policy'] !== 'ALLOW' && !is_trusted_user((int)$source['sender_id'], (int)$user['id'])) {
            $approvalStmt = db()->prepare('SELECT 1 FROM attachment_download_requests WHERE attachment_id=? AND brand_id=? AND requester_id=? AND status="APPROVED" LIMIT 1');
            $approvalStmt->execute([(int)$source['attachment_id'],current_brand_id(), (int)$user['id']]);
            if (!$approvalStmt->fetch()) fail('Forward requires sender approval', 403);
        }
    }
}

$storageRoot = dirname(__DIR__) . '/storage/attachments/brand-' . current_brand_id();
$legacyStorageRoot = dirname(__DIR__) . '/storage/attachments';
$createdFiles = [];
$pdo = db();

try {
    if ($hasAttachment) {
        if (!is_dir($storageRoot) && !mkdir($storageRoot,0700,true) && !is_dir($storageRoot)) throw new RuntimeException('Attachment storage is unavailable or not writable');
        if (!is_readable($storageRoot) || !is_writable($storageRoot)) {
            throw new RuntimeException('Attachment storage is unavailable or not writable');
        }
        // Use the persisted storage_path rather than reconstructing it from stored_filename.
        // This keeps forwarding compatible with older attachment records and avoids path mismatches.
        $sourceRelativePath = ltrim(str_replace('\\', '/', (string)$source['storage_path']), '/');
        if ($sourceRelativePath === '' || str_contains($sourceRelativePath, '..')) {
            throw new RuntimeException('Source attachment path is invalid');
        }
        $sourcePath = dirname(__DIR__) . '/' . $sourceRelativePath;
        $sourceRealPath = realpath($sourcePath);
        $storageRealPath = realpath($storageRoot);
        $legacyRealPath = current_brand_id()===1 ? realpath($legacyStorageRoot) : false;
        $sourceAllowed = ($storageRealPath !== false && str_starts_with($sourceRealPath ?: '', $storageRealPath . DIRECTORY_SEPARATOR)) || ($legacyRealPath !== false && str_starts_with($sourceRealPath ?: '', $legacyRealPath . DIRECTORY_SEPARATOR));
        if ($sourceRealPath === false || !$sourceAllowed || !is_file($sourceRealPath) || !is_readable($sourceRealPath)) {
            throw new RuntimeException('Source attachment file is unavailable');
        }
        if ((int)$source['file_size'] <= 0 || (int)filesize($sourceRealPath) !== (int)$source['file_size']) {
            throw new RuntimeException('Source attachment file is incomplete');
        }
    }

    $pdo->beginTransaction();
    $created = [];
    foreach ($chatIds as $chatId) {
        $destination = $pdo->prepare('SELECT c.id,c.type,c.name,c.retention_seconds,cm.status FROM chats c INNER JOIN chat_members cm ON cm.chat_id=c.id AND cm.brand_id=c.brand_id AND cm.user_id=? AND cm.status="active" AND cm.role<>"readonly" WHERE c.id=? AND c.brand_id=? AND c.type IN ("private","group") LIMIT 1');
        $destination->execute([$user['id'], $chatId,current_brand_id()]);
        $chat = $destination->fetch();
        if (!$chat) fail('One or more selected chats are unavailable', 403);
        assert_forward_destination_contacts((int)$chatId, (int)$user['id'], (string)$chat['type']);
        assert_chat_allows_messages($chatId, (int)$user['id']);
        $expires = $chat['retention_seconds'] ? gmdate('Y-m-d H:i:s', time() + (int)$chat['retention_seconds']) : null;
        $forwardedType = $hasAttachment ? (string)$source['type'] : 'forwarded_text';
        $insert = $pdo->prepare('INSERT INTO messages(brand_id,chat_id,sender_id,type,body,reply_to_message_id,expires_at,created_at) VALUES(?,?,?,?,?,NULL,?,UTC_TIMESTAMP())');
        $insert->execute([current_brand_id(),$chatId, $user['id'], $forwardedType, $source['body'], $expires]);
        $newId = (int)$pdo->lastInsertId();

        if ($hasAttachment) {
            $extension = pathinfo((string)$source['stored_filename'], PATHINFO_EXTENSION);
            $forwardedStoredName = bin2hex(random_bytes(24)) . ($extension !== '' ? '.' . $extension : '');
            $forwardPath = $storageRoot . '/' . $forwardedStoredName;
            if (!@copy($sourceRealPath, $forwardPath)) {
                @unlink($forwardPath);
                throw new RuntimeException('Unable to copy attachment into forwarding storage');
            }
            $createdFiles[] = $forwardPath;
            clearstatcache(true, $forwardPath);
            if (!is_file($forwardPath) || !is_readable($forwardPath) || (int)filesize($forwardPath) !== (int)$source['file_size']) {
                @unlink($forwardPath);
                throw new RuntimeException('Unable to persist forwarded attachment');
            }

            $forwardedThumbnailName = null;
            $forwardedThumbnailPath = null;
            if (!empty($source['thumbnail_path'])) {
                $thumbnailRelativePath = ltrim(str_replace('\\', '/', (string)$source['thumbnail_path']), '/');
                if ($thumbnailRelativePath !== '' && !str_contains($thumbnailRelativePath, '..')) {
                    $sourceThumbnailPath = dirname(__DIR__) . '/' . $thumbnailRelativePath;
                    $sourceThumbnailRealPath = realpath($sourceThumbnailPath);
                    if ($sourceThumbnailRealPath !== false && $storageRealPath !== false && str_starts_with($sourceThumbnailRealPath, $storageRealPath . DIRECTORY_SEPARATOR) && is_file($sourceThumbnailRealPath) && is_readable($sourceThumbnailRealPath)) {
                        $forwardedThumbnailName = bin2hex(random_bytes(24)) . '.jpg';
                        $forwardedThumbnailAbsolutePath = $storageRoot . '/' . $forwardedThumbnailName;
                        if (@copy($sourceThumbnailRealPath, $forwardedThumbnailAbsolutePath)) {
                            $createdFiles[] = $forwardedThumbnailAbsolutePath;
                            if (is_file($forwardedThumbnailAbsolutePath) && (int)filesize($forwardedThumbnailAbsolutePath) > 0) {
                                $forwardedThumbnailPath = 'storage/attachments/brand-' . current_brand_id() . '/' . $forwardedThumbnailName;
                            } else {
                                @unlink($forwardedThumbnailAbsolutePath);
                                $forwardedThumbnailName = null;
                            }
                        } else {
                            @unlink($forwardedThumbnailAbsolutePath);
                            $forwardedThumbnailName = null;
                        }
                    }
                }
            }

            $copyAttachment = $pdo->prepare('INSERT INTO message_attachments(brand_id,message_id,original_filename,stored_filename,storage_path,thumbnail_filename,thumbnail_path,mime_type,file_size,width,height,duration_seconds,download_policy,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())');
            $copyAttachment->execute([current_brand_id(),$newId, $source['original_filename'], $forwardedStoredName, 'storage/attachments/brand-' . current_brand_id() . '/' . $forwardedStoredName, $forwardedThumbnailName, $forwardedThumbnailPath, $source['mime_type'], $source['file_size'], $source['width'], $source['height'], $source['duration_seconds'], $source['download_policy']]);
        }
        $pdo->prepare('UPDATE chat_user_states SET hidden=0,updated_at=UTC_TIMESTAMP() WHERE chat_id=? AND brand_id=? AND user_id=?')->execute([$chatId,current_brand_id(), $user['id']]);
        create_chat_notifications($chatId, (int)$user['id'], (string)$user['name'], (string)$source['body'], $newId);
        $created[] = ['id' => $newId, 'chat_id' => $chatId];
    }
    $pdo->commit();
    out(['message_id' => $messageId, 'forwarded' => count($created), 'deliveries' => $created], 201);
} catch (Throwable $error) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    foreach ($createdFiles as $createdFile) @unlink($createdFile);
    error_log('Forward message failed: ' . $error->getMessage());
    fail('Unable to forward message', 500);
}
