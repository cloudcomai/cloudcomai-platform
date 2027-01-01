<?php
declare(strict_types=1);
require __DIR__ . '/../lib/notification_push.php';

$row = [
    'token' => 'ExponentPushToken[test]',
    'title' => 'Alex',
    'body' => 'Hello 😀',
    'unread_count' => 7,
    'data_json' => json_encode(['chat_id' => 42, 'message_id' => 99], JSON_UNESCAPED_SLASHES),
];

$payload = build_expo_push_payload($row);
assert($payload['to'] === 'ExponentPushToken[test]');
assert($payload['badge'] === 7);
assert($payload['channelId'] === 'messages_alerts_v2');
assert($payload['priority'] === 'high');
assert($payload['ttl'] === 86400);
assert($payload['data']['chat_id'] === 42);
assert($payload['data']['message_id'] === 99);\n\n$soundOnly = build_expo_push_payload([...$row, 'sound' => true, 'vibration' => false]);\nassert($soundOnly['channelId'] === 'messages_sound_v2');\n$vibrationOnly = build_expo_push_payload([...$row, 'sound' => false, 'vibration' => true]);\nassert($vibrationOnly['channelId'] === 'messages_vibration_v2');\n$silent = build_expo_push_payload([...$row, 'sound' => false, 'vibration' => false]);\nassert($silent['channelId'] === 'messages_silent_v2');\n$hiddenPreview = build_expo_push_payload([...$row, 'preview' => false]);\nassert($hiddenPreview['body'] === 'New message');\nassert($hiddenPreview['data']['preview_hidden'] === true);

$invalid = build_expo_push_payload([...$row, 'data_json' => '{invalid']);
assert($invalid['data'] === []);

$migration = file_get_contents(__DIR__ . '/../database/migrations/015_notification_delivery_queue.sql');
assert(is_string($migration));
assert(str_contains($migration, 'CREATE TABLE IF NOT EXISTS notification_delivery_queue'));
assert(str_contains($migration, 'UNIQUE KEY uq_notification_delivery (notification_id, device_id)'));
assert(str_contains($migration, 'INDEX idx_notification_delivery_pending (status, available_at, id)'));

echo "notification_push_test.php passed\n";
