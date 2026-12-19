<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/call_feature_flags.php';

function call_expect(bool $condition, string $message): void
{
    if (!$condition) throw new RuntimeException($message);
}

$config = ['app' => []];
$defaults = call_feature_flags();
call_expect($defaults['CALLING_ENABLED'] === false, 'Calling master switch must default off');
call_expect($defaults['VOICE_CALL_ENABLED'] === false, 'Voice calling must default off');
call_expect($defaults['VIDEO_CALL_ENABLED'] === false, 'Video calling must default off');
call_expect($defaults['SHOW_DISABLED_CALL_ICONS'] === true, 'Disabled call icons must default visible');
call_expect(call_feature_enabled('audio') === false, 'Audio calling must be disabled by default');
call_expect(call_feature_enabled('video') === false, 'Video calling must be disabled by default');
call_expect(call_feature_enabled('invalid') === false, 'Unknown call type must fail closed');

$config['app']['calling'] = [
    'CALLING_ENABLED' => true,
    'VOICE_CALL_ENABLED' => true,
    'VIDEO_CALL_ENABLED' => true,
    'CALLING_BACKEND_READY' => false,
];
call_expect(call_feature_enabled('audio') === false, 'Calling must remain disabled until backend readiness is explicitly true');
call_expect(call_feature_enabled('video') === false, 'Video calling must remain disabled until backend readiness is explicitly true');

$config['app']['calling']['CALLING_BACKEND_READY'] = true;
call_expect(call_feature_enabled('audio') === true, 'Authorized voice flag combination was not recognized');
call_expect(call_feature_enabled('video') === true, 'Authorized video flag combination was not recognized');

$config['app']['calling']['CALLING_ENABLED'] = false;
call_expect(call_feature_enabled('audio') === false, 'Master switch must override voice flag');
call_expect(call_feature_enabled('video') === false, 'Master switch must override video flag');

$config['app']['calling']['CALLING_ENABLED'] = true;
$config['app']['calling']['VOICE_CALL_ENABLED'] = false;
call_expect(call_feature_enabled('audio') === false, 'Voice switch must independently disable voice calling');
call_expect(call_feature_enabled('video') === true, 'Voice switch must not disable independently enabled video calling');

echo "Calling feature flag tests passed\\n";
