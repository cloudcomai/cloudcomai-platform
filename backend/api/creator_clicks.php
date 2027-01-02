<?php
declare(strict_types=1);

require __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/media_upload.php';

$user = auth_user();
$userId = (int)$user['id'];
$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$pdo = db();

function cc_length(string $value): int {
    $length = preg_match_all('/./us', $value);
    return $length === false ? PHP_INT_MAX : $length;
}
function cc_blocked(PDO $pdo, int $a, int $b): bool {
    $stmt = $pdo->prepare('SELECT 1 FROM creator_clicks_blocks WHERE brand_id=? AND ((blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)) LIMIT 1');
    $stmt->execute([current_brand_id(),$a, $b, $b, $a]);
    if ($stmt->fetchColumn()) return true;
    $stmt = $pdo->prepare('SELECT 1 FROM user_blocks WHERE brand_id=? AND ((user_id=? AND blocked_user_id=?) OR (user_id=? AND blocked_user_id=?)) LIMIT 1');
    $stmt->execute([current_brand_id(),$a, $b, $b, $a]);
    return (bool)$stmt->fetchColumn();
}
function cc_authorized_post(PDO $pdo, int $postId, int $viewerId): array {
    $stmt=$pdo->prepare('SELECT p.*,c.profile_visibility FROM creator_clicks_posts p INNER JOIN creator_clicks_profiles c ON c.user_id=p.creator_id AND c.brand_id=p.brand_id AND c.channel_deleted_at IS NULL WHERE p.id=? AND p.brand_id=? AND p.deleted_at IS NULL AND p.expires_at>UTC_TIMESTAMP() LIMIT 1');
    $stmt->execute([$postId,current_brand_id()]);$post=$stmt->fetch();
    if(!$post || cc_blocked($pdo,$viewerId,(int)$post['creator_id']))fail('Creator Clicks post is unavailable',404);
    $owner=(int)$post['creator_id']===$viewerId;$follower=$owner;
    if(!$follower){$follow=$pdo->prepare('SELECT 1 FROM creator_clicks_follows WHERE brand_id=? AND follower_id=? AND creator_id=? LIMIT 1');$follow->execute([current_brand_id(),$viewerId,(int)$post['creator_id']]);$follower=(bool)$follow->fetchColumn();}
    $audience=(string)($post['audience'] ?? 'public');
    if(!$owner && (($post['profile_visibility'] ?? 'public')==='private' && !$follower))fail('Creator Clicks post is unavailable',404);
    if(!$owner && !($audience==='public' || ($audience==='followers' && $follower)))fail('Creator Clicks post is unavailable',404);
    $post['_owner']=$owner;$post['_follower']=$follower;return $post;
}
function cc_interaction_allowed(array $post, string $kind): bool {
    $policy=(string)($post[$kind.'_policy'] ?? 'everyone');
    return $policy!=='disabled' && ($policy!=='followers' || !empty($post['_follower']));
}
function cc_profile(PDO $pdo, int $ownerId, int $viewerId): array {
    $stmt = $pdo->prepare('SELECT p.user_id,p.channel_id,p.channel_recovery_incomplete,p.display_name,p.channel_name,p.avatar_path,p.channel_avatar_path,p.background_path,p.bio,p.category,p.profile_visibility,p.follower_list_visibility,p.platform_verified_at,p.created_at,p.updated_at,u.name,
        (SELECT COUNT(*) FROM creator_clicks_follows f WHERE f.brand_id=p.brand_id AND f.creator_id=p.user_id) AS follower_count,
        p.follow_policy,
        EXISTS(SELECT 1 FROM creator_clicks_follow_requests r WHERE r.brand_id=p.brand_id AND r.creator_id=p.user_id AND r.follower_id=? AND r.status="pending") AS follow_request_pending,
        (SELECT COUNT(*) FROM creator_clicks_posts x WHERE x.brand_id=p.brand_id AND x.creator_id=p.user_id AND x.deleted_at IS NULL AND x.expires_at>UTC_TIMESTAMP()
            AND (p.user_id=? OR x.audience="public" OR (x.audience="followers" AND EXISTS(SELECT 1 FROM creator_clicks_follows f WHERE f.brand_id=x.brand_id AND f.creator_id=x.creator_id AND f.follower_id=?)))) AS post_count,
        EXISTS(SELECT 1 FROM creator_clicks_follows f WHERE f.brand_id=p.brand_id AND f.creator_id=p.user_id AND f.follower_id=?) AS is_following
        FROM creator_clicks_profiles p INNER JOIN users u ON u.id=p.user_id AND u.brand_id=p.brand_id AND u.account_status="active"
        WHERE p.user_id=? AND p.brand_id=? AND p.channel_deleted_at IS NULL LIMIT 1');
    $stmt->execute([$viewerId, $viewerId, $viewerId, $viewerId, $ownerId,current_brand_id()]);
    $row = $stmt->fetch();
    if (!$row) fail('Creator profile not found', 404);
    if (cc_blocked($pdo, $viewerId, $ownerId) && $viewerId !== $ownerId) fail('Creator profile is unavailable', 404);
    $row['profile_visibility'] = (string)($row['profile_visibility'] ?? 'public');
    $row['follower_list_visibility'] = (string)($row['follower_list_visibility'] ?? 'owner');
    if ($viewerId !== $ownerId && $row['profile_visibility'] === 'private' && empty($row['is_following'])) fail('This Creator Clicks profile is private', 404);
    $row['follower_count'] = (int)$row['follower_count'];
    $row['post_count'] = (int)$row['post_count'];
    $row['is_following'] = (bool)$row['is_following'];
    $row['follow_request_pending'] = (bool)$row['follow_request_pending'];
    $row['badge'] = $row['platform_verified_at'] !== null ? ($row['follower_count'] >= 10000 ? 'gold' : ($row['follower_count'] >= 1000 ? 'silver' : ($row['follower_count'] >= 100 ? 'bronze' : null))) : null;
    return $row;
}
function cc_notify(PDO $pdo, int $recipientId, int $actorId, string $eventType, ?int $postId, ?int $commentId, string $dedupeKey): void {
    if ($recipientId <= 0 || $actorId <= 0 || $recipientId === $actorId || cc_blocked($pdo, $recipientId, $actorId)) return;
    $stmt = $pdo->prepare('INSERT IGNORE INTO creator_clicks_notifications(brand_id,recipient_id,actor_id,event_type,post_id,comment_id,dedupe_key,created_at) VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP())');
    $stmt->execute([current_brand_id(),$recipientId,$actorId,$eventType,$postId,$commentId,$dedupeKey]);
}
function cc_queue_media_manifest(PDO $pdo, int $creatorId, ?string $manifest): void {
    if (!$manifest) return;
    $decoded = json_decode($manifest, true);
    if (!is_array($decoded)) return;
    $items = $decoded['files'] ?? $decoded;
    if (!is_array($items)) return;
    foreach ($items as $item) {
        $filename = is_string($item) ? $item : (is_array($item) ? (string)($item['filename'] ?? '') : '');
        if ($filename === '' || basename($filename) !== $filename || !preg_match('/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,254}$/', $filename)) continue;
        $stmt = $pdo->prepare('INSERT IGNORE INTO creator_clicks_media_cleanup(brand_id,creator_id,filename,status,created_at) VALUES(?,?,?,"pending",UTC_TIMESTAMP())');
        $stmt->execute([current_brand_id(),$creatorId, $filename]);
    }
}
function cc_post_row(array $row): array {
    $row['id'] = (int)$row['id'];
    $row['creator_id'] = (int)$row['creator_id'];
    $row['follower_count'] = (int)($row['follower_count'] ?? 0);
    $row['reaction_count'] = (int)($row['reaction_count'] ?? 0);
    $row['view_count'] = (int)($row['view_count'] ?? 0);
    $row['is_owner'] = (bool)($row['is_owner'] ?? false);
    $row['is_following'] = (bool)($row['is_following'] ?? false);
    foreach (['audience'=>'public','reaction_policy'=>'everyone','comment_policy'=>'everyone','share_policy'=>'everyone','save_policy'=>'everyone'] as $key=>$default) $row[$key] = $row[$key] ?? $default;
    $canInteractAsFollower = $row['is_owner'] || $row['is_following'];
    foreach (['reaction','comment','share','save'] as $feature) { $policy=$row[$feature.'_policy']; $row['can_'.$feature] = $policy !== 'disabled' && ($policy !== 'followers' || $canInteractAsFollower); }
    $row['my_reaction'] = $row['my_reaction'] ?? null;
    $row['is_edited'] = !empty($row['updated_at']) && strtotime((string)$row['updated_at']) > strtotime((string)$row['created_at']);
    $row['creator_avatar_url'] = 'v1/creator-clicks/profile-media?kind=creator&user_id=' . $row['creator_id'];
    $row['channel_avatar_url'] = 'v1/creator-clicks/profile-media?kind=channel&user_id=' . $row['creator_id'];
    $manifest = json_decode((string)($row['media_manifest'] ?? ''), true);
    $files = is_array($manifest) ? ($manifest['files'] ?? []) : [];
    $row['media'] = [];
    foreach (is_array($files) ? $files : [] as $file) {
        if (!is_array($file) || empty($file['filename'])) continue;
        $filename = basename((string)$file['filename']);
        if (!preg_match('/^[a-f0-9]{32}\\.(jpg|png|webp|mp4|mov|webm)$/i', $filename)) continue;
        $row['media'][] = [
            'type' => (string)($file['type'] ?? 'image'),
            'mime_type' => (string)($file['mime_type'] ?? ''),
            'duration_seconds' => isset($file['duration_seconds']) ? (float)$file['duration_seconds'] : null,
            'filename' => $filename,
            'url' => 'v1/creator-clicks/media?post_id=' . (int)$row['id'] . '&file=' . rawurlencode($filename),
        ];
    }
    unset($row['media_manifest']);
    return $row;
}

if ($method === 'GET') {
    $limit = max(1, min(50, (int)($_GET['limit'] ?? 20)));
    $beforeId = max(0, (int)($_GET['before_id'] ?? 0));
    $action = strtolower(trim((string)($_GET['action'] ?? 'feed')));
    if ($action === 'post') {
        $postId=(int)($_GET['post_id'] ?? 0);
        if($postId<=0)fail('Post is required',422);
        cc_authorized_post($pdo,$postId,$userId);
        $stmt=$pdo->prepare('SELECT p.id,p.creator_id,p.content_type,p.body,p.media_manifest,p.audience,p.reaction_policy,p.comment_policy,p.share_policy,p.save_policy,p.created_at,p.updated_at,p.expires_at,c.display_name,u.name,
            (SELECT COUNT(*) FROM creator_clicks_reactions r WHERE r.brand_id=p.brand_id AND r.post_id=p.id) AS reaction_count,
            (SELECT COUNT(*) FROM creator_clicks_post_views v WHERE v.brand_id=p.brand_id AND v.post_id=p.id) AS view_count,
            (SELECT r.reaction FROM creator_clicks_reactions r WHERE r.brand_id=p.brand_id AND r.post_id=p.id AND r.user_id=? LIMIT 1) AS my_reaction,
            CASE WHEN p.creator_id=? THEN 1 ELSE 0 END AS is_owner,
            EXISTS(SELECT 1 FROM creator_clicks_follows f WHERE f.brand_id=p.brand_id AND f.creator_id=p.creator_id AND f.follower_id=?) AS is_following
            FROM creator_clicks_posts p INNER JOIN creator_clicks_profiles c ON c.user_id=p.creator_id AND c.brand_id=p.brand_id AND c.channel_deleted_at IS NULL INNER JOIN users u ON u.id=p.creator_id AND u.brand_id=p.brand_id WHERE p.id=? AND p.brand_id=? LIMIT 1');
        $stmt->execute([$userId,$userId,$userId,$postId,current_brand_id()]);$row=$stmt->fetch();
        if(!$row)fail('Creator Clicks post is unavailable',404);
        out(['post'=>cc_post_row($row)]);
    }
    if ($action === 'notifications') {
        $stmt=$pdo->prepare('SELECT n.id,n.event_type,n.post_id,n.comment_id,n.created_at,n.read_at,u.name AS actor_name FROM creator_clicks_notifications n INNER JOIN users u ON u.id=n.actor_id AND u.brand_id=n.brand_id AND u.account_status="active" WHERE n.brand_id=? AND n.recipient_id=? AND NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE b.brand_id=n.brand_id AND ((b.blocker_id=n.recipient_id AND b.blocked_id=n.actor_id) OR (b.blocker_id=n.actor_id AND b.blocked_id=n.recipient_id))) AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE b.brand_id=n.brand_id AND ((b.user_id=n.recipient_id AND b.blocked_user_id=n.actor_id) OR (b.user_id=n.actor_id AND b.blocked_user_id=n.recipient_id))) ORDER BY n.created_at DESC,n.id DESC LIMIT 100');
        $stmt->execute([current_brand_id(),$userId]);$items=$stmt->fetchAll();foreach($items as &$item){$item['id']=(int)$item['id'];$item['post_id']=$item['post_id']!==null?(int)$item['post_id']:null;$item['comment_id']=$item['comment_id']!==null?(int)$item['comment_id']:null;}unset($item);
        $unread=$pdo->prepare('SELECT COUNT(*) FROM creator_clicks_notifications n INNER JOIN users u ON u.id=n.actor_id AND u.brand_id=n.brand_id AND u.account_status="active" WHERE n.brand_id=? AND n.recipient_id=? AND n.read_at IS NULL AND NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE b.brand_id=n.brand_id AND ((b.blocker_id=n.recipient_id AND b.blocked_id=n.actor_id) OR (b.blocker_id=n.actor_id AND b.blocked_id=n.recipient_id))) AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE b.brand_id=n.brand_id AND ((b.user_id=n.recipient_id AND b.blocked_user_id=n.actor_id) OR (b.user_id=n.actor_id AND b.blocked_user_id=n.recipient_id)))');$unread->execute([current_brand_id(),$userId]);out(['notifications'=>$items,'unread_count'=>(int)$unread->fetchColumn()]);
    }
    if ($action === 'reaction_details') {
        $postId=(int)($_GET['post_id'] ?? 0);if($postId<=0)fail('A post is required',422);cc_authorized_post($pdo,$postId,$userId);
        $visibilitySql=' AND NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE b.brand_id=r.brand_id AND ((b.blocker_id=? AND b.blocked_id=r.user_id) OR (b.blocker_id=r.user_id AND b.blocked_id=?))) AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE b.brand_id=r.brand_id AND ((b.user_id=? AND b.blocked_user_id=r.user_id) OR (b.user_id=r.user_id AND b.blocked_user_id=?)))';
        $identityVisibilitySql=' AND (p.user_id IS NULL OR p.profile_visibility<>\'private\' OR r.user_id=? OR EXISTS(SELECT 1 FROM creator_clicks_follows f WHERE f.brand_id=r.brand_id AND f.creator_id=r.user_id AND f.follower_id=?))';
        $stmt=$pdo->prepare('SELECT r.user_id,r.reaction,r.updated_at,COALESCE(NULLIF(p.display_name,\'\'),u.name) AS display_name,p.channel_name FROM creator_clicks_reactions r INNER JOIN users u ON u.id=r.user_id AND u.brand_id=r.brand_id AND u.account_status="active" LEFT JOIN creator_clicks_profiles p ON p.user_id=r.user_id AND p.brand_id=r.brand_id AND p.channel_deleted_at IS NULL WHERE r.brand_id=? AND r.post_id=?'.$visibilitySql.$identityVisibilitySql.' ORDER BY r.updated_at DESC,r.user_id DESC LIMIT 100');
        $stmt->execute(array_merge([current_brand_id(),$postId],[$userId,$userId,$userId,$userId],[$userId,$userId]));$items=$stmt->fetchAll();foreach($items as &$item)$item['user_id']=(int)$item['user_id'];unset($item);
        $countStmt=$pdo->prepare('SELECT r.reaction,COUNT(*) AS reaction_count FROM creator_clicks_reactions r INNER JOIN users u ON u.id=r.user_id AND u.brand_id=r.brand_id AND u.account_status="active" WHERE r.brand_id=? AND r.post_id=?'.$visibilitySql.' GROUP BY r.reaction');$countStmt->execute(array_merge([current_brand_id(),$postId],[$userId,$userId,$userId,$userId]));$counts=[];$total=0;foreach($countStmt->fetchAll() as $row){$counts[(string)$row['reaction']]=(int)$row['reaction_count'];$total+=(int)$row['reaction_count'];}out(['reactions'=>$items,'counts'=>$counts,'total'=>$total,'limit'=>100]);
    }
    if ($action === 'blocked_creators') {
        $stmt = $pdo->prepare('SELECT b.blocked_id AS user_id, u.name, p.display_name, p.channel_name, p.channel_avatar_path, b.created_at
            FROM creator_clicks_blocks b
            INNER JOIN users u ON u.id=b.blocked_id AND u.brand_id=b.brand_id
            LEFT JOIN creator_clicks_profiles p ON p.user_id=b.blocked_id AND p.brand_id=b.brand_id
            WHERE b.brand_id=? AND b.blocker_id=? AND u.account_status="active"
            ORDER BY b.created_at DESC,b.blocked_id DESC LIMIT 500');
        $stmt->execute([current_brand_id(),$userId]);
        $items = $stmt->fetchAll();
        foreach ($items as &$item) $item['user_id'] = (int)$item['user_id'];
        unset($item);
        out(['creators'=>$items]);
    }
    if ($action === 'following_creators') {
        $stmt = $pdo->prepare('SELECT p.user_id,p.display_name,p.channel_name,p.avatar_path,p.channel_avatar_path,p.background_path,p.bio,p.category,p.platform_verified_at,u.name,
            (SELECT COUNT(*) FROM creator_clicks_follows f2 WHERE f2.brand_id=p.brand_id AND f2.creator_id=p.user_id) AS follower_count,
            1 AS is_following,0 AS follow_request_pending
            FROM creator_clicks_follows f
            INNER JOIN creator_clicks_profiles p ON p.user_id=f.creator_id AND p.brand_id=f.brand_id AND p.channel_deleted_at IS NULL
            INNER JOIN users u ON u.id=p.user_id AND u.brand_id=p.brand_id AND u.account_status="active"
            WHERE f.brand_id=? AND f.follower_id=?
            AND NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE b.brand_id=p.brand_id AND ((b.blocker_id=? AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=?)))
            AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE b.brand_id=p.brand_id AND ((b.user_id=? AND b.blocked_user_id=p.user_id) OR (b.user_id=p.user_id AND b.blocked_user_id=?)))
            ORDER BY f.created_at DESC,p.user_id DESC LIMIT 500');
        $stmt->execute([current_brand_id(),$userId,$userId,$userId,$userId,$userId]);
        $items = $stmt->fetchAll();
        foreach ($items as &$item) {
            $item['user_id'] = (int)$item['user_id'];
            $item['follower_count'] = (int)$item['follower_count'];
            $item['is_following'] = true;
            $item['follow_request_pending'] = false;
            $item['badge'] = $item['platform_verified_at'] !== null ? ($item['follower_count'] >= 10000 ? 'gold' : ($item['follower_count'] >= 1000 ? 'silver' : ($item['follower_count'] >= 100 ? 'bronze' : null))) : null;
        }
        unset($item);
        out(['creators' => $items]);
    }
    if ($action === 'followers') {
        $ownerId=(int)($_GET['user_id'] ?? $userId);
        $ownerProfile=$pdo->prepare('SELECT profile_visibility,follower_list_visibility FROM creator_clicks_profiles WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL LIMIT 1');$ownerProfile->execute([$ownerId,current_brand_id()]);$privacy=$ownerProfile->fetch();if(!$privacy)fail('Creator profile not found',404);
        if($ownerId!==$userId && cc_blocked($pdo,$userId,$ownerId))fail('Creator profile is unavailable',404);
        $isOwner=$ownerId===$userId;$isFollower=false;if(!$isOwner){$follow=$pdo->prepare('SELECT 1 FROM creator_clicks_follows WHERE brand_id=? AND follower_id=? AND creator_id=? LIMIT 1');$follow->execute([current_brand_id(),$userId,$ownerId]);$isFollower=(bool)$follow->fetchColumn();}
        $visibility=(string)($privacy['follower_list_visibility'] ?? 'owner');if(!$isOwner && !($visibility==='public' || ($visibility==='followers' && $isFollower)))fail('This follower list is private',403);
        if(!$isOwner && ($privacy['profile_visibility'] ?? 'public')==='private' && !$isFollower)fail('Creator profile is private',404);
        $stmt=$pdo->prepare('SELECT f.follower_id AS user_id,u.name,f.created_at FROM creator_clicks_follows f INNER JOIN users u ON u.id=f.follower_id AND u.brand_id=f.brand_id AND u.account_status="active" WHERE f.brand_id=? AND f.creator_id=? ORDER BY f.created_at DESC LIMIT 500');
        $stmt->execute([current_brand_id(),$ownerId]);$items=$stmt->fetchAll();
        foreach($items as &$item){$item['user_id']=(int)$item['user_id'];$item['is_owner']=$ownerId===$userId;}unset($item);
        out(['followers'=>$items]);
    }
    if ($action === 'follow_requests') {
        $stmt=$pdo->prepare("SELECT r.id,r.follower_id AS user_id,u.name,r.created_at FROM creator_clicks_follow_requests r INNER JOIN users u ON u.id=r.follower_id AND u.brand_id=r.brand_id WHERE r.brand_id=? AND r.creator_id=? AND r.status='pending' ORDER BY r.created_at ASC LIMIT 200");
        $stmt->execute([current_brand_id(),$userId]);out(['requests'=>$stmt->fetchAll()]);
    }
    if ($action === 'saved') {
        $stmt=$pdo->prepare('SELECT s.post_id AS id,p.creator_id,p.content_type,p.body,p.media_manifest,p.audience,p.reaction_policy,p.comment_policy,p.share_policy,p.save_policy,p.created_at,p.updated_at,p.expires_at,p.deleted_at,c.display_name,c.channel_deleted_at,c.profile_visibility,u.name,CASE WHEN p.deleted_at IS NULL AND p.expires_at>UTC_TIMESTAMP() AND c.channel_deleted_at IS NULL THEN 1 ELSE 0 END AS post_active FROM creator_clicks_saved_posts s LEFT JOIN creator_clicks_posts p ON p.id=s.post_id AND p.brand_id=s.brand_id LEFT JOIN creator_clicks_profiles c ON c.user_id=p.creator_id AND c.brand_id=p.brand_id LEFT JOIN users u ON u.id=p.creator_id AND u.brand_id=p.brand_id WHERE s.brand_id=? AND s.user_id=? ORDER BY s.saved_at DESC LIMIT 100');
        $stmt->execute([current_brand_id(),$userId]);$items=[];
        foreach($stmt->fetchAll() as $row){
            $creatorId=(int)($row['creator_id'] ?? 0);$owner=$creatorId===$userId;$follower=$owner;
            if($creatorId>0 && !$owner){$follow=$pdo->prepare('SELECT 1 FROM creator_clicks_follows WHERE brand_id=? AND follower_id=? AND creator_id=? LIMIT 1');$follow->execute([current_brand_id(),$userId,$creatorId]);$follower=(bool)$follow->fetchColumn();}
            $audience=(string)($row['audience'] ?? 'public');
            $profileAllowed=$owner || ($row['profile_visibility'] ?? 'public')!=='private' || $follower;
            $row['available']=!empty($row['post_active']) && $creatorId>0 && $profileAllowed && !cc_blocked($pdo,$userId,$creatorId) && ($owner || $audience==='public' || ($audience==='followers' && $follower));
            $row['is_owner']=$owner;$row['is_following']=$follower && !$owner;
            if($row['available'])$row=cc_post_row($row);
            else{$row['post_unavailable']=true;$row['body']=$row['body'] ?? 'This saved post is no longer available';$row['creator_id']=$creatorId;$row['id']=(int)$row['id'];}
            unset($row['post_active'],$row['deleted_at'],$row['channel_deleted_at'],$row['profile_visibility']);
            $items[]=$row;
        }
        out(['posts'=>$items]);
    }
    if ($action === 'comments') {
        $postId=(int)($_GET['post_id'] ?? 0);$post=cc_authorized_post($pdo,$postId,$userId);
        $stmt=$pdo->prepare('SELECT c.id,c.post_id,c.parent_comment_id,c.author_id,c.body,c.edited_at,c.created_at,u.name FROM creator_clicks_comments c INNER JOIN users u ON u.id=c.author_id AND u.brand_id=c.brand_id WHERE c.brand_id=? AND c.post_id=? AND c.deleted_at IS NULL ORDER BY COALESCE(c.parent_comment_id,c.id) ASC,(c.parent_comment_id IS NOT NULL) ASC,c.id ASC LIMIT 200');
        $stmt->execute([current_brand_id(),$postId]);out(['comments'=>$stmt->fetchAll(),'can_comment'=>cc_interaction_allowed($post,'comment'),'is_owner'=>!empty($post['_owner'])]);
    }
    if ($action === 'directory') {
        $search = trim((string)($_GET['q'] ?? ''));
        $stmt = $pdo->prepare('SELECT p.user_id,p.display_name,p.channel_name,p.avatar_path,p.channel_avatar_path,p.background_path,p.bio,p.category,p.profile_visibility,p.platform_verified_at,u.name,
            (SELECT COUNT(*) FROM creator_clicks_follows f WHERE f.brand_id=p.brand_id AND f.creator_id=p.user_id) AS follower_count,
            EXISTS(SELECT 1 FROM creator_clicks_follows f WHERE f.brand_id=p.brand_id AND f.creator_id=p.user_id AND f.follower_id=?) AS is_following,
            EXISTS(SELECT 1 FROM creator_clicks_follow_requests r WHERE r.brand_id=p.brand_id AND r.creator_id=p.user_id AND r.follower_id=? AND r.status="pending") AS follow_request_pending
            FROM creator_clicks_profiles p INNER JOIN users u ON u.id=p.user_id AND u.brand_id=p.brand_id AND u.account_status="active"
            WHERE p.brand_id=? AND p.channel_deleted_at IS NULL AND (?="" OR p.display_name LIKE ? OR p.channel_name LIKE ? OR p.bio LIKE ? OR p.category LIKE ?)
            AND NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE b.brand_id=p.brand_id AND ((b.blocker_id=? AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=?)))
            AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE b.brand_id=? AND ((b.user_id=? AND b.blocked_user_id=p.user_id) OR (b.user_id=p.user_id AND b.blocked_user_id=?)))
            ORDER BY follower_count DESC,p.updated_at DESC,p.user_id DESC LIMIT 100 OFFSET ' . max(0, min(100000, (int)($_GET['offset'] ?? 0))));
        $like = '%' . $search . '%';
        $stmt->execute([$userId, $userId, current_brand_id(),$search, $like, $like, $like, $like, $userId, $userId, current_brand_id(), $userId, $userId]);
        $items = $stmt->fetchAll();
        foreach ($items as &$item) {
            $item['user_id'] = (int)$item['user_id'];
            $item['follower_count'] = (int)$item['follower_count'];
            $item['is_following'] = (bool)$item['is_following'];
            $item['follow_request_pending'] = (bool)$item['follow_request_pending'];
            if (($item['profile_visibility'] ?? 'public') === 'private' && !$item['is_following']) { $item['bio']='';$item['avatar_path']=null;$item['channel_avatar_path']=null;$item['background_path']=null;$item['follower_count']=0;$item['badge']=null;$item['profile_private']=true; }
            else { $item['badge'] = $item['platform_verified_at'] !== null ? ($item['follower_count'] >= 10000 ? 'gold' : ($item['follower_count'] >= 1000 ? 'silver' : ($item['follower_count'] >= 100 ? 'bronze' : null))) : null; }
            unset($item['profile_visibility']);
        }
        unset($item);
        out(['creators' => $items]);
    }
    if ($action === 'analytics') {
        $days = (int)($_GET['days'] ?? 30);
        if (!in_array($days, [7, 30, 90], true)) $days = 30;
        $period = 'INTERVAL ' . $days . ' DAY';

        $followers = $pdo->prepare('SELECT COUNT(*) FROM creator_clicks_follows WHERE brand_id=? AND creator_id=?');
        $followers->execute([current_brand_id(),$userId]);
        $totalFollowers = (int)$followers->fetchColumn();

        $followerGrowth = $pdo->prepare('SELECT COUNT(*) FROM creator_clicks_follows WHERE brand_id=? AND creator_id=? AND created_at>=UTC_TIMESTAMP()-' . $period);
        $followerGrowth->execute([current_brand_id(),$userId]);
        $newFollowers = (int)$followerGrowth->fetchColumn();

        $totalViews = $pdo->prepare('SELECT COUNT(*) FROM creator_clicks_post_views v INNER JOIN creator_clicks_posts p ON p.id=v.post_id AND p.brand_id=v.brand_id WHERE p.brand_id=? AND v.brand_id=? AND p.creator_id=? AND p.deleted_at IS NULL');
        $totalViews->execute([current_brand_id(),current_brand_id(),$userId]);
        $allViews = (int)$totalViews->fetchColumn();

        $periodViews = $pdo->prepare('SELECT COUNT(*) FROM creator_clicks_post_views v INNER JOIN creator_clicks_posts p ON p.id=v.post_id AND p.brand_id=v.brand_id WHERE p.brand_id=? AND v.brand_id=? AND p.creator_id=? AND p.deleted_at IS NULL AND v.viewed_at>=UTC_TIMESTAMP()-' . $period);
        $periodViews->execute([current_brand_id(),current_brand_id(),$userId]);
        $views = (int)$periodViews->fetchColumn();

        $periodReactions = $pdo->prepare('SELECT COUNT(*) FROM creator_clicks_reactions r INNER JOIN creator_clicks_posts p ON p.id=r.post_id AND p.brand_id=r.brand_id WHERE p.brand_id=? AND r.brand_id=? AND p.creator_id=? AND p.deleted_at IS NULL AND r.created_at>=UTC_TIMESTAMP()-' . $period);
        $periodReactions->execute([current_brand_id(),current_brand_id(),$userId]);
        $reactionCount = (int)$periodReactions->fetchColumn();

        $recent = $pdo->prepare('SELECT p.id,p.body,p.content_type,p.created_at,
            (SELECT COUNT(*) FROM creator_clicks_post_views v WHERE v.brand_id=p.brand_id AND v.post_id=p.id) AS view_count,
            (SELECT COUNT(*) FROM creator_clicks_reactions r WHERE r.brand_id=p.brand_id AND r.post_id=p.id) AS reaction_count
            FROM creator_clicks_posts p
            WHERE p.brand_id=? AND p.creator_id=? AND p.deleted_at IS NULL AND p.created_at>=UTC_TIMESTAMP()-' . $period . '
            ORDER BY p.created_at DESC,p.id DESC LIMIT 5');
        $recent->execute([current_brand_id(),$userId]);
        $recentBroadcasts = array_map(static function (array $row): array {
            return [
                'id' => (int)$row['id'],
                'body' => (string)$row['body'],
                'content_type' => (string)$row['content_type'],
                'created_at' => $row['created_at'],
                'view_count' => (int)$row['view_count'],
                'reaction_count' => (int)$row['reaction_count'],
            ];
        }, $recent->fetchAll());

        out([
            'days' => $days,
            'total_followers' => $totalFollowers,
            'follower_growth' => $newFollowers,
            'total_views' => $allViews,
            'period_views' => $views,
            'period_reactions' => $reactionCount,
            'engagement_rate' => $views > 0 ? round(($reactionCount / $views) * 100, 2) : null,
            'recent_broadcasts' => $recentBroadcasts,
            'audience_insights_available' => false,
        ]);
    }
    if ($action === 'discover') {
        $stmt = $pdo->prepare('SELECT p.id,p.creator_id,p.content_type,p.body,p.media_manifest,p.audience,p.reaction_policy,p.comment_policy,p.share_policy,p.save_policy,p.created_at,p.updated_at,p.expires_at,
            c.display_name,u.name,
            (SELECT COUNT(*) FROM creator_clicks_reactions r WHERE r.brand_id=p.brand_id AND r.post_id=p.id) AS reaction_count,
            (SELECT COUNT(*) FROM creator_clicks_post_views v WHERE v.brand_id=p.brand_id AND v.post_id=p.id) AS view_count,
            (SELECT r.reaction FROM creator_clicks_reactions r WHERE r.brand_id=p.brand_id AND r.post_id=p.id AND r.user_id=? LIMIT 1) AS my_reaction,
            0 AS is_owner, 0 AS is_following
            FROM creator_clicks_posts p
            INNER JOIN creator_clicks_profiles c ON c.user_id=p.creator_id AND c.brand_id=p.brand_id AND c.channel_deleted_at IS NULL
            INNER JOIN users u ON u.id=p.creator_id AND u.brand_id=p.brand_id AND u.account_status="active"
            WHERE p.brand_id=? AND p.deleted_at IS NULL AND p.feed_expires_at>UTC_TIMESTAMP() AND p.creator_id<>? AND p.audience="public"
            AND c.profile_visibility="public"
            AND NOT EXISTS(SELECT 1 FROM creator_clicks_follows f WHERE f.brand_id=p.brand_id AND f.follower_id=? AND f.creator_id=p.creator_id)
            AND NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE b.brand_id=p.brand_id AND ((b.blocker_id=? AND b.blocked_id=p.creator_id) OR (b.blocker_id=p.creator_id AND b.blocked_id=?)))
            AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE b.brand_id=p.brand_id AND ((b.user_id=? AND b.blocked_user_id=p.creator_id) OR (b.user_id=p.creator_id AND b.blocked_user_id=?)))
            AND (?=0 OR p.id<?)
            ORDER BY p.created_at DESC,p.id DESC LIMIT ' . $limit);
        $stmt->execute([$userId,$userId,current_brand_id(),$userId,$userId,$userId,$userId,$userId,$beforeId,$beforeId]);
        out(['posts' => array_map('cc_post_row', $stmt->fetchAll())]);
    }
    if ($action === 'profile') {
        $ownerId = (int)($_GET['user_id'] ?? $userId);
        if ($ownerId === $userId) {
            $state = $pdo->prepare('SELECT channel_deleted_at,channel_delete_expires_at,channel_id,channel_recovery_incomplete,GREATEST(0,CEIL(TIMESTAMPDIFF(SECOND,UTC_TIMESTAMP(),channel_delete_expires_at)/86400)) AS days_remaining,CASE WHEN channel_delete_expires_at>UTC_TIMESTAMP() THEN 1 ELSE 0 END AS can_restore FROM creator_clicks_profiles WHERE user_id=? AND brand_id=? LIMIT 1');
            $state->execute([$ownerId,current_brand_id()]);
            $lifecycle = $state->fetch();
            if ($lifecycle && $lifecycle['channel_deleted_at'] !== null) {
                $expiry = $lifecycle['channel_delete_expires_at'];
                $remaining = (int)$lifecycle['days_remaining'];
                if ($expiry && (int)$lifecycle['can_restore'] === 1) {
                    out(['profile' => null, 'posts' => [], 'recovery' => ['status' => 'recoverable', 'deleted_at' => $lifecycle['channel_deleted_at'], 'expires_at' => $expiry, 'days_remaining' => $remaining, 'channel_id' => $lifecycle['channel_id'], 'legacy_data_incomplete' => (bool)$lifecycle['channel_recovery_incomplete']]]);
                }
                out(['profile' => null, 'posts' => [], 'recovery' => ['status' => 'expired', 'deleted_at' => $lifecycle['channel_deleted_at'], 'expires_at' => $expiry, 'days_remaining' => 0, 'channel_id' => $lifecycle['channel_id']]]);
            }
        }
        $profile = cc_profile($pdo, $ownerId, $userId);
        $stmt = $pdo->prepare('SELECT p.id,p.creator_id,p.content_type,p.body,p.media_manifest,p.audience,p.reaction_policy,p.comment_policy,p.share_policy,p.save_policy,p.created_at,p.updated_at,p.expires_at,
            (SELECT COUNT(*) FROM creator_clicks_reactions r WHERE r.brand_id=p.brand_id AND r.post_id=p.id) AS reaction_count,
            (SELECT COUNT(*) FROM creator_clicks_post_views v WHERE v.brand_id=p.brand_id AND v.post_id=p.id) AS view_count,
            EXISTS(SELECT 1 FROM creator_clicks_post_views v WHERE v.brand_id=p.brand_id AND v.post_id=p.id AND v.viewer_id=?) AS viewed,
            (SELECT r.reaction FROM creator_clicks_reactions r WHERE r.brand_id=p.brand_id AND r.post_id=p.id AND r.user_id=? LIMIT 1) AS my_reaction,
            CASE WHEN p.creator_id=? THEN 1 ELSE 0 END AS is_owner,
            EXISTS(SELECT 1 FROM creator_clicks_follows f WHERE f.brand_id=p.brand_id AND f.creator_id=p.creator_id AND f.follower_id=?) AS is_following
            FROM creator_clicks_posts p WHERE p.brand_id=? AND p.creator_id=? AND p.deleted_at IS NULL AND p.expires_at>UTC_TIMESTAMP()
            AND (p.creator_id=? OR p.audience="public" OR (p.audience="followers" AND EXISTS(SELECT 1 FROM creator_clicks_follows f WHERE f.brand_id=p.brand_id AND f.creator_id=p.creator_id AND f.follower_id=?)))
            AND (?=0 OR p.id<?)
            ORDER BY p.created_at DESC,p.id DESC LIMIT ' . $limit);
        $stmt->execute([$userId,$userId,$userId,$userId,current_brand_id(),$ownerId,$ownerId,$userId,$beforeId,$beforeId]);
        $posts = array_map('cc_post_row', $stmt->fetchAll());
        out(['profile' => $profile, 'posts' => $posts]);
    }
    $stmt = $pdo->prepare('SELECT p.id,p.creator_id,p.content_type,p.body,p.media_manifest,p.audience,p.reaction_policy,p.comment_policy,p.share_policy,p.save_policy,p.created_at,p.updated_at,p.expires_at,
        c.display_name,u.name,
        (SELECT COUNT(*) FROM creator_clicks_reactions r WHERE r.brand_id=p.brand_id AND r.post_id=p.id) AS reaction_count,
        (SELECT COUNT(*) FROM creator_clicks_post_views v WHERE v.brand_id=p.brand_id AND v.post_id=p.id) AS view_count,
        (SELECT r.reaction FROM creator_clicks_reactions r WHERE r.brand_id=p.brand_id AND r.post_id=p.id AND r.user_id=? LIMIT 1) AS my_reaction,
        CASE WHEN p.creator_id=? THEN 1 ELSE 0 END AS is_owner, 1 AS is_following
        FROM creator_clicks_posts p
        INNER JOIN creator_clicks_profiles c ON c.user_id=p.creator_id AND c.brand_id=p.brand_id AND c.channel_deleted_at IS NULL
        INNER JOIN users u ON u.id=p.creator_id AND u.brand_id=p.brand_id AND u.account_status="active"
        WHERE p.brand_id=? AND p.deleted_at IS NULL AND p.feed_expires_at>UTC_TIMESTAMP() AND p.audience IN ("public","followers")
        AND EXISTS(SELECT 1 FROM creator_clicks_follows f WHERE f.brand_id=p.brand_id AND f.creator_id=p.creator_id AND f.follower_id=?)
        AND NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE b.brand_id=p.brand_id AND ((b.blocker_id=? AND b.blocked_id=p.creator_id) OR (b.blocker_id=p.creator_id AND b.blocked_id=?)))
        AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE b.brand_id=? AND ((b.user_id=? AND b.blocked_user_id=p.creator_id) OR (b.user_id=p.creator_id AND b.blocked_user_id=?)))
        AND (?=0 OR p.id<?)
        ORDER BY p.created_at DESC,p.id DESC LIMIT ' . $limit);
    $stmt->execute([$userId, current_brand_id(),$userId, $userId, $userId, $userId, current_brand_id(), $userId, $userId, $beforeId, $beforeId]);
    out(['posts' => array_map('cc_post_row', $stmt->fetchAll())]);
}

$data = input();
$action = strtolower(trim((string)($data['action'] ?? '')));

if ($method === 'POST' && $action === 'mark_notifications_read') {
    $ids=$data['notification_ids'] ?? [];if(!is_array($ids) || count($ids)>100)fail('Provide up to 100 notification ids',422);$ids=array_values(array_unique(array_filter(array_map('intval',$ids),static fn($id)=>$id>0)));
    if($ids){$placeholders=implode(',',array_fill(0,count($ids),'?'));$stmt=$pdo->prepare("UPDATE creator_clicks_notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE brand_id=? AND recipient_id=? AND id IN ($placeholders)");$stmt->execute(array_merge([current_brand_id(),$userId],$ids));}else{$pdo->prepare('UPDATE creator_clicks_notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE brand_id=? AND recipient_id=?')->execute([current_brand_id(),$userId]);}
    $stmt=$pdo->prepare('SELECT COUNT(*) FROM creator_clicks_notifications n INNER JOIN users u ON u.id=n.actor_id AND u.brand_id=n.brand_id AND u.account_status="active" WHERE n.brand_id=? AND n.recipient_id=? AND n.read_at IS NULL AND NOT EXISTS(SELECT 1 FROM creator_clicks_blocks b WHERE b.brand_id=n.brand_id AND ((b.blocker_id=n.recipient_id AND b.blocked_id=n.actor_id) OR (b.blocker_id=n.actor_id AND b.blocked_id=n.recipient_id))) AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE b.brand_id=n.brand_id AND ((b.user_id=n.recipient_id AND b.blocked_user_id=n.actor_id) OR (b.user_id=n.actor_id AND b.blocked_user_id=n.recipient_id)))');$stmt->execute([current_brand_id(),$userId]);out(['updated'=>true,'unread_count'=>(int)$stmt->fetchColumn()]);
}

if ($method === 'POST' && in_array($action, ['block_creator','unblock_creator','mute_creator','unmute_creator','report_creator','report_post'], true)) {
    $creatorId = (int)($data['creator_id'] ?? 0);
    $postId = (int)($data['post_id'] ?? 0);
    if ($action === 'report_post') {
        if ($postId <= 0) fail('A broadcast is required', 422);
        $target = $pdo->prepare('SELECT creator_id FROM creator_clicks_posts WHERE id=? AND brand_id=? AND deleted_at IS NULL LIMIT 1');
        $target->execute([$postId,current_brand_id()]);
        $creatorId = (int)$target->fetchColumn();
        if ($creatorId <= 0) fail('Broadcast not found', 404);
    }
    if ($creatorId <= 0 || $creatorId === $userId) fail('Choose a valid creator', 422);
    $exists = $pdo->prepare('SELECT 1 FROM creator_clicks_profiles p INNER JOIN users u ON u.id=p.user_id AND u.brand_id=p.brand_id AND u.account_status="active" WHERE p.user_id=? AND p.brand_id=? AND p.channel_deleted_at IS NULL LIMIT 1');
    $exists->execute([$creatorId,current_brand_id()]);
    if (!$exists->fetchColumn()) fail('Creator not found', 404);

    if ($action === 'block_creator') {
        $pdo->beginTransaction();
        try {
            $pdo->prepare('INSERT IGNORE INTO creator_clicks_blocks(brand_id,blocker_id,blocked_id,created_at) VALUES(?,?,?,UTC_TIMESTAMP())')->execute([current_brand_id(),$userId,$creatorId]);
            $pdo->prepare('DELETE FROM creator_clicks_follows WHERE brand_id=? AND ((follower_id=? AND creator_id=?) OR (follower_id=? AND creator_id=?))')->execute([current_brand_id(),$userId,$creatorId,$creatorId,$userId]);
            $pdo->prepare('DELETE FROM creator_clicks_follow_requests WHERE brand_id=? AND ((follower_id=? AND creator_id=?) OR (follower_id=? AND creator_id=?))')->execute([current_brand_id(),$userId,$creatorId,$creatorId,$userId]);
            $pdo->prepare('DELETE FROM creator_clicks_saved_posts WHERE brand_id=? AND user_id=? AND post_id IN (SELECT id FROM creator_clicks_posts WHERE brand_id=? AND creator_id=?)')->execute([current_brand_id(),$userId,current_brand_id(),$creatorId]);
            $pdo->commit();
        } catch (Throwable $error) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $error; }
        out(['creator_id'=>$creatorId,'blocked'=>true]);
    }
    if ($action === 'unblock_creator') {
        $pdo->prepare('DELETE FROM creator_clicks_blocks WHERE brand_id=? AND blocker_id=? AND blocked_id=?')->execute([current_brand_id(),$userId,$creatorId]);
        out(['creator_id'=>$creatorId,'blocked'=>false]);
    }
    if ($action === 'mute_creator') {
        $pdo->prepare('INSERT IGNORE INTO creator_clicks_mutes(brand_id,user_id,creator_id,created_at) VALUES(?,?,?,UTC_TIMESTAMP())')->execute([current_brand_id(),$userId,$creatorId]);
        out(['creator_id'=>$creatorId,'muted'=>true]);
    }
    if ($action === 'unmute_creator') {
        $pdo->prepare('DELETE FROM creator_clicks_mutes WHERE brand_id=? AND user_id=? AND creator_id=?')->execute([current_brand_id(),$userId,$creatorId]);
        out(['creator_id'=>$creatorId,'muted'=>false]);
    }

    $reason = trim((string)($data['reason'] ?? ''));
    $details = trim((string)($data['details'] ?? ''));
    $allowedReasons = ['spam','harassment','hate','impersonation','nudity','violence','scam','other'];
    if (!in_array($reason, $allowedReasons, true)) fail('Choose a valid report reason', 422);
    if (cc_length($details) > 1000) fail('Report details must be 1000 characters or fewer', 422);
    $rate = $pdo->prepare('SELECT COUNT(*) FROM creator_clicks_safety_reports WHERE brand_id=? AND reporter_id=? AND created_at>=UTC_TIMESTAMP()-INTERVAL 1 DAY');
    $rate->execute([current_brand_id(),$userId]);
    if ((int)$rate->fetchColumn() >= 10) fail('You have reached the daily report limit. Try again later.', 429);
    $targetType = $action === 'report_post' ? 'post' : 'creator';
    $stmt = $pdo->prepare('INSERT IGNORE INTO creator_clicks_safety_reports(brand_id,reporter_id,creator_id,target_type,target_id,reason,details,status,created_at) VALUES(?,?,?,?,?,?,?,"pending",UTC_TIMESTAMP())');
    $stmt->execute([current_brand_id(),$userId,$creatorId,$targetType,$targetType === 'post' ? $postId : $creatorId,$reason,$details !== '' ? $details : null]);
    if ($stmt->rowCount() === 0) fail('You have already reported this item', 409);
    out(['reported'=>true,'status'=>'pending']);
}

