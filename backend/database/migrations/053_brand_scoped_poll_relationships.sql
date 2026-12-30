-- Enforce same-brand ownership for polls, options and votes.
-- Complements active-brand API filters with database-level relationship checks.
DROP TRIGGER IF EXISTS bi_polls_relationship_brand_scope;
DROP TRIGGER IF EXISTS bu_polls_relationship_brand_scope;
DROP TRIGGER IF EXISTS bi_poll_options_relationship_brand_scope;
DROP TRIGGER IF EXISTS bu_poll_options_relationship_brand_scope;
DROP TRIGGER IF EXISTS bi_poll_votes_relationship_brand_scope;
DROP TRIGGER IF EXISTS bu_poll_votes_relationship_brand_scope;
CREATE TRIGGER bi_polls_relationship_brand_scope BEFORE INSERT ON polls FOR EACH ROW SET NEW.brand_id=IF((SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1)=COALESCE(@cloudcomai_brand_id,1) AND (SELECT brand_id FROM users WHERE id=NEW.creator_id LIMIT 1)=COALESCE(@cloudcomai_brand_id,1),COALESCE(@cloudcomai_brand_id,1),NULL);
CREATE TRIGGER bu_polls_relationship_brand_scope BEFORE UPDATE ON polls FOR EACH ROW SET NEW.brand_id=IF(NEW.brand_id=OLD.brand_id AND (SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1)=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.creator_id LIMIT 1)=OLD.brand_id AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id),OLD.brand_id,NULL);
CREATE TRIGGER bi_poll_options_relationship_brand_scope BEFORE INSERT ON poll_options FOR EACH ROW SET NEW.brand_id=IF((SELECT brand_id FROM polls WHERE id=NEW.poll_id LIMIT 1)=COALESCE(@cloudcomai_brand_id,1),COALESCE(@cloudcomai_brand_id,1),NULL);
CREATE TRIGGER bu_poll_options_relationship_brand_scope BEFORE UPDATE ON poll_options FOR EACH ROW SET NEW.brand_id=IF(NEW.brand_id=OLD.brand_id AND (SELECT brand_id FROM polls WHERE id=NEW.poll_id LIMIT 1)=OLD.brand_id AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id),OLD.brand_id,NULL);
CREATE TRIGGER bi_poll_votes_relationship_brand_scope BEFORE INSERT ON poll_votes FOR EACH ROW SET NEW.brand_id=IF((SELECT brand_id FROM polls WHERE id=NEW.poll_id LIMIT 1)=COALESCE(@cloudcomai_brand_id,1) AND (SELECT brand_id FROM poll_options WHERE id=NEW.option_id AND poll_id=NEW.poll_id LIMIT 1)=COALESCE(@cloudcomai_brand_id,1) AND (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=COALESCE(@cloudcomai_brand_id,1),COALESCE(@cloudcomai_brand_id,1),NULL);
CREATE TRIGGER bu_poll_votes_relationship_brand_scope BEFORE UPDATE ON poll_votes FOR EACH ROW SET NEW.brand_id=IF(NEW.brand_id=OLD.brand_id AND (SELECT brand_id FROM polls WHERE id=NEW.poll_id LIMIT 1)=OLD.brand_id AND (SELECT brand_id FROM poll_options WHERE id=NEW.option_id AND poll_id=NEW.poll_id LIMIT 1)=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=OLD.brand_id AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id),OLD.brand_id,NULL);
