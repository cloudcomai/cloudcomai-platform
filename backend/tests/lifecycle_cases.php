<?php
// Included by privacy_messaging_test.php, using its isolated database/server.
$migration=file_get_contents(__DIR__.'/../database/migrations/012_chat_lifecycle_controls.sql');
preg_match_all('/CREATE TABLE IF NOT EXISTS ([a-z_]+)/',$migration,$tableMatches);
function lifecycle_schema_snapshot(PDO $pdo, string $table): array {
    $columns = $pdo->query("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_ASSOC);
    $columns = array_map(static fn($row) => array_intersect_key($row, array_flip(['Field','Type','Null','Default','Extra'])), $columns);
    $indexes = $pdo->query("SHOW INDEX FROM `$table`")->fetchAll(PDO::FETCH_ASSOC);
    $indexes = array_map(static fn($row) => array_intersect_key($row, array_flip(['Key_name','Non_unique','Seq_in_index','Column_name','Collation','Sub_part','Null','Index_type'])), $indexes);
    usort($indexes, static fn($a,$b) => strcmp(json_encode($a), json_encode($b)));
    return ['columns'=>$columns,'indexes'=>$indexes];
}
$structures=[];
foreach ($tableMatches[1] as $table) {
    $structures[$table]=lifecycle_schema_snapshot($admin,$table);
    $admin->exec("DROP TABLE `$table`");
}
$admin->exec($migration); $admin->exec($migration);
// Migration 044 is the follow-up brand-scope step for the legacy session table
// recreated above. Apply it before comparing the upgraded schema with fresh install.
$brandSessionMigration=file_get_contents(__DIR__.'/../database/migrations/044_brand_scoped_sessions.sql');
$admin->exec($brandSessionMigration); $admin->exec($brandSessionMigration);
$brandNotificationMigration=file_get_contents(__DIR__.'/../database/migrations/045_brand_scoped_notifications.sql');
$admin->exec($brandNotificationMigration); $admin->exec($brandNotificationMigration);
// Migration 050 adds brand_id to remaining lifecycle tables, including
// message_deletions and file_cleanup_queue, before the schema comparison.
$remainingBrandMigration=file_get_contents(__DIR__.'/../database/migrations/050_brand_scope_remaining_account_data.sql');
$admin->exec($remainingBrandMigration); $admin->exec($remainingBrandMigration);
foreach ($structures as $table=>$expected) check(lifecycle_schema_snapshot($admin,$table)===$expected,"Upgrade schema differs from fresh install: $table");
// Apply the additive relationship constraints after comparing the legacy upgrade
// shape with fresh install; these constraints are intentionally absent from the
// base fresh-install schema until the ordered migration runner reaches 054.
$remainingRelationshipMigration=file_get_contents(__DIR__.'/../database/migrations/054_brand_scoped_account_relationships.sql');
$admin->exec($remainingRelationshipMigration); $admin->exec($remainingRelationshipMigration);
$idempotencyMigration=file_get_contents(__DIR__.'/../database/migrations/056_brand_scoped_message_idempotency.sql');
$admin->exec($idempotencyMigration); $admin->exec($idempotencyMigration);

$admin->exec("INSERT INTO chats(id,type,name,owner_id,retention_seconds) VALUES(100,'group','Lifecycle fixture',1,3600)");
$admin->exec("INSERT INTO chat_members(chat_id,user_id,role,status) VALUES(100,1,'owner','active'),(100,2,'member','active')");
request('POST','v1/notifications/device-token',2,['token'=>'ExponentPushToken[lifecycle-only]','platform'=>'ANDROID']);
$send=['chat_id'=>100,'body'=>'Exactly once 😀','client_message_id'=>'integration-retry-123'];
$first=request('POST','v1/messages',1,$send,201)['data']['message'];
$replayed=request('POST','v1/messages',1,$send,201)['data'];
check((int)$first['id']===(int)$replayed['message']['id'] && $replayed['replayed'],'Retry duplicated message');
$changed=$send; $changed['body']='Different payload';
request('POST','v1/messages',1,$changed,409);
$id=(int)$first['id'];
check((int)$admin->query("SELECT COUNT(*) FROM notification_history WHERE JSON_EXTRACT(data_json,'$.message_id')=$id")->fetchColumn()===1,'Retry duplicated notification');
$own=request('GET','v1/messages?chat_id=100',1)['data']['messages'][0];
$other=request('GET','v1/messages?chat_id=100',2)['data']['messages'][0];
check($own['client_message_id']===$send['client_message_id'] && $other['client_message_id']===null,'Client retry key not isolated by account');
request('POST','v1/messages/saved',2,['message_id'=>$id]);
request('POST','v1/messages/saved',2,['message_id'=>$id]);
request('POST','v1/messages/saved',3,['message_id'=>$id],404);
check(count(request('GET','v1/messages/saved',2)['data']['messages'])===1,'Bookmark duplicated or missing');
check(count(request('GET','v1/messages/saved',1)['data']['messages'])===0,'Bookmark leaked to another user');

$newer=request('POST','v1/messages',1,['chat_id'=>100,'body'=>'Unread after watermark'],201)['data']['message'];
$newerId=(int)$newer['id'];
$receipt=request('POST','v1/notifications/chat-state',2,['chat_id'=>100,'mark_read'=>true,'last_read_message_id'=>$id])['data'];
check($receipt['unread_messages_count']===1,'Read receipt consumed a later unseen message');
request('POST','v1/notifications/chat-state',2,['chat_id'=>100,'mark_read'=>true,'last_read_message_id'=>1]);
check((int)$admin->query('SELECT last_read_message_id FROM chat_user_states WHERE chat_id=100 AND user_id=2')->fetchColumn()===$id,'Read watermark moved backwards');
request('POST','v1/notifications/chat-state',3,['chat_id'=>100,'mark_read'=>true],404);
request('POST','v1/notifications/chat-state',2,['chat_id'=>100,'muted'=>'false'],422);
$inbox=request('GET','v1/notifications',2)['data'];
// Chat notification history drives push and the application badge, but the
// Alerts API only lists unread screenshot and friend-request events.
check(count(array_filter($inbox['notifications'],fn($n)=>(int)($n['data']['message_id']??0)===$newerId))===0,'Chat activity leaked into Alerts');
$notificationIds=$admin->query("SELECT id FROM notification_history WHERE user_id=2 AND JSON_EXTRACT(data_json,'$.message_id')=$newerId")->fetchAll(PDO::FETCH_COLUMN);
check(count($notificationIds)===1,'Expected exactly one recipient notification for the unread message');
$notificationId=(int)$notificationIds[0];
check((int)$admin->query("SELECT COUNT(*) FROM notification_delivery_queue WHERE notification_id=$notificationId AND status='PENDING'")->fetchColumn()>0,'Unread message did not queue push delivery');
$unauthorized=request('POST','v1/notifications/read',3,['notification_ids'=>[$notificationId]])['data'];
check($unauthorized['updated_count']===0,'Another user updated the notification');
check($admin->query("SELECT read_at FROM notification_history WHERE id=$notificationId")->fetchColumn()===null,'Another user marked notification read');
$read=request('POST','v1/notifications/read',2,['notification_ids'=>[$notificationId]])['data'];
check($read['updated_count']===1 && $read['unread_count']===$receipt['unread_count']-1,'Reading a message notification did not reduce the application badge');
check($read['unread_count']===request('GET','v1/notifications/chat-state?chat_id=100',2)['data']['unread_count'],'Badge not authoritative');
$unread=request('POST','v1/notifications/read',2,['notification_ids'=>[$notificationId],'read'=>false])['data'];
check($unread['updated_count']===1 && $unread['unread_count']===$receipt['unread_count'],'Mark unread did not restore the application badge');
check($admin->query("SELECT read_at FROM notification_history WHERE id=$notificationId")->fetchColumn()===null,'Mark unread failed');
check((int)$admin->query("SELECT COUNT(*) FROM notification_delivery_queue WHERE notification_id=$notificationId AND status='PENDING'")->fetchColumn()===0,'Mark unread requeued push');
check(request('GET','v1/notifications',2)['data']['unread_count']===$inbox['unread_count'],'Chat read state changed the Alerts count');

// Exercise the Alerts contract through real API events, including both allowed
// event types and the read/unread transitions that remove and restore a row.
check(request('POST','v1/security/screenshot',1,['chat_id'=>100],201)['data']['notified_users']===1,'Screenshot alert fixture was not created');
$friendRequest=request('POST','v1/friend-requests',3,['action'=>'send','user_id'=>2],201)['data']['request'];
$alerts=request('GET','v1/notifications',2)['data'];
check($alerts['unread_count']===$inbox['unread_count']+2,'Alerts count did not include screenshot and friend-request events');
foreach ($alerts['notifications'] as $alert) {
    check($alert['category']==='system' && in_array($alert['data']['event']??null,['screenshot','friend_request'],true) && $alert['read_at']===null,'Non-alert activity leaked into Alerts');
}
$screenshots=array_values(array_filter($alerts['notifications'],fn($n)=>($n['data']['event']??null)==='screenshot' && (int)($n['data']['chat_id']??0)===100));
$friendAlerts=array_values(array_filter($alerts['notifications'],fn($n)=>($n['data']['event']??null)==='friend_request' && (int)($n['data']['request_id']??0)===(int)$friendRequest['id']));
check(count($screenshots)===1 && count($friendAlerts)===1,'Screenshot or friend-request alert missing from inbox');
$screenshotId=(int)$screenshots[0]['id'];
request('POST','v1/notifications/read',2,['notification_ids'=>[$screenshotId]]);
$readAlerts=request('GET','v1/notifications',2)['data'];
check($readAlerts['unread_count']===$alerts['unread_count']-1 && !in_array($screenshotId,array_map('intval',array_column($readAlerts['notifications'],'id')),true),'Read screenshot remained in Alerts');
request('POST','v1/notifications/read',2,['notification_ids'=>[$screenshotId],'read'=>false]);
$restoredAlerts=request('GET','v1/notifications',2)['data'];
check($restoredAlerts['unread_count']===$alerts['unread_count'] && in_array($screenshotId,array_map('intval',array_column($restoredAlerts['notifications'],'id')),true),'Unread screenshot was not restored to Alerts');
check((int)$admin->query("SELECT COUNT(*) FROM notification_delivery_queue WHERE notification_id=$screenshotId AND status='PENDING'")->fetchColumn()===0,'Marking an alert unread requeued push');

request('PUT','v1/notifications/preferences',2,['group'=>false]);
$disabled=request('POST','v1/messages',1,['chat_id'=>100,'body'=>'Inbox without push'],201)['data']['message'];
$disabledId=(int)$disabled['id'];
check((int)$admin->query("SELECT COUNT(*) FROM notification_history WHERE JSON_EXTRACT(data_json,'$.message_id')=$disabledId")->fetchColumn()===1,'Disabling push removed inbox history');
check((int)$admin->query("SELECT COUNT(*) FROM notification_delivery_queue q JOIN notification_history h ON h.id=q.notification_id WHERE JSON_EXTRACT(h.data_json,'$.message_id')=$disabledId")->fetchColumn()===0,'Push opt-out ignored');
request('PUT','v1/notifications/preferences',2,['group'=>true]);
// A registered token changing accounts must never receive the old account's queue.
request('POST','v1/notifications/device-token',3,['token'=>'ExponentPushToken[lifecycle-only]','platform'=>'ANDROID']);
check((int)$admin->query("SELECT COUNT(*) FROM notification_delivery_queue q JOIN notification_devices d ON d.id=q.device_id JOIN notification_history h ON h.id=q.notification_id WHERE d.user_id<>h.user_id")->fetchColumn()===0,'Device reassignment retained another account push');

$poll=request('POST','v1/polls',1,['chat_id'=>100,'question'=>'Default expiry','options'=>['Yes','No']],201)['data']['message'];
$pollId=(int)$poll['poll_id']; $pollMessageId=(int)$poll['id'];
$seconds=(int)$admin->query("SELECT TIMESTAMPDIFF(SECOND,created_at,closes_at) FROM polls WHERE id=$pollId")->fetchColumn();
check(abs($seconds-30*86400)<=2,'Poll does not default to 30 days');
check($poll['expires_at']===$poll['poll']['expires_at'],'Poll and message expiration disagree');
$custom=gmdate('Y-m-d\TH:i:s\Z',time()+86400*2);
$customPoll=request('POST','v1/polls',1,['chat_id'=>100,'question'=>'Custom expiry','options'=>['Yes','No'],'expires_at'=>$custom],201)['data']['message'];
check($customPoll['expires_at']===gmdate('Y-m-d H:i:s',strtotime($custom)),'Chosen poll expiry ignored');
request('POST','v1/polls',1,['chat_id'=>100,'question'=>'Invalid expiry','options'=>['Yes','No'],'expires_at'=>'2000-01-01T00:00:00Z'],422);

$admin->exec("UPDATE messages SET expires_at='2000-01-01' WHERE id IN ($id,$pollMessageId)");
$admin->exec("UPDATE polls SET closes_at='2000-01-01' WHERE id=$pollId");
$attachmentPath='storage/attachments/lifecycle-fixture.txt';
if (!is_dir($root.'/storage/attachments')) mkdir($root.'/storage/attachments',0700,true);
file_put_contents($root.'/'.$attachmentPath,'expired media');
$admin->exec("INSERT INTO message_attachments(message_id,original_filename,stored_filename,storage_path,mime_type,file_size,download_policy) VALUES($id,'fixture.txt','lifecycle-fixture.txt','$attachmentPath','text/plain',13,'ALLOW')");
$admin->exec("INSERT INTO message_read_receipts(message_id,user_id) VALUES($id,2)");
$admin->exec("INSERT INTO message_mentions(message_id,chat_id,sender_id,recipient_id,chat_type) VALUES($id,100,1,2,'group')");
$admin->exec("INSERT INTO message_send_requests(user_id,client_id,request_hash,message_id) VALUES(1,'retention-fixture',REPEAT('a',64),$id) ON DUPLICATE KEY UPDATE message_id=VALUES(message_id)");
$admin->exec("INSERT INTO public_chat_reports(brand_id,chat_id,reporter_id,reported_user_id,message_id,incident_key,reason,status) VALUES(1,100,1,2,$id,'message:$id','spam','valid')");
require_once $root.'/lib/bootstrap.php';
require_once $root.'/lib/retention.php';
$counts=cleanup_expired_content($admin,$root,2);
check($counts['messages']>=2 && !file_exists($root.'/'.$attachmentPath),'Cleanup retained expired bytes');
check((int)$admin->query("SELECT COUNT(*) FROM polls WHERE id=$pollId")->fetchColumn()===0,'Cleanup retained poll');
check((int)$admin->query("SELECT COUNT(*) FROM saved_messages WHERE message_id=$id")->fetchColumn()===0,'Cleanup retained expired bookmark');
check((int)$admin->query("SELECT COUNT(*) FROM message_attachments WHERE message_id=$id")->fetchColumn()===0,'Cleanup retained attachment metadata');
check((int)$admin->query("SELECT COUNT(*) FROM message_read_receipts WHERE message_id=$id")->fetchColumn()===0,'Cleanup retained message read receipts');
check((int)$admin->query("SELECT COUNT(*) FROM message_mentions WHERE message_id=$id")->fetchColumn()===0,'Cleanup retained message mentions');
$retryTombstone=$admin->prepare('SELECT request_hash,message_id FROM message_send_requests WHERE brand_id=1 AND user_id=1 AND client_id=?');
$retryTombstone->execute([$send['client_message_id']]); $retryTombstoneRow=$retryTombstone->fetch();
check($retryTombstoneRow && $retryTombstoneRow['message_id']===null && hash_equals($retryTombstoneRow['request_hash'],hash('sha256',json_encode([100,'text','Exactly once 😀',0]))),'Cleanup did not preserve the idempotency tombstone after expiring its message');
$retainedReport=$admin->query("SELECT message_id,incident_key FROM public_chat_reports WHERE chat_id=100 AND incident_key='message:$id'")->fetch();
check($retainedReport && $retainedReport['message_id']===null && $retainedReport['incident_key']==="message:$id",'Cleanup did not preserve the moderation report while detaching the expired message reference');
check((int)$admin->query("SELECT COUNT(*) FROM message_deletions WHERE message_id=$id")->fetchColumn()===1,'Cleanup did not preserve the durable message tombstone');
$sync=request('GET','v1/messages?chat_id=100&after_id='.$pollMessageId,2)['data'];
check(in_array($pollMessageId,$sync['removed_ids'],true) && in_array($id,$sync['removed_ids'],true),'Purged messages were not removed by incremental sync');
check(cleanup_expired_content($admin,$root)['messages']===0,'Second cleanup is not idempotent');
request('POST','v1/messages',1,$send,409);
$outside=$root.'/outside.txt'; file_put_contents($outside,'keep');
$admin->exec("INSERT INTO file_cleanup_queue(storage_path) VALUES('../outside.txt')");
check(cleanup_expired_content($admin,$root)['file_failures']===1 && file_exists($outside),'Cleanup allowed unsafe file deletion');
$admin->exec("DELETE FROM file_cleanup_queue WHERE storage_path='../outside.txt'");

request('POST','v1/groups?action=transfer&id=100',2,['user_id'=>1],403);
request('POST','v1/groups?action=transfer&id=100',1,['user_id'=>3],422);
request('POST','v1/groups?action=transfer&id=100',1,['user_id'=>2]);
check((int)$admin->query('SELECT owner_id FROM chats WHERE id=100')->fetchColumn()===2,'Ownership did not transfer');
check($admin->query('SELECT role FROM chat_members WHERE chat_id=100 AND user_id=1')->fetchColumn()==='admin','Previous owner should become admin');
check((int)$admin->query('SELECT COUNT(*) FROM group_role_events WHERE chat_id=100')->fetchColumn()===1,'Ownership event missing');
request('POST','v1/groups?action=transfer&id=100',1,['user_id'=>2],403);

// Exercise revocation using actual bearer tokens, including old stateless tokens.
function session_request(string $method,string $path,string $token,?array $body=null,int $expected=200): array {
    $context=stream_context_create(['http'=>['method'=>$method,'header'=>"Authorization: Bearer $token\r\nContent-Type: application/json",'content'=>$body ? json_encode($body) : '', 'ignore_errors'=>true]]);
    $raw=file_get_contents('http://127.0.0.1:18765/'.$path,false,$context);
    preg_match('/\s(\d{3})\s/',$http_response_header[0] ?? '',$match);
    check((int)($match[1] ?? 0)===$expected,"Unexpected session API status for $method $path");
    return json_decode($raw,true) ?: [];
}
$token=token_for(2);
$sessions=session_request('GET','v1/users/sessions',$token)['sessions'];
$current=array_values(array_filter($sessions,fn($s)=>$s['current']))[0];
check(!isset($current['token_hash']) && !isset($current['token']),'Session API exposed credentials');
session_request('DELETE','v1/users/sessions?id='.$current['id'],$token);
session_request('GET','v1/users/sessions',$token,null,401);
$token=token_for(2);
$rotated=session_request('POST','v1/users/sessions',$token,['revoke_others'=>true]);
session_request('GET','v1/users/sessions',$token,null,401);
session_request('GET','v1/users/sessions',test_token(2),null,401);
$remaining=session_request('GET','v1/users/sessions',$rotated['token'])['sessions'];
check(count($remaining)===1 && $remaining[0]['current'],'Revoke others did not preserve only the renewed current session');
echo "Lifecycle, notification, privacy, retry, saved message, ownership and session cases passed\n";
