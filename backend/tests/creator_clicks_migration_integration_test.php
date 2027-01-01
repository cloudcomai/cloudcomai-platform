<?php
declare(strict_types=1);

if (getenv('CLOUDCOMAI_RUN_DB_TESTS') !== '1') {
    fwrite(STDERR, "Set CLOUDCOMAI_RUN_DB_TESTS=1 to run the Creator Clicks MySQL migration integration test.\n");
    exit(1);
}

$password = getenv('CLOUDCOMAI_TEST_DB_PASSWORD') ?: '';
$admin = new PDO('mysql:host=127.0.0.1;charset=utf8mb4', 'root', $password, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$database = 'cloudcomai_creator_clicks_test_' . bin2hex(random_bytes(5));
$root = dirname(__DIR__);

function cc_migration_check(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

try {
    $admin->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $admin->exec("USE `$database`");
    $admin->exec(file_get_contents($root . '/database/fresh-install.sql'));

    foreach ([
        '033_creator_clicks.sql',
        '034_creator_clicks_lifecycle.sql',
        '035_creator_clicks_background_image.sql',
        '036_creator_clicks_recovery.sql',
        '037_creator_clicks_audience_permissions.sql',
    ] as $migration) {
        $admin->exec(file_get_contents($root . '/database/migrations/' . $migration));
    }

    $admin->exec("INSERT INTO users(id,user_id,name,email,password_hash,dob,gender,updated_at) VALUES
        (1,'creator','Creator','creator@example.test','not-exported','1990-01-01','Male',UTC_TIMESTAMP()),
        (2,'follower','Follower','follower@example.test','not-exported','1990-01-01','Female',UTC_TIMESTAMP()),
        (3,'requester','Requester','requester@example.test','not-exported','1990-01-01','Male',UTC_TIMESTAMP())");
    $admin->exec("INSERT INTO creator_clicks_profiles(user_id,channel_id,display_name,channel_name) VALUES
        (1,UUID(),'Creator','Creator Channel')");
    $admin->exec("INSERT INTO creator_clicks_posts(creator_id,content_type,body,created_at,feed_expires_at,expires_at)
        VALUES(1,'text','Existing public post',UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 1 DAY,UTC_TIMESTAMP()+INTERVAL 90 DAY)");

    // Legacy duplicate pending requests are deliberately seeded before 038.
    $admin->exec("INSERT INTO creator_clicks_follow_requests(follower_id,creator_id,status,created_at,updated_at) VALUES
        (2,1,'approved',UTC_TIMESTAMP(),UTC_TIMESTAMP()),
        (3,1,'pending',UTC_TIMESTAMP()-INTERVAL 2 MINUTE,UTC_TIMESTAMP()-INTERVAL 2 MINUTE),
        (3,1,'pending',UTC_TIMESTAMP()-INTERVAL 1 MINUTE,UTC_TIMESTAMP()-INTERVAL 1 MINUTE)");
    $chatCountBefore = (int)$admin->query('SELECT COUNT(*) FROM chats')->fetchColumn();
    $admin->exec(file_get_contents($root . '/database/migrations/038_creator_clicks_integrity.sql'));
    $admin->exec(file_get_contents($root . '/database/migrations/039_creator_clicks_comment_replies.sql'));
    $admin->exec(file_get_contents($root . '/database/migrations/040_creator_clicks_post_editing.sql'));
    $admin->exec(file_get_contents($root . '/database/migrations/041_creator_clicks_safety_controls.sql'));

    $approved = (int)$admin->query('SELECT COUNT(*) FROM creator_clicks_follows WHERE follower_id=2 AND creator_id=1')->fetchColumn();
    cc_migration_check($approved === 1, 'Approved follow requests were not reconciled into follower relationships');

    $pending = (int)$admin->query("SELECT COUNT(*) FROM creator_clicks_follow_requests WHERE follower_id=3 AND creator_id=1 AND status='pending'")->fetchColumn();
    $rejected = (int)$admin->query("SELECT COUNT(*) FROM creator_clicks_follow_requests WHERE follower_id=3 AND creator_id=1 AND status='rejected'")->fetchColumn();
    cc_migration_check($pending === 1 && $rejected === 1, 'Legacy duplicate pending requests were not deterministically deduplicated');

    $defaults = $admin->query('SELECT audience,reaction_policy,comment_policy,share_policy,save_policy FROM creator_clicks_posts WHERE id=1')->fetch(PDO::FETCH_ASSOC);
    cc_migration_check($defaults === ['audience'=>'public','reaction_policy'=>'everyone','comment_policy'=>'everyone','share_policy'=>'everyone','save_policy'=>'everyone'], 'Existing post permission defaults are not backward compatible');

    $profile = $admin->query('SELECT follow_policy FROM creator_clicks_profiles WHERE user_id=1')->fetchColumn();
    cc_migration_check($profile === 'instant', 'Existing channels must retain instant-follow defaults');

    $admin->exec("INSERT INTO creator_clicks_comments(post_id,author_id,body) VALUES(1,2,'A test comment')");
    $commentId = (int)$admin->lastInsertId();
    $admin->exec("INSERT INTO creator_clicks_comments(post_id,parent_comment_id,author_id,body) VALUES(1,$commentId,3,'A test reply')");
    $replyParent = (int)$admin->query('SELECT parent_comment_id FROM creator_clicks_comments WHERE body=\'A test reply\'')->fetchColumn();
    cc_migration_check($replyParent === $commentId, 'Threaded Creator Clicks replies must retain their top-level parent');
    $admin->exec("INSERT INTO creator_clicks_comment_reports(comment_id,reporter_id,reason) VALUES($commentId,3,'Spam')");
    $admin->exec('INSERT INTO creator_clicks_saved_posts(user_id,post_id) VALUES(2,1)');
    cc_migration_check((int)$admin->query('SELECT COUNT(*) FROM creator_clicks_comments')->fetchColumn() === 2, 'Comment storage was not created');
    cc_migration_check((int)$admin->query('SELECT COUNT(*) FROM creator_clicks_comment_reports')->fetchColumn() === 1, 'Comment report storage was not created');
    cc_migration_check((int)$admin->query('SELECT COUNT(*) FROM creator_clicks_saved_posts')->fetchColumn() === 1, 'Private Saved storage was not created');

    $duplicateRejected = false;
    try {
        $admin->exec("INSERT INTO creator_clicks_follow_requests(follower_id,creator_id,status) VALUES(3,1,'pending')");
    } catch (PDOException $error) {
        $duplicateRejected = (string)$error->getCode() === '23000';
    }
    cc_migration_check($duplicateRejected, 'Database did not reject a second active pending follow request');
    cc_migration_check((int)$admin->query('SELECT COUNT(*) FROM chats')->fetchColumn() === $chatCountBefore, 'Creator Clicks migrations changed Chat records');
    // The same Creator Clicks feature set can exist independently for TextTora accounts.
    $admin->exec("INSERT INTO users(user_id,name,email,password_hash,dob,gender,brand_id,updated_at) VALUES('text-creator','Text Creator','text-creator@example.test','not-exported','1990-01-01','Male',2,UTC_TIMESTAMP())");
    $textCreatorId=(int)$admin->lastInsertId();
    $admin->exec("INSERT INTO users(user_id,name,email,password_hash,dob,gender,brand_id,updated_at) VALUES('text-follower','Text Follower','text-follower@example.test','not-exported','1990-01-01','Female',2,UTC_TIMESTAMP())");
    $textFollowerId=(int)$admin->lastInsertId();
    $brandMigration=(string)file_get_contents($root.'/database/migrations/049_brand_scoped_creator_clicks.sql');
    $admin->exec($brandMigration);
    $admin->exec($brandMigration);
    $admin->exec(file_get_contents($root.'/database/migrations/059_creator_clicks_profile_privacy.sql'));
    $admin->exec(file_get_contents($root.'/database/migrations/060_creator_clicks_notifications.sql'));
    cc_migration_check((int)$admin->query("SELECT brand_id FROM creator_clicks_profiles WHERE user_id=1")->fetchColumn()===1,'Legacy Creator Clicks profiles must be backfilled to CloudComAI.');
    $privacyDefaults=$admin->query('SELECT profile_visibility,follower_list_visibility FROM creator_clicks_profiles WHERE user_id=1 AND brand_id=1')->fetch(PDO::FETCH_ASSOC);
    cc_migration_check($privacyDefaults===['profile_visibility'=>'public','follower_list_visibility'=>'owner'],'Existing channels must retain backward-compatible privacy defaults.');
    $admin->exec("INSERT INTO creator_clicks_notifications(brand_id,recipient_id,actor_id,event_type,dedupe_key) VALUES(1,2,3,'new_follower','same-key'),(2,$textFollowerId,$textCreatorId,'new_follower','same-key')");
    cc_migration_check((int)$admin->query("SELECT COUNT(*) FROM creator_clicks_notifications WHERE dedupe_key='same-key'")->fetchColumn()===2,'Notification dedupe must be isolated per brand.');
    $crossBrandNotificationRejected=false;
    try{$admin->exec("INSERT INTO creator_clicks_notifications(brand_id,recipient_id,actor_id,event_type,dedupe_key) VALUES(1,2,$textCreatorId,'new_follower','cross-brand')");}catch(PDOException $error){$crossBrandNotificationRejected=true;}
    cc_migration_check($crossBrandNotificationRejected,'Creator Clicks notifications must reject cross-brand actors.');

    cc_migration_check((int)$admin->query("SELECT brand_id FROM creator_clicks_posts WHERE id=1")->fetchColumn()===1,'Legacy Creator Clicks posts must be backfilled to CloudComAI.');
    cc_migration_check((int)$admin->query("SELECT brand_id FROM creator_clicks_follows WHERE follower_id=2 AND creator_id=1")->fetchColumn()===1,'Legacy Creator Clicks follows must be backfilled to CloudComAI.');
    $admin->exec("INSERT INTO creator_clicks_profiles(user_id,channel_id,display_name,channel_name) VALUES($textCreatorId,UUID(),'Text Creator','Text Creator Channel')");
    $admin->exec("INSERT INTO creator_clicks_posts(creator_id,content_type,body,created_at,feed_expires_at,expires_at) VALUES($textCreatorId,'text','TextTora post',UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 1 DAY,UTC_TIMESTAMP()+INTERVAL 90 DAY)");
    $textPostId=(int)$admin->lastInsertId();
    $admin->exec("INSERT INTO creator_clicks_follows(follower_id,creator_id) VALUES($textFollowerId,$textCreatorId)");
    $admin->exec("INSERT INTO creator_clicks_reactions(post_id,user_id,reaction) VALUES($textPostId,$textFollowerId,'like')");
    $admin->exec("INSERT INTO creator_clicks_post_views(post_id,viewer_id) VALUES($textPostId,$textFollowerId)");
    $admin->exec("INSERT INTO creator_clicks_reports(post_id,reporter_id,reason) VALUES($textPostId,$textFollowerId,'spam')");
    $admin->exec("INSERT INTO creator_clicks_blocks(blocker_id,blocked_id) VALUES($textCreatorId,$textFollowerId)");
    $admin->exec("INSERT INTO creator_clicks_media_cleanup(creator_id,filename) VALUES($textCreatorId,'texttora-media.jpg')");
    $admin->exec("INSERT INTO creator_clicks_follow_requests(follower_id,creator_id,status) VALUES($textFollowerId,$textCreatorId,'pending')");
    $admin->exec("INSERT INTO creator_clicks_comments(post_id,author_id,body) VALUES($textPostId,$textFollowerId,'TextTora comment')");
    $textCommentId=(int)$admin->lastInsertId();
    $admin->exec("INSERT INTO creator_clicks_saved_posts(user_id,post_id) VALUES($textFollowerId,$textPostId)");
    $admin->exec("INSERT INTO creator_clicks_comment_reports(comment_id,reporter_id,reason) VALUES($textCommentId,$textCreatorId,'spam')");
    $admin->exec("INSERT INTO creator_clicks_mutes(user_id,creator_id) VALUES($textFollowerId,$textCreatorId)");
    $admin->exec("INSERT INTO creator_clicks_safety_reports(reporter_id,creator_id,target_type,target_id,reason) VALUES($textFollowerId,$textCreatorId,'post',$textPostId,'spam')");
    foreach ([
        ['creator_clicks_profiles','user_id',$textCreatorId],
        ['creator_clicks_posts','creator_id',$textCreatorId],
        ['creator_clicks_follows','follower_id',$textFollowerId],
        ['creator_clicks_reactions','user_id',$textFollowerId],
        ['creator_clicks_post_views','viewer_id',$textFollowerId],
        ['creator_clicks_reports','reporter_id',$textFollowerId],
        ['creator_clicks_blocks','blocker_id',$textCreatorId],
        ['creator_clicks_media_cleanup','creator_id',$textCreatorId],
        ['creator_clicks_follow_requests','follower_id',$textFollowerId],
        ['creator_clicks_comments','author_id',$textFollowerId],
        ['creator_clicks_saved_posts','user_id',$textFollowerId],
        ['creator_clicks_comment_reports','reporter_id',$textCreatorId],
        ['creator_clicks_mutes','user_id',$textFollowerId],
        ['creator_clicks_safety_reports','reporter_id',$textFollowerId],
    ] as [$table,$ownerColumn,$ownerId]) {
        $check=$admin->prepare("SELECT brand_id FROM $table WHERE $ownerColumn=? ORDER BY brand_id DESC LIMIT 1");
        $check->execute([$ownerId]);
        cc_migration_check((int)$check->fetchColumn()===2,"$table must keep TextTora records in brand 2.");
    }
    $crossBrandFollowRejected=false;
    try{$admin->exec("INSERT INTO creator_clicks_follows(follower_id,creator_id) VALUES(2,$textCreatorId)");}catch(PDOException $error){$crossBrandFollowRejected=true;}
    cc_migration_check($crossBrandFollowRejected,'Creator Clicks must reject cross-brand follows.');
    $crossBrandReactionRejected=false;
    try{$admin->exec("INSERT INTO creator_clicks_reactions(post_id,user_id,reaction) VALUES($textPostId,2,'like')");}catch(PDOException $error){$crossBrandReactionRejected=true;}
    cc_migration_check($crossBrandReactionRejected,'Creator Clicks must reject cross-brand post reactions.');

} finally {
    $admin->exec("DROP DATABASE IF EXISTS `$database`");
}
