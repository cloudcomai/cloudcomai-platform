-- Make message idempotency keys unique per brand and retain detached request tombstones.
-- Existing request rows are preserved; the prior key was globally unique by user/client.
SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_send_requests');
SET @pk=(SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='message_send_requests' AND index_name='PRIMARY');
SET @s=IF(@t=1 AND COALESCE(@pk,'')<>'brand_id,user_id,client_id','ALTER TABLE `message_send_requests` DROP PRIMARY KEY, ADD PRIMARY KEY (brand_id,user_id,client_id)','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;
