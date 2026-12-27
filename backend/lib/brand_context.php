<?php
declare(strict_types=1);

function configured_brands(): array {
    global $config;
    return $config['app']['brands'] ?? [
        'cloudcomai' => ['id' => 1, 'enabled' => true, 'hosts' => ['www.cloudcomai.com', 'cloudcomai.com', 'app.cloudcomai.com', 'localhost', '127.0.0.1']],
        'texttora' => ['id' => 2, 'enabled' => false, 'hosts' => []],
    ];
}

/**
 * Resolve a brand only from a server-configured hostname allowlist.
 * Client-supplied brand_id / X-Brand headers are deliberately ignored.
 */
function current_brand_key(): string {
    $brands = configured_brands();
    $host = strtolower(trim((string)($_SERVER['HTTP_HOST'] ?? '')));
    $host = preg_replace('/:\\d+$/', '', $host) ?: $host;

    // CLI-based tests and migration scripts have no request host; retain the legacy brand.
    if ($host === '') return 'cloudcomai';

    foreach ($brands as $key => $definition) {
        $hosts = array_map(static fn($value) => strtolower((string)$value), (array)($definition['hosts'] ?? []));
        if (in_array($host, $hosts, true)) return (string)$key;
    }
    fail('Unknown application host', 421);
}

function current_brand_id(): int {
    $brands = configured_brands();
    $id = (int)($brands[current_brand_key()]['id'] ?? 0);
    if ($id <= 0) fail('Application brand is not configured', 503);
    return $id;
}

function require_enabled_brand(): void {
    $brands = configured_brands();
    if (!filter_var($brands[current_brand_key()]['enabled'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
        fail('This application is not available yet', 503);
    }
}
