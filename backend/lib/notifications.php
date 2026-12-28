<?php
declare(strict_types=1);

function notification_preference_columns(): array {
    static $columns;
    if ($columns !== null) return $columns;
    $columns = [];
    foreach (db()->query('SHOW COLUMNS FROM user_notification_preferences')->fetchAll(PDO::FETCH_COLUMN) as $name) $columns[(string)$name] = true;
    return $columns;
}

function notification_preferences(int $userId): array {
    $defaults = ['enabled'=>1,'message'=>1,'group'=>1,'attachment'=>1,'system'=>1,'sound'=>1,'vibration'=>1,'preview'=>1];
    $columns = notification_preference_columns();
    $select = ['enabled','message','`group`','attachment','`system`'];
    foreach (['sound','vibration','preview'] as $optional) if (isset($columns[$optional])) $select[] = $optional;
    $st = db()->prepare('SELECT ' . implode(',', $select) . ' FROM user_notification_preferences WHERE brand_id=? AND user_id=?');
    $st->execute([current_brand_id(), $userId]);
    return array_map('boolval', array_merge($defaults, $st->fetch() ?: []));
}

function notification_visibility_sql(): string {
    return <<<'SQL'
        (
            COALESCE(JSON_EXTRACT(h.data_json,'$.persistent_moderation'),0)=1 OR
            (COALESCE(JSON_EXTRACT(h.data_json,'$.chat_id'),0)=0 OR EXISTS (
                SELECT 1 FROM chat_members ncm WHERE ncm.chat_id=CAST(JSON_UNQUOTE(JSON_EXTRACT(h.data_json,'$.chat_id')) AS UNSIGNED)
                AND ncm.brand_id=h.brand_id AND ncm.user_id=h.user_id AND ncm.status='active'
            ))
        ) AND (
            COALESCE(JSON_EXTRACT(h.data_json,'$.persistent_moderation'),0)=1 OR
            COALESCE(JSON_EXTRACT(h.data_json,'$.message_id'),0)=0 OR EXISTS (
                SELECT 1 FROM messages nm
                INNER JOIN chat_members nmem ON nmem.chat_id=nm.chat_id AND nmem.brand_id=nm.brand_id AND nmem.user_id=h.user_id AND nmem.status='active'
                LEFT JOIN chat_user_states ncs ON ncs.chat_id=nm.chat_id AND ncs.brand_id=nm.brand_id AND ncs.user_id=h.user_id
                LEFT JOIN message_user_states nms ON nms.message_id=nm.id AND nms.brand_id=nm.brand_id AND nms.user_id=h.user_id
                WHERE nm.id=CAST(JSON_UNQUOTE(JSON_EXTRACT(h.data_json,'$.message_id')) AS UNSIGNED)
                AND nm.brand_id=h.brand_id AND nm.deleted_for_everyone=0 AND (nm.expires_at IS NULL OR nm.expires_at>UTC_TIMESTAMP())
                AND nm.id>COALESCE(ncs.cleared_through_message_id,0) AND COALESCE(nms.hidden,0)=0
            )
        )
    SQL;
}

function notification_unread_count(int $userId, ?int $brandId = null): int {
    $brandId = $brandId ?? current_brand_id();
    $st = db()->prepare('SELECT COUNT(*) FROM notification_history h WHERE h.brand_id=? AND h.user_id=? AND h.read_at IS NULL AND ' . notification_visibility_sql());
    $st->execute([$brandId, $userId]);
    return (int)$st->fetchColumn();
}

function cancel_read_notification_deliveries(int $userId): void {
    db()->prepare("UPDATE notification_delivery_queue q INNER JOIN notification_history h ON h.id=q.notification_id AND h.brand_id=q.brand_id SET q.status='FAILED',q.last_error='Already read' WHERE q.brand_id=h.brand_id AND h.brand_id=? AND h.user_id=? AND h.read_at IS NOT NULL AND q.status='PENDING'")->execute([current_brand_id(), $userId]);
}

function pending_notification_deliveries(int $limit = 100): array {
    $limit = max(1,min(100,$limit));
    $brandId = current_brand_id();
    $columns = notification_preference_columns();
    $sound = isset($columns['sound']) ? 'COALESCE(np.sound,1)' : '1';
    $vibration = isset($columns['vibration']) ? 'COALESCE(np.vibration,1)' : '1';
    $preview = isset($columns['preview']) ? 'COALESCE(np.preview,1)' : '1';
    $joins = <<<'SQL'
        INNER JOIN notification_devices d ON d.id=q.device_id AND d.brand_id=q.brand_id
        INNER JOIN notification_history h ON h.id=q.notification_id AND h.brand_id=q.brand_id
        LEFT JOIN user_notification_preferences np ON np.brand_id=h.brand_id AND np.user_id=h.user_id
    SQL;
    $eligible = "d.revoked_at IS NULL AND d.user_id=h.user_id AND h.read_at IS NULL AND COALESCE(np.enabled,1)=1
        AND CASE h.category WHEN 'message' THEN COALESCE(np.message,1) WHEN 'group' THEN COALESCE(np.`group`,1) WHEN 'attachment' THEN COALESCE(np.attachment,1) ELSE COALESCE(np.`system`,1) END=1
        AND (COALESCE(JSON_UNQUOTE(JSON_EXTRACT(h.data_json,'$.chat_type')),'')<>'group' OR COALESCE(np.`group`,1)=1)
        AND NOT EXISTS (SELECT 1 FROM chat_user_states muted WHERE muted.brand_id=h.brand_id AND muted.user_id=h.user_id AND muted.chat_id=CAST(JSON_UNQUOTE(JSON_EXTRACT(h.data_json,'$.chat_id')) AS UNSIGNED) AND muted.notifications_muted=1)
        AND NOT EXISTS (SELECT 1 FROM chat_user_states read_state WHERE read_state.brand_id=h.brand_id AND read_state.user_id=h.user_id AND read_state.chat_id=CAST(JSON_UNQUOTE(JSON_EXTRACT(h.data_json,'$.chat_id')) AS UNSIGNED) AND read_state.last_read_message_id>=CAST(JSON_UNQUOTE(JSON_EXTRACT(h.data_json,'$.message_id')) AS UNSIGNED))
        AND " . notification_visibility_sql();
    db()->prepare("UPDATE notification_delivery_queue q $joins SET q.status='FAILED',q.last_error='No longer eligible for delivery' WHERE q.brand_id=? AND q.status='PENDING' AND NOT ($eligible)")->execute([$brandId]);
    $st = db()->prepare("SELECT q.id,q.brand_id,q.device_id,d.token,h.user_id,h.title,h.body,h.data_json,$sound AS sound,$vibration AS vibration,$preview AS preview FROM notification_delivery_queue q $joins WHERE q.brand_id=? AND q.status='PENDING' AND q.available_at<=UTC_TIMESTAMP() AND ($eligible) ORDER BY q.id LIMIT $limit");
    $st->execute([$brandId]);
    $rows = $st->fetchAll();
    $counts = [];
    foreach ($rows as &$row) { $uid=(int)$row['user_id']; if (!isset($counts[$uid])) $counts[$uid]=notification_unread_count($uid,(int)$row['brand_id']); $row['unread_count']=$counts[$uid]; }
    unset($row);
    return $rows;
}
