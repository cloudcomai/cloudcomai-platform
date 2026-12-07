<?php
declare(strict_types=1);

/**
 * Returns a user-facing policy violation for public-room text, or null when allowed.
 * Callers must first establish that the destination chat has type "public".
 */
function public_chat_content_violation(string $value): ?string
{
    $text = strtolower($value);
    $text = preg_replace('/[\x{200B}-\x{200D}\x{FEFF}\x{00AD}]/u', '', $text) ?? $text;
    $text = preg_replace('/hxxps?/i', 'https', $text) ?? $text;
    $text = preg_replace('/\s*(?:\[dot\]|\(dot\)|\{dot\}|\bdot\b)\s*/i', '.', $text) ?? $text;
    $text = preg_replace('/\s*(?:\[at\]|\(at\)|\{at\})\s*/i', '@', $text) ?? $text;
    $text = preg_replace('/\s*\.\s*/u', '.', $text) ?? $text;
    $text = preg_replace('/\s*@\s*/u', '@', $text) ?? $text;
    $text = preg_replace('/\s*:\s*\/\s*\/\s*/u', '://', $text) ?? $text;
    $text = trim($text);

    if ($text === '') return null;
    if (preg_match('/\b[a-z0-9._%+-]+\s+at\s+[a-z0-9.-]+\.[a-z]{2,}\b/i', $text) ||
        preg_match('/(?:^|[\s<])(?:mailto:)?[a-z0-9._%+-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+/i', $text)) {
        return 'Email addresses are not allowed in Public Chats.';
    }
    if (preg_match('/(?:https?:\/\/|ftp:\/\/|www\.)/i', $text) ||
        preg_match('/\[[^\]]+\]\(\s*[^)]+\)/', $text) ||
        preg_match('/<a\b[^>]*\bhref\s*=/i', $text)) {
        return 'Links and website URLs are not allowed in Public Chats.';
    }
    if (preg_match('/(?:^|[\s([{<])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?=$|[\s)\]}>\/?#:.,!;])/i', $text)) {
        return 'Website addresses and domains are not allowed in Public Chats.';
    }
    return null;
}
