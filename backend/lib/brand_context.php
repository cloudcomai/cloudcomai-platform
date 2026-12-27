<?php
declare(strict_types=1);

/**
 * Resolve a brand only from a server-configured hostname allowlist.
 * Client-supplied brand_id / X-Brand headers are deliberately ignored.
 */
function current_brand_key(): string {
    global $config;
    static $resolved = null;
    if ($resolved !== null) return $resolved;

    $brands = $config['app']['brands'] ?? [
        'cloudcomai' => ['id' => 1, 'enabled' => true, 'hosts' => ['www.cloudcomai.com', 'cloudcomai.com', 'app.cloudcomai.com', 'localhost', '127.0.0.1']],
        'texttora' => ['id' => 2, 'enabled' => false, 'hosts' => []],
    ];
    $host = strtolower(trim((string)($_SERVER['HTTP_HOST'] ?? '')));
    $host = preg_replace('/:\\d+$/', '', $host) ?: $host;

    // CLI-based tests and migration scripts have no request host; retain the legacy brand.
    if ($host === '') {
        $resolved = 'cloudcomai';
        return $resolved;
    }

    foreach ($brands as $key => $definition) {
        $hosts = array_map(static fn($value) => strtolower((string)$value), (array)($definition['hosts'] ?? []));
        if (in_array($host, $hosts, true)) {
            $resolved = (string)$key;
            return $resolved;
        }
    }
    fail('Unknown application host', 421);
}

function current_brand_id(): int {
    global $config;
    $key = current_brand_key();
    $brands = $config['app']['brands'] ?? [];
    $id = (int)($brands[$key]['id'] ?? 0);
    if ($id <= 0) fail('Application brand is not configured', 503);
    return $id;
}

function require_enabled_brand(): void {
    global $config;
    $key = current_brand_key();
    $brands = $config['app']['brands'] ?? [];
    if (!filter_var($brands[$key]['enabled'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
        fail('This application is not available yet', 503);
    }
}
