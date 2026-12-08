<?php
declare(strict_types=1);

/**
 * Server-side chat attachment limits. These defaults must be aligned with
 * web/mobile attachmentPolicy.js. Operators may tune the batch cap to the
 * deployed PHP/proxy/storage request limits.
 */
function cloudcomai_chat_attachment_limits(): array
{
    $maxFile = (int)(getenv('CLOUDCOMAI_CHAT_FILE_MAX_BYTES') ?: 62914560);
    $maxBatch = (int)(getenv('CLOUDCOMAI_CHAT_BATCH_MAX_BYTES') ?: 62914560);
    $maxCount = (int)(getenv('CLOUDCOMAI_CHAT_ATTACHMENT_MAX_COUNT') ?: 10);

    return [
        'max_file_bytes' => max(1, $maxFile),
        'max_batch_bytes' => max(1, $maxBatch),
        'max_count' => max(1, min(10, $maxCount)),
    ];
}
