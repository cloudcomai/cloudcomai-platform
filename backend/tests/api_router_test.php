<?php

declare(strict_types=1);

require_once __DIR__ . '/../lib/api_router.php';

$contract = cloudcomai_api_contract(__DIR__ . '/../api-contract.json');
$router = new ApiRouter($contract['routes'], __DIR__ . '/../api');

function expect(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

$login = $router->resolve('POST', '/apiapp/api/v1/auth/login');
expect($login['status'] === 200, 'Login route did not resolve');
expect(basename($login['handler']) === 'login.php', 'Login handler mismatch');

$googleCallback = $router->resolve(
    'GET',
    '/apiapp/api/v1/integrations/google/callback?code=sample&state=sample'
);
expect($googleCallback['status'] === 200, 'Google callback route did not resolve');
expect(
    str_ends_with($googleCallback['handler'], '/google/callback.php'),
    'Google callback handler mismatch'
);
expect(
    ($googleCallback['definition']['auth'] ?? null) === false,
    'Google callback must not require an application bearer token'
);

$wrongCallbackMethod = $router->resolve('POST', '/api/v1/integrations/google/callback');
expect($wrongCallbackMethod['status'] === 405, 'Google callback accepted an invalid method');

$userProfile = $router->resolve('GET', '/api/v1/users/profile?id=17');
expect($userProfile['status'] === 200, 'User profile route did not resolve');
expect(basename($userProfile['handler']) === 'user_profile.php', 'User profile handler mismatch');

$chatFontColor = $router->resolve('GET', '/api/v1/users/chat-font-color');
expect($chatFontColor['status'] === 200, 'Chat font color route did not resolve');
expect(basename($chatFontColor['handler']) === 'chat_font_color.php', 'Chat font color handler mismatch');

$secureCalls = $router->resolve('POST', '/api/v1/calls/secure');
expect($secureCalls['status'] === 200, 'Secure calling route did not resolve');
expect(basename($secureCalls['handler']) === 'secure_calls.php', 'Secure calling handler mismatch');
expect(($secureCalls['definition']['auth'] ?? null) === true, 'Secure calling must require authentication');

$mentions = $router->resolve('GET', '/api/v1/mentions?action=list');
expect($mentions['status'] === 200, 'Mentions route did not resolve');
expect(basename($mentions['handler']) === 'mentions.php', 'Mentions handler mismatch');

$queryPath = ApiRouter::normalizePath('/api/v1/messages?chat_id=7&after_id=10');
expect($queryPath === 'v1/messages', 'Query string was not removed');

$otpVerification = $router->resolve('POST', '/api/v1/auth/verify-otp');
expect($otpVerification['status'] === 200, 'OTP verification route did not resolve');
expect(basename($otpVerification['handler']) === 'verify_otp.php', 'OTP verification handler mismatch');
expect(($otpVerification['definition']['auth'] ?? null) === false, 'OTP verification must be available before login');

$mobileVerification = $router->resolve('POST', '/api/v1/users/mobile-verification');
expect($mobileVerification['status'] === 200, 'Mobile verification route did not resolve');
expect(basename($mobileVerification['handler']) === 'mobile_verification.php', 'Mobile verification handler mismatch');
expect(($mobileVerification['definition']['auth'] ?? null) === true, 'Mobile verification must require authentication');

$wrongMethod = $router->resolve('GET', '/api/v1/auth/login');
expect($wrongMethod['status'] === 405, 'Wrong method was not rejected');

$missing = $router->resolve('GET', '/api/v1/does-not-exist');
expect($missing['status'] === 404, 'Missing route was not rejected');


$config = ['app' => []];
require_once __DIR__ . '/../lib/call_feature_flags.php';
expect(call_feature_enabled('audio') === false, 'Legacy audio calling must remain disabled by default');
expect(call_feature_enabled('video') === false, 'Legacy video calling must remain disabled by default');

$legacyCallsSource = file_get_contents(__DIR__ . '/../api/calls.php');
expect(is_string($legacyCallsSource), 'Could not read legacy calls endpoint');
expect(str_contains($legacyCallsSource, "require_once __DIR__ . '/../lib/call_feature_flags.php'"), 'Legacy calls endpoint must use fail-closed calling flags');
expect(!str_contains($legacyCallsSource, 'INSERT INTO calls'), 'Legacy endpoint must not create call sessions');
expect(!str_contains($legacyCallsSource, 'random_token('), 'Legacy endpoint must not issue signaling tokens');
expect(substr_count($legacyCallsSource, "Legacy calling endpoint is disabled.") === 2, 'Legacy start and accept actions must remain disabled');
expect(str_contains($legacyCallsSource, 'WHERE id=? AND brand_id=? AND (caller_id=? OR recipient_id=?)'), 'Legacy cleanup must remain brand- and participant-scoped');

echo "API router tests passed\n";
