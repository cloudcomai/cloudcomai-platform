<?php
declare(strict_types=1);

/**
 * Calling is deliberately fail-closed. The runtime config is read on every
 * request, but the backend-ready guard must remain false until a later change
 * supplies private-chat-bound sessions, signaling, media tokens and tests.
 */
function call_feature_flags(): array
{
    global $config;
    $configured = is_array($config['app']['calling'] ?? null) ? $config['app']['calling'] : [];
    $defaults = [
        'CALLING_ENABLED' => false,
        'VOICE_CALL_ENABLED' => false,
        'VIDEO_CALL_ENABLED' => false,
        'SHOW_DISABLED_CALL_ICONS' => true,
        'CALL_HISTORY_ENABLED' => false,
        'CALL_BACKGROUND_NOTIFICATIONS_ENABLED' => false,
        'CALL_MINIMIZE_ENABLED' => false,
        'CALLING_BACKEND_READY' => false,
    ];

    foreach ($defaults as $key => $default) {
        $defaults[$key] = array_key_exists($key, $configured) && is_bool($configured[$key])
            ? $configured[$key]
            : $default;
    }

    return $defaults;
}

function call_feature_enabled(string $type): bool
{
    $flags = call_feature_flags();
    if ($type !== 'audio' && $type !== 'video') return false;
    if (!$flags['CALLING_ENABLED'] || !$flags['CALLING_BACKEND_READY']) return false;

    return $type === 'audio'
        ? $flags['VOICE_CALL_ENABLED']
        : $flags['VIDEO_CALL_ENABLED'];
}
