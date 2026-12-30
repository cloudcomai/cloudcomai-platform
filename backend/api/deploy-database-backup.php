<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(405); echo json_encode(['success'=>false,'error'=>'POST is required.']); exit; }
// The protected backup package is uploaded before the shared backend.
require_once __DIR__ . '/brand_context.php';
require_once __DIR__ . '/deployment_database_backup.php';
$home = (string)($_SERVER['HOME'] ?? getenv('HOME') ?: '');
if ($home === '') $home = dirname(rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? ''), '/'));
$secretFile = rtrim($home, '/') . '/.cloudcomai_migration_token.php';
function dbBackupReply(array $body, int $status): never { http_response_code($status); echo json_encode($body, JSON_UNESCAPED_SLASHES); exit; }
try {
    $secrets = is_file($secretFile) ? require $secretFile : null;
    $expected = is_array($secrets) ? (string)($secrets['migration_token'] ?? '') : '';
    $auth = trim((string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_REDIRECT_HTTP_AUTHORIZATION'] ?? ''));
    if ($auth === '' && function_exists('getallheaders')) foreach (getallheaders() as $k=>$v) if (strcasecmp((string)$k,'Authorization')===0) $auth=trim((string)$v);
    if ($expected === '' || !preg_match('/^Bearer\s+(.+)$/i',$auth,$m) || !hash_equals($expected,trim($m[1]))) dbBackupReply(['success'=>false,'error'=>'Unauthorized.'],401);
    $app = dirname(__DIR__, 2);
    $config = require $app . '/config/config.php';
    // Database snapshots contain sensitive production data and must stay outside web root.
    $documentRoot = realpath((string)($_SERVER['DOCUMENT_ROOT'] ?? ''));
    $homePath = realpath($home);
    if ($documentRoot !== false && $homePath !== false &&
        ($homePath === $documentRoot || str_starts_with($homePath, $documentRoot . DIRECTORY_SEPARATOR))) {
        throw new RuntimeException('Database backup directory must be outside the public document root.');
    }
    $d = $config['db'];
    $pdo = new PDO("mysql:host={$d['host']};dbname={$d['name']};charset=" . ($d['charset'] ?? 'utf8mb4'),$d['user'],$d['pass'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    $lock = $pdo->query("SELECT GET_LOCK('cloudcomai_deployment_database', 30)")->fetchColumn();
    if ((int)$lock !== 1) throw new RuntimeException('Could not acquire the shared database deployment lock.');
    try { $result = deploymentDbBackup($pdo,$home,(string)$d['name'],current_brand_key(),(string)($config['app']['backup_encryption_key'] ?? '')); }
    finally { $pdo->query("SELECT RELEASE_LOCK('cloudcomai_deployment_database')"); }
    dbBackupReply(['success'=>true]+$result,200);
} catch (Throwable $e) { dbBackupReply(['success'=>false,'error'=>'Database backup failed.','details'=>$e->getMessage()],500); }
