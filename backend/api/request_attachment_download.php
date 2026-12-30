<?php
require __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/group_attachment_access.php';
$user = auth_user();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);
$d = input();
$id = (int)($d['attachment_id'] ?? 0);
$type = strtoupper((string)($d['request_type'] ?? 'DOWNLOAD'));
if ($id <= 0 || !in_array($type, ['DOWNLOAD','FORWARD'], true)) fail('Invalid attachment request');
$st = db()->prepare('SELECT a.id,a.message_id,a.download_policy,m.chat_id,m.sender_id,c.type AS chat_type FROM message_attachments a JOIN messages m ON m.id=a.message_id AND m.brand_id=a.brand_id JOIN chats c ON c.id=m.chat_id AND c.brand_id=m.brand_id WHERE a.id=? AND a.brand_id=? AND m.brand_id=?');
$st->execute([$id, current_brand_id(), current_brand_id()]); $a = $st->fetch();
if (!$a) fail('Attachment not found', 404);
assert_visible_message((int)$a['message_id'], (int)$user['id']);
assert_chat_allows_messages((int)$a['chat_id'], (int)$user['id']);
$member = db()->prepare('SELECT 1 FROM chat_members WHERE chat_id=? AND brand_id=? AND user_id=? AND status="active"');
$member->execute([(int)$a['chat_id'], current_brand_id(), $user['id']]);
if (!$member->fetch()) fail('Not a member', 403);

// Active group owners/admins are authorized immediately, before sender policy
// and any previously-created pending request can affect the mobile UI.
if ($a['chat_type'] === 'group' && group_attachment_is_admin_or_owner((int)$a['chat_id'], (int)$user['id'])) {
    out(['status'=>'APPROVED','request_type'=>$type,'group_role_bypass'=>true]);
}

// An explicit group/member revocation overrides trusted-user status and
// previous sender approvals for both download and forwarding.
if ($a['chat_type'] === 'group') {
    $groupPermission = group_attachment_permission((int)$a['chat_id'], (int)$user['id'], strtolower($type));
    if ($groupPermission === false) fail('The group owner has disabled ' . strtolower($type) . ' access for you', 403);
}

// Trusted User is sender-controlled: sender -> recipient. A trusted recipient
// gets download/forward access without creating an approval request.
$trustedSender = is_trusted_user((int)$a['sender_id'], (int)$user['id']);
if ((int)$a['sender_id'] === (int)$user['id'] || $a['download_policy'] === 'ALLOW' || $trustedSender) out(['status'=>'APPROVED','request_type'=>$type,'trusted'=>$trustedSender]);
if ($a['download_policy'] === 'VIEW_ONLY') fail('This attachment cannot be saved or forwarded', 403);
$existing = db()->prepare('SELECT id,status FROM attachment_download_requests WHERE attachment_id=? AND brand_id=? AND requester_id=? AND request_type=? LIMIT 1');
$existing->execute([$id, current_brand_id(), $user['id'], $type]); $row = $existing->fetch();
if ($row) out(['request_id'=>(int)$row['id'],'status'=>$row['status'],'request_type'=>$type]);
$st = db()->prepare('INSERT INTO attachment_download_requests(brand_id,attachment_id,requester_id,sender_id,request_type,status,requested_at) VALUES(?,?,?,?,?,?,?)');
$st->execute([current_brand_id(),$id,$user['id'],(int)$a['sender_id'],$type,'PENDING',gmdate('Y-m-d H:i:s')]);
$requestId = (int)db()->lastInsertId();
queue_user_notification((int)$a['sender_id'],'attachment','Attachment approval request',($user['name']??'A recipient').' requested '.strtolower($type).' access for an attachment.',[
 'event'=>'attachment_access_request','request_id'=>$requestId,'attachment_id'=>$id,'message_id'=>(int)$a['message_id'],'chat_id'=>(int)$a['chat_id'],'chat_type'=>'private','request_type'=>$type,'requester_id'=>(int)$user['id']
]);
out(['request_id'=>$requestId,'status'=>'PENDING','request_type'=>$type],201);
