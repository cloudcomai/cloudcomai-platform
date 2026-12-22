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
$privacyMigration = file_get_contents($root . '/backend/database/migrations/042_creator_clicks_profile_privacy.sql');
require_contains($privacyMigration, "profile_visibility ENUM('public','private')", 'Profile privacy must use an isolated Creator Clicks enum');
require_contains($privacyMigration, "follower_list_visibility ENUM('owner','followers','public')", 'Follower-list visibility must be configurable');
require_contains($api, "action === 'update_profile_privacy'", 'Profile privacy settings must be writable through the Creator Clicks API');
require_contains($api, "profile_visibility'] === 'private'", 'Private profiles must be hidden from non-followers');
require_contains($api, "This follower list is private", 'Follower-list visibility must be enforced by the backend');
require_contains($api, 'cc_blocked($pdo,$userId,$ownerId)', 'Blocked accounts must not access another Creator Clicks follower list even when it is public');
require_contains(file_get_contents($root . '/backend/api/creator_clicks_profile_media.php'), 'if ($visibility === \'private\')', 'Private profile media must require an approved follower relationship');
require_contains($media, "profile_visibility", 'Post media delivery must load profile privacy');
require_contains($media, "Creator Clicks media is unavailable", 'Private profile media must be blocked for non-followers');
require_contains($api, "c.profile_visibility=\"public\"", 'Discover must exclude private creator profiles');
require_contains($api, '$profileAllowed=$owner', 'Saved posts must recheck private profile visibility');
require_contains($api, 'p.audience IN ("public","followers")', 'Following must exclude private posts');
require_contains($api, 'p.audience="followers" AND EXISTS', 'Profile history must gate follower-only posts');
require_contains($api, 'function cc_authorized_post', 'Write actions must share server-side post authorization');
require_contains($api, "\$postRow['profile_visibility'] ?? 'public'", 'Reactions must enforce private-profile visibility in addition to post audience');
require_contains($api, "\$post['profile_visibility'] ?? 'public'", 'View tracking must enforce private-profile visibility in addition to post audience');
require_contains($api, 'parent_comment_id IS NULL AND deleted_at IS NULL', 'Replies must target an active top-level comment on the same post');
require_contains($api, 'INSERT INTO creator_clicks_comments(post_id,parent_comment_id,author_id,body)', 'Creator Clicks replies must be stored in the dedicated comment table');
require_contains($api, 'media_manifest,audience,reaction_policy,comment_policy,share_policy,save_policy', 'Publishing must persist audience and all four independent interaction policies');
require_contains($api, 'cc_interaction_allowed($post', 'Interaction policies must be enforced server-side');
require_contains($media, 'audience', 'Protected media query must include audience');
require_contains($media, 'isFollower', 'Protected media must check approved follower status');
require_contains($migration, 'uq_creator_clicks_one_pending_request', 'Pending follow requests must be unique');
require_contains($worker, 'DELETE FROM creator_clicks_saved_posts', 'Retention worker must clean saved references');
require_contains($worker, 'DELETE FROM creator_clicks_comments', 'Retention worker must clean comments');
require_contains($api, 'count($mediaInput) > 3', 'Video posts must accept up to three videos');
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


if (preg_match('/(?:INSERT|UPDATE|DELETE)\s+(?:INTO\s+)?(?<![a-z0-9_])(?:messages|chats|stories|notifications)\b/i', $api . $worker)) {
    fwrite(STDERR, "FAIL: Creator Clicks implementation must not mutate Chat, Moments or notification storage\n");
    exit(1);
}
require_contains($api, "action === 'notifications'", 'Creator Clicks inbox must read its own namespaced notification ledger');
require_contains($api, "action === 'mark_notifications_read'", 'Creator Clicks notifications must support owner-scoped read reconciliation');
require_contains($api, 'creator_clicks_notifications', 'Creator Clicks notification writes must use namespaced storage');
if (str_contains($api, 'post_body')) { fwrite(STDERR, "FAIL: Notification payload must not expose post content after audience/privacy changes\\n"); exit(1); }
require_contains($api, 'cc_notify($pdo', 'Creator Clicks event producers must use the dedicated notification helper');
require_contains($api, 'WHERE recipient_id=? AND id IN ($placeholders)', 'Read-state updates must be scoped to the authenticated notification recipient');
require_contains($api, "WHERE recipient_id=?')->execute([\$userId])", 'Mark-all-read must only update the authenticated recipient inbox');

require_contains($api, 'INNER JOIN users u ON u.id=n.actor_id AND u.account_status="active"', 'Unread counts must exclude notifications from inactive accounts just like the inbox');
require_contains($api, "SELECT COUNT(*) FROM creator_clicks_notifications n INNER JOIN users u ON u.id=n.actor_id AND u.account_status=\"active\" WHERE n.recipient_id=? AND n.read_at IS NULL", 'Inbox unread counts must use the same notification visibility filters as the inbox');
require_contains($api, "NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE (b.blocker_id=n.recipient_id", 'Inbox unread counts must exclude Creator Clicks-blocked actors');
require_contains($api, "NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.user_id=n.recipient_id", 'Inbox unread counts must exclude platform-blocked actors');
require_contains($api, "SELECT id,author_id FROM creator_clicks_comments WHERE id=? AND post_id=?", 'Replies must resolve the parent comment author as notification recipient');
require_contains($api, '$notificationRecipient=(int)$parentRow[\'author_id\']', 'Replies must notify the parent comment author rather than always notifying the post owner');
require_contains($api, "'follow-request:'.(int)\$requestRow['id'].':'.(string)\$requestRow['created_at']", 'Reopened follow requests must have a fresh notification dedupe identity');
require_contains($api, "'reaction:'.\$postId.':'.\$userId.':'.\$reaction", 'Distinct reaction changes must not be suppressed by a post/user-only dedupe key');
require_contains($api, "action === 'reaction_details'", 'Reaction details must have a dedicated read action');
require_contains($api, 'cc_authorized_post($pdo,$postId,$userId)', 'Reaction details must enforce the same post audience and block authorization as the post');
require_contains($api, 'r.user_id,r.reaction,r.updated_at', 'Reaction details must return only the public reaction identity fields');
require_contains($api, 'NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE (b.blocker_id=? AND b.blocked_id=r.user_id)', 'Reaction details must exclude creators blocked in either direction');
require_contains($api, 'NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.user_id=? AND b.blocked_user_id=r.user_id)', 'Reaction details must exclude platform-blocked reactors');
require_contains($api, '$identityVisibilitySql=', 'Reaction details must apply separate private-profile identity visibility rules');
require_contains($api, 'creator_clicks_follows f WHERE f.creator_id=r.user_id AND f.follower_id=?', 'Private reactor identity must be visible only to the reactor or an approved follower');
require_contains($api, "'counts'=>\$counts,'total'=>\$total,'limit'=>100", 'Reaction details must return aggregated visible counts and a bounded list');
echo "Creator Clicks audience, interaction and notification authorization checks passed.\n";