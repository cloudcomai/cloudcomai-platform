<?php
require __DIR__ . '/../lib/bootstrap.php';
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);
$d = input();
$challengeId = trim((string)($d['challenge_id'] ?? ''));
$code = trim((string)($d['code'] ?? ''));
if ($challengeId === '' || $code === '') fail('Challenge ID and verification code are required');
$purpose = (string)($d['purpose'] ?? '');
if (!in_array($purpose, ['registration', 'first_login'], true)) fail('Unsupported verification purpose');
$row = verify_otp_challenge($challengeId, $code, $purpose);
$userId = (int)($row['user_id'] ?? 0);
if ($userId <= 0) fail('Verification challenge is invalid', 400);
require_enabled_brand();
$pdo = db();
$pdo->beginTransaction();
try {
    if ($purpose === 'registration') {
        $pdo->prepare('UPDATE users SET email_verified=IF(email IS NULL,1,IF(? IS NULL,0,1)), mobile_verified=IF(mobile IS NULL,1,IF(? IS NULL,0,1)), updated_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=?')
            ->execute([$row['destination_email'], $row['destination_mobile'], $userId, current_brand_id()]);
    } else {
        if ($row['destination_email']) $pdo->prepare('UPDATE users SET email_verified=1,updated_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=?')->execute([$userId,current_brand_id()]);
        if ($row['destination_mobile']) $pdo->prepare('UPDATE users SET mobile_verified=1,updated_at=UTC_TIMESTAMP() WHERE id=? AND brand_id=?')->execute([$userId,current_brand_id()]);
    }
    $pdo->prepare('INSERT INTO user_mfa_state(brand_id,user_id,first_login_verified_at) VALUES(?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE first_login_verified_at=COALESCE(first_login_verified_at,UTC_TIMESTAMP())')->execute([current_brand_id(),$userId]);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $e;
}
$st = $pdo->prepare('SELECT u.id,u.name,u.user_id,u.email,u.mobile,u.gender,u.brand_id,COALESCE(s.session_version,0) AS session_version FROM users u LEFT JOIN user_session_versions s ON s.user_id=u.id AND s.brand_id=u.brand_id WHERE u.id=? AND u.brand_id=? AND u.account_status="active" LIMIT 1');
$st->execute([$userId,current_brand_id()]);
$user = $st->fetch();
if (!$user) fail('Account unavailable', 403);
$deviceToken = '';
if (mfa_is_enabled() && in_array($purpose, ['registration', 'first_login'], true)) {
    $deviceToken = bin2hex(random_bytes(32));
    $label = substr(trim((string)($_SERVER['HTTP_USER_AGENT'] ?? 'Remembered device')), 0, 160);
    $pdo->prepare('INSERT INTO trusted_login_devices(brand_id,user_id,token_hash,device_label,created_at,last_used_at) VALUES(?,?,?,?,?,?)')
        ->execute([current_brand_id(), $userId, hash('sha256', $deviceToken), $label ?: 'Remembered device', gmdate('Y-m-d H:i:s'), gmdate('Y-m-d H:i:s')]);
}
$response = ['token'=>token_for($userId,(int)$user['session_version']),'user'=>['id'=>$userId,'name'=>$user['name'],'user_id'=>$user['user_id'],'email'=>$user['email'],'mobile'=>$user['mobile'],'gender'=>$user['gender']]];
if ($deviceToken !== '') $response['device_token'] = $deviceToken;
out($response);
