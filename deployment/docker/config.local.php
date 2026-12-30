<?php
// Docker-only configuration. Never copy this file to a hosted environment.
$config = require __DIR__ . '/config.example.php';

$config['db'] = [
    'host' => getenv('DB_HOST') ?: 'db',
    'name' => getenv('DB_NAME') ?: 'cloudcomai_test',
    'user' => getenv('DB_USER') ?: 'cloudcomai_test',
    'pass' => getenv('DB_PASSWORD') ?: 'cloudcomai_test_only',
    'charset' => 'utf8mb4',
];

$config['app']['base_url'] = 'http://www.cloudcomai.com/apiapp/api';
$config['app']['web_url'] = 'http://www.cloudcomai.com';
$config['app']['token_secret'] = 'docker-local-only-not-for-production';
$config['app']['backup_encryption_key'] = 'docker-local-only-not-for-production';
$config['app']['brands']['cloudcomai']['hosts'] = [
    'www.cloudcomai.com', 'cloudcomai.com', 'app.cloudcomai.com',
];
$config['app']['brands']['cloudcomai']['web_url'] = 'http://www.cloudcomai.com';
$config['app']['brands']['cloudcomai']['base_url'] = 'http://www.cloudcomai.com/apiapp/api';
$config['app']['brands']['texttora']['hosts'] = ['www.texttora.com', 'texttora.com'];
$config['app']['brands']['texttora']['web_url'] = 'http://www.texttora.com';
$config['app']['brands']['texttora']['base_url'] = 'http://www.texttora.com/apiapp/api';
$config['app']['allowed_origins'] = [
    'http://www.cloudcomai.com',
    'http://cloudcomai.com',
    'http://app.cloudcomai.com',
    'http://www.texttora.com',
    'http://texttora.com',
];

return $config;
