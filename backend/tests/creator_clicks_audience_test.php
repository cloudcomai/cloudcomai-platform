<?php
declare(strict_types=1);

$root = dirname(__DIR__, 2);
$api = file_get_contents($root . '/backend/api/creator_clicks.php');
$media = file_get_contents($root . '/backend/api/creator_clicks_media.php');
$worker = file_get_contents($root . '/backend/cron/creator_clicks_cleanup.php');
$migration = file_get_contents($root . '/backend/database/migrations/038_creator_clicks_integrity.sql');
require_once $root . '/backend/lib/media_upload.php';

function require_contains(string $source, string $needle, string $message): void {
    if (!str_contains($source, $needle)) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
}

require_contains($api, 'p.audience="public"', 'Discover must return public posts only');
require_contains($api, 'p.audience IN ("public","followers")', 'Following must exclude private posts');
require_contains($api, 'p.audience="followers" AND EXISTS', 'Profile history must gate follower-only posts');
require_contains($api, 'function cc_authorized_post', 'Write actions must share server-side post authorization');
require_contains($api, 'parent_comment_id IS NULL AND deleted_at IS NULL', 'Replies must target an active top-level comment on the same post');
require_contains($api, 'INSERT INTO creator_clicks_comments(brand_id,post_id,parent_comment_id,author_id,body)', 'Creator Clicks replies must be stored in the dedicated comment table');
require_contains($api, 'media_manifest,audience,reaction_policy,comment_policy,share_policy,save_policy', 'Publishing must persist audience and all four independent interaction policies');
require_contains($api, 'cc_interaction_allowed($post', 'Interaction policies must be enforced server-side');
require_contains($media, 'audience', 'Protected media query must include audience');
require_contains($media, 'isFollower', 'Protected media must check approved follower status');
require_contains($migration, 'uq_creator_clicks_one_pending_request', 'Pending follow requests must be unique');
require_contains($worker, 'DELETE FROM creator_clicks_saved_posts', 'Retention worker must clean saved references');
require_contains($worker, 'DELETE FROM creator_clicks_comments', 'Retention worker must clean comments');
require_contains($api, '$totalMediaBytes > 250 * 1024 * 1024', 'Mixed media posts must enforce the 250 MB combined limit');
require_contains($api, '$hasImage = count(array_filter($files', 'Mixed image and video posts must be accepted');
if (strpos($api, 'count($mediaInput) > 3') !== false) {
    throw new RuntimeException('Creator Clicks must not impose a fixed media count limit');
}
require_contains($api, 'cloudcomai_video_duration_seconds($path, $mime)', 'Publishing must re-verify duration from stored file bytes');
require_contains($api, '$duration > 60', 'Publishing must enforce the 60-second video limit');
require_contains(file_get_contents($root . '/backend/api/creator_clicks_media_upload.php'), 'cloudcomai_video_duration_seconds($tmp, $mime)', 'Upload must validate duration without requiring ffprobe for MP4/MOV');

$makeMp4 = static function (int $seconds): string {
    $payload = "\x00\x00\x00\x00" . pack('N', 0) . pack('N', 0) . pack('N', 1000) . pack('N', $seconds * 1000);
    $mvhd = pack('N', strlen($payload) + 8) . 'mvhd' . $payload;
    $moov = pack('N', strlen($mvhd) + 8) . 'moov' . $mvhd;
    $ftypPayload = 'isom' . pack('N', 0x200) . 'isom';
    $ftyp = pack('N', strlen($ftypPayload) + 8) . 'ftyp' . $ftypPayload;
    $path = tempnam(sys_get_temp_dir(), 'cc-video-');
    if ($path === false || file_put_contents($path, $ftyp . $moov) === false) {
        throw new RuntimeException('Unable to create MP4 duration fixture');
    }
    return $path;
};
foreach ([59 => 59.0, 60 => 60.0, 61 => 61.0] as $seconds => $expected) {
    $fixture = $makeMp4($seconds);
    try {
        $actual = cloudcomai_video_duration_seconds($fixture, 'video/mp4');
        if ($actual === null || abs($actual - $expected) > 0.001) {
            throw new RuntimeException("MP4 duration parser failed for {$seconds}-second fixture");
        }
        if (($actual > 60) !== ($seconds > 60)) {
            throw new RuntimeException("60-second validation boundary failed for {$seconds}-second fixture");
        }
    } finally {
        @unlink($fixture);
    }
}


if (preg_match('/(?:INSERT|UPDATE|DELETE)\s+(?:INTO\s+)?(?:messages|chats|stories|notifications)\b/i', $api . $worker)) {
    fwrite(STDERR, "FAIL: Creator Clicks implementation must not mutate Chat, Moments or notification storage\n");
    exit(1);
}
require_contains($api, 'profile_visibility', 'Private Creator Clicks profiles must be enforced by the API');
require_contains($api, 'follower_list_visibility', 'Follower-list visibility must be configurable and enforced');
require_contains($api, 'WHERE n.brand_id=? AND n.recipient_id=?', 'Creator Clicks notifications must be scoped to the active brand and recipient');
require_contains($api, 'creator_clicks_notifications(brand_id,recipient_id,actor_id', 'Notification writes must include brand_id');
require_contains($api, 'WHERE r.brand_id=? AND r.post_id=?', 'Reaction details must be scoped to the active brand and post');
require_contains($media, 'profile_visibility', 'Post media must enforce private profile visibility');
require_contains(file_get_contents($root . '/backend/api/creator_clicks_profile_media.php'), 'WHERE brand_id=? AND follower_id=? AND creator_id=?', 'Private profile media must require a same-brand approved follow');
require_contains(file_get_contents($root . '/backend/database/migrations/059_creator_clicks_profile_privacy.sql'), "profile_visibility ENUM('public','private')", 'Profile privacy migration must use its unique migration number');
require_contains(file_get_contents($root . '/backend/database/migrations/060_creator_clicks_notifications.sql'), 'UNIQUE KEY uq_creator_clicks_notifications_brand_dedupe (brand_id, dedupe_key)', 'Notification dedupe keys must be brand-scoped');

echo "Creator Clicks audience and interaction authorization checks passed.\n";
