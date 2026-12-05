<?php
declare(strict_types=1);

/**
 * Synchronous, fail-closed moderation gateway.
 * Visual media is never moved into public application storage until the
 * self-hosted moderation service returns an explicit approved decision.
 */
function cloudcomai_moderate_visual_upload(string $tmpPath, string $mime, int $userId, string $surface): array
{
    global $config;
    if (!str_starts_with($mime, 'image/') && !str_starts_with($mime, 'video/')) {
        return ['decision' => 'approved', 'score' => 0.0, 'frames_checked' => 0];
    }

    $settings = $config['app']['media_moderation'] ?? [];
    $endpoint = rtrim((string)($settings['endpoint'] ?? ''), '/') . '/v1/moderate';
    $secret = (string)($settings['api_key'] ?? '');
    if ($endpoint === '/v1/moderate' || $secret === '' || !function_exists('curl_init')) {
        error_log('Media moderation unavailable: missing endpoint, API key, or PHP cURL.');
        fail('Media safety checks are temporarily unavailable. Your media was not published. Please try again later.', 503);
    }
    if (!is_file($tmpPath) || !is_readable($tmpPath)) {
        fail('Media safety checks could not read the uploaded file. Nothing was published.', 503);
    }

    $handle = curl_init($endpoint);
    $post = ['file' => new CURLFile($tmpPath, $mime, basename($tmpPath))];
    curl_setopt_array($handle, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $post,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $secret],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => (int)($settings['timeout_seconds'] ?? 240),
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);
    $body = curl_exec($handle);
    $status = (int)curl_getinfo($handle, CURLINFO_HTTP_CODE);
    $error = curl_error($handle);
    curl_close($handle);

    if (!is_string($body) || $status !== 200) {
        error_log('Media moderation request failed (' . $status . '): ' . $error);
        fail('Media safety checks could not be completed. Your media was not published.', 503);
    }
    $result = json_decode($body, true);
    $decision = is_array($result) ? (string)($result['decision'] ?? '') : '';
    if (!in_array($decision, ['approved', 'rejected', 'review'], true)) {
        error_log('Media moderation returned an invalid decision.');
        fail('Media safety checks returned an invalid result. Your media was not published.', 503);
    }

    // Audit logging is deliberately best-effort here; publication still depends
    // only on the signed, authenticated moderation response. The migration adds
    // a durable review/audit queue for deployments that enable database review.
    try {
        $pdo = db();
        $pdo->exec("CREATE TABLE IF NOT EXISTS media_moderation_events (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT UNSIGNED NOT NULL,
            surface VARCHAR(40) NOT NULL,
            mime_type VARCHAR(120) NOT NULL,
            decision ENUM('approved','rejected','review','error') NOT NULL,
            confidence DECIMAL(7,5) NULL,
            frames_checked INT UNSIGNED NOT NULL DEFAULT 0,
            model VARCHAR(80) NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_media_moderation_user_created (user_id, created_at),
            INDEX idx_media_moderation_decision_created (decision, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $insert = $pdo->prepare('INSERT INTO media_moderation_events (user_id,surface,mime_type,decision,confidence,frames_checked,model) VALUES (?,?,?,?,?,?,?)');
        $insert->execute([$userId, substr($surface,0,40), substr($mime,0,120), $decision, (float)($result['score'] ?? 0), (int)($result['frames_checked'] ?? 0), substr((string)($result['model'] ?? 'NudeNet'),0,80)]);
    } catch (Throwable $exception) {
        error_log('Media moderation audit insert failed: ' . $exception->getMessage());
    }

    if ($decision === 'rejected') {
        fail('This media appears to contain nudity or sexually explicit content and cannot be uploaded.', 422);
    }
    if ($decision === 'review') {
        // Fail closed until an authorized review workflow is configured.
        fail('This media needs a safety review before it can be shared. It has not been published.', 423);
    }
    return $result;
}
