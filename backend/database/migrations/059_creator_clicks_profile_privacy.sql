-- Creator Clicks profile privacy. Additive and isolated from Chat and Moments.
ALTER TABLE creator_clicks_profiles
    ADD COLUMN profile_visibility ENUM('public','private') NOT NULL DEFAULT 'public' AFTER follow_policy,
    ADD COLUMN follower_list_visibility ENUM('owner','followers','public') NOT NULL DEFAULT 'owner' AFTER profile_visibility;
