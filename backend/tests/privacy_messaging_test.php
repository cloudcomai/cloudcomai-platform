<?php
declare(strict_types=1);

// This suite creates an isolated database and backend copy on localhost only.
if (getenv('CLOUDCOMAI_RUN_DB_TESTS') !== '1') {
    fwrite(STDERR, "Set CLOUDCOMAI_RUN_DB_TESTS=1 to run the local MySQL integration suite.\n");
    exit(1);
}
$database = 'cloudcomai_test_' . bin2hex(random_bytes(6));
$password = getenv('CLOUDCOMAI_TEST_DB_PASSWORD') ?: '';
$admin = new PDO('mysql:host=127.0.0.1;charset=utf8mb4', 'root', $password, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$root = sys_get_temp_dir() . '/' . $database;
$process = null;
$retryProcess = null;
$apiPort = 18765;

function check(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}
function copy_backend(string $source, string $target): void {
    mkdir($target, 0700, true);
    foreach (new DirectoryIterator($source) as $entry) {
        if ($entry->isDot() || in_array($entry->getFilename(), ['storage', 'config.php'], true)) continue;
        $dest = $target . '/' . $entry->getFilename();
        if ($entry->isDir()) copy_backend($entry->getPathname(), $dest);
        else copy($entry->getPathname(), $dest);
    }
}
function test_token(int $id): string {
    $payload = $id . '|' . time() . '|test';
    return base64_encode($payload . '|' . hash_hmac('sha256', $payload, 'integration-test-secret'));
}
function request(string $method, string $path, int $user, mixed $body = null, int $expected = 200, array $headers = []): array {
    global $apiPort;
    $headers[] = 'Authorization: Bearer ' . test_token($user);
    if (is_array($body)) { $body = json_encode($body); $headers[] = 'Content-Type: application/json'; }
    $context = stream_context_create(['http' => ['method' => $method, 'header' => implode("\r\n", $headers), 'content' => $body ?? '', 'ignore_errors' => true, 'timeout' => 10]]);
    $raw = file_get_contents('http://127.0.0.1:' . $apiPort . '/' . $path, false, $context);
    preg_match('/\s(\d{3})\s/', $http_response_header[0] ?? '', $match);
    $status = (int)($match[1] ?? 0);
    check($status === $expected, "$method $path returned $status, expected $expected: " . substr((string)$raw, 0, 500));
    return ['data' => json_decode((string)$raw, true), 'raw' => $raw, 'headers' => $http_response_header];
}

try {
    $admin->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $admin->exec("USE `$database`");
    $admin->exec(file_get_contents(__DIR__ . '/../database/fresh-install.sql'));
    // Public-room seed data intentionally occupies chat AUTO_INCREMENT IDs in fresh installs.
    // This suite uses fixed chat IDs for privacy/messaging fixtures, so remove only the
    // seeded public rooms before creating those isolated fixtures.
    $admin->exec("DELETE FROM chats WHERE type='public' AND group_category='india-city'");
    $admin->exec("ALTER TABLE chats AUTO_INCREMENT=1");
    // Incremental migration is idempotent and agrees with the fresh-install schema.
    $admin->exec('DROP TABLE user_blocks, user_privacy_settings');
    $migration = file_get_contents(__DIR__ . '/../database/migrations/006_privacy_and_security.sql');
    $admin->exec($migration); $admin->exec($migration);
    $brandSocialMigration = file_get_contents(__DIR__ . '/../database/migrations/047_brand_scoped_social_graph.sql');
    $admin->exec($brandSocialMigration); $admin->exec($brandSocialMigration);
    // Apply the remaining brand partition to the legacy test schema as production migrations do.
    foreach (["user_mfa_state","user_chat_preferences","user_session_versions","message_user_states","chat_user_states","user_privacy_settings","group_invites","group_shortcuts","user_interests","polls","poll_options","poll_votes","live_locations","calls","group_attachment_access","message_attachments","attachment_download_requests","google_oauth_states","google_accounts","google_contacts","message_deletions","file_cleanup_queue","profile_visibility","saved_messages","group_role_events","message_send_requests","user_session_devices","phone_contacts","account_backup_settings","account_backups","account_backup_versions","message_mentions","message_read_receipts","public_chat_reports","public_chat_restrictions","user_chat_backgrounds"] as $table) {
        $exists = $admin->prepare('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?');
        $exists->execute([$table]);
        if (!(int)$exists->fetchColumn()) $admin->exec("CREATE TABLE `$table` (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY) ENGINE=InnoDB");
    }
    $remainingBrandMigration = file_get_contents(__DIR__ . '/../database/migrations/050_brand_scope_remaining_account_data.sql');
    $admin->exec($remainingBrandMigration); $admin->exec($remainingBrandMigration);
    $admin->exec('SET @cloudcomai_brand_id=1');
    $admin->exec("INSERT INTO users(id,user_id,name,email,password_hash,dob,gender,updated_at) VALUES (1,'alice','Alice','alice@example.test','not-exported','1990-01-01','Female',UTC_TIMESTAMP()),(2,'bob','Bob','bob@example.test','not-exported','1990-01-01','Male',UTC_TIMESTAMP()),(3,'outsider','Outsider','outsider@example.test','not-exported','1990-01-01','Male',UTC_TIMESTAMP())");
    $admin->exec("INSERT INTO chats(id,type,owner_id) VALUES(1,'private',1)");
    $admin->exec("INSERT INTO chat_members(chat_id,user_id,role,status) VALUES(1,1,'member','active'),(1,2,'member','active')");

    copy_backend(dirname(__DIR__), $root);
    $config = ['db' => ['host'=>'127.0.0.1','name'=>$database,'user'=>'root','pass'=>$password,'charset'=>'utf8mb4'], 'app'=>['token_secret'=>'integration-test-secret','backup_encryption_key'=>'integration-test-backup-key-32-bytes-only','backup_cron_secret'=>'integration-test-retired-cron-secret','allowed_origins'=>[]]];
    file_put_contents($root . '/config/config.php', '<?php return ' . var_export($config, true) . ';');
    putenv('CLOUDCOMAI_API_DEBUG=1');
    $process = proc_open([PHP_BINARY, '-S', '127.0.0.1:18765', '-t', $root . '/api', $root . '/api/index.php'], [0=>['pipe','r'],1=>['file',$root.'/server.log','a'],2=>['file',$root.'/server.log','a']], $pipes);
    check(is_resource($process), 'Unable to start local test API');
    for ($attempt=0; $attempt<50; $attempt++) {
        $socket = @fsockopen('127.0.0.1', 18765, $errno, $errstr, .1);
        if ($socket) { fclose($socket); break; }
        usleep(100000);
    }
    $settings = request('GET','v1/users/privacy',1)['data'];
    request('POST','v1/notifications/device-token',2,['token'=>'ExponentPushToken[integration-test-only]','platform'=>'ANDROID']);
    check($settings['settings']['screenshot_alerts'] === true, 'Screenshot alerts default');
    $backgrounds = ['all'=>['type'=>'solid','color'=>'#F7FAFC'],'private'=>['type'=>'gradient','colors'=>['#080B25','#1649A8']],'group'=>['type'=>'image','dataUrl'=>'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='],'chats'=>['42'=>['type'=>'solid','color'=>'#FFF1F2']]];
    request('PUT','v1/users/privacy',1,['chat_backgrounds'=>$backgrounds]);
    $savedBackgrounds = request('GET','v1/users/privacy',1)['data']['settings']['chat_backgrounds'];
    check($savedBackgrounds === $backgrounds, 'Chat backgrounds must persist to the account across sessions');
    request('PUT','v1/users/privacy',1,['chat_backgrounds'=>['all'=>['type'=>'solid','color'=>'not-a-colour']]],400);
    request('PUT','v1/users/privacy',1,['chat_backgrounds'=>['all'=>['type'=>'image','dataUrl'=>'data:image/png;base64,not-valid']]],400);
    request('PUT','v1/users/privacy',1,['hide_online_status'=>true]);
    request('PUT','v1/users/privacy',1,['hide_online_status'=>'invalid'],400);
    $users = request('GET','v1/users',2)['data']['users'];
    $alice = array_values(array_filter($users, fn($u)=>(int)$u['id']===1))[0];
    check(!$alice['online'] && !isset($alice['updated_at']), 'Hidden presence leaked');

    $profile = request('GET','v1/users/profile?id=1',2)['data']['user'];
    check($profile['name']==='Alice' && $profile['age']>=18 && $profile['gender']==='Female','Shared contact profile fields missing');
    check($profile['email']===null && $profile['mobile']===null,'Contact details must be private by default');
    request('PUT','v1/users/privacy',1,['share_email'=>true,'share_age'=>false]);
    $shared=request('GET','v1/users/profile?id=1',2)['data']['user'];
    check($shared['email']==='alice@example.test' && $shared['age']===null,'Profile visibility choices ignored');
    check(!array_key_exists('dob',$profile),'Profile exposed date of birth instead of derived age');
    request('GET','v1/users/profile?id=1',3,null,403);

    // Group authorization must never compare a numeric member ID to a username.
    $admin->exec("UPDATE users SET user_id='1intruder' WHERE id=3");
    $admin->exec("INSERT INTO chats(id,type,name,owner_id) VALUES(2,'group','Audit group',1)");
    $admin->exec("INSERT INTO chat_members(chat_id,user_id,role,status) VALUES(2,1,'owner','active'),(2,2,'admin','active')");
    request('GET','v1/group-members?chat_id=2',3,null,403);
    $members = request('GET','v1/group-members?chat_id=2',1)['data']['members'];
    check(count($members)===2 && array_column($members,'name')===['Alice','Bob'],'Group roster matched a numeric username');
    request('POST','v1/group-members',3,['chat_id'=>2,'user_id'=>3,'action'=>'add'],403);
    request('GET','v1/group-members?chat_id=1',1,null,403);
    request('POST','v1/group-members',1,['chat_id'=>1,'user_id'=>3,'action'=>'add'],403);
    check((int)$admin->query('SELECT COUNT(*) FROM chat_members WHERE chat_id=1')->fetchColumn()===2,'Private chat gained a third member');
    request('POST','v1/group-members',2,['chat_id'=>2,'user_id'=>1,'action'=>'add']);
    request('POST','v1/group-members',1,['chat_id'=>2,'user_id'=>2,'action'=>'add']);
    check($admin->query('SELECT role FROM chat_members WHERE chat_id=2 AND user_id=1')->fetchColumn()==='owner','Adding owner demoted them');
    check($admin->query('SELECT role FROM chat_members WHERE chat_id=2 AND user_id=2')->fetchColumn()==='admin','Adding admin demoted them');
    request('POST','v1/group-members',2,['chat_id'=>2,'user_id'=>1,'action'=>'remove'],403);
    request('POST','v1/group-members',1,['chat_id'=>2,'user_id'=>1,'action'=>'remove'],403);
    request('POST','v1/group-members',1,['chat_id'=>2,'user_id'=>99999,'action'=>'add'],404);
    request('POST','v1/group-members',1,['chat_id'=>2,'user_id'=>3,'action'=>'add']);
    request('POST','v1/group-members',3,['chat_id'=>2,'user_id'=>2,'action'=>'remove'],403);
    request('POST','v1/group-members',3,['chat_id'=>2,'user_id'=>3,'action'=>'remove']);
    $admin->exec("UPDATE chat_members SET status='banned' WHERE chat_id=2 AND user_id=3");
    request('POST','v1/group-members',2,['chat_id'=>2,'user_id'=>3,'action'=>'add'],403);

    foreach (['2050-01-01','1990-02-30','1990-1-1'] as $invalidDob) {
        request('POST','v1/auth/register',1,['name'=>'Invalid DOB','user_id'=>'invalid_dob','password'=>'TestPassword123','dob'=>$invalidDob,'gender'=>'Male'],400);
        request('PUT','v1/users/me',1,['dob'=>$invalidDob],400);
    }
    check($admin->query('SELECT dob FROM users WHERE id=1')->fetchColumn()==='1990-01-01','Invalid profile DOB persisted');

    $fontPreference = request('GET','v1/users/chat-font-color',1)['data'];
    check(($fontPreference['font_color'] ?? '') === 'default', 'Chat font color must default to standard');
    request('PUT','v1/users/chat-font-color',1,['font_color'=>'blue']);
    request('PUT','v1/users/chat-font-color',1,['font_color'=>'not-a-supported-color'],422);
    $message = request('POST','v1/messages',1,['chat_id'=>1,'body'=>'searchable hello'],201)['data']['message'];
    check(($message['sender_font_color'] ?? '') === 'blue', 'New message did not include sender font color');
    $id = (int)$message['id'];
    request('GET','v1/messages?chat_id=1',3,null,403);
    $searchedMessages = request('GET','v1/messages?chat_id=1&q=searchable',2)['data']['messages'];
    check(count($searchedMessages)===1, 'Message search failed');
    check(($searchedMessages[0]['sender_font_color'] ?? '') === 'blue', 'Message sync did not include sender font color');
    request('PUT','v1/users/chat-font-color',1,['font_color'=>'default']);
    request('DELETE',"v1/messages?id=$id&scope=everyone",2,null,403);
    request('DELETE',"v1/messages?id=$id&scope=self",2);
    $sync = request('GET',"v1/messages?chat_id=1&after_id=$id",2)['data'];
    check(in_array($id,$sync['removed_ids'],true), 'Self deletion missing from synchronization');
    check(count(request('GET','v1/messages?chat_id=1&q=searchable',2)['data']['messages'])===0, 'Hidden message leaked through search');
    check(count(request('GET','v1/messages?chat_id=1',1)['data']['messages'])===1, 'Self deletion affected sender');
    request('DELETE',"v1/messages?id=$id&scope=everyone",1);
    $senderAfterGlobalDelete = request('GET','v1/messages?chat_id=1',1)['data']['messages'];
    $senderPlaceholder = array_values(array_filter($senderAfterGlobalDelete, static fn($item) => (int)$item['id'] === $id));
    check(($senderPlaceholder[0]['body'] ?? '') === 'Text has been deleted by sender', 'Sender did not receive the global-deletion placeholder');

    $global = request('POST','v1/messages',1,['chat_id'=>1,'body'=>'visible global deletion'],201)['data']['message'];
    request('DELETE',"v1/messages?id={$global['id']}&scope=everyone",1);
    $receiverAfterGlobalDelete = request('GET','v1/messages?chat_id=1',2)['data']['messages'];
    $receiverPlaceholder = array_values(array_filter($receiverAfterGlobalDelete, static fn($item) => (int)$item['id'] === (int)$global['id']));
    check(($receiverPlaceholder[0]['body'] ?? '') === 'Text has been deleted by sender', 'Receiver did not receive the global-deletion placeholder');

    $expiredForGlobalDelete = request('POST','v1/messages',1,['chat_id'=>1,'body'=>'older than eight hours'],201)['data']['message'];
    $admin->prepare('UPDATE messages SET created_at=DATE_SUB(UTC_TIMESTAMP(), INTERVAL 9 HOUR) WHERE id=?')->execute([$expiredForGlobalDelete['id']]);
    request('DELETE',"v1/messages?id={$expiredForGlobalDelete['id']}&scope=everyone",1,null,403);
    request('DELETE',"v1/messages?id={$expiredForGlobalDelete['id']}&scope=self",1);

    $edit = request('POST','v1/messages',1,['chat_id'=>1,'body'=>'before edit'],201)['data']['message'];
    request('POST','v1/messages/edit',1,['editing_id'=>$edit['id'],'body'=>'after edit']);
    $sync = request('GET','v1/messages?chat_id=1&after_id='.$edit['id'].'&updated_after=2000-01-01%2000%3A00%3A00',2)['data'];
    $syncedEdit = array_values(array_filter($sync['messages'], static fn($item) => (int)$item['id'] === (int)$edit['id']));
    check(($syncedEdit[0]['body']??'')==='after edit','Old message edit did not synchronize');
    request('POST','v1/messages',1,['chat_id'=>1,'type'=>'location','latitude'=>91,'longitude'=>0],400);
    $location = request('POST','v1/messages',1,['chat_id'=>1,'type'=>'location','latitude'=>0,'longitude'=>0],201)['data']['message'];
    request('POST','v1/messages/edit',1,['message_id'=>$location['id'],'body'=>'corrupt location'],409);

    request('POST','v1/users/privacy',2,['user_id'=>1],201);
    request('GET','v1/users/profile?id=1',2,null,403);
    request('POST','v1/messages',1,['chat_id'=>1,'body'=>'blocked'],403);
    request('POST','v1/messages',2,['chat_id'=>1,'body'=>'also blocked'],403);
    request('POST','v1/messages',1,['chat_id'=>1,'type'=>'location','latitude'=>0,'longitude'=>0],403);
    request('POST','v1/polls',1,['chat_id'=>1,'question'=>'Blocked?','options'=>['Yes','No']],422);
    request('DELETE','v1/users/privacy?user_id=1',2);

    // Reporting a public-chat participant hides their messages only from the reporter.
    // This visibility test does not need push delivery; the fixture's consolidated schema may omit the delivery queue table.
    $admin->exec('INSERT INTO user_notification_preferences(user_id,enabled) VALUES(2,0) ON DUPLICATE KEY UPDATE enabled=0');
    $publicChatId = (int)$admin->query('SELECT COALESCE(MAX(id),0)+1 FROM chats')->fetchColumn();
    $publicChatInsert = $admin->prepare("INSERT INTO chats(id,type,name,room_type,group_category,retention_seconds) VALUES(?,'public','Test public room','city','india-city',14400)");
    $publicChatInsert->execute([$publicChatId]);
    $publicMembers = $admin->prepare("INSERT INTO chat_members(chat_id,user_id,role,status) VALUES(?,1,'member','active'),(?,2,'member','active')");
    $publicMembers->execute([$publicChatId,$publicChatId]);
    $publicMessage = request('POST','v1/messages',1,['chat_id'=>$publicChatId,'body'=>'message hidden after report'],201)['data']['message'];
    $publicMessageId = (int)$publicMessage['id'];
    check(count(request('GET',"v1/messages?chat_id=$publicChatId",2)['data']['messages'])===1,'Public message should be visible before reporting');
    request('POST','v1/public-chats',2,['action'=>'report','room_id'=>$publicChatId,'reported_user_id'=>1,'reason'=>'Harassment','details'=>'Test report','incident_key'=>'user:1']);
    $publicSync = request('GET',"v1/messages?chat_id=$publicChatId&after_id=$publicMessageId",2)['data'];
    check(!in_array($publicMessageId,array_column($publicSync['messages'],'id')),'Reported public message remained visible');
    check(in_array($publicMessageId,$publicSync['removed_ids'],true),'Previously loaded reported message was not removed from sync');
    check(count(request('GET',"v1/messages?chat_id=$publicChatId",1)['data']['messages'])===1,'Reporter hide affected the offender own view');
    request('POST','v1/public-chats',2,['action'=>'unhide-user','room_id'=>$publicChatId,'user_id'=>1]);
    check(count(request('GET',"v1/messages?chat_id=$publicChatId",2)['data']['messages'])===1,'Unhide did not restore public message visibility');
    $admin->prepare('DELETE FROM public_chat_reports WHERE chat_id=?')->execute([$publicChatId]);
    $admin->prepare('DELETE FROM public_chat_restrictions WHERE chat_id=?')->execute([$publicChatId]);
    $admin->prepare('DELETE FROM messages WHERE chat_id=?')->execute([$publicChatId]);
    $admin->prepare('DELETE FROM chat_user_states WHERE chat_id=?')->execute([$publicChatId]);
    $admin->prepare('DELETE FROM chat_members WHERE chat_id=?')->execute([$publicChatId]);
    $admin->prepare('DELETE FROM chats WHERE id=?')->execute([$publicChatId]);
    $admin->exec('DELETE FROM user_notification_preferences WHERE user_id=2');

    $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', true);
    check(is_string($png),'Unable to prepare image upload fixture');
    $imageBoundary = 'CloudComAIImageUploadTest';
    $imageMultipart = '';
    foreach (['chat_id'=>'1','original_filename'=>'camera-photo.png','download_policy'=>'APPROVAL_REQUIRED'] as $key=>$value) $imageMultipart .= "--$imageBoundary\r\nContent-Disposition: form-data; name=\"$key\"\r\n\r\n$value\r\n";
    $imageMultipart .= "--$imageBoundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"upload.bin\"\r\nContent-Type: application/octet-stream\r\n\r\n$png\r\n--$imageBoundary--\r\n";
    $imageMessage = request('POST','v1/attachments/upload',1,$imageMultipart,201,['Content-Type: multipart/form-data; boundary='.$imageBoundary])['data']['message'];
    check($imageMessage['attachment']['name']==='camera-photo.png','Native upload filename was not preserved');
    $imageAttachmentId = (int)$imageMessage['attachment']['id'];
    $admin->exec("UPDATE message_attachments SET mime_type='application/octet-stream' WHERE id=$imageAttachmentId");
    check(request('GET',"v1/attachments?id=$imageAttachmentId&preview=1",2)['raw']===$png,'Image preview MIME recovery failed');
    request('DELETE','v1/messages?id='.$imageMessage['id'].'&scope=everyone',1);

    request('PUT','v1/users/privacy',2,['screenshot_alerts'=>false]);
    check(request('POST','v1/security/screenshot',1,['chat_id'=>1],201)['data']['notified_users']===0,'Screenshot opt-out ignored');
    request('PUT','v1/users/privacy',2,['screenshot_alerts'=>true]);
    check(request('POST','v1/security/screenshot',1,['chat_id'=>1],201)['data']['notified_users']===1,'Screenshot recipient missing');
    request('POST','v1/security/screenshot',3,['chat_id'=>1],403);

    $wav = 'RIFF'.pack('V',36+8000).'WAVEfmt '.pack('VvvVVvv',16,1,1,8000,8000,1,8).'data'.pack('V',8000).str_repeat(chr(128),8000);
    $boundary = 'CloudComAIIntegrationTest';
    $multipart = '';
    foreach (['chat_id'=>'1','message_type'=>'voice','download_policy'=>'APPROVAL_REQUIRED'] as $key=>$value) $multipart .= "--$boundary\r\nContent-Disposition: form-data; name=\"$key\"\r\n\r\n$value\r\n";
    $multipart .= "--$boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"voice.wav\"\r\nContent-Type: audio/wav\r\n\r\n$wav\r\n--$boundary--\r\n";
    $voice = request('POST','v1/attachments/upload',1,$multipart,201,['Content-Type: multipart/form-data; boundary='.$boundary])['data']['message'];
    check($voice['type']==='voice','Voice upload lost message type');
    $attachmentId = $voice['attachment']['id'];
    request('GET',"v1/attachments?id=$attachmentId&preview=1",3,null,404);
    check(request('GET',"v1/attachments?id=$attachmentId&preview=1",2)['raw']===$wav,'Audio preview corrupt');
    check(strlen(request('GET',"v1/attachments?id=$attachmentId&preview=1",2,null,206,['Range: bytes=0-9'])['raw'])===10,'Media range response invalid');
    request('GET',"v1/attachments?id=$attachmentId",2,null,403);
    request('DELETE','v1/messages?id='.$voice['id'].'&scope=self',2);
    request('GET',"v1/attachments?id=$attachmentId&preview=1",2,null,404);
    $backup = request('GET','v1/users/backup',2)['data'];
    check(!isset($backup['profile']['password_hash']) && count($backup['attachments'])===0,'Backup leaked credentials or hidden attachment');
    request('DELETE','v1/messages?id='.$voice['id'].'&scope=everyone',1);
    request('GET',"v1/attachments?id=$attachmentId&preview=1",1,null,404);
    check(count(glob($root.'/storage/attachments/brand-1/*') ?: [])===0,'Deleted media bytes remain on disk');

    // Poll creation boundaries: private blocked; group accepts exactly 2-4 distinct options; duplicates collapse and must still leave at least 2.
    request('POST','v1/polls',1,['chat_id'=>1,'question'=>'Private blocked','options'=>['One','Two']],422);
    request('POST','v1/polls',1,['chat_id'=>2,'question'=>'Too few','options'=>['One']],422);
    request('POST','v1/polls',1,['chat_id'=>2,'question'=>'Duplicate only','options'=>['One','One']],422);
    request('POST','v1/polls',1,['chat_id'=>2,'question'=>'Too many','options'=>['One','Two','Three','Four','Five']],422);
    $threeOptionPoll = request('POST','v1/polls',1,['chat_id'=>2,'question'=>'Three choices','options'=>['One','Two','Three']],201)['data']['message'];
    check(count($threeOptionPoll['poll']['options'])===3,'Three-option group poll was not preserved');
    request('DELETE',"v1/messages?id=".$threeOptionPoll['id']."&scope=everyone",1);
    $fourOptionPoll = request('POST','v1/polls',1,['chat_id'=>2,'question'=>'Four choices','options'=>['One','Two','Three','Four']],201)['data']['message'];
    check(count($fourOptionPoll['poll']['options'])===4,'Four-option group poll was not preserved');
    request('DELETE',"v1/messages?id=".$fourOptionPoll['id']."&scope=everyone",1);

    // Public chats must reject poll creation; polls are group-chat only.
    $admin->exec("INSERT INTO chats(id,type,name,owner_id) VALUES(3,'public','Public poll room',1)");
    $admin->exec("INSERT INTO chat_members(chat_id,user_id,role,status) VALUES(3,1,'owner','active'),(3,2,'member','active')");
    request('POST','v1/polls',1,['chat_id'=>3,'question'=>'Public blocked','options'=>['Yes','No']],422);
    $admin->exec("DELETE FROM chat_user_states WHERE chat_id=3");
    $admin->exec("DELETE FROM chat_members WHERE chat_id=3");
    $admin->exec("DELETE FROM chats WHERE id=3");

    // Legacy private polls can still exist in storage. The message API must normalize them before clients render poll UI.
    $admin->exec("INSERT INTO polls(chat_id,creator_id,question,multiple_choice,anonymous,created_at) VALUES(1,1,'Legacy private poll',0,0,UTC_TIMESTAMP())");
    $legacyPollId = (int)$admin->lastInsertId();
    $admin->exec("INSERT INTO poll_options(poll_id,option_text,display_order) VALUES($legacyPollId,'Yes',0),($legacyPollId,'No',1)");
    $legacyBody = json_encode(['poll_id'=>$legacyPollId], JSON_UNESCAPED_SLASHES);
    $legacyStmt = $admin->prepare('INSERT INTO messages(chat_id,sender_id,type,body,created_at) VALUES(1,1,\'poll\',?,UTC_TIMESTAMP())');
    $legacyStmt->execute([$legacyBody]);
    $legacyMessageId = (int)$admin->lastInsertId();
    $legacyMessages = request('GET','v1/messages?chat_id=1',2)['data']['messages'];
    $legacyMessage = array_values(array_filter($legacyMessages, fn($m)=>(int)$m['id']===$legacyMessageId))[0] ?? null;
    check(($legacyMessage['type']??null)==='text' && ($legacyMessage['body']??null)==='Poll' && !isset($legacyMessage['poll_id']) && !isset($legacyMessage['poll']),'Legacy private poll was not normalized safely');
    $admin->exec("DELETE FROM messages WHERE id=$legacyMessageId");
    $admin->exec("DELETE FROM poll_options WHERE poll_id=$legacyPollId");
    $admin->exec("DELETE FROM polls WHERE id=$legacyPollId");

    // Polls are supported in group/public chats only. Use the existing group fixture.
    $poll = request('POST','v1/polls',1,['chat_id'=>2,'question'=>'Choose one','options'=>['One','Two']],201)['data']['message'];
    $pollId = (int)$poll['poll_id'];
    $pollMessageId = (int)$poll['id'];
    $firstOption = (int)$poll['poll']['options'][0]['id'];
    $secondOption = (int)$poll['poll']['options'][1]['id'];
    $vote = ['poll_id'=>$pollId,'option_id'=>$firstOption];
    $editOptions = [
        ['id'=>$firstOption,'text'=>'One updated'],
        ['id'=>$secondOption,'text'=>'Two'],
    ];
    request('POST','v1/polls?action=edit',2,['poll_id'=>$pollId,'question'=>'Unauthorized edit','options'=>$editOptions],404);
    $editedPoll = request('POST','v1/polls?action=edit',1,['poll_id'=>$pollId,'question'=>'Choose updated','options'=>$editOptions],200)['data']['message'];
    check(($editedPoll['poll']['question']??'')==='Choose updated','Poll question was not edited');
    check((int)$editedPoll['edit_count']===1,'Poll edit count was not incremented');
    check(($editedPoll['poll']['options'][0]['text']??'')==='One updated','Poll option text was not edited');
    request('POST','v1/polls?action=vote',3,$vote,403);
    request('POST','v1/polls?action=vote',2,['poll_id'=>$pollId,'option_id'=>99999],400);
    $beforeVote = request('GET','v1/messages?chat_id=2',1)['data']['synced_at'];
    request('POST','v1/polls?action=vote',2,$vote);
    $sync = request('GET','v1/messages?chat_id=2&after_id='.$pollMessageId.'&updated_after='.rawurlencode($beforeVote),1)['data'];
    $updatedPoll = array_values(array_filter($sync['messages'],fn($m)=>(int)$m['id']===$pollMessageId))[0] ?? null;
    check(($updatedPoll['poll']['options'][0]['votes']??0)===1,'Another member did not receive updated poll totals');
    check(($updatedPoll['poll']['options'][0]['selected']??true)===false,'Poll selected state leaked between voters');
    // Repair duplicate choices left by concurrent votes in the old implementation.
    $admin->exec("INSERT INTO poll_votes(poll_id,option_id,user_id) VALUES($pollId,$secondOption,2)");
    $changedVote = request('POST','v1/polls?action=vote',2,['poll_id'=>$pollId,'option_id'=>$secondOption])['data'];
    check((int)$admin->query("SELECT COUNT(*) FROM poll_votes WHERE poll_id=$pollId AND user_id=2")->fetchColumn()===1,'Vote change retained duplicate choices');
    check($changedVote['options'][0]['votes']===0 && $changedVote['options'][1]['votes']===1,'Vote totals are incorrect after changing choice');
    $admin->exec("INSERT INTO poll_votes(poll_id,option_id,user_id) VALUES($pollId,$firstOption,1)");
    $removeOptionEdit = request('POST','v1/polls?action=edit',1,['poll_id'=>$pollId,'question'=>'Final choice','options'=>[['id'=>$firstOption,'text'=>'One final'],['id'=>0,'text'=>'Three']]],200)['data']['message'];
    check(count($removeOptionEdit['poll']['options'])===2,'Poll edit did not keep exactly two options');
    check((int)$admin->query("SELECT COUNT(*) FROM poll_votes WHERE poll_id=$pollId AND option_id=$secondOption")->fetchColumn()===0,'Votes for a removed poll option were not deleted');
    check((int)$admin->query("SELECT COUNT(*) FROM poll_votes WHERE poll_id=$pollId AND option_id=$firstOption AND user_id=1")->fetchColumn()===1,'Votes for a retained poll option were lost during edit');
    request('POST','v1/polls?action=edit',1,['poll_id'=>$pollId,'question'=>'Third edit','options'=>[['id'=>$firstOption,'text'=>'One final'],['id'=>$removeOptionEdit['poll']['options'][1]['id'],'text'=>'Three']]],409);
    $admin->exec("UPDATE polls SET closed_at=UTC_TIMESTAMP() WHERE id=$pollId");
    request('POST','v1/polls?action=vote',2,$vote,409);
    $admin->exec("UPDATE polls SET closed_at=NULL,closes_at='2000-01-01' WHERE id=$pollId");
    request('POST','v1/polls?action=vote',2,$vote,409);
    $admin->exec("UPDATE polls SET closes_at=NULL WHERE id=$pollId");
    $admin->exec("UPDATE messages SET expires_at='2000-01-01' WHERE id=$pollMessageId");
    request('POST','v1/polls?action=vote',2,$vote,404);
    $admin->exec("UPDATE messages SET expires_at=NULL WHERE id=$pollMessageId");
    request('DELETE',"v1/messages?id=$pollMessageId&scope=self",2);
    check((int)$admin->query("SELECT hidden FROM message_user_states WHERE message_id=$pollMessageId AND user_id=2")->fetchColumn()===1,'Self-deleted poll was not hidden for the deleting member');
    request('POST','v1/polls?action=vote',2,$vote,404);
    request('DELETE','v1/chats?id=1',1);

    // A failed notification insert must roll back message creation, so a retry
    // cannot duplicate a message that appeared to fail in the UI.
    // Explicitly ensure this rollback fixture has an eligible notification recipient.
    request('POST','v1/notifications/device-token',2,['token'=>'ExponentPushToken[integration-test-rollback]','platform'=>'ANDROID']);
    $admin->exec('INSERT INTO user_notification_preferences(user_id,enabled,message) VALUES(2,1,1) ON DUPLICATE KEY UPDATE enabled=1,message=1');
    $admin->exec("UPDATE chat_members SET status='active' WHERE chat_id=1 AND user_id=2");
    $messageCount = (int)$admin->query('SELECT COUNT(*) FROM messages')->fetchColumn();
    $notificationCount = (int)$admin->query('SELECT COUNT(*) FROM notification_history')->fetchColumn();
    $admin->exec('RENAME TABLE notification_delivery_queue TO unavailable_delivery_queue');
    request('POST','v1/messages',1,['chat_id'=>1,'body'=>'transaction failure fixture'],500);
    check((int)$admin->query('SELECT COUNT(*) FROM messages')->fetchColumn()===$messageCount,'Failed send left a persisted message');
    check((int)$admin->query('SELECT COUNT(*) FROM notification_history')->fetchColumn()===$notificationCount,'Failed send left partial notifications');
    check((int)$admin->query('SELECT hidden FROM chat_user_states WHERE chat_id=1 AND user_id=1')->fetchColumn()===1,'Failed send changed chat visibility');
    $admin->exec('RENAME TABLE unavailable_delivery_queue TO notification_delivery_queue');
    // Use a fresh PHP worker after the deliberate missing-table fault so its
    // PDO connection cannot retain metadata from the renamed table.
    $apiPort = 18766;
    $retryProcess = proc_open([PHP_BINARY, '-S', '127.0.0.1:18766', '-t', $root . '/api', $root . '/api/index.php'], [0=>['pipe','r'],1=>['file',$root.'/server.log','a'],2=>['file',$root.'/server.log','a']], $retryPipes);
    check(is_resource($retryProcess), 'Unable to start retry API worker after simulated delivery failure');
    $retryReady = false;
    for ($attempt=0; $attempt<50; $attempt++) {
        $socket = @fsockopen('127.0.0.1', 18766, $errno, $errstr, .1);
        if ($socket) { fclose($socket); $retryReady = true; break; }
        usleep(100000);
    }
    check($retryReady, 'Retry API worker did not become ready');
    request('POST','v1/messages',1,['chat_id'=>1,'body'=>'successful retry fixture'],201);
    check((int)$admin->query('SELECT COUNT(*) FROM messages')->fetchColumn()===$messageCount+1,'Retry did not create exactly one message');
    require __DIR__ . '/account_backup_cases.php';
    require __DIR__ . '/public_status_cases.php';
    require __DIR__ . '/forward_receipt_cases.php';
    require __DIR__ . '/lifecycle_cases.php';
    echo "Profiles, group authorization, DOB, privacy, search, deletion, media, poll synchronization, transactional sends, backup, and migration integration tests passed\n";
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    if (is_file($root.'/server.log')) fwrite(STDERR, file_get_contents($root.'/server.log'));
    $failed = true;
} finally {
    if (is_resource($process)) { proc_terminate($process); proc_close($process); }
    if (is_resource($retryProcess)) { proc_terminate($retryProcess); proc_close($retryProcess); }
    $admin->exec("DROP DATABASE IF EXISTS `$database`");
    if (is_dir($root)) {
        $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
        foreach ($files as $file) $file->isDir() ? rmdir($file->getPathname()) : unlink($file->getPathname());
        rmdir($root);
    }
}
exit(empty($failed) ? 0 : 1);
