<?php
declare(strict_types=1);

$root = dirname(__DIR__, 2);
$api = file_get_contents($root . '/backend/api/creator_clicks.php');
$media = file_get_contents($root . '/backend/api/creator_clicks_media.php');
$worker = file_get_contents($root . '/backend/cron/creator_clicks_cleanup.php');
$migration = file_get_contents($root . '/backend/database/migrations/038_creator_clicks_integrity.sql');

function require_match(string $source, string $pattern, string $message): void {
    if (!preg_match($pattern, $source)) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
}

require_match($api, "/p\\.audience='public'/", 'Discover must return public posts only');
require_match($api, "/p\\.audience IN \\('public','followers'\\)/", 'Following must exclude private posts');
require_match($api, "/p\\.audience='followers' AND EXISTS/", 'Profile history must gate follower-only posts');
require_match($api, "/function cc_authorized_post/", 'Write actions must share server-side post authorization');
require_match($api, "/cc_interaction_allowed\\(\\$post,'reaction'\\)/", 'Reaction policy must be enforced');
require_match($api, "/cc_interaction_allowed\\(\\$post,'comment'\\)/", 'Comment policy must be enforced');
require_match($api, "/cc_interaction_allowed\\(\\$post,'share'\\)/", 'Share policy must be enforced');
require_match($api, "/cc_interaction_allowed\\(\\$post,'save'\\)/", 'Save policy must be enforced');
require_match($media, "/\\$audience === 'followers' && \\$isFollower/", 'Protected media must check current follower status');
require_match($migration, "/uq_creator_clicks_one_pending_request/", 'Pending follow requests must be unique');
require_match($worker, "/DELETE FROM creator_clicks_saved_posts/", 'Retention worker must clean saved references');
require_match($worker, "/DELETE FROM creator_clicks_comments/", 'Retention worker must clean comments');
if (preg_match('/(?:INSERT|UPDATE|DELETE)\\s+(?:INTO\\s+)?(?:messages|chats|stories|notifications)\\b/i', $api . $worker)) {
    fwrite(STDERR, "FAIL: Creator Clicks implementation must not mutate Chat, Moments or notification storage\n");
    exit(1);
}
echo "Creator Clicks audience and interaction authorization checks passed.\n";
