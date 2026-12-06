<?php
declare(strict_types=1);

function expect_contract(bool $condition, string $message): void { if (!$condition) throw new RuntimeException($message); }
$contactMatching=file_get_contents(__DIR__.'/../lib/contact_matching.php');$media=file_get_contents(__DIR__.'/../api/media.php');$mediaUpload=file_get_contents(__DIR__.'/../api/media_upload.php');$userProfile=file_get_contents(__DIR__.'/../api/user_profile.php');$profile=file_get_contents(__DIR__.'/../api/profile.php');$heartbeat=file_get_contents(__DIR__.'/../api/heartbeat.php');$chats=file_get_contents(__DIR__.'/../api/chats.php');$groups=file_get_contents(__DIR__.'/../api/groups.php');$contacts=file_get_contents(__DIR__.'/../api/contacts.php');$phoneContacts=file_get_contents(__DIR__.'/../api/phone_contacts.php');$mobilePlatform=file_get_contents(__DIR__.'/../../apps/mobile/src/services/platform.js');$mobileContacts=file_get_contents(__DIR__.'/../../apps/mobile/src/utils/contacts.js');
expect_contract(str_contains($contactMatching, "'image_version' => contact_profile_image_version(\$id)"),'Saved contacts must include a profile-image cache version');
expect_contract(str_contains($contactMatching, 'filemtime($path)') && str_contains($contactMatching, 'filesize($path)'),'Profile-image versions must change when the stored image changes');
expect_contract(str_contains($media,'Cache-Control: private, no-cache'),'Profile media must not use a reusable public cache');
expect_contract(str_contains($media,'Pragma: no-cache'),'Profile media must include a no-cache compatibility header');
expect_contract(str_contains($mediaUpload,"'image_version' => \$imageVersion"),'Media upload must return a unique image version');
expect_contract(str_contains($mediaUpload,'12 * 1024 * 1024'),'Profile and group images must allow up to 12 MB');
expect_contract(str_contains($mediaUpload,"Image must be 12 MB or smaller"),'Profile and group image size errors must use the 12 MB limit');
expect_contract(str_contains($profile,"'image_version'=>\$imageVersion"),'Profile updates must preserve the image version');
expect_contract(str_contains($userProfile,"'online' => \$online"),'User profile responses must expose presence state');
expect_contract(str_contains($chats,'AS presence_status'),'Chat list API must expose an explicit presence state');
expect_contract(str_contains($chats,'THEN "ONLINE"') && str_contains($chats,'THEN "AWAY"'),'Chat list API must distinguish online and away windows');
expect_contract(str_contains($chats,'COALESCE(other_privacy.hide_online_status,0)=0'),'Chat list presence must respect hide-online privacy');
expect_contract(str_contains($chats,"'presence_status' => (string)(\$targetUser['presence_status'] ?? 'OFFLINE')"),'Chat list responses must preserve presence state for both clients');
expect_contract(str_contains($heartbeat,'UPDATE users SET updated_at=UTC_TIMESTAMP()'),'Heartbeat must refresh presence timestamp');
expect_contract(str_contains($chats,"'image_version'] ="),'Chat responses must expose avatar versions');
expect_contract(str_contains($groups,"'image_version'] ="),'Group responses must expose avatar versions');
expect_contract(!str_contains($chats,'AND (c.type <> "private" OR EXISTS ('),'Private chats with only expired messages must remain in chat list');
expect_contract(str_contains($contacts,'merge_contact_sources'),'Contacts API must merge all contact sources');
expect_contract(str_contains($contacts,'friend_requests'),'Accepted CloudComAI friends must be included in contacts');
expect_contract(str_contains($phoneContacts,'DELETE FROM phone_contacts'),'Phone sync must replace the caller snapshot without duplicating records');
expect_contract(preg_match('/setInterval\(sendPresenceHeartbeat,\s*30000\)/',$mobilePlatform)===1,'Mobile presence must refresh every 30 seconds');
expect_contract(str_contains($mobilePlatform,"nextState==='active'"),'Presence heartbeat must follow app foreground state');
expect_contract(str_contains($mobilePlatform,'stopPresenceHeartbeat();'),'Mobile logout/session expiry must stop presence heartbeats');
expect_contract(str_contains($mobileContacts,'Contact.getAllDetails'),'Phone contacts must use the stable Expo Contacts API');

echo "Profile media and presence contract tests passed\n";
