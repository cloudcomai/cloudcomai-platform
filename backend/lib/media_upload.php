<?php

declare(strict_types=1);

/**
 * Return a safe, actionable message for a PHP upload error code.
 */
function cloudcomai_upload_error_message(int $error): string
{
    return match ($error) {
        UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'The selected media is larger than the server upload limit.',
        UPLOAD_ERR_PARTIAL => 'The media upload was interrupted. Please try again.',
        UPLOAD_ERR_NO_FILE => 'No media file was received.',
        UPLOAD_ERR_NO_TMP_DIR => 'The server could not prepare temporary upload storage.',
        UPLOAD_ERR_CANT_WRITE => 'The server could not write the uploaded media.',
        UPLOAD_ERR_EXTENSION => 'A server extension stopped the media upload.',
        default => 'The media upload failed before the file reached the application.',
    };
}

/**
 * Detect MIME type from the uploaded bytes without trusting the client-supplied MIME type.
 * Fileinfo is preferred, with PHP's mime_content_type as a compatibility fallback.
 */
function cloudcomai_detect_mime_type(string $path): string
{
    if (!is_file($path)) return '';

    if (function_exists('finfo_open')) {
        try {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            if ($finfo !== false) {
                $mime = finfo_file($finfo, $path);
                finfo_close($finfo);
                if (is_string($mime) && $mime !== '') return strtolower($mime);
            }
        } catch (Throwable) {
            // Fall through to mime_content_type when available.
        }
    }

    if (function_exists('mime_content_type')) {
        try {
            $mime = mime_content_type($path);
            if (is_string($mime) && $mime !== '') return strtolower($mime);
        } catch (Throwable) {
            // The caller will return a clear server-configuration error.
        }
    }

    return '';
}

/**
 * Stored Ring Bell media has already passed the upload MIME allow-list, so this is
 * a safe fallback for serving the file if MIME detection is unavailable later.
 */
/**
 * Parse duration from MP4/MOV movie headers without requiring ffprobe.
 */
function cloudcomai_iso_bmff_duration_seconds(string $path): ?float
{
    if (!is_file($path) || !is_readable($path)) return null;
    $handle = @fopen($path, 'rb');
    if ($handle === false) return null;
    $fileSize = (int)filesize($path);
    try {
        $offset = 0; $moovOffset = null; $moovSize = 0;
        while ($offset + 8 <= $fileSize) {
            if (fseek($handle, $offset) !== 0) break;
            $header = fread($handle, 16);
            if (!is_string($header) || strlen($header) < 8) break;
            $boxSize = unpack('Nvalue', substr($header, 0, 4))['value'];
            $boxType = substr($header, 4, 4); $headerSize = 8;
            if ($boxSize === 1) {
                if (strlen($header) < 16) break;
                $wide = unpack('Nhigh/Nlow', substr($header, 8, 8));
                $boxSize = $wide['high'] * 4294967296 + $wide['low']; $headerSize = 16;
            } elseif ($boxSize === 0) $boxSize = $fileSize - $offset;
            if ($boxSize < $headerSize || $offset + $boxSize > $fileSize) break;
            if ($boxType === 'moov') { $moovOffset = $offset + $headerSize; $moovSize = (int)$boxSize - $headerSize; break; }
            $offset += (int)$boxSize;
        }
        if ($moovOffset === null || $moovSize < 16) return null;
        $offset = $moovOffset; $end = $moovOffset + $moovSize;
        while ($offset + 8 <= $end) {
            if (fseek($handle, $offset) !== 0) break;
            $header = fread($handle, 16);
            if (!is_string($header) || strlen($header) < 8) break;
            $boxSize = unpack('Nvalue', substr($header, 0, 4))['value'];
            $boxType = substr($header, 4, 4); $headerSize = 8;
            if ($boxSize === 1) {
                if (strlen($header) < 16) break;
                $wide = unpack('Nhigh/Nlow', substr($header, 8, 8));
                $boxSize = $wide['high'] * 4294967296 + $wide['low']; $headerSize = 16;
            } elseif ($boxSize === 0) $boxSize = $end - $offset;
            if ($boxSize < $headerSize || $offset + $boxSize > $end) break;
            if ($boxType === 'mvhd') {
                if (fseek($handle, $offset + $headerSize) !== 0) return null;
                $mvhd = fread($handle, 32);
                if (!is_string($mvhd) || strlen($mvhd) < 20) return null;
                $version = ord($mvhd[0]);
                if ($version === 0) {
                    $timescale = unpack('Nvalue', substr($mvhd, 12, 4))['value'];
                    $duration = unpack('Nvalue', substr($mvhd, 16, 4))['value'];
                } elseif ($version === 1 && strlen($mvhd) >= 32) {
                    $timescale = unpack('Nvalue', substr($mvhd, 20, 4))['value'];
                    $wide = unpack('Nhigh/Nlow', substr($mvhd, 24, 8));
                    $duration = $wide['high'] * 4294967296 + $wide['low'];
                } else return null;
                if ($timescale <= 0 || $duration <= 0) return null;
                $seconds = (float)$duration / (float)$timescale;
                return is_finite($seconds) && $seconds > 0 ? $seconds : null;
            }
            $offset += (int)$boxSize;
        }
        return null;
    } finally { fclose($handle); }
}

/**
 * Verify video duration from bytes. MP4/MOV use the native container parser;
 * ffprobe remains a fallback and is used for WebM.
 */
function cloudcomai_video_duration_seconds(string $path, string $mime): ?float
{
    if (in_array($mime, ['video/mp4', 'video/quicktime'], true)) {
        $duration = cloudcomai_iso_bmff_duration_seconds($path);
        if ($duration !== null) return $duration;
    }
    $disabled = array_filter(array_map('trim', explode(',', (string)ini_get('disable_functions'))));
    if (!function_exists('shell_exec') || in_array('shell_exec', $disabled, true)) return null;
    $command = 'ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 ' . escapeshellarg($path) . ' 2>/dev/null';
    $rawDuration = @shell_exec($command);
    if (!is_string($rawDuration) || !is_numeric(trim($rawDuration))) return null;
    $duration = (float)trim($rawDuration);
    return is_finite($duration) && $duration > 0 ? $duration : null;
}

/**
 * Stored Creator Clicks media has already passed the upload MIME allow-list.
 */
function cloudcomai_media_mime_from_extension(string $filename): string
{
    $extension = strtolower((string)pathinfo($filename, PATHINFO_EXTENSION));
    return match ($extension) {
        'jpg', 'jpeg' => 'image/jpeg',
        'png' => 'image/png',
        'webp' => 'image/webp',
        'mp4' => 'video/mp4',
        'mov' => 'video/quicktime',
        'webm' => 'video/webm',
        default => '',
    };
}
