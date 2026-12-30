<?php
require __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/media_upload.php';
require_once __DIR__ . '/../lib/chat_attachment_policy.php';
require_once __DIR__ . '/../lib/public_chat_content.php';
$user = auth_user();

// PHP clears $_POST/$_FILES when post_max_size is exceeded. Detect this
// before reading chat_id so clients receive a useful 413 instead of a
// misleading "no attachment" or network error.
$contentLength = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
$postMax = trim((string)ini_get('post_max_size'));
if ($contentLength > 0 && preg_match('/^(\\d+(?:\\.\\d+)?)\\s*([KMG])?$/i', $postMax, $postMatch)) {
    $postLimit = (int)((float)$postMatch[1] * (strtoupper($postMatch[2] ?? '') === 'G' ? 1073741824 : (strtoupper($postMatch[2] ?? '') === 'M' ? 1048576 : (strtoupper($postMatch[2] ?? '') === 'K' ? 1024 : 1))));
    if ($postLimit > 0 && $contentLength > $postLimit) {
        fail('The upload is larger than the server request limit. Select no more than 60 MB total across all attachments.', 413);
    }
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);

$chat = (int)($_POST['chat_id'] ?? 0);
$body = trim((string)($_POST['body'] ?? ''));
$reply = (int)($_POST['reply_to_message_id'] ?? 0);
$requestedType = strtolower(trim((string)($_POST['message_type'] ?? 'attachment')));
$policy = strtoupper((string)($_POST['download_policy'] ?? 'APPROVAL_REQUIRED'));
if (!in_array($policy, ['ALLOW','APPROVAL_REQUIRED','VIEW_ONLY'], true)) fail('Invalid download policy');
if ($chat <= 0) fail('Invalid chat');
if ((!isset($_FILES['files']) || !is_array($_FILES['files'])) && (!isset($_FILES['file']) || !is_array($_FILES['file']))) fail('No attachment was received. Check the server post_max_size/upload_max_filesize settings.', 413);

$m = db()->prepare('SELECT c.type AS chat_type,c.retention_seconds,COALESCE(cus.cleared_through_message_id,0) AS cleared_through_message_id FROM chats c JOIN chat_members cm ON cm.chat_id=c.id AND cm.brand_id=c.brand_id LEFT JOIN chat_user_states cus ON cus.chat_id=c.id AND cus.brand_id=c.brand_id AND cus.user_id=cm.user_id WHERE c.id=? AND c.brand_id=? AND cm.brand_id=c.brand_id AND cm.user_id=? AND cm.status="active"');
$m->execute([$chat, current_brand_id(), $user['id']]);
$row = $m->fetch();
if (!$row) fail('Not a member', 403);
if (($row['chat_type'] ?? '') === 'public' && $body !== '') {
    $violation = public_chat_content_violation($body);
    if ($violation !== null) fail($violation, 422);
}
assert_chat_allows_messages($chat, (int)$user['id']);

