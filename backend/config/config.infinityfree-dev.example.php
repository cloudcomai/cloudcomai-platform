<?php
/**
 * CloudComAI Dev runtime configuration.
 * Copy to server-side config.php and replace all placeholders there.
 * Never commit a populated config.php.
 */
return [
    'db' => [
        'host' => 'sql310.infinityfree.com',
        'name' => 'if0_43793426_clouldcomai_dev',
        'user' => 'REPLACE_WITH_INFINITYFREE_DEV_DATABASE_USERNAME',
        'pass' => 'REPLACE_WITH_INFINITYFREE_DEV_DATABASE_PASSWORD',
        'charset' => 'utf8mb4',
    ],
    'app' => [
        'base_url' => 'https://cloudcomai-dev.freedev.app/apiapp/api',
        'web_url' => 'https://cloudcomai-dev.freedev.app',
        'mail_from' => '',
        'mfa_enabled' => false,
        'otp' => [
            'ttl_seconds' => 300,
            'max_attempts' => 5,
            'resend_cooldown_seconds' => 60,
            'max_sends_per_hour' => 5,
            'sms' => [
                'provider' => 'textbee',
                'api_url' => 'https://api.textbee.dev/api/v1/gateway/send-sms',
                'api_key' => '',
                'device_id' => '',
            ],
        ],
        'brands' => [
            'cloudcomai' => [
                'id' => 1,
                'enabled' => true,
                'hosts' => ['cloudcomai-dev.freedev.app', 'localhost', '127.0.0.1'],
            ],
            'texttora' => [
                'id' => 2,
                'enabled' => false,
                'hosts' => [],
            ],
        ],
        'allowed_origins' => [
            'https://cloudcomai-dev.freedev.app',
            'http://localhost:5173',
            'http://127.0.0.1:5173',
        ],
        'token_secret' => 'REPLACE_WITH_A_UNIQUE_RANDOM_DEV_SECRET',
        'backup_encryption_key' => 'REPLACE_WITH_A_UNIQUE_RANDOM_32_BYTE_DEV_KEY',
        'backup_max_bytes' => 25 * 1024 * 1024,
        'backup_dir' => __DIR__ . '/../storage/backups',
        'upload_dir' => __DIR__ . '/../storage/uploads',
        'retention' => [
            'private' => 2592000,
            'group' => 2592000,
            'public' => 14400,
        ],
    ],
    'google' => [
        'client_id' => '',
        'client_secret' => '',
        'redirect_uri' => 'https://cloudcomai-dev.freedev.app/apiapp/api/v1/integrations/google/callback',
    ],
];
