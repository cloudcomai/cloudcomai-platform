-- Separate Creator Clicks channel cover image. This is additive and isolated from chat/Moments.
ALTER TABLE creator_clicks_profiles
    ADD COLUMN background_path VARCHAR(255) NULL AFTER channel_avatar_path;