if ($method === 'POST' && $action === 'profile') {
    $displayName = trim((string)($data['display_name'] ?? $user['name'] ?? ''));
    $channelName = trim((string)($data['channel_name'] ?? $displayName));
    $bio = trim((string)($data['bio'] ?? ''));
    $category = trim((string)($data['category'] ?? 'Creator'));
    if ($displayName === '' || cc_length($displayName) > 80) fail('Creator name must contain 1 to 80 characters', 422);
    if ($channelName === '' || cc_length($channelName) > 100) fail('Channel name must contain 1 to 100 characters', 422);
    if (cc_length($bio) > 300) fail('Creator bio must be 300 characters or fewer', 422);
    if ($category === '' || cc_length($category) > 60) fail('Choose a valid creator category', 422);

    $pdo->beginTransaction();
    try {
        $existing = $pdo->prepare('SELECT user_id,channel_deleted_at,channel_delete_expires_at,(channel_delete_expires_at>UTC_TIMESTAMP()) AS can_restore,channel_purged_at,avatar_path,channel_avatar_path,background_path FROM creator_clicks_profiles WHERE user_id=? AND brand_id=? FOR UPDATE');
        $existing->execute([$userId,current_brand_id()]);
        $row = $existing->fetch();
        if ($row && $row['channel_deleted_at'] !== null) {
            $expiry = $row['channel_delete_expires_at'];
            if (!$expiry || (int)$row['can_restore'] === 1) {
                $pdo->rollBack();
                fail('Your deleted Creator Clicks channel can be restored during its 30-day recovery period', 409);
            }
            if ($row['channel_purged_at'] === null) {
                // If the scheduled worker has not run yet, safely purge the expired channel here.
                $posts = $pdo->prepare('SELECT id,media_manifest FROM creator_clicks_posts WHERE brand_id=? AND creator_id=?');
                $posts->execute([current_brand_id(),$userId]);
                foreach ($posts->fetchAll() as $post) {
                    cc_queue_media_manifest($pdo, $userId, $post['media_manifest'] ?? null);
                    foreach (['creator_clicks_reactions','creator_clicks_post_views','creator_clicks_reports'] as $table) {
                        $pdo->prepare('DELETE FROM ' . $table . ' WHERE brand_id=? AND post_id=?')->execute([current_brand_id(),(int)$post['id']]);
                    }
                    $pdo->prepare('DELETE FROM creator_clicks_comment_reports WHERE brand_id=? AND comment_id IN (SELECT id FROM creator_clicks_comments WHERE brand_id=? AND post_id=?)')->execute([current_brand_id(),current_brand_id(),(int)$post['id']]);
                    $pdo->prepare('DELETE FROM creator_clicks_comments WHERE brand_id=? AND post_id=?')->execute([current_brand_id(),(int)$post['id']]);
                    $pdo->prepare('DELETE FROM creator_clicks_saved_posts WHERE brand_id=? AND post_id=?')->execute([current_brand_id(),(int)$post['id']]);
                }
                cc_queue_media_manifest($pdo, $userId, json_encode(['files' => array_values(array_filter([$row['avatar_path'] ?? null, $row['channel_avatar_path'] ?? null, $row['background_path'] ?? null]))]));
                $pdo->prepare('DELETE FROM creator_clicks_posts WHERE brand_id=? AND creator_id=?')->execute([current_brand_id(),$userId]);
                $pdo->prepare('DELETE FROM creator_clicks_follows WHERE brand_id=? AND (creator_id=? OR follower_id=?)')->execute([current_brand_id(),$userId, $userId]);
                $pdo->prepare('DELETE FROM creator_clicks_follow_requests WHERE brand_id=? AND (creator_id=? OR follower_id=?)')->execute([current_brand_id(),$userId,$userId]);
            }
            $stmt = $pdo->prepare('UPDATE creator_clicks_profiles SET channel_id=UUID(),display_name=?,channel_name=?,bio=?,category=?,avatar_path=NULL,channel_avatar_path=NULL,background_path=NULL,channel_deleted_at=NULL,channel_delete_expires_at=NULL,channel_purged_at=NULL,channel_recovery_incomplete=0,updated_at=UTC_TIMESTAMP() WHERE user_id=? AND brand_id=?');
            $stmt->execute([$displayName, $channelName, $bio, $category, $userId,current_brand_id()]);
        } elseif ($row) {
            $stmt = $pdo->prepare('UPDATE creator_clicks_profiles SET display_name=?,channel_name=?,bio=?,category=?,updated_at=UTC_TIMESTAMP() WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL');
            $stmt->execute([$displayName, $channelName, $bio, $category, $userId,current_brand_id()]);
        } else {
            $stmt = $pdo->prepare('INSERT INTO creator_clicks_profiles(brand_id,user_id,channel_id,display_name,channel_name,bio,category) VALUES(?,?,UUID(),?,?,?,?)');
            $stmt->execute([current_brand_id(),$userId, $displayName, $channelName, $bio, $category]);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
    out(['profile' => cc_profile($pdo, $userId, $userId)], 201);
}

if ($method === 'POST' && $action === 'restore_channel') {
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT channel_deleted_at,channel_delete_expires_at,(channel_delete_expires_at>UTC_TIMESTAMP()) AS can_restore FROM creator_clicks_profiles WHERE user_id=? AND brand_id=? FOR UPDATE');
        $stmt->execute([$userId,current_brand_id()]);
        $row = $stmt->fetch();
        if (!$row || $row['channel_deleted_at'] === null) {
            $pdo->rollBack();
            fail('There is no deleted Creator Clicks channel to restore', 404);
        }
        if (!$row['channel_delete_expires_at'] || (int)$row['can_restore'] !== 1) {
            $pdo->rollBack();
            fail('The 30-day channel recovery period has expired', 410);
        }
        $pdo->prepare('UPDATE creator_clicks_profiles SET channel_deleted_at=NULL,channel_delete_expires_at=NULL,updated_at=UTC_TIMESTAMP() WHERE user_id=? AND brand_id=?')->execute([$userId,current_brand_id()]);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
    out(['restored' => true, 'profile' => cc_profile($pdo, $userId, $userId)]);
}

if ($method === 'POST' && $action === 'update_profile_privacy') {
    $profileVisibility=(string)($data['profile_visibility'] ?? '');$followerListVisibility=(string)($data['follower_list_visibility'] ?? '');if(!in_array($profileVisibility,['public','private'],true))fail('Choose a valid profile visibility',422);if(!in_array($followerListVisibility,['owner','followers','public'],true))fail('Choose a valid follower-list visibility',422);
    $stmt=$pdo->prepare('UPDATE creator_clicks_profiles SET profile_visibility=?,follower_list_visibility=?,updated_at=UTC_TIMESTAMP() WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL');$stmt->execute([$profileVisibility,$followerListVisibility,$userId,current_brand_id()]);
    if(!$stmt->rowCount()){$check=$pdo->prepare('SELECT 1 FROM creator_clicks_profiles WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL');$check->execute([$userId,current_brand_id()]);if(!$check->fetchColumn())fail('Create your channel first',409);}out(['profile_visibility'=>$profileVisibility,'follower_list_visibility'=>$followerListVisibility]);
}

if ($method === 'POST' && $action === 'update_follow_policy') {
    $policy=(string)($data['follow_policy'] ?? '');
    if(!in_array($policy,['instant','approval'],true)) fail('Choose a valid follow policy',422);
    $stmt=$pdo->prepare('UPDATE creator_clicks_profiles SET follow_policy=?,updated_at=UTC_TIMESTAMP() WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL');
    $stmt->execute([$policy,$userId,current_brand_id()]);
    if(!$stmt->rowCount()){ $check=$pdo->prepare('SELECT 1 FROM creator_clicks_profiles WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL');$check->execute([$userId,current_brand_id()]);if(!$check->fetchColumn())fail('Create your channel first',409); }
    out(['follow_policy'=>$policy]);
}


if ($method === 'POST' && $action === 'update_post') {
    $postId = (int)($data['post_id'] ?? 0);
    $body = trim((string)($data['body'] ?? ''));
    $contentType = strtolower(trim((string)($data['content_type'] ?? 'text')));
    $mediaInput = $data['media'] ?? [];
    $audience = (string)($data['audience'] ?? 'public');
    if ($postId <= 0) fail('Post is required', 422);
    if (cc_length($body) > 300) fail('Captions must be 300 characters or fewer', 422);
    if (!in_array($contentType, ['text','image','video','mixed'], true)) fail('Unsupported Creator Clicks content type', 422);
    if (!is_array($mediaInput)) fail('Media manifest must be a list', 422);
    if (!in_array($audience, ['public','followers','private'], true)) fail('Choose a valid post audience', 422);
    $policies = [];
    foreach (['reaction','comment','share','save'] as $feature) {
        $value = (string)($data[$feature.'_policy'] ?? 'everyone');
        if (!in_array($value, ['everyone','followers','disabled'], true)) fail('Choose valid interaction permissions', 422);
        $policies[$feature] = $value;
    }
    $imageCount = 0; $videoCount = 0; $totalMediaBytes = 0; $files = [];
    foreach ($mediaInput as $item) {
        if (!is_array($item)) fail('Invalid media item', 422);
        $filename = basename((string)($item['filename'] ?? ''));
        if ($filename === '' || $filename !== (string)($item['filename'] ?? '') || !preg_match('/^[a-f0-9]{32}\\.(jpg|png|webp|mp4|mov|webm)$/i', $filename)) fail('Invalid media filename', 422);
        $path = dirname(__DIR__) . '/uploads/creator-clicks/brand-' . current_brand_id() . '/' . $userId . '/' . $filename;
        if (!is_file($path) && current_brand_id() === 1) $path = dirname(__DIR__) . '/uploads/creator-clicks/' . $userId . '/' . $filename;
        if (!is_file($path)) fail('One or more uploaded media files are unavailable', 422);
        $mime = cloudcomai_detect_mime_type($path);
        if (in_array($mime, ['image/jpeg','image/png','image/webp'], true)) {
            $fileBytes = (int)filesize($path);
            if ($fileBytes > 10 * 1024 * 1024) fail('Images must be no larger than 10 MB', 422);
            $totalMediaBytes += $fileBytes;
            $kind = 'image'; $imageCount++;
        } elseif (in_array($mime, ['video/mp4','video/quicktime','video/webm'], true)) {
            $fileBytes = (int)filesize($path);
            if ($fileBytes > 60 * 1024 * 1024) fail('Videos must be no larger than 60 MB', 422);
            $totalMediaBytes += $fileBytes;
            $duration = cloudcomai_video_duration_seconds($path, $mime);
            if ($duration === null || $duration > 60) fail('Each video must be verifiable and 60 seconds or shorter', 422);
            $kind = 'video'; $videoCount++;
        } else fail('Unsupported media type', 422);
        $files[] = ['filename'=>$filename,'type'=>$kind,'mime_type'=>$mime,'duration_seconds'=>$kind === 'video' ? $duration : null];
    }
    if ($contentType === 'text' && ($body === '' || $files)) fail('Text posts require text and no media', 422);
    if ($totalMediaBytes > 250 * 1024 * 1024) fail('Creator Clicks media posts cannot exceed 250 MB combined', 422);
    if ($contentType === 'image' && ($imageCount < 1 || $videoCount > 0)) fail('Image posts require one or more images and no videos', 422);
    if ($contentType === 'video' && ($videoCount < 1 || $imageCount > 0)) fail('Video posts require one or more videos and no images', 422);
    if ($contentType === 'mixed' && ($imageCount < 1 || $videoCount < 1)) fail('Mixed posts require at least one image and one video', 422);
    if ($contentType !== 'text') $contentType = $imageCount > 0 ? 'image' : 'video';
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT creator_id,media_manifest FROM creator_clicks_posts WHERE id=? AND brand_id=? AND deleted_at IS NULL AND expires_at>UTC_TIMESTAMP() FOR UPDATE');
        $stmt->execute([$postId,current_brand_id()]); $existing = $stmt->fetch();
        if (!$existing || (int)$existing['creator_id'] !== $userId) fail('Post not found or not owned by you', 404);
        $oldManifest = $existing['media_manifest'];
        $newManifest = $files ? json_encode(['files'=>$files], JSON_UNESCAPED_SLASHES) : null;
        $update = $pdo->prepare('UPDATE creator_clicks_posts SET content_type=?,body=?,media_manifest=?,audience=?,reaction_policy=?,comment_policy=?,share_policy=?,save_policy=?,updated_at=UTC_TIMESTAMP() WHERE id=? AND creator_id=? AND brand_id=? AND deleted_at IS NULL');
        $update->execute([$contentType,$body,$newManifest,$audience,$policies['reaction'],$policies['comment'],$policies['share'],$policies['save'],$postId,$userId,current_brand_id()]);
        if ($oldManifest) {
            $old = json_decode((string)$oldManifest, true); $oldFiles = is_array($old) ? ($old['files'] ?? []) : [];
            $keep = array_fill_keys(array_map(static fn($f) => (string)($f['filename'] ?? ''), $files), true);
            foreach (is_array($oldFiles) ? $oldFiles : [] as $oldFile) {
                $oldName = (string)($oldFile['filename'] ?? '');
                if ($oldName !== '' && !isset($keep[$oldName])) {
                    $queue = $pdo->prepare('INSERT IGNORE INTO creator_clicks_media_cleanup(brand_id,creator_id,filename,status,created_at) VALUES(?,?,?,"pending",UTC_TIMESTAMP())');
                    $queue->execute([current_brand_id(),$userId,$oldName]);
                }
            }
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
    out(['post_id'=>$postId,'content_type'=>$contentType,'updated_at'=>gmdate('Y-m-d H:i:s'),'is_edited'=>true]);
}

if ($method === 'POST' && $action === 'update_post_settings') {
    $postId=(int)($data['post_id'] ?? 0); $audience=(string)($data['audience'] ?? '');
    $values=[];
    foreach(['reaction','comment','share','save'] as $feature){$v=(string)($data[$feature.'_policy'] ?? '');if(!in_array($v,['everyone','followers','disabled'],true))fail('Choose valid interaction permissions',422);$values[]=$v;}
    if($postId<=0 || !in_array($audience,['public','followers','private'],true))fail('Choose a valid post audience',422);
    $stmt=$pdo->prepare('UPDATE creator_clicks_posts SET audience=?,reaction_policy=?,comment_policy=?,share_policy=?,save_policy=? WHERE id=? AND creator_id=? AND brand_id=? AND deleted_at IS NULL');
    $stmt->execute([$audience,...$values,$postId,$userId,current_brand_id()]);
    if(!$stmt->rowCount()){ $check=$pdo->prepare('SELECT 1 FROM creator_clicks_posts WHERE id=? AND creator_id=? AND brand_id=? AND deleted_at IS NULL');$check->execute([$postId,$userId,current_brand_id()]);if(!$check->fetchColumn())fail('Post not found or not owned by you',404); }
    out(['post_id'=>$postId,'audience'=>$audience,'reaction_policy'=>$values[0],'comment_policy'=>$values[1],'share_policy'=>$values[2],'save_policy'=>$values[3]]);
}

if ($method === 'POST' && in_array($action,['decide_follow_request','cancel_follow_request','remove_follower'],true)) {
    if($action==='remove_follower'){
        $followerId=(int)($data['follower_id'] ?? 0);if($followerId<=0)fail('Follower is required',422);
        $pdo->prepare('DELETE FROM creator_clicks_follows WHERE brand_id=? AND follower_id=? AND creator_id=?')->execute([current_brand_id(),$followerId,$userId]);
        out(['follower_id'=>$followerId,'removed'=>true]);
    }
    if($action==='cancel_follow_request'){
        $creatorId=(int)($data['creator_id'] ?? 0);if($creatorId<=0)fail('Creator is required',422);
        $pdo->prepare("UPDATE creator_clicks_follow_requests SET status='cancelled',decided_at=UTC_TIMESTAMP(),updated_at=UTC_TIMESTAMP() WHERE brand_id=? AND follower_id=? AND creator_id=? AND status='pending'")->execute([current_brand_id(),$userId,$creatorId]);
        out(['creator_id'=>$creatorId,'cancelled'=>true]);
    }
    $requestId=(int)($data['request_id'] ?? 0);$decision=(string)($data['decision'] ?? '');
    if($requestId<=0 || !in_array($decision,['approve','reject'],true))fail('Choose a valid request decision',422);
    $pdo->beginTransaction();
    try{
        $stmt=$pdo->prepare("SELECT id,follower_id FROM creator_clicks_follow_requests WHERE id=? AND brand_id=? AND creator_id=? AND status='pending' FOR UPDATE");
        $stmt->execute([$requestId,current_brand_id(),$userId]);$request=$stmt->fetch();if(!$request)fail('Pending request not found',404);
        if($decision==='approve'){
            $pdo->prepare('INSERT IGNORE INTO creator_clicks_follows(brand_id,follower_id,creator_id,created_at) VALUES(?,?,?,UTC_TIMESTAMP())')->execute([current_brand_id(),(int)$request['follower_id'],$userId]);
            cc_notify($pdo,(int)$request['follower_id'],$userId,'follow_approved',null,null,'follow-approved:'.current_brand_id().':'.(int)$request['id']);
        }
        $pdo->prepare('UPDATE creator_clicks_follow_requests SET status=?,decided_at=UTC_TIMESTAMP(),updated_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=?')->execute([$decision==='approve'?'approved':'rejected',$requestId,current_brand_id()]);
        $pdo->commit();
    }catch(Throwable $error){if($pdo->inTransaction())$pdo->rollBack();throw $error;}
    out(['request_id'=>$requestId,'status'=>$decision==='approve'?'approved':'rejected']);
}

if ($method === 'POST' && in_array($action, ['follow','unfollow'], true)) {
    $creatorId = (int)($data['creator_id'] ?? 0);
    if ($creatorId <= 0 || $creatorId === $userId) fail('Choose another creator to follow', 422);
    $profile = $pdo->prepare('SELECT user_id FROM creator_clicks_profiles WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL');
    $profile->execute([$creatorId,current_brand_id()]);
    if (!$profile->fetchColumn() || cc_blocked($pdo, $userId, $creatorId)) fail('Creator is unavailable', 404);
    if ($action === 'follow') {
        $followingCheck=$pdo->prepare('SELECT 1 FROM creator_clicks_follows WHERE brand_id=? AND follower_id=? AND creator_id=? LIMIT 1');
        $followingCheck->execute([current_brand_id(),$userId,$creatorId]);
        if ($followingCheck->fetchColumn()) out(['creator_id'=>$creatorId,'is_following'=>true,'status'=>'approved']);
        $policyStmt=$pdo->prepare('SELECT follow_policy FROM creator_clicks_profiles WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL');
        $policyStmt->execute([$creatorId,current_brand_id()]);$policy=(string)($policyStmt->fetchColumn() ?: 'instant');
        if($policy==='approval'){
            // Re-following after an earlier approval/cancellation must reopen the
            // existing relationship row instead of treating its unique-key
            // conflict as an already-pending request.
            $pdo->prepare("INSERT INTO creator_clicks_follow_requests(brand_id,follower_id,creator_id,status,created_at,updated_at) VALUES(?,?,?,'pending',UTC_TIMESTAMP(),UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE status='pending',created_at=UTC_TIMESTAMP(),decided_at=NULL,updated_at=UTC_TIMESTAMP()")
                ->execute([current_brand_id(),$userId,$creatorId]);
            $request=$pdo->prepare("SELECT id,created_at FROM creator_clicks_follow_requests WHERE brand_id=? AND follower_id=? AND creator_id=? AND status='pending'");$request->execute([current_brand_id(),$userId,$creatorId]);$requestRow=$request->fetch();if($requestRow)cc_notify($pdo,$creatorId,$userId,'follow_request',null,null,'follow-request:'.current_brand_id().':'.(int)$requestRow['id'].':'.(string)$requestRow['created_at']);
            out(['creator_id'=>$creatorId,'is_following'=>false,'status'=>'pending'],201);
        }
        $pdo->prepare('INSERT IGNORE INTO creator_clicks_follows(brand_id,follower_id,creator_id,created_at) VALUES(?,?,?,UTC_TIMESTAMP())')->execute([current_brand_id(),$userId,$creatorId]);
        $followTime=$pdo->prepare('SELECT created_at FROM creator_clicks_follows WHERE brand_id=? AND follower_id=? AND creator_id=?');$followTime->execute([current_brand_id(),$userId,$creatorId]);cc_notify($pdo,$creatorId,$userId,'new_follower',null,null,'follow:'.current_brand_id().':'.$userId.':'.$creatorId.':'.(string)$followTime->fetchColumn());
        $pdo->prepare("UPDATE creator_clicks_follow_requests SET status='approved',decided_at=UTC_TIMESTAMP(),updated_at=UTC_TIMESTAMP() WHERE brand_id=? AND follower_id=? AND creator_id=? AND status='pending'")->execute([current_brand_id(),$userId,$creatorId]);
        out(['creator_id'=>$creatorId,'is_following'=>true,'status'=>'approved']);
    }
    $pdo->prepare('DELETE FROM creator_clicks_follows WHERE brand_id=? AND follower_id=? AND creator_id=?')->execute([current_brand_id(),$userId,$creatorId]);
    $pdo->prepare("UPDATE creator_clicks_follow_requests SET status='cancelled',decided_at=UTC_TIMESTAMP(),updated_at=UTC_TIMESTAMP() WHERE brand_id=? AND follower_id=? AND creator_id=? AND status='pending'")->execute([current_brand_id(),$userId,$creatorId]);
    out(['creator_id'=>$creatorId,'is_following'=>false,'status'=>'not_following']);
}

if ($method === 'POST' && in_array($action,['comment','edit_comment','delete_comment','report_comment','save_post','unsave_post','share_post'],true)) {
    $postId=(int)($data['post_id'] ?? 0);
    if($action==='unsave_post'){
        $pdo->prepare('DELETE FROM creator_clicks_saved_posts WHERE brand_id=? AND user_id=? AND post_id=?')->execute([current_brand_id(),$userId,$postId]);
        out(['post_id'=>$postId,'saved'=>false]);
    }
    $post=cc_authorized_post($pdo,$postId,$userId);
    if($action==='comment'){
        if(!cc_interaction_allowed($post,'comment'))fail('Comments are disabled for this post or unavailable to your account',403);
        $body=trim((string)($data['body'] ?? ''));if($body==='' || cc_length($body)>1000)fail('Comments must contain 1 to 1000 characters',422);
        $parentId=(int)($data['parent_comment_id'] ?? 0);
        $notificationRecipient=(int)$post['creator_id'];if($parentId>0){$parent=$pdo->prepare('SELECT id,author_id FROM creator_clicks_comments WHERE brand_id=? AND id=? AND post_id=? AND parent_comment_id IS NULL AND deleted_at IS NULL');$parent->execute([current_brand_id(),$parentId,$postId]);$parentRow=$parent->fetch();if(!$parentRow)fail('Reply target is unavailable',404);$notificationRecipient=(int)$parentRow['author_id'];}
        $stmt=$pdo->prepare('INSERT INTO creator_clicks_comments(brand_id,post_id,parent_comment_id,author_id,body) VALUES(?,?,?,?,?)');$stmt->execute([current_brand_id(),$postId,$parentId>0?$parentId:null,$userId,$body]);$commentId=(int)$pdo->lastInsertId();cc_notify($pdo,$notificationRecipient,$userId,$parentId>0?'comment_reply':'new_comment',$postId,$commentId,'comment:'.current_brand_id().':'.$commentId);
        out(['comment_id'=>$commentId,'post_id'=>$postId,'body'=>$body],201);
    }
    if($action==='edit_comment'){
        if(!cc_interaction_allowed($post,'comment'))fail('Comments are disabled for this post or unavailable to your account',403);
        $id=(int)($data['comment_id'] ?? 0);$body=trim((string)($data['body'] ?? ''));if($id<=0 || $body==='' || cc_length($body)>1000)fail('Provide a valid comment',422);
        $stmt=$pdo->prepare('UPDATE creator_clicks_comments SET body=?,edited_at=UTC_TIMESTAMP(),updated_at=UTC_TIMESTAMP() WHERE brand_id=? AND id=? AND post_id=? AND author_id=? AND deleted_at IS NULL');
        $stmt->execute([$body,current_brand_id(),$id,$postId,$userId]);if(!$stmt->rowCount())fail('Comment not found or you cannot edit it',404);out(['comment_id'=>$id,'updated'=>true]);
    }
    if($action==='delete_comment'){
        $id=(int)($data['comment_id'] ?? 0);if($id<=0)fail('Comment is required',422);
        $stmt=$pdo->prepare('UPDATE creator_clicks_comments SET deleted_at=UTC_TIMESTAMP(),updated_at=UTC_TIMESTAMP() WHERE brand_id=? AND id=? AND post_id=? AND deleted_at IS NULL AND (author_id=? OR ?=?)');
        $stmt->execute([current_brand_id(),$id,$postId,$userId,$userId,(int)$post['creator_id']]);if(!$stmt->rowCount())fail('Comment not found or you cannot delete it',404);
        $pdo->prepare('UPDATE creator_clicks_comments SET deleted_at=UTC_TIMESTAMP(),updated_at=UTC_TIMESTAMP() WHERE brand_id=? AND parent_comment_id=? AND post_id=? AND deleted_at IS NULL')->execute([current_brand_id(),$id,$postId]);
        out(['comment_id'=>$id,'deleted'=>true]);
    }
    if($action==='report_comment'){
        $id=(int)($data['comment_id'] ?? 0);$reason=trim((string)($data['reason'] ?? ''));$details=trim((string)($data['details'] ?? ''));
        if($id<=0 || $reason==='' || cc_length($reason)>80 || cc_length($details)>500)fail('Provide a valid comment report',422);
        $stmt=$pdo->prepare('INSERT IGNORE INTO creator_clicks_comment_reports(brand_id,comment_id,reporter_id,reason,details) SELECT brand_id,id,?,?,? FROM creator_clicks_comments WHERE brand_id=? AND id=? AND post_id=? AND deleted_at IS NULL');
        $stmt->execute([current_brand_id(),$userId,$reason,$details,current_brand_id(),$id,$postId]);if(!$stmt->rowCount())fail('Comment not found or already reported',404);out(['comment_id'=>$id,'reported'=>true],201);
    }
    if($action==='save_post'){
        if(!cc_interaction_allowed($post,'save'))fail('Saving is disabled for this post or unavailable to your account',403);
        $pdo->prepare('INSERT IGNORE INTO creator_clicks_saved_posts(brand_id,user_id,post_id) VALUES(?,?,?)')->execute([current_brand_id(),$userId,$postId]);out(['post_id'=>$postId,'saved'=>true]);
    }
    if($action==='share_post'){
        if(!cc_interaction_allowed($post,'share'))fail('Sharing is disabled for this post or unavailable to your account',403);
        $sharePath='/#app/creator-clicks/post/'.$postId;
        $webBase = rtrim(current_brand_web_url(), '/');
        if ($webBase === '') fail('Sharing is not configured for this brand', 503);
        out(['post_id'=>$postId,'share_path'=>$sharePath,'share_url'=>$webBase.$sharePath,'access_rechecked'=>true]);
    }
}

if ($method === 'POST' && $action === 'publish') {
    $body = trim((string)($data['body'] ?? ''));
    if (cc_length($body) > 300) fail('Captions must be 300 characters or fewer', 422);
    $contentType = strtolower(trim((string)($data['content_type'] ?? 'text')));
    if (!in_array($contentType, ['text','image','video','mixed'], true)) fail('Unsupported Creator Clicks content type', 422);
    $mediaInput = $data['media'] ?? [];
    if (!is_array($mediaInput)) fail('Media manifest must be a list', 422);
    $files = [];
    $totalMediaBytes = 0;
    if ($contentType === 'text') {
        if ($body === '' || $mediaInput) fail('Text posts require text and no media files', 422);
    } elseif (count($mediaInput) < 1) {
        fail('Choose at least one image or video for a media post', 422);
    }
    foreach ($mediaInput as $item) {
        if (!is_array($item)) fail('Invalid media item', 422);
        $filename = basename((string)($item['filename'] ?? ''));
        $kind = (string)($item['type'] ?? '');
        if ($filename === '' || basename($filename) !== (string)($item['filename'] ?? '') || !preg_match('/^[a-f0-9]{32}\\.(jpg|png|webp|mp4|mov|webm)$/i', $filename)) fail('Invalid media filename', 422);
        $path = dirname(__DIR__) . '/uploads/creator-clicks/brand-' . current_brand_id() . '/' . $userId . '/' . $filename;
        if (!is_file($path) && current_brand_id() === 1) $path = dirname(__DIR__) . '/uploads/creator-clicks/' . $userId . '/' . $filename;
        if (!is_file($path)) fail('One or more uploaded media files are unavailable', 422);
        $mime = cloudcomai_detect_mime_type($path);
        $fileSize = (int)filesize($path);
        if ($fileSize <= 0) fail('One or more uploaded media files are empty', 422);
        $totalMediaBytes += $fileSize;
        if ($totalMediaBytes > 250 * 1024 * 1024) fail('Creator Clicks media posts cannot exceed 250 MB combined', 422);
        if ($kind === 'image') {
            if (!in_array($mime, ['image/jpeg','image/png','image/webp'], true) || $fileSize > 10 * 1024 * 1024) fail('Images must be valid JPG, PNG or WebP files no larger than 10 MB', 422);
            $duration = null;
        } elseif ($kind === 'video') {
            if (!in_array($mime, ['video/mp4','video/quicktime','video/webm'], true)) fail('Invalid video media type', 422);
            if ($fileSize > 60 * 1024 * 1024) fail('Videos must be no larger than 60 MB', 422);
            $duration = cloudcomai_video_duration_seconds($path, $mime);
            if ($duration === null) fail('The server could not verify one of the video files. Please re-upload it as a standard MP4 or MOV.', 422);
            if ($duration > 60) fail('Each Creator Clicks video must be 60 seconds or shorter', 422);
        } else {
            fail('Invalid media type', 422);
        }
        $files[] = ['filename' => $filename, 'type' => $kind, 'mime_type' => $mime, 'size_bytes' => $fileSize, 'duration_seconds' => $kind === 'video' ? $duration : null];
    }
    if ($contentType !== 'text' && !$files) fail('Choose at least one media file', 422);
    if ($contentType !== 'text') {
        $hasImage = count(array_filter($files, static fn(array $file): bool => $file['type'] === 'image')) > 0;
        $hasVideo = count(array_filter($files, static fn(array $file): bool => $file['type'] === 'video')) > 0;
        // The existing schema stores media kind as image/video; the ordered manifest preserves each mixed item type.
        $contentType = $hasImage ? 'image' : 'video';
    }
    $profile = $pdo->prepare('SELECT user_id FROM creator_clicks_profiles WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL');
    $profile->execute([$userId,current_brand_id()]);
    if (!$profile->fetchColumn()) fail('Create your Creator Clicks profile before publishing', 409);
    $audience=(string)($data['audience'] ?? 'public');
    if(!in_array($audience,['public','followers','private'],true))fail('Choose a valid post audience',422);
    $policies=[];
    foreach(['reaction','comment','share','save'] as $feature){$value=(string)($data[$feature.'_policy'] ?? 'everyone');if(!in_array($value,['everyone','followers','disabled'],true))fail('Choose valid interaction permissions',422);$policies[$feature]=$value;}
    $manifest = $files ? json_encode(['files' => $files], JSON_UNESCAPED_SLASHES) : null;
    $stmt = $pdo->prepare('INSERT INTO creator_clicks_posts(brand_id,creator_id,content_type,body,media_manifest,audience,reaction_policy,comment_policy,share_policy,save_policy,created_at,updated_at,feed_expires_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 24 HOUR,UTC_TIMESTAMP()+INTERVAL 90 DAY)');
    $stmt->execute([current_brand_id(),$userId,$contentType,$body,$manifest,$audience,$policies['reaction'],$policies['comment'],$policies['share'],$policies['save']]);
    out(['post_id'=>(int)$pdo->lastInsertId(),'content_type'=>$contentType,'audience'=>$audience,'reaction_policy'=>$policies['reaction'],'comment_policy'=>$policies['comment'],'share_policy'=>$policies['share'],'save_policy'=>$policies['save'],'expires_in_days'=>90,'feed_visibility_hours'=>24],201);
}

if ($method === 'POST' && $action === 'react') {
    $postId = (int)($data['post_id'] ?? 0);
    $reaction = trim((string)($data['reaction'] ?? ''));
    $allowed = ['👍','❤️','😂','🔥','👏','😮','😢'];
    if ($postId <= 0 || !in_array($reaction, $allowed, true)) fail('Choose a valid reaction', 422);
    $post = $pdo->prepare('SELECT p.*,c.profile_visibility FROM creator_clicks_posts p INNER JOIN creator_clicks_profiles c ON c.user_id=p.creator_id AND c.brand_id=p.brand_id AND c.channel_deleted_at IS NULL WHERE p.id=? AND p.brand_id=? AND p.deleted_at IS NULL AND p.expires_at>UTC_TIMESTAMP() LIMIT 1');
    $post->execute([$postId,current_brand_id()]);
    $postRow=$post->fetch();
    $creatorId = (int)($postRow['creator_id'] ?? 0);
    if (!$creatorId || cc_blocked($pdo, $userId, $creatorId)) fail('Broadcast is unavailable', 404);
    $isFollower=$creatorId===$userId;
    if(!$isFollower){$follow=$pdo->prepare('SELECT 1 FROM creator_clicks_follows WHERE brand_id=? AND follower_id=? AND creator_id=?');$follow->execute([current_brand_id(),$userId,$creatorId]);$isFollower=(bool)$follow->fetchColumn();}
    $canView=$creatorId===$userId || ((($postRow['profile_visibility'] ?? 'public')!=='private' || $isFollower) && ($postRow['audience']==='public' || ($postRow['audience']==='followers' && $isFollower)));
    if(!$canView) fail('Broadcast is unavailable',404);
    if(($postRow['reaction_policy'] ?? 'everyone')==='disabled' || (($postRow['reaction_policy'] ?? 'everyone')==='followers' && !$isFollower)) fail('Reactions are disabled for this post or unavailable to your account',403);
    $currentReaction = $pdo->prepare('SELECT reaction FROM creator_clicks_reactions WHERE brand_id=? AND post_id=? AND user_id=? LIMIT 1');
    $currentReaction->execute([current_brand_id(),$postId,$userId]);
    $previousReaction = $currentReaction->fetchColumn();
    if ($previousReaction === $reaction) {
        $remove = $pdo->prepare('DELETE FROM creator_clicks_reactions WHERE brand_id=? AND post_id=? AND user_id=?');
        $remove->execute([current_brand_id(),$postId,$userId]);
        out(['post_id'=>$postId,'reaction'=>null,'removed'=>true]);
    }
    $stmt = $pdo->prepare('INSERT INTO creator_clicks_reactions(brand_id,post_id,user_id,reaction) VALUES(?,?,?,?)
        ON DUPLICATE KEY UPDATE reaction=VALUES(reaction),updated_at=UTC_TIMESTAMP()');
    $stmt->execute([current_brand_id(),$postId, $userId, $reaction]);
    if ($previousReaction === false) {
        cc_notify($pdo,$creatorId,$userId,'new_reaction',$postId,null,'reaction:'.current_brand_id().':'.$postId.':'.$userId.':'.$reaction);
    }
    out(['post_id'=>$postId,'reaction'=>$reaction,'removed'=>false,'changed'=>$previousReaction !== false]);
}

if ($method === 'POST' && $action === 'view') {
    $postId = (int)($data['post_id'] ?? 0);
    $stmt = $pdo->prepare('SELECT p.*,c.profile_visibility FROM creator_clicks_posts p INNER JOIN creator_clicks_profiles c ON c.user_id=p.creator_id AND c.brand_id=p.brand_id AND c.channel_deleted_at IS NULL WHERE p.id=? AND p.brand_id=? AND p.deleted_at IS NULL AND p.expires_at>UTC_TIMESTAMP() LIMIT 1');
    $stmt->execute([$postId,current_brand_id()]);
    $post = $stmt->fetch();
    $creatorId = (int)($post['creator_id'] ?? 0);
    if (!$creatorId || cc_blocked($pdo, $userId, $creatorId)) fail('Broadcast is unavailable', 404);
    $isFollower=$creatorId===$userId;
    if(!$isFollower){$follow=$pdo->prepare('SELECT 1 FROM creator_clicks_follows WHERE brand_id=? AND follower_id=? AND creator_id=?');$follow->execute([current_brand_id(),$userId,$creatorId]);$isFollower=(bool)$follow->fetchColumn();}
    if(!($creatorId===$userId || ((($post['profile_visibility'] ?? 'public')!=='private' || $isFollower) && ($post['audience']==='public' || ($post['audience']==='followers' && $isFollower))))) fail('Broadcast is unavailable',404);
    if ($creatorId === $userId) out(['post_id' => $postId, 'viewed' => false, 'counted' => false]);
    $pdo->prepare('INSERT IGNORE INTO creator_clicks_post_views(brand_id,post_id,viewer_id,viewed_at) VALUES(?,?,?,UTC_TIMESTAMP())')->execute([current_brand_id(),$postId, $userId]);
    out(['post_id' => $postId, 'viewed' => true]);
}

if ($method === 'POST' && $action === 'report') {
    $postId = (int)($data['post_id'] ?? 0);
    cc_authorized_post($pdo,$postId,$userId);
    $reason = trim((string)($data['reason'] ?? ''));
    $details = trim((string)($data['details'] ?? ''));
    if ($postId <= 0 || $reason === '' || cc_length($reason) > 80 || cc_length($details) > 500) fail('Provide a valid report reason', 422);
    $stmt = $pdo->prepare('INSERT IGNORE INTO creator_clicks_reports(brand_id,post_id,reporter_id,reason,details,created_at) SELECT p.brand_id,p.id,?,?,?,UTC_TIMESTAMP() FROM creator_clicks_posts p INNER JOIN creator_clicks_profiles c ON c.user_id=p.creator_id AND c.brand_id=p.brand_id AND c.channel_deleted_at IS NULL WHERE p.id=? AND p.brand_id=? AND p.deleted_at IS NULL AND p.expires_at>UTC_TIMESTAMP()');
    $stmt->execute([$userId, $reason, $details, $postId,current_brand_id()]);
    if ($stmt->rowCount() === 0) fail('Broadcast not found or already reported', 404);
    out(['post_id' => $postId, 'reported' => true], 201);
}

if ($method === 'DELETE') {
    // Channel deletion is a standalone operation; it never requires a broadcast/post id.
    // Accept the explicit action from query and JSON body so API gateways/clients
    // that normalize DELETE query strings cannot accidentally fall through to post deletion.
    $deleteData = input();
    $operation = strtolower(trim((string)($_GET['action'] ?? $deleteData['action'] ?? 'post')));
    if ($operation === 'channel') {
        $pdo->beginTransaction();
        try {
            $channel = $pdo->prepare('SELECT user_id,channel_deleted_at FROM creator_clicks_profiles WHERE user_id=? AND brand_id=? FOR UPDATE');
            $channel->execute([$userId,current_brand_id()]);
            $owned = $channel->fetch();
            if (!$owned || $owned['channel_deleted_at'] !== null) fail('Active Creator Clicks channel not found', 404);
            // Soft-delete only: posts, followers, reactions, views and media are retained for recovery.
            $pdo->prepare('UPDATE creator_clicks_profiles SET channel_deleted_at=UTC_TIMESTAMP(),channel_delete_expires_at=UTC_TIMESTAMP()+INTERVAL 30 DAY,channel_recovery_incomplete=0,updated_at=UTC_TIMESTAMP() WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL')->execute([$userId,current_brand_id()]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
        $expiry = $pdo->prepare('SELECT channel_delete_expires_at FROM creator_clicks_profiles WHERE user_id=? AND brand_id=?');
        $expiry->execute([$userId,current_brand_id()]);
        out(['channel_deleted' => true, 'recoverable_for_days' => 30, 'expires_at' => $expiry->fetchColumn(), 'account_preserved' => true]);
    }

    $postId = (int)($_GET['post_id'] ?? 0);
    if ($postId <= 0) fail('Post id is required', 422);
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT id,media_manifest FROM creator_clicks_posts WHERE id=? AND brand_id=? AND creator_id=? AND deleted_at IS NULL FOR UPDATE');
        $stmt->execute([$postId,current_brand_id(), $userId]);
        $post = $stmt->fetch();
        if (!$post) fail('Post not found or you do not own it', 404);
        cc_queue_media_manifest($pdo, $userId, $post['media_manifest'] ?? null);
        $pdo->prepare('DELETE FROM creator_clicks_reactions WHERE brand_id=? AND post_id=?')->execute([current_brand_id(),$postId]);
        $pdo->prepare('DELETE FROM creator_clicks_post_views WHERE brand_id=? AND post_id=?')->execute([current_brand_id(),$postId]);
        $pdo->prepare('DELETE FROM creator_clicks_reports WHERE brand_id=? AND post_id=?')->execute([current_brand_id(),$postId]);
        $pdo->prepare('DELETE FROM creator_clicks_comment_reports WHERE brand_id=? AND comment_id IN (SELECT id FROM creator_clicks_comments WHERE brand_id=? AND post_id=?)')->execute([current_brand_id(),current_brand_id(),$postId]);
        $pdo->prepare('DELETE FROM creator_clicks_comments WHERE brand_id=? AND post_id=?')->execute([current_brand_id(),$postId]);
        $pdo->prepare('DELETE FROM creator_clicks_saved_posts WHERE brand_id=? AND post_id=?')->execute([current_brand_id(),$postId]);
        $pdo->prepare('DELETE FROM creator_clicks_posts WHERE id=? AND brand_id=? AND creator_id=?')->execute([$postId,current_brand_id(), $userId]);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
    out(['post_id' => $postId, 'deleted' => true, 'channel_preserved' => true]);
}

fail('Unsupported Creator Clicks action', 405);