// Batch image/video upload: all selected media is persisted against one chat message.
// Legacy single-file uploads continue through the handler below unchanged.
if (isset($_FILES['files'])) {
    $batch = $_FILES['files'];
    if (!is_array($batch) || !isset($batch['name'], $batch['tmp_name'], $batch['error'], $batch['size'], $batch['type'])
        || !is_array($batch['name']) || !is_array($batch['tmp_name']) || !is_array($batch['error']) || !is_array($batch['size'])) {
        fail('Invalid media selection.', 400);
    }
    $limits = cloudcomai_chat_attachment_limits();
    $count = count($batch['name']);
    if ($count < 1 || $count > $limits['max_count']) fail('Attachment count exceeds the configured per-message limit of ' . $limits['max_count'] . '.', 422);
    foreach (['tmp_name', 'error', 'size'] as $key) {
        if (count($batch[$key]) !== $count) fail('Invalid media selection.', 400);
    }

    $allowedBatch = [
        'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif',
        'video/mp4' => 'mp4', 'video/quicktime' => 'mov', 'video/webm' => 'webm', 'video/3gpp' => '3gp',
        'application/pdf' => 'pdf', 'text/plain' => 'txt', 'text/csv' => 'csv',
        'application/msword' => 'doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => 'docx',
        'application/vnd.ms-excel' => 'xls', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' => 'xlsx',
        'application/vnd.ms-powerpoint' => 'ppt', 'application/vnd.openxmlformats-officedocument.presentationml.presentation' => 'pptx'
    ];
    $root = dirname(__DIR__) . '/storage/attachments/brand-' . current_brand_id();
    if (!is_dir($root) && !mkdir($root, 0750, true)) fail('Unable to prepare attachment storage.', 500);
    if (!is_writable($root)) fail('Attachment storage is not writable.', 500);

    if ($reply) {
        if ($reply <= (int)$row['cleared_through_message_id']) fail('Invalid reply target');
        $replyCheck = db()->prepare('SELECT m.id FROM messages m LEFT JOIN message_user_states mus ON mus.message_id=m.id AND mus.brand_id=m.brand_id AND mus.user_id=? WHERE m.brand_id=? AND m.id=? AND m.chat_id=? AND m.deleted_for_everyone=0 AND COALESCE(mus.hidden,0)=0 AND (m.expires_at IS NULL OR m.expires_at>UTC_TIMESTAMP())');
        $replyCheck->execute([$user['id'], current_brand_id(), $reply, $chat]);
        if (!$replyCheck->fetch()) fail('Invalid reply target');
    }

    $prepared = [];
    $batchBytes = 0;
    $storedPaths = [];
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    try {
        // Validate every selected file before moving any file into permanent storage.
        for ($i = 0; $i < $count; $i++) {
            $errorCode = (int)$batch['error'][$i];
            if ($errorCode !== UPLOAD_ERR_OK) {
                fail(cloudcomai_upload_error_message($errorCode), $errorCode === UPLOAD_ERR_INI_SIZE || $errorCode === UPLOAD_ERR_FORM_SIZE ? 413 : 400);
            }
            $tmp = $batch['tmp_name'][$i] ?? '';
            $size = (int)$batch['size'][$i];
            if (!is_string($tmp) || !is_uploaded_file($tmp)) fail('The server did not receive a valid media file.', 400);
            if ($size <= 0 || $size > $limits['max_file_bytes']) fail('An attachment exceeds the configured individual file size limit.', 413);
            $batchBytes += $size;
            if ($batchBytes > $limits['max_batch_bytes']) fail('The selected attachments exceed the configured total batch size limit.', 413);
            $mime = $finfo->file($tmp);
            if (!isset($allowedBatch[$mime])) fail('This file type is not supported for chat attachments.', 415);
            $name = basename(str_replace('\\', '/', (string)($batch['name'][$i] ?? 'media')));
            $name = preg_replace('/[\x00-\x1F\x7F]/u', '', $name) ?: 'media';
            $name = preg_replace('/^(.{0,255}).*$/us', '$1', $name) ?: 'media';
            $prepared[] = ['tmp' => $tmp, 'name' => $name, 'mime' => $mime, 'size' => $size];
        }
        foreach ($prepared as &$item) {
            $item['stored'] = bin2hex(random_bytes(24)) . '.' . $allowedBatch[$item['mime']];
            $destination = $root . '/' . $item['stored'];
            if (!move_uploaded_file($item['tmp'], $destination)) throw new RuntimeException('Unable to store one of the selected media files.');
            $storedPaths[] = $destination;
            $item['path'] = 'storage/attachments/brand-' . current_brand_id() . '/' . $item['stored'];
        }
        unset($item);

        $expires = $row['retention_seconds'] ? gmdate('Y-m-d H:i:s', time() + (int)$row['retention_seconds']) : null;
        $createdAt = gmdate('Y-m-d H:i:s');
        $messageBody = $body !== '' ? $body : 'Media message';
        $pdo = db();
        $pdo->beginTransaction();
        $st = $pdo->prepare('INSERT INTO messages(brand_id,chat_id,sender_id,type,body,reply_to_message_id,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?)');
        $st->execute([current_brand_id(),$chat, $user['id'], 'attachment', $messageBody, $reply ?: null, $expires, $createdAt]);
        $messageId = (int)$pdo->lastInsertId();
        $attachmentInsert = $pdo->prepare('INSERT INTO message_attachments(brand_id,message_id,original_filename,stored_filename,storage_path,thumbnail_filename,thumbnail_path,mime_type,file_size,width,height,duration_seconds,download_policy,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
        $attachmentIds = [];
        foreach ($prepared as $item) {
            $attachmentInsert->execute([current_brand_id(),$messageId, $item['name'], $item['stored'], $item['path'], null, null, $item['mime'], $item['size'], null, null, null, $policy, $createdAt]);
            $attachmentIds[] = (int)$pdo->lastInsertId();
        }
        $pdo->prepare('UPDATE chat_user_states SET hidden=0,updated_at=UTC_TIMESTAMP() WHERE chat_id=? AND brand_id=? AND user_id=?')->execute([$chat, current_brand_id(), $user['id']]);
        $pdo->commit();

        try {
            create_chat_notifications($chat, (int)$user['id'], (string)$user['name'], $body !== '' ? $body : 'Sent you media', $messageId);
        } catch (Throwable $e) {
            error_log('Batch media notification creation failed for message ' . $messageId . ': ' . $e->getMessage());
        }

        $attachments = [];
        foreach ($prepared as $index => $item) {
            $attachments[] = [
                'id' => $attachmentIds[$index],
                'name' => $item['name'],
                'mime_type' => $item['mime'],
                'file_size' => $item['size'],
                'thumbnail_available' => false,
                'width' => null,
                'height' => null,
                'duration_seconds' => null,
                'download_policy' => $policy
            ];
        }
        out(['message' => [
            'id' => $messageId,
            'chat_id' => $chat,
            'sender_id' => (int)$user['id'],
            'sender_name' => $user['name'],
            'type' => 'attachment',
            'body' => $messageBody,
            'reply_to_message_id' => $reply ?: null,
            'created_at' => $createdAt,
            'attachments' => $attachments,
            'attachment' => $attachments[0] ?? null
        ]], 201);
    } catch (Throwable $e) {
        if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
        foreach ($storedPaths as $storedPath) @unlink($storedPath);
        if ($e instanceof RuntimeException) throw $e;
        error_log('Batch media message creation failed: ' . $e->getMessage());
        fail('Unable to send media. Please retry.', 500);
    }
}

if (!isset($_FILES['file']) || !is_array($_FILES['file'])) fail('No media file was received.', 413);
$file = $_FILES['file'];
$fileError = (int)($file['error'] ?? UPLOAD_ERR_NO_FILE);
if ($fileError !== UPLOAD_ERR_OK) fail(cloudcomai_upload_error_message($fileError), $fileError === UPLOAD_ERR_INI_SIZE || $fileError === UPLOAD_ERR_FORM_SIZE ? 413 : 400);
if (!isset($file['tmp_name']) || !is_string($file['tmp_name']) || !is_uploaded_file($file['tmp_name'])) fail('The server did not receive a valid uploaded media file.', 400);
$maxBytes = 60 * 1024 * 1024;
if ((int)$file['size'] <= 0 || (int)$file['size'] > $maxBytes) fail('File must be between 1 byte and 60 MB');
$originalFilename = trim((string)($_POST['original_filename'] ?? $file['name'] ?? 'attachment'));
$originalFilename = basename(str_replace('\\', '/', $originalFilename));
$originalFilename = preg_replace('/[\x00-\x1F\x7F]/u', '', $originalFilename) ?: 'attachment';
$originalFilename = preg_replace('/^(.{0,255}).*$/us', '$1', $originalFilename) ?: 'attachment';

$allowed = [
 'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif',
 'audio/mpeg' => 'mp3', 'audio/mp4' => 'm4a', 'audio/x-m4a' => 'm4a', 'audio/aac' => 'aac',
 'audio/wav' => 'wav', 'audio/x-wav' => 'wav', 'audio/ogg' => 'ogg', 'audio/webm' => 'webm', 'audio/3gpp' => '3gp',
 'video/mp4' => 'mp4', 'video/quicktime' => 'mov', 'video/webm' => 'webm', 'video/3gpp' => '3gp'
];
$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = $finfo->file($file['tmp_name']);
if (!isset($allowed[$mime])) fail("File type is not allowed. Detected MIME type: {$mime}", 415);
$messageType = 'attachment';
if ($requestedType === 'voice') {
 $originalExtension = strtolower((string)pathinfo((string)$file['name'], PATHINFO_EXTENSION));
 if (!str_starts_with($mime, 'audio/') && $mime !== 'video/webm' && !($mime === 'video/mp4' && in_array($originalExtension, ['m4a','aac'], true))) fail("Voice messages must contain audio. Detected MIME type: {$mime}", 415);
 $messageType = 'voice';
} elseif ($requestedType === 'video') {
 if (!str_starts_with($mime, 'video/')) fail("Video messages must contain video. Detected MIME type: {$mime}", 415);
 $messageType = 'video';
} elseif ($requestedType !== 'attachment') {
 fail('Invalid attachment message type');
}

if ($reply) {
 if ($reply <= (int)$row['cleared_through_message_id']) fail('Invalid reply target');
 $r = db()->prepare('SELECT m.id FROM messages m LEFT JOIN message_user_states mus ON mus.message_id=m.id AND mus.brand_id=m.brand_id AND mus.user_id=? WHERE m.brand_id=? AND m.id=? AND m.chat_id=? AND m.deleted_for_everyone=0 AND COALESCE(mus.hidden,0)=0 AND (m.expires_at IS NULL OR m.expires_at>UTC_TIMESTAMP())');
 $r->execute([$user['id'], current_brand_id(), $reply, $chat]);
 if (!$r->fetch()) fail('Invalid reply target');
}

$root = dirname(__DIR__) . '/storage/attachments/brand-' . current_brand_id();
if (!is_dir($root) && !mkdir($root, 0750, true)) fail('Unable to prepare attachment storage. Check that backend/storage/attachments exists or can be created.', 500);
if (!is_writable($root)) fail('Attachment storage is not writable. Grant the PHP/web-server user write permission to backend/storage/attachments.', 500);
$stored = bin2hex(random_bytes(24)) . '.' . $allowed[$mime];
$path = $root . '/' . $stored;
if (!move_uploaded_file($file['tmp_name'], $path)) fail('The server received the media but could not store it. Check attachment directory permissions.', 500);

$thumbnailFilename = null;
$thumbnailPath = null;
$width = isset($_POST['video_width']) ? max(0, (int)$_POST['video_width']) : null;
$height = isset($_POST['video_height']) ? max(0, (int)$_POST['video_height']) : null;
$duration = isset($_POST['video_duration_seconds']) ? max(0, (float)$_POST['video_duration_seconds']) : null;
if ($messageType === 'video') {
    $thumbnailFile = $_FILES['thumbnail'] ?? null;
    if (is_array($thumbnailFile) && ($thumbnailFile['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_OK && (int)$thumbnailFile['size'] > 0 && (int)$thumbnailFile['size'] <= 2 * 1024 * 1024) {
        $thumbnailMime = (new finfo(FILEINFO_MIME_TYPE))->file($thumbnailFile['tmp_name']);
        if (in_array($thumbnailMime, ['image/jpeg','image/png','image/webp'], true)) {
            $thumbnailFilename = bin2hex(random_bytes(24)) . '.jpg';
            $thumbnailPath = $root . '/' . $thumbnailFilename;
            if (!move_uploaded_file($thumbnailFile['tmp_name'], $thumbnailPath)) { $thumbnailFilename = null; $thumbnailPath = null; }
        }
    }
    if (!$thumbnailPath && function_exists('shell_exec')) {
        $ffmpeg = trim((string)shell_exec('command -v ffmpeg 2>/dev/null'));
        if ($ffmpeg !== '') {
            $thumbnailFilename = bin2hex(random_bytes(24)) . '.jpg';
            $thumbnailPath = $root . '/' . $thumbnailFilename;
            $command = escapeshellarg($ffmpeg) . ' -y -ss 0.1 -i ' . escapeshellarg($path) . ' -frames:v 1 -vf ' . escapeshellarg('scale=min(640,iw):-2') . ' -q:v 5 ' . escapeshellarg($thumbnailPath) . ' 2>/dev/null';
            shell_exec($command);
            if (!is_file($thumbnailPath) || (int)filesize($thumbnailPath) <= 0) { @unlink($thumbnailPath); $thumbnailFilename = null; $thumbnailPath = null; }
        }
    }
    if ($thumbnailPath && (($size = @getimagesize($thumbnailPath)) !== false)) { $thumbnailWidth = (int)$size[0]; $thumbnailHeight = (int)$size[1]; if (!$width) $width = $thumbnailWidth; if (!$height) $height = $thumbnailHeight; }
}

$expires = $row['retention_seconds'] ? gmdate('Y-m-d H:i:s', time() + (int)$row['retention_seconds']) : null;
$createdAt = gmdate('Y-m-d H:i:s');
$defaultBody = $messageType === 'voice' ? 'Voice message' : ($messageType === 'video' ? 'Video message' : 'Attachment');
$messageBody = $body !== '' ? $body : $defaultBody;
$pdo = db();
try {
 $pdo->beginTransaction();
 $st = $pdo->prepare('INSERT INTO messages(brand_id,chat_id,sender_id,type,body,reply_to_message_id,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?)');
 $st->execute([current_brand_id(),$chat,$user['id'],$messageType,$messageBody,$reply ?: null,$expires,$createdAt]);
 $messageId = (int)$pdo->lastInsertId();
 $st = $pdo->prepare('INSERT INTO message_attachments(brand_id,message_id,original_filename,stored_filename,storage_path,thumbnail_filename,thumbnail_path,mime_type,file_size,width,height,duration_seconds,download_policy,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
 $st->execute([current_brand_id(),$messageId, $originalFilename, $stored, 'storage/attachments/brand-' . current_brand_id() . '/' . $stored, $thumbnailFilename, $thumbnailPath ? 'storage/attachments/brand-' . current_brand_id() . '/' . $thumbnailFilename : null, $mime, (int)$file['size'], $width ?: null, $height ?: null, $duration ?: null, $policy, $createdAt]);
 $attachmentId = (int)$pdo->lastInsertId();
 $pdo->prepare('UPDATE chat_user_states SET hidden=0,updated_at=UTC_TIMESTAMP() WHERE brand_id=? AND chat_id=? AND user_id=?')->execute([current_brand_id(),$chat, $user['id']]);
 $pdo->commit();
} catch (Throwable $e) {
 if ($pdo->inTransaction()) $pdo->rollBack();
 @unlink($path);
 if ($thumbnailPath) @unlink($thumbnailPath);
 error_log('Media message creation failed: ' . $e->getMessage());
 fail('Unable to send media. The file was uploaded but the chat message could not be saved.', 500);
}

try {
 create_chat_notifications($chat, (int)$user['id'], (string)$user['name'], $messageType === 'voice' ? 'Voice message' : ($messageType === 'video' ? 'Video message' : ($body !== '' ? $body : 'Sent you an attachment')), $messageId);
} catch (Throwable $e) {
 error_log('Media notification creation failed for message ' . $messageId . ': ' . $e->getMessage());
}

out(['message' => [
 'id' => $messageId, 'chat_id' => $chat, 'sender_id' => (int)$user['id'], 'sender_name' => $user['name'],
 'type' => $messageType, 'body' => $messageBody, 'reply_to_message_id' => $reply ?: null, 'created_at' => $createdAt,
 'attachment' => ['id' => $attachmentId, 'name' => $originalFilename, 'mime_type' => $mime, 'file_size' => (int)$file['size'], 'thumbnail_available' => (bool)$thumbnailPath, 'width' => $width, 'height' => $height, 'duration_seconds' => $duration, 'download_policy' => $policy]
]], 201);
