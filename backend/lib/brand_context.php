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
    if (PHP_SAPI === 'cli' && isset($GLOBALS['cloudcomai_cli_brand_key']) && isset($brands[$GLOBALS['cloudcomai_cli_brand_key']])) return (string)$GLOBALS['cloudcomai_cli_brand_key'];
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


/** Switch trusted CLI jobs between configured brands without accepting request input. */
function set_cli_brand_context(string $brandKey): void {
    if (PHP_SAPI !== 'cli') throw new RuntimeException('CLI brand context is available only to command-line jobs.');
    $brands = configured_brands();
    if (!isset($brands[$brandKey]) || (int)($brands[$brandKey]['id'] ?? 0) <= 0) {
        throw new RuntimeException('Unknown configured brand for CLI job.');
    }
    $GLOBALS['cloudcomai_cli_brand_key'] = $brandKey;
    if (function_exists('db')) {
        $pdo = db();
        $scope = $pdo->prepare('SET @cloudcomai_brand_id=?');
        $scope->execute([(int)$brands[$brandKey]['id']]);
    }
}

function brand_attachment_path_is_current(string $relativePath): bool {
    if (!preg_match('~^storage/attachments/(?:brand-([1-9][0-9]*)/)?[a-zA-Z0-9_.-]+$~D', $relativePath, $matches)) return false;
    $pathBrandId = isset($matches[1]) && $matches[1] !== '' ? (int)$matches[1] : null;
    $activeBrandId = current_brand_id();
    // CloudComAI keeps its historical un-namespaced attachment paths.
    if ($pathBrandId === null) return $activeBrandId === 1;
    return $pathBrandId === $activeBrandId;
}

function brand_attachment_absolute_path(string $relativePath, string $backendRoot): ?string {
    if (!brand_attachment_path_is_current($relativePath)) return null;
    $storageRoot = realpath(rtrim($backendRoot, DIRECTORY_SEPARATOR) . '/storage/attachments');
    if ($storageRoot === false) return null;
    $resolved = realpath(rtrim($backendRoot, DIRECTORY_SEPARATOR) . '/' . $relativePath);
    if ($resolved === false || !is_file($resolved)) return null;
    if (!str_starts_with($resolved, $storageRoot . DIRECTORY_SEPARATOR)) return null;
    return $resolved;
}

function current_brand_id(): int {
    $brands = configured_brands();
    $id = (int)($brands[current_brand_key()]['id'] ?? 0);
    if ($id <= 0) fail('Application brand is not configured', 503);
    return $id;
}

function brand_is_enabled(string $brandKey): bool {
    $brands = configured_brands();
    if (!isset($brands[$brandKey]) || !filter_var($brands[$brandKey]['enabled'] ?? false, FILTER_VALIDATE_BOOLEAN)) return false;
    if (!function_exists('db')) return true;
    static $cache = [];
    if (!array_key_exists($brandKey, $cache)) {
        try {
            $statement = db()->prepare('SELECT enabled FROM brands WHERE id=? AND brand_key=? LIMIT 1');
            $statement->execute([(int)($brands[$brandKey]['id'] ?? 0), $brandKey]);
            $enabled = $statement->fetchColumn();
            $cache[$brandKey] = $enabled !== false && (int)$enabled === 1;
        } catch (Throwable $error) {
            $cache[$brandKey] = false;
        }
    }
    return $cache[$brandKey];
}

function require_enabled_brand(): void {
    if (!brand_is_enabled(current_brand_key())) fail('This application is not available yet', 503);
}

/** Resolve a brand-isolated directory for legacy profile and group media. */
function brand_upload_directory(string $kind): string {
    if (!in_array($kind, ['users', 'groups'], true)) throw new InvalidArgumentException('Unsupported upload directory.');
    $root = dirname(__DIR__) . '/uploads';
    // Keep existing CloudComAI file locations stable during the transition.
    if (current_brand_id() === 1) return $root . '/' . $kind;
    return $root . '/brands/' . current_brand_key() . '/' . $kind;
}


/** Return the server-configured presentation and delivery settings for the active brand. */
function current_brand_config(): array {
    $brands = configured_brands();
    $brand = $brands[current_brand_key()] ?? [];
    return is_array($brand) ? $brand : [];
}

function current_brand_name(): string {
    $name = trim((string)(current_brand_config()['name'] ?? ''));
    if ($name !== '') return $name;
    return current_brand_key() === 'cloudcomai' ? 'CloudComAI' : ucfirst(current_brand_key());
}

function current_brand_web_url(): string {
    global $config;
    $brandKey = current_brand_key();
    $value = current_brand_config()['web_url'] ?? null;
    // Preserve the legacy CloudComAI setting; never use it as another brand's URL.
    if ((!is_string($value) || trim($value) === '') && $brandKey === 'cloudcomai') {
        $value = $config['app']['web_url'] ?? '';
    }
    return is_string($value) ? trim($value) : '';
}

function current_brand_api_base_url(): string {
    global $config;
    $brandKey = current_brand_key();
    $value = current_brand_config()['base_url'] ?? null;
    // Preserve the legacy CloudComAI API URL; never inherit it for another brand.
    if ((!is_string($value) || trim($value) === '') && $brandKey === 'cloudcomai') {
        $value = $config['app']['base_url'] ?? '';
    }
    return is_string($value) ? rtrim(trim($value), '/') : '';
}

function current_brand_mail_from(): string {
    global $config;
    $value = getenv('SUPPORT_EMAIL');
    // One app-level sender is shared by every brand; retain the legacy config fallback.
    if (!is_string($value) || trim($value) === '') $value = $config['app']['mail_from'] ?? '';
    return is_string($value) ? trim($value) : '';
}
