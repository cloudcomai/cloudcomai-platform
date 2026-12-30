<?php
require __DIR__ . '/../lib/bootstrap.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);
require_enabled_brand();
$brandId = current_brand_id();
$d = input();
mfa_log('Registration request received');
$name = trim((string)($d['name'] ?? ''));
$email = strtolower(trim((string)($d['email'] ?? '')));
$mobile = normalize_mobile_identifier((string)($d['mobile'] ?? ''));
$userId = strtolower(trim((string)($d['user_id'] ?? '')));
$password = (string)($d['password'] ?? '');
$dob = (string)($d['dob'] ?? '');
$gender = (string)($d['gender'] ?? '');
if ($name === '' || strlen($password) < 8) fail('Name and a password of at least 8 characters are required');
if (!$email && !$mobile && !$userId) fail('Email, mobile or User ID is required');
if (mfa_is_enabled() && !$email && !$mobile) fail('Registration with MFA enabled requires an email address or mobile number');
if ($email && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Invalid email');
if ($mobile && !preg_match('/^\+?[0-9]{7,15}$/', $mobile)) fail('Invalid mobile number');
if ($userId && !preg_match('/^[a-z0-9_]{3,30}$/', $userId)) fail('User ID must contain 3-30 letters, numbers or underscores');
if (!in_array($gender, ['Male','Female'], true)) fail('Gender must be Male or Female');
if (age_from_dob($dob) < 18) fail(current_brand_name() . ' is available only to users aged 18 or older');
try {
    $pdo = db();

    if ($email) {
        $check = $pdo->prepare('SELECT id FROM users WHERE brand_id=? AND email=? LIMIT 1');
        $check->execute([$brandId,$email]);
        if ($check->fetch()) fail('Email address is already registered', 409);
    }

    if ($mobile) {
        $check = $pdo->prepare('SELECT id FROM users WHERE brand_id=? AND mobile=? LIMIT 1');
        $check->execute([$brandId,$mobile]);
        if ($check->fetch()) fail('Mobile number is already registered', 409);
    }

    if ($userId) {
        $check = $pdo->prepare('SELECT id FROM users WHERE brand_id=? AND user_id=? LIMIT 1');
        $check->execute([$brandId,$userId]);
        if ($check->fetch()) fail(current_brand_name() . ' User ID is already registered', 409);
    }

    $pdo->beginTransaction();
    $st = $pdo->prepare('INSERT INTO users (brand_id,user_id,name,email,mobile,password_hash,dob,gender,email_verified,mobile_verified,account_status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())');
    $st->execute([$brandId,$userId ?: null,$name,$email ?: null,$mobile ?: null,password_hash($password,PASSWORD_DEFAULT),$dob,$gender,$email?0:1,$mobile?0:1,'active']);
    $id = (int)$pdo->lastInsertId();
    $pdo->commit();
    mfa_log('Registration user record created', ['user_id' => $id]);
    if (mfa_is_enabled()) {
        mfa_log('MFA is enabled for registration', ['user_id' => $id]);
        if (!$email && !$mobile) fail('Registration with MFA enabled requires an email address or mobile number', 422);
        try {
            $challenge = create_otp_challenge($id, 'registration', $email ?: null, $mobile ?: null, $name);
        } catch (Throwable $e) {
            error_log('Registration OTP could not be sent for user ' . $id . ': ' . $e->getMessage());
            fail('Your account was created, but verification delivery failed. Please sign in again after the resend cooldown to request a new code.', 503);
        }
        mfa_log('Registration OTP challenge returned to client', ['user_id' => $id]);
        out(['mfa_required'=>true,'challenge_id'=>$challenge,'message'=>'Verification code sent to your registered email and mobile number.'],202);
    }
    out(['token'=>token_for($id),'user'=>['id'=>$id,'name'=>$name,'user_id'=>$userId,'email'=>$email,'mobile'=>$mobile,'gender'=>$gender]],201);
} catch (PDOException $e) {
    if (db()->inTransaction()) db()->rollBack();
    if ($e->getCode()==='23000') fail('Email, mobile number or User ID is already registered',409);
    fail('Registration failed',500);
}
