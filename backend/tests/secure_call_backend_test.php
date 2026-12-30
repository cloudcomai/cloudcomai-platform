<?php
declare(strict_types=1);

$endpoint = (string)file_get_contents(__DIR__ . '/../api/secure_calls.php');
$migration = (string)file_get_contents(__DIR__ . '/../database/migrations/058_private_calling_backend.sql');
$contract = json_decode((string)file_get_contents(__DIR__ . '/../api-contract.json'), true);

function call_test_expect(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

call_test_expect(str_contains($endpoint, 'call_feature_flags.php') && str_contains($endpoint, 'call_feature_flags()') && str_contains($endpoint, 'call_feature_enabled($type)'), 'Calling must use the shared fail-closed feature flags and per-call-type switch');
call_test_expect(!str_contains($endpoint, "getenv('TEXTTORA_CALLING_ENABLED')"), 'Calling must not use a separate environment-variable gate');
call_test_expect(str_contains($endpoint, "users_block_state"), 'Calling must enforce mutual block checks');
call_test_expect(str_contains($endpoint, 'c.type="private"'), 'Calling must be restricted to private chats');
call_test_expect(str_contains($endpoint, 'status="accepted"'), 'Accept transition must be server-authoritative');
call_test_expect(str_contains($endpoint, "!in_array(\$call['status'], ['ringing','accepted'], true)"), 'Caller offer must remain valid if the recipient accepts before ICE gathering finishes');
call_test_expect(str_contains($endpoint, 'expires_at>UTC_TIMESTAMP()'), 'Call acceptance must enforce expiry');
call_test_expect(str_contains($endpoint, 'X_IDEMPOTENCY_KEY'), 'Call start must require an idempotency key');
call_test_expect(str_contains($endpoint, 'sender_id<>?'), 'Signaling event retrieval must exclude the caller own events');
call_test_expect(substr_count($endpoint, 'call_assert_private_chat($pdo') >= 4, 'Private-chat membership and block rules must be rechecked during call actions');
call_test_expect(str_contains($endpoint, 'NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.brand_id=p.brand_id AND ((b.user_id=p.caller_id'), 'Incoming calls must exclude blocked relationships');
call_test_expect(str_contains($endpoint, 'status="accepted" OR (status="ringing"'), 'Accepted calls must not expire with the ringing deadline');
call_test_expect(str_contains($endpoint, '16384'), 'Signaling payload must be size-limited');
call_test_expect(str_contains($migration, 'brand_id BIGINT UNSIGNED') && str_contains($migration, 'private_call_sessions') && str_contains($migration, 'private_call_events'), 'Additive call tables are missing');
call_test_expect(str_contains($migration, 'uq_private_call_idempotency'), 'Call idempotency uniqueness constraint is missing');
call_test_expect(isset($contract['routes']['v1/calls/secure']), 'Secure calling route is missing from the API contract');
call_test_expect($contract['routes']['v1/calls']['handler'] === 'calls.php', 'Existing calls route must remain unchanged');

echo "secure_call_backend_test.php passed\n";
