<?php
declare(strict_types=1);
require_once __DIR__.'/../lib/public_chat_content.php';

$blocked = [
    'https://example.com/path',
    'www.example.com',
    'example.com',
    'person@example.com',
    'person [at] example [dot] com',
    'hxxps://example.com',
    '[visit](https://example.com)',
    '<a href="https://example.com">site</a>',
    'example . com',
];
foreach ($blocked as $value) {
    assert(public_chat_content_violation($value) !== null, 'Expected blocked content: '.$value);
}
$allowed = ['Hello everyone, see you at 5.30.', 'This is a normal public chat message.', ''];
foreach ($allowed as $value) {
    assert(public_chat_content_violation($value) === null, 'Expected allowed content: '.$value);
}
echo "public_chat_content_policy_test.php passed\\n";
