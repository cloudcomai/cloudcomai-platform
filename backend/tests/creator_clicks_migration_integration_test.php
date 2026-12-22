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
        (3,'requester','Requester','requester@example.test','not-exported','1990-01-01','Male',UTC_TIMESTAMP()),
        (4,'inactive-actor','Inactive Actor','inactive@example.test','not-exported','1990-01-01','Female',UTC_TIMESTAMP()),
        (5,'private-reactor','Private Reactor','private-reactor@example.test','not-exported','1990-01-01','Female',UTC_TIMESTAMP()),
        (6,'visible-reactor','Visible Reactor','reactor@example.test','not-exported','1990-01-01','Female',UTC_TIMESTAMP())");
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
    $admin->exec(file_get_contents($root . '/database/migrations/042_creator_clicks_profile_privacy.sql'));
    $admin->exec(file_get_contents($root . '/database/migrations/043_creator_clicks_notifications.sql'));

    $approved = (int)$admin->query('SELECT COUNT(*) FROM creator_clicks_follows WHERE follower_id=2 AND creator_id=1')->fetchColumn();
    cc_migration_check($approved === 1, 'Approved follow requests were not reconciled into follower relationships');

    $pending = (int)$admin->query("SELECT COUNT(*) FROM creator_clicks_follow_requests WHERE follower_id=3 AND creator_id=1 AND status='pending'")->fetchColumn();
    $rejected = (int)$admin->query("SELECT COUNT(*) FROM creator_clicks_follow_requests WHERE follower_id=3 AND creator_id=1 AND status='rejected'")->fetchColumn();
    cc_migration_check($pending === 1 && $rejected === 1, 'Legacy duplicate pending requests were not deterministically deduplicated');

    $defaults = $admin->query('SELECT audience,reaction_policy,comment_policy,share_policy,save_policy FROM creator_clicks_posts WHERE id=1')->fetch(PDO::FETCH_ASSOC);
    cc_migration_check($defaults === ['audience'=>'public','reaction_policy'=>'everyone','comment_policy'=>'everyone','share_policy'=>'everyone','save_policy'=>'everyone'], 'Existing post permission defaults are not backward compatible');

    $profile = $admin->query('SELECT follow_policy FROM creator_clicks_profiles WHERE user_id=1')->fetchColumn();
    cc_migration_check($profile === 'instant', 'Existing channels must retain instant-follow defaults');
    $privacy = $admin->query('SELECT profile_visibility,follower_list_visibility FROM creator_clicks_profiles WHERE user_id=1')->fetch(PDO::FETCH_ASSOC);
    cc_migration_check($privacy === ['profile_visibility'=>'public','follower_list_visibility'=>'owner'], 'Existing channels must retain safe backward-compatible privacy defaults');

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

    $notificationColumns=$admin->query('SHOW COLUMNS FROM creator_clicks_notifications')->fetchAll(PDO::FETCH_COLUMN);
    cc_migration_check(in_array('recipient_id',$notificationColumns,true) && in_array('actor_id',$notificationColumns,true) && in_array('read_at',$notificationColumns,true), 'Creator Clicks notification ledger is missing recipient, actor or read state');
    $admin->exec("INSERT INTO creator_clicks_notifications(recipient_id,actor_id,event_type,dedupe_key) VALUES(1,2,'new_follower','follow:2:1:test')");
    $dedupeRejected=false;
    try {$admin->exec("INSERT INTO creator_clicks_notifications(recipient_id,actor_id,event_type,dedupe_key) VALUES(1,2,'new_follower','follow:2:1:test')");}
    catch(PDOException $error){$dedupeRejected=(string)$error->getCode()==='23000';}
    cc_migration_check($dedupeRejected, 'Creator Clicks notification dedupe key must be unique');
    $admin->exec("UPDATE creator_clicks_notifications SET read_at=UTC_TIMESTAMP() WHERE recipient_id=1");
    cc_migration_check((int)$admin->query("SELECT COUNT(*) FROM creator_clicks_notifications WHERE recipient_id=1 AND read_at IS NOT NULL")->fetchColumn()===1, 'Creator Clicks notification read state did not persist');

    // Inbox visibility must hide actors blocked in either Creator Clicks or platform privacy controls.
    $admin->exec("INSERT INTO creator_clicks_notifications(recipient_id,actor_id,event_type,dedupe_key) VALUES
        (1,2,'new_follower','notification-platform-block'),
        (1,3,'follow_request','notification-creator-block'),
        (3,2,'new_follower','notification-other-recipient'),
        (1,4,'new_follower','notification-inactive-actor')");
    $admin->exec("UPDATE users SET account_status='suspended' WHERE id=4");
    $admin->exec('INSERT INTO user_blocks(user_id,blocked_user_id) VALUES(1,2)');
    $admin->exec('INSERT INTO creator_clicks_blocks(blocker_id,blocked_id) VALUES(1,3)');
    $visibleUnread=$admin->prepare('SELECT COUNT(*) FROM creator_clicks_notifications n INNER JOIN users u ON u.id=n.actor_id AND u.account_status="active" WHERE n.recipient_id=? AND n.read_at IS NULL
        AND NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE (b.blocker_id=n.recipient_id AND b.blocked_id=n.actor_id) OR (b.blocker_id=n.actor_id AND b.blocked_id=n.recipient_id))
        AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.user_id=n.recipient_id AND b.blocked_user_id=n.actor_id) OR (b.user_id=n.actor_id AND b.blocked_user_id=n.recipient_id))');
    $visibleUnread->execute([1]);
    cc_migration_check((int)$visibleUnread->fetchColumn()===0, 'Unread notification count must exclude actors blocked in either privacy system');
    $admin->prepare('UPDATE creator_clicks_notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE recipient_id=?')->execute([1]);
    cc_migration_check($admin->query("SELECT read_at FROM creator_clicks_notifications WHERE dedupe_key='notification-other-recipient'")->fetchColumn()===null, 'Mark-all-read must not change another account notification state');

    // Reaction details must obey the same account-block and active-account visibility rules.
    $admin->exec("INSERT INTO creator_clicks_profiles(user_id,channel_id,display_name,channel_name,profile_visibility) VALUES
        (5,UUID(),'Private Reactor','Private Channel','private'),
        (6,UUID(),'Visible Reactor','Visible Channel','public')");
    $admin->exec("INSERT INTO creator_clicks_reactions(post_id,user_id,reaction) VALUES
        (1,2,'❤️'),(1,3,'👍'),(1,4,'🔥'),(1,5,'😂'),(1,6,'👏')");
    $visibleReactors=$admin->prepare('SELECT r.user_id FROM creator_clicks_reactions r
        INNER JOIN users u ON u.id=r.user_id AND u.account_status="active"
        LEFT JOIN creator_clicks_profiles p ON p.user_id=r.user_id AND p.channel_deleted_at IS NULL
        WHERE r.post_id=1
          AND NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE (b.blocker_id=? AND b.blocked_id=r.user_id) OR (b.blocker_id=r.user_id AND b.blocked_id=?))
          AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.user_id=? AND b.blocked_user_id=r.user_id) OR (b.user_id=r.user_id AND b.blocked_user_id=?))
          AND (p.user_id IS NULL OR p.profile_visibility<>\\'private\\' OR r.user_id=? OR EXISTS(SELECT 1 FROM creator_clicks_follows f WHERE f.creator_id=r.user_id AND f.follower_id=?))
        ORDER BY r.updated_at DESC,r.user_id DESC');
    $visibleReactors->execute([1,1,1,1,1,1]);
    cc_migration_check(array_map('intval',$visibleReactors->fetchAll(PDO::FETCH_COLUMN))===[6], 'Reaction details must exclude blocked, suspended and private-profile reactors unless the viewer follows them');

    $duplicateRejected = false;
    try {
        $admin->exec("INSERT INTO creator_clicks_follow_requests(follower_id,creator_id,status) VALUES(3,1,'pending')");
    } catch (PDOException $error) {
        $duplicateRejected = (string)$error->getCode() === '23000';
    }
    cc_migration_check($duplicateRejected, 'Database did not reject a second active pending follow request');
    cc_migration_check((int)$admin->query('SELECT COUNT(*) FROM chats')->fetchColumn() === $chatCountBefore, 'Creator Clicks migrations changed Chat records');

    echo "Creator Clicks migrations 033-043 passed on isolated MySQL 8 database.\n";
} finally {
    $admin->exec("DROP DATABASE IF EXISTS `$database`");
}
