<?php
declare(strict_types=1);

$root = dirname(__DIR__, 2);
$api = file_get_contents($root . '/backend/api/creator_clicks_messages.php');
$contract = json_decode(file_get_contents($root . '/backend/api-contract.json'), true);
$migration = file_get_contents($root . '/backend/database/migrations/041_creator_clicks_messages.sql');

if (!is_string($api) || !is_array($contract) || !is_string($migration)) {
    fwrite(STDERR, "FAIL: Creator Clicks Messages source files are unavailable\n");
    exit(1);
}
$checks = [
    [str_contains($contract['routes']['v1/creator-clicks/messages']['handler'] ?? '', 'creator_clicks_messages.php'), 'Messages route must use its own PHP handler'],
    [str_contains($api, 'creator_clicks_message_threads') && str_contains($api, 'creator_clicks_messages'), 'Messages must use dedicated Creator Clicks tables'],
    [str_contains($api, 'cc_messages_relationship'), 'Starting and sending messages must require an approved Creator Clicks follow relationship'],
    [str_contains($api, 'cc_messages_blocked'), 'Creator Clicks block state must be enforced'],
    [str_contains($migration, 'creator_clicks_message_threads') && str_contains($migration, 'creator_clicks_messages'), 'Migration must create dedicated inbox and message tables'],
    [!preg_match('/\b(?:INSERT|UPDATE|DELETE)\s+(?:INTO\s+)?(?:messages|chats|chat_members|notification_history|stories)\b/i', $api), 'Creator Clicks Messages must not write Chat, Moments or shared notification tables'],
];
foreach ($checks as [$ok, $label]) {
    if (!$ok) { fwrite(STDERR, "FAIL: {$label}\n"); exit(1); }
}
echo "Creator Clicks independent messaging source checks passed.\n";
