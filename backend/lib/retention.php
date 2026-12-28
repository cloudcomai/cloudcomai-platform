<?php
declare(strict_types=1);

function cleanup_expired_content(PDO $pdo, string $backendRoot, int $batchSize = 500, int $maxBatches = 100, bool $dryRun = false): array {
    $batchSize = max(1, min(1000, $batchSize));
    $brandId = current_brand_id();
    $counts = ['brand_id'=>$brandId,'mode'=>$dryRun ? 'dry-run' : 'delete', 'messages'=>0, 'attachments'=>0, 'attachment_bytes'=>0, 'files'=>0, 'file_failures'=>0, 'queued_files'=>0, 'skipped'=>false];
    if ($dryRun) {
        $preview = $pdo->prepare("SELECT COUNT(DISTINCT m.id) AS messages, COUNT(ma.id) AS attachments, COALESCE(SUM(ma.file_size),0) AS attachment_bytes FROM messages m LEFT JOIN message_attachments ma ON ma.message_id=m.id AND ma.brand_id=m.brand_id WHERE m.brand_id=? AND m.expires_at IS NOT NULL AND m.expires_at<=UTC_TIMESTAMP()");
        $preview->execute([$brandId]);
        $row = $preview->fetch();
        $counts['messages'] = (int)($row['messages'] ?? 0);
        $counts['attachments'] = (int)($row['attachments'] ?? 0);
        $counts['attachment_bytes'] = (int)($row['attachment_bytes'] ?? 0);
        $queued = $pdo->prepare('SELECT COUNT(*) FROM file_cleanup_queue WHERE brand_id=?');
        $queued->execute([$brandId]);
        $counts['queued_files'] = (int)$queued->fetchColumn();
        return $counts;
    }
    $lockName = substr((string)$pdo->query('SELECT DATABASE()')->fetchColumn(), 0, 40) . ':retention:' . $brandId;
    $lock = $pdo->prepare('SELECT GET_LOCK(?,0)');
    $lock->execute([$lockName]);
    if (!(int)$lock->fetchColumn()) { $counts['skipped'] = true; return $counts; }
    try {
        for ($batch=0; $batch<$maxBatches; $batch++) {
            $pdo->beginTransaction();
            $select = $pdo->prepare("SELECT id,chat_id,type,body FROM messages WHERE brand_id=? AND expires_at IS NOT NULL AND expires_at<=UTC_TIMESTAMP() ORDER BY expires_at,id LIMIT $batchSize FOR UPDATE");
            $select->execute([$brandId]);
            $rows = $select->fetchAll();
            if (!$rows) { $pdo->commit(); break; }
            $ids = array_column($rows, 'id');
            $marks = implode(',', array_fill(0, count($ids), '?'));
            $execute = static function(string $sql, array $parameters) use ($pdo): void { $pdo->prepare($sql)->execute($parameters); };
            $attachmentStats = $pdo->prepare("SELECT COUNT(*) AS attachments,COALESCE(SUM(file_size),0) AS attachment_bytes FROM message_attachments WHERE brand_id=? AND message_id IN ($marks)");
            $attachmentStats->execute(array_merge([$brandId],$ids));
            $stats = $attachmentStats->fetch();
            $counts['attachments'] += (int)($stats['attachments'] ?? 0);
            $counts['attachment_bytes'] += (int)($stats['attachment_bytes'] ?? 0);
            $execute("INSERT IGNORE INTO file_cleanup_queue(brand_id,storage_path) SELECT brand_id,storage_path FROM message_attachments WHERE brand_id=? AND message_id IN ($marks)", array_merge([$brandId],$ids));
            $execute("DELETE FROM attachment_download_requests WHERE brand_id=? AND attachment_id IN (SELECT id FROM message_attachments WHERE brand_id=? AND message_id IN ($marks))", array_merge([$brandId,$brandId],$ids));
            $execute("DELETE FROM message_attachments WHERE brand_id=? AND message_id IN ($marks)", array_merge([$brandId],$ids));
            $execute("DELETE q FROM notification_delivery_queue q INNER JOIN notification_history n ON n.id=q.notification_id AND n.brand_id=q.brand_id WHERE q.brand_id=? AND n.brand_id=? AND CAST(JSON_UNQUOTE(JSON_EXTRACT(n.data_json,'$.message_id')) AS UNSIGNED) IN ($marks)", array_merge([$brandId,$brandId],$ids));
            $execute("DELETE FROM notification_history WHERE brand_id=? AND CAST(JSON_UNQUOTE(JSON_EXTRACT(data_json,'$.message_id')) AS UNSIGNED) IN ($marks)", array_merge([$brandId],$ids));
            $execute("DELETE FROM message_user_states WHERE brand_id=? AND message_id IN ($marks)", array_merge([$brandId],$ids));
            $execute("DELETE FROM message_read_receipts WHERE brand_id=? AND message_id IN ($marks)", array_merge([$brandId],$ids));
            $execute("DELETE FROM message_mentions WHERE brand_id=? AND message_id IN ($marks)", array_merge([$brandId],$ids));
            // Keep idempotency tombstones after message expiry so late retries cannot
            // create a second message with a previously accepted client request key.
            $execute("UPDATE message_send_requests SET message_id=NULL WHERE brand_id=? AND message_id IN ($marks)", array_merge([$brandId],$ids));
            // Moderation reports outlive expired message content; keep the report and incident key.
            $execute("UPDATE public_chat_reports SET message_id=NULL WHERE brand_id=? AND message_id IN ($marks)", array_merge([$brandId],$ids));
            $execute("DELETE FROM saved_messages WHERE brand_id=? AND message_id IN ($marks)", array_merge([$brandId],$ids));
            foreach ($rows as $row) {
                if ($row['type'] !== 'poll') continue;
                $pollId = (int)(json_decode((string)$row['body'], true)['poll_id'] ?? 0);
                $execute('DELETE v FROM poll_votes v INNER JOIN polls p ON p.id=v.poll_id AND p.brand_id=v.brand_id WHERE p.brand_id=? AND p.id=? AND p.chat_id=?', [$brandId,$pollId,$row['chat_id']]);
                $execute('DELETE o FROM poll_options o INNER JOIN polls p ON p.id=o.poll_id AND p.brand_id=o.brand_id WHERE p.brand_id=? AND p.id=? AND p.chat_id=?', [$brandId,$pollId,$row['chat_id']]);
                $execute('DELETE FROM polls WHERE brand_id=? AND id=? AND chat_id=?', [$brandId,$pollId,$row['chat_id']]);
            }
            $execute("INSERT IGNORE INTO message_deletions(brand_id,message_id,chat_id) SELECT brand_id,id,chat_id FROM messages WHERE brand_id=? AND id IN ($marks)", array_merge([$brandId],$ids));
            $execute("UPDATE messages SET reply_to_message_id=NULL,edited_at=UTC_TIMESTAMP() WHERE brand_id=? AND reply_to_message_id IN ($marks)", array_merge([$brandId],$ids));
            $execute("DELETE FROM messages WHERE brand_id=? AND id IN ($marks)", array_merge([$brandId],$ids));
            $pdo->commit();
            $counts['messages'] += count($rows);
        }
        $storageRoot = realpath($backendRoot . '/storage/attachments');
        $pathQuery = $pdo->prepare('SELECT storage_path FROM file_cleanup_queue WHERE brand_id=? ORDER BY attempts,created_at LIMIT 5000');
        $pathQuery->execute([$brandId]);
        $paths = $pathQuery->fetchAll(PDO::FETCH_COLUMN);
        foreach ($paths as $relative) {
            try {
                if (!brand_attachment_path_is_current((string)$relative)) throw new RuntimeException('Attachment path does not belong to the active brand');
                $path = $backendRoot . '/' . $relative;
                $resolved = realpath($path);
                if ($resolved !== false && (!$storageRoot || !str_starts_with($resolved, $storageRoot . DIRECTORY_SEPARATOR))) throw new RuntimeException('Attachment path is outside storage');
                if ((file_exists($path) || is_link($path)) && !@unlink($path)) throw new RuntimeException('Unable to remove attachment file');
                $pdo->prepare('DELETE FROM file_cleanup_queue WHERE brand_id=? AND storage_path=?')->execute([$brandId,$relative]);
                $counts['files']++;
            } catch (Throwable $error) {
                $pdo->prepare('UPDATE file_cleanup_queue SET attempts=attempts+1,last_error=? WHERE brand_id=? AND storage_path=?')->execute([substr($error->getMessage(),0,255),$brandId,$relative]);
                $counts['file_failures']++;
            }
        }
        $pdo->prepare('UPDATE live_locations SET active=0 WHERE brand_id=? AND expires_at<=UTC_TIMESTAMP() AND active=1')->execute([$brandId]);
        $pdo->prepare('UPDATE stories SET deleted_at=UTC_TIMESTAMP(),content="" WHERE brand_id=? AND expires_at<=UTC_TIMESTAMP() AND deleted_at IS NULL')->execute([$brandId]);
        $pdo->prepare('UPDATE calls SET status="missed",updated_at=UTC_TIMESTAMP() WHERE brand_id=? AND status="ringing" AND expires_at<=UTC_TIMESTAMP()')->execute([$brandId]);
        $pdo->beginTransaction();
        $pdo->prepare('DELETE v FROM poll_votes v INNER JOIN polls p ON p.id=v.poll_id AND p.brand_id=v.brand_id WHERE p.brand_id=? AND p.closes_at<=UTC_TIMESTAMP()')->execute([$brandId]);
        $pdo->prepare('DELETE o FROM poll_options o INNER JOIN polls p ON p.id=o.poll_id AND p.brand_id=o.brand_id WHERE p.brand_id=? AND p.closes_at<=UTC_TIMESTAMP()')->execute([$brandId]);
        $pdo->prepare('DELETE FROM polls WHERE brand_id=? AND closes_at<=UTC_TIMESTAMP()')->execute([$brandId]);
        $pdo->commit();
        $pdo->prepare('DELETE sd FROM user_session_devices sd INNER JOIN user_sessions s ON s.id=sd.session_id AND s.brand_id=sd.brand_id WHERE sd.brand_id=? AND s.brand_id=? AND s.expires_at<UTC_TIMESTAMP()-INTERVAL 30 DAY')->execute([$brandId,$brandId]);
        $pdo->prepare('DELETE FROM user_sessions WHERE brand_id=? AND expires_at<UTC_TIMESTAMP()-INTERVAL 30 DAY')->execute([$brandId]);
        $queued = $pdo->prepare('SELECT COUNT(*) FROM file_cleanup_queue WHERE brand_id=?');
        $queued->execute([$brandId]);
        $counts['queued_files'] = (int)$queued->fetchColumn();
        return $counts;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    } finally {
        $pdo->prepare('SELECT RELEASE_LOCK(?)')->execute([$lockName]);
    }
}
