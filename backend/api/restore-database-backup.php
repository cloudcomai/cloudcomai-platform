<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
require_once dirname(__DIR__, 2) . '/lib/brand_context.php';
require_once __DIR__ . '/deployment_database_backup.php';
function dbRestoreReply(array $body, int $status): never { http_response_code($status); echo json_encode($body, JSON_UNESCAPED_SLASHES); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') dbRestoreReply(['success'=>false,'error'=>'POST is required.'],405);
$home = (string)($_SERVER['HOME'] ?? getenv('HOME') ?: '');
if ($home === '') $home = dirname(rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? ''), '/'));
$secretFile = rtrim($home, '/') . '/.cloudcomai_migration_token.php';
try {
    $secrets = is_file($secretFile) ? require $secretFile : null;
    $expected = is_array($secrets) ? (string)($secrets['migration_token'] ?? '') : '';
    $auth = trim((string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_REDIRECT_HTTP_AUTHORIZATION'] ?? ''));
    if ($auth === '' && function_exists('getallheaders')) foreach (getallheaders() as $k=>$v) if (strcasecmp((string)$k,'Authorization')===0) $auth=trim((string)$v);
    if ($expected === '' || !preg_match('/^Bearer\s+(.+)$/i',$auth,$m) || !hash_equals($expected,trim($m[1]))) dbRestoreReply(['success'=>false,'error'=>'Unauthorized.'],401);
    if (($_POST['confirm_database_restore'] ?? '') !== 'RESTORE_SHARED_DATABASE') dbRestoreReply(['success'=>false,'error'=>'Explicit shared-database restore confirmation is required.'],400);
    $backup = trim((string)($_POST['backup'] ?? ''));
    $app = dirname(__DIR__, 2);
    $config = require $app . '/config/config.php';
    $d = $config['db'];
    $pdo = new PDO("mysql:host={$d['host']};dbname={$d['name']};charset=" . ($d['charset'] ?? 'utf8mb4'),$d['user'],$d['pass'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    $lock = $pdo->query("SELECT GET_LOCK('cloudcomai_deployment_database', 30)")->fetchColumn();
    if ((int)$lock !== 1) throw new RuntimeException('Could not acquire the shared database deployment lock.');
    try { $result = deploymentDbRestore($pdo,$home,(string)$d['name'],$backup,(string)($config['app']['backup_encryption_key'] ?? '')); }
    finally { $pdo->query("SELECT RELEASE_LOCK('cloudcomai_deployment_database')"); }
    dbRestoreReply(['success'=>true]+$result,200);
} catch (Throwable $e) { dbRestoreReply(['success'=>false,'error'=>'Database restore failed.','details'=>$e->getMessage()],500); }
