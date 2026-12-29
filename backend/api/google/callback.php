<?php
require __DIR__ . '/../../lib/bootstrap.php';
require_enabled_brand();
require_once __DIR__ . '/../../lib/google_contacts.php';

$brandKey = current_brand_key();
$brandSettings = $config['app']['brands'][$brandKey] ?? [];
$brandName = (string)($brandSettings['name'] ?? ($brandKey === 'cloudcomai' ? 'CloudComAI' : 'TextTora'));
$webUrl = rtrim((string)($brandSettings['web_url'] ?? ($brandKey === 'cloudcomai' ? ($config['app']['web_url'] ?? '') : '')), '/');

function google_callback_page(string $webUrl, string $brandName, string $brandKey, bool $success, string $message): never
{
    $safeMessage = htmlspecialchars($message, ENT_QUOTES, 'UTF-8');
    $safeBrandName = htmlspecialchars($brandName, ENT_QUOTES, 'UTF-8');
    $status = $success ? 'success' : 'error';
    $redirect = $webUrl !== '' ? $webUrl . '/?google=' . rawurlencode($status) : '';

    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html><head><meta charset="utf-8"><title>' . $safeBrandName . ' Google</title></head><body>';
    echo '<p>' . $safeMessage . '</p>';
    if ($redirect !== '') {
        echo '<p>You can close this window and return to ' . $safeBrandName . '.</p>';
        echo '<script>window.opener && window.opener.postMessage({type:' . json_encode($brandKey . '-google') . ',status:' . json_encode($status) . '}, ' . json_encode($webUrl) . '); setTimeout(function(){ window.location.href=' . json_encode($redirect) . '; }, 500);</script>';
    }
    echo '</body></html>';
    exit;
}

if (!empty($_GET['error'])) {
    google_callback_page($webUrl, $brandName, $brandKey, false, 'Google authorization was cancelled or denied.');
}

$state = (string)($_GET['state'] ?? '');
$code = (string)($_GET['code'] ?? '');
if (!preg_match('/^[a-f0-9]{64}$/', $state) || $code === '') {
    google_callback_page($webUrl, $brandName, $brandKey, false, 'Invalid Google authorization response.');
}

$stateStmt = db()->prepare(
    'SELECT state, user_id FROM google_oauth_states WHERE brand_id=? AND state = ? AND expires_at > UTC_TIMESTAMP() LIMIT 1'
);
$stateStmt->execute([current_brand_id(),$state]);
$oauthState = $stateStmt->fetch();
if (!$oauthState) {
    google_callback_page($webUrl, $brandName, $brandKey, false, 'Google authorization session expired. Please try again.');
}

db()->prepare('DELETE FROM google_oauth_states WHERE brand_id=? AND state = ?')->execute([current_brand_id(),$state]);

try {
    $tokens = google_exchange_code($code);
    $accessToken = (string)$tokens['access_token'];
    $refreshToken = (string)($tokens['refresh_token'] ?? '');

    $existingStmt = db()->prepare('SELECT * FROM google_accounts WHERE brand_id=? AND user_id = ? LIMIT 1');
    $existingStmt->execute([current_brand_id(),(int)$oauthState['user_id']]);
    $existing = $existingStmt->fetch();

    if ($refreshToken === '' && $existing) {
        $refreshToken = google_decrypt($existing['refresh_token_encrypted']);
    }
    if ($refreshToken === '') {
        throw new RuntimeException('Google did not return a refresh token. Disconnect the connected Google account and reconnect.');
    }

    $googleUser = google_userinfo($accessToken);
    $encryptedRefreshToken = google_encrypt($refreshToken);

    $sql = 'INSERT INTO google_accounts
        (brand_id,user_id, google_subject, google_email, refresh_token_encrypted, scope)
        VALUES (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            google_subject=VALUES(google_subject), google_email=VALUES(google_email),
            refresh_token_encrypted=VALUES(refresh_token_encrypted), scope=VALUES(scope), updated_at=UTC_TIMESTAMP()';
    db()->prepare($sql)->execute([
        current_brand_id(),
        (int)$oauthState['user_id'],
        $googleUser['sub'] ?? null,
        $googleUser['email'] ?? null,
        $encryptedRefreshToken,
        $tokens['scope'] ?? 'https://www.googleapis.com/auth/contacts.readonly'
    ]);

    google_sync_contacts((int)$oauthState['user_id']);
    google_callback_page($webUrl, $brandName, $brandKey, true, 'Google Contacts connected and synchronized successfully.');
} catch (Throwable $e) {
    error_log('Brand Google callback error: ' . $e->getMessage());
    google_callback_page($webUrl, $brandName, $brandKey, false, 'Unable to connect Google Contacts. Please try again.');
}
