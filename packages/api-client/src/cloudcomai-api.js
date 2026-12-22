import { ApiRoute } from './endpoints.js';

export class CloudComAiApi {
  constructor(client) { if (!client?.request) throw new TypeError('An ApiClient instance is required'); this.client = client; }
  login(identifier, password, options = {}) { const { deviceToken, ...requestOptions } = options; return this.client.post(ApiRoute.LOGIN, { identifier, password, ...(deviceToken ? { device_token: deviceToken } : {}) }, { ...requestOptions, auth: false }); }
  register(input, options = {}) { return this.client.post(ApiRoute.REGISTER, input, { ...options, auth: false }); }
  verifyOtp(challengeId, code, purpose, options = {}) { return this.client.post(ApiRoute.VERIFY_OTP, { challenge_id: challengeId, code, purpose }, { ...options, auth: false }); }
  requestMobileVerification(mobile, options = {}) { return this.client.post(ApiRoute.MOBILE_VERIFICATION, { action: 'request', mobile }, options); }
  verifyMobileChange(challengeId, code, options = {}) { return this.client.post(ApiRoute.MOBILE_VERIFICATION, { action: 'verify', challenge_id: challengeId, code }, options); }
  forgotPassword(identifier, options = {}) { return this.client.post(ApiRoute.FORGOT_PASSWORD, { identifier }, { ...options, auth: false }); }
  resetPassword(token, password, options = {}) { return this.client.post(ApiRoute.RESET_PASSWORD, { token, password }, { ...options, auth: false }); }
  listSessions(options = {}) { return this.client.get(ApiRoute.SESSIONS, options); }
  revokeSession(id, options = {}) { return this.client.delete(ApiRoute.SESSIONS, { ...options, query: { ...options.query, id } }); }
  logoutSession(deviceToken, options = {}) { return this.client.post(ApiRoute.SESSIONS, { action: 'logout', ...(deviceToken ? { device_token: deviceToken } : {}) }, options); }
  revokeOtherSessions(options = {}) { return this.client.post(ApiRoute.SESSIONS, { revoke_others: true }, options); }
  listSavedMessages(options = {}) { return this.client.get(ApiRoute.SAVED_MESSAGES, options); }
  saveMessage(messageId, options = {}) { return this.client.post(ApiRoute.SAVED_MESSAGES, { message_id: messageId }, options); }
  unsaveMessage(messageId, options = {}) { return this.client.delete(ApiRoute.SAVED_MESSAGES, { ...options, query: { ...options.query, message_id: messageId } }); }
  transferGroupOwnership(id, userId, options = {}) { return this.client.post(ApiRoute.GROUPS, { user_id: userId }, { ...options, query: { ...options.query, action: 'transfer', id } }); }
  getGroupAttachmentAccess(chatId, options = {}) { return this.client.get(ApiRoute.GROUP_ATTACHMENT_ACCESS, { ...options, query: { ...options.query, chat_id: chatId } }); }
  grantGroupMemberAttachmentAccess(chatId, userId, permissions = {}, options = {}) { return this.client.post(ApiRoute.GROUP_ATTACHMENT_ACCESS, { chat_id: chatId, action: 'grant_member', user_id: userId, download: permissions.download ?? true, forward: permissions.forward ?? true }, options); }
  revokeGroupMemberAttachmentAccess(chatId, userId, options = {}) { return this.client.post(ApiRoute.GROUP_ATTACHMENT_ACCESS, { chat_id: chatId, action: 'revoke_member', user_id: userId }, options); }
  grantGroupAttachmentAccess(chatId, durationHours = 24, permissions = {}, options = {}) { return this.client.post(ApiRoute.GROUP_ATTACHMENT_ACCESS, { chat_id: chatId, action: 'grant_group', duration_hours: durationHours, download: permissions.download ?? true, forward: permissions.forward ?? true }, options); }
  revokeGroupAttachmentAccess(chatId, options = {}) { return this.client.post(ApiRoute.GROUP_ATTACHMENT_ACCESS, { chat_id: chatId, action: 'revoke_group' }, options); }
  updateProfile(input, options = {}) { return this.client.put(ApiRoute.PROFILE, input, options); }
  getUserProfile(userId, options = {}) { return this.client.get(ApiRoute.USER_PROFILE, { ...options, query: { ...options.query, id: userId } }); }
  trustUser(userId, options = {}) { return this.client.post(ApiRoute.TRUSTED_USER, { user_id: userId }, options); }
  untrustUser(userId, options = {}) { return this.client.delete(ApiRoute.TRUSTED_USER, { ...options, query: { ...options.query, user_id: userId } }); }
  getFriendRelationship(userId, options = {}) { return this.client.get(ApiRoute.FRIEND_REQUESTS, { ...options, query: { ...options.query, user_id: userId } }); }
  listFriendRequests(options = {}) { return this.client.get(ApiRoute.FRIEND_REQUESTS, options); }
  sendFriendRequest(userId, options = {}) { return this.client.post(ApiRoute.FRIEND_REQUESTS, { action: 'send', user_id: userId }, options); }
  respondToFriendRequest(requestId, action, options = {}) { return this.client.post(ApiRoute.FRIEND_REQUESTS, { action, request_id: requestId }, options); }
  listUsers(options = {}) { return this.client.get(ApiRoute.USERS, options); }
  searchUsers(query, options = {}) { return this.client.get(ApiRoute.SEARCH_USERS, { ...options, query: { ...options.query, q: query } }); }
  getPreferences(options = {}) { return this.client.get(ApiRoute.PREFERENCES, options); }
  updatePreferences(interests, options = {}) { return this.client.put(ApiRoute.PREFERENCES, { interests }, options); }
  getPrivacySettings(options = {}) { return this.client.get(ApiRoute.PRIVACY, options); }
  updatePrivacySettings(settings, options = {}) { return this.client.put(ApiRoute.PRIVACY, settings, options); }
  blockContact(userId, options = {}) { return this.client.post(ApiRoute.PRIVACY, { user_id: userId }, options); }
  unblockContact(userId, options = {}) { return this.client.delete(ApiRoute.PRIVACY, { ...options, query: { ...options.query, user_id: userId } }); }
  getAccountBackupStatus(options = {}) { return this.client.get(ApiRoute.ACCOUNT_BACKUP, { ...options, query: { ...options.query, status: '1' } }); }
  updateAccountBackupSettings(settings, options = {}) { return this.client.put(ApiRoute.ACCOUNT_BACKUP, settings, options); }
  createAccountBackup(input = {}, options = {}) { return this.client.post(ApiRoute.ACCOUNT_BACKUP, { action: 'backup', ...input }, options); }
  restoreAccountBackup(options = {}) { return this.client.post(ApiRoute.ACCOUNT_BACKUP, { action: 'restore' }, options); }
  downloadAccountBackup(options = {}) { return this.client.get(ApiRoute.ACCOUNT_BACKUP, { ...options, query: { ...options.query, export: '1' } }); }

  blockCreatorClicksCreator(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'block_creator', creator_id: creatorId }, options); }
  unblockCreatorClicksCreator(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'unblock_creator', creator_id: creatorId }, options); }
  muteCreatorClicksCreator(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'mute_creator', creator_id: creatorId }, options); }
  unmuteCreatorClicksCreator(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'unmute_creator', creator_id: creatorId }, options); }
  reportCreatorClicksCreator(creatorId, reason, details = '', options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'report_creator', creator_id: creatorId, reason, details }, options); }
  reportCreatorClicksPost(postId, reason, details = '', options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'report_post', post_id: postId, reason, details }, options); }
  listCreatorDirectory(query = '', options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'directory', q: query } }); }
  listCreatorClicksFollowingCreators(options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'following_creators' } }); }
  listBlockedCreatorClicksUsers(options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'blocked_creators' } }); }
  blockCreatorClicksUser(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'block_creator', creator_id: creatorId }, options); }
  unblockCreatorClicksUser(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'unblock_creator', creator_id: creatorId }, options); }
  followCreator(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'follow', creator_id: creatorId }, options); }
  unfollowCreator(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'unfollow', creator_id: creatorId }, options); }
  listCreatorClicksFeed(options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'feed' } }); }
  listCreatorClicksNotifications(options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'notifications' } }); }
  markCreatorClicksNotificationsRead(notificationIds = [], options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'mark_notifications_read', notification_ids: notificationIds }, options); }
  listCreatorClicksDiscoverFeed(options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'discover' } }); }
  getCreatorClicksProfile(userId, options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'profile', user_id: userId } }); }
  getCreatorClicksAnalytics(days = 30, options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'analytics', days } }); }
  updateCreatorClicksFollowPolicy(followPolicy, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'update_follow_policy', follow_policy: followPolicy }, options); }
  updateCreatorClicksProfilePrivacy(profileVisibility, followerListVisibility = 'owner', options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'update_profile_privacy', profile_visibility: profileVisibility, follower_list_visibility: followerListVisibility }, options); }
  getCreatorClicksFollowers(userId, options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'followers', user_id: userId } }); }
  getCreatorClicksFollowRequests(options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'follow_requests' } }); }
  getCreatorClicksPost(postId, options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'post', post_id: postId } }); }
  decideCreatorClicksFollowRequest(requestId, decision, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'decide_follow_request', request_id: requestId, decision }, options); }
  cancelCreatorClicksFollowRequest(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'cancel_follow_request', creator_id: creatorId }, options); }
  removeCreatorClicksFollower(followerId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'remove_follower', follower_id: followerId }, options); }
  updateCreatorClickSettings(postId, settings, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'update_post_settings', post_id: postId, ...settings }, options); }
  listCreatorClickComments(postId, options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'comments', post_id: postId } }); }
  createCreatorClickComment(postId, body, parentCommentId = null, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'comment', post_id: postId, body, ...(parentCommentId ? { parent_comment_id: parentCommentId } : {}) }, options); }
  editCreatorClickComment(postId, commentId, body, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'edit_comment', post_id: postId, comment_id: commentId, body }, options); }
  deleteCreatorClickComment(postId, commentId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'delete_comment', post_id: postId, comment_id: commentId }, options); }
  reportCreatorClickComment(postId, commentId, reason, details = '', options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'report_comment', post_id: postId, comment_id: commentId, reason, details }, options); }
  listSavedCreatorClicks(options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, action: 'saved' } }); }
  saveCreatorClick(postId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'save_post', post_id: postId }, options); }
  unsaveCreatorClick(postId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'unsave_post', post_id: postId }, options); }
  shareCreatorClick(postId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'share_post', post_id: postId }, options); }
  saveCreatorClicksProfile(profile, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'profile', ...profile }, options); }
  followCreator(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'follow', creator_id: creatorId }, options); }
  unfollowCreator(creatorId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'unfollow', creator_id: creatorId }, options); }
  publishCreatorClick(body, options = {}, settings = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'publish', body, ...settings }, options); }
  reactToCreatorClick(postId, reaction, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'react', post_id: postId, reaction }, options); }
  viewCreatorClick(postId, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'view', post_id: postId }, options); }
  reportCreatorClick(postId, reason, details = '', options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'report', post_id: postId, reason, details }, options); }
  deleteCreatorClick(postId, options = {}) { return this.client.delete(ApiRoute.CREATOR_CLICKS, { ...options, query: { ...options.query, post_id: postId } }); }
  deleteCreatorClicksChannel(options = {}) { return this.client.request(ApiRoute.CREATOR_CLICKS, { ...options, method: 'DELETE', query: { ...options.query, action: 'channel' }, body: { ...(options.body || {}), action: 'channel' } }); }
  restoreCreatorClicksChannel(options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'restore_channel' }, options); }
  uploadCreatorClicksMedia(formData, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS_MEDIA_UPLOAD, formData, options); }
  getCreatorClicksMedia(postId, filename, options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS_MEDIA, { ...options, query: { ...options.query, post_id: postId, file: filename } }); }
  publishCreatorClickMedia(input, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'publish', ...input }, options); }
  updateCreatorClickPost(postId, input, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS, { action: 'update_post', post_id: postId, ...input }, options); }
  uploadCreatorClicksProfilePicture(formData, options = {}) { return this.client.post(ApiRoute.CREATOR_CLICKS_PROFILE_UPLOAD, formData, options); }
  getCreatorClicksProfilePicture(userId, kind = 'creator', options = {}) { return this.client.get(ApiRoute.CREATOR_CLICKS_PROFILE_MEDIA, { ...options, query: { ...options.query, user_id: userId, kind } }); }
  removeCreatorClicksProfilePicture(userId, kind = 'channel', options = {}) { return this.client.delete(ApiRoute.CREATOR_CLICKS_PROFILE_MEDIA, { ...options, query: { ...options.query, user_id: userId, kind } }); }
  listChats(type, options = {}) { return this.client.get(ApiRoute.CHATS, { ...options, query: { ...options.query, type } }); }
  createPrivateChat(targetUserId, options = {}) { return this.client.post(ApiRoute.CHATS, { type: 'private', target_user_id: targetUserId }, options); }
  deleteChat(id, options = {}) { return this.client.delete(ApiRoute.CHATS, { ...options, query: { ...options.query, id } }); }
  listPublicChats(options = {}) { return this.client.get(ApiRoute.PUBLIC_CHATS, options); }
  joinPublicChat(roomId, options = {}) { return this.client.post(ApiRoute.PUBLIC_CHATS, { room_id: roomId }, options); }
  leavePublicChat(roomId, options = {}) { return this.client.delete(ApiRoute.PUBLIC_CHATS, { ...options, query: { ...options.query, id: roomId } }); }
  getPublicChatManage(roomId, options = {}) { return this.client.get(ApiRoute.PUBLIC_CHATS, { ...options, query: { ...options.query, action: 'manage', room_id: roomId } }); }
  getPublicChatReports(roomId, options = {}) { return this.client.get(ApiRoute.PUBLIC_CHATS, { ...options, query: { ...options.query, action: 'reports', room_id: roomId } }); }
  getPublicChatHiddenUsers(roomId, options = {}) { return this.client.get(ApiRoute.PUBLIC_CHATS, { ...options, query: { ...options.query, action: 'hidden-users', room_id: roomId } }); }
  unhidePublicChatUser(roomId, userId, options = {}) { return this.client.post(ApiRoute.PUBLIC_CHATS, { action: 'unhide-user', room_id: roomId, user_id: userId }, options); }
  reportPublicChatUser(roomId, input, options = {}) { return this.client.post(ApiRoute.PUBLIC_CHATS, { action: 'report', room_id: roomId, ...input }, options); }
  listGroups(options = {}) { return this.client.get(ApiRoute.GROUPS, options); }
  createGroup(input, options = {}) { return this.client.post(ApiRoute.GROUPS, input, options); }
  createGroupInvite(id, options = {}) { return this.client.post(ApiRoute.GROUPS, {}, { ...options, query: { ...options.query, action: 'invite', id } }); }
  previewInvitation(token, options = {}) { return this.client.get(ApiRoute.JOIN, { ...options, auth: false, query: { ...options.query, token } }); }
  acceptInvitation(token, options = {}) { return this.client.post(ApiRoute.JOIN, { token }, options); }
  updateGroup(id, input, options = {}) { return this.client.put(ApiRoute.GROUPS, input, { ...options, query: { ...options.query, id } }); }
  deleteGroup(id, options = {}) { return this.client.delete(ApiRoute.GROUPS, { ...options, query: { ...options.query, id } }); }
  listGroupMembers(chatId, options = {}) { return this.client.get(ApiRoute.GROUP_MEMBERS, { ...options, query: { ...options.query, chat_id: chatId } }); }
  updateGroupMember(chatId, userId, action, options = {}) { return this.client.post(ApiRoute.GROUP_MEMBERS, { chat_id: chatId, user_id: userId, action }, options); }
  listMessages(chatId, afterId = 0, options = {}) { return this.client.get(ApiRoute.MESSAGES, { ...options, query: { ...options.query, chat_id: chatId, after_id: afterId } }); }
  getMessageContext(chatId, messageId, options = {}) { return this.client.get(ApiRoute.MESSAGES, { ...options, query: { ...options.query, chat_id: chatId, after_id: 0, around_id: messageId } }); }
  searchMessages(chatId, query, options = {}) { return this.client.get(ApiRoute.MESSAGES, { ...options, query: { ...options.query, chat_id: chatId, after_id: 0, q: query } }); }
  deleteMessage(id, scope = 'self', options = {}) { return this.client.delete(ApiRoute.MESSAGES, { ...options, query: { ...options.query, id, scope } }); }
  sendMessage(input, options = {}) { return this.client.post(ApiRoute.MESSAGES, input, options); }
  forwardMessage(messageId, chatIds, options = {}) { return this.client.post(ApiRoute.FORWARD_MESSAGE, { message_id: messageId, chat_ids: chatIds }, options); }
  markMessagesRead(messageIds, options = {}) { return this.client.post(ApiRoute.MESSAGE_READ, { message_ids: messageIds }, options); }
  listMentions(options = {}) { return this.client.get(ApiRoute.MENTIONS, options); }
  searchMentionCandidates(chatId, query = '', options = {}) { return this.client.get(ApiRoute.MENTIONS, { ...options, query: { ...options.query, action: 'candidates', chat_id: chatId, q: query } }); }
  listMessageMentions(messageId, options = {}) { return this.client.get(ApiRoute.MENTIONS, { ...options, query: { ...options.query, action: 'message', message_id: messageId } }); }
  openMention(mentionId, options = {}) { return this.client.post(ApiRoute.MENTIONS, { action: 'open', mention_id: mentionId }, options); }
  getMessageReadStatus(messageId, options = {}) { return this.client.get(ApiRoute.MESSAGE_READ, { ...options, query: { ...options.query, message_id: messageId } }); }
  editMessage(messageId, body, options = {}) { const { mentionUserIds, ...requestOptions } = options; return this.client.post(ApiRoute.EDIT_MESSAGE, { editing_id: messageId, body, ...(Array.isArray(mentionUserIds) ? { mention_user_ids: mentionUserIds } : {}) }, requestOptions); }
  shareLocation(chatId, latitude, longitude, label = 'Shared location', options = {}) { return this.sendMessage({ chat_id: chatId, type: 'location', latitude, longitude, label }, options); }
  createPoll(input, options = {}) { return this.client.post(ApiRoute.POLLS, input, options); }
  editPoll(input, options = {}) { return this.client.post(ApiRoute.POLLS, input, { ...options, query: { ...options.query, action: 'edit' } }); }
  voteInPoll(pollId, optionId, options = {}) { return this.client.post(ApiRoute.POLLS, { poll_id: pollId, option_id: optionId }, { ...options, query: { ...options.query, action: 'vote' } }); }
  listContacts(page = 1, pageSize = 500, options = {}) { return this.client.get(ApiRoute.CONTACTS, { ...options, query: { ...options.query, page, page_size: pageSize } }); }
  syncPhoneContacts(contacts, options = {}) { return this.client.post(ApiRoute.PHONE_CONTACTS, { contacts }, options); }
  listPhoneContacts(options = {}) { return this.client.get(ApiRoute.PHONE_CONTACTS, options); }
  getGoogleConnect(options = {}) { return this.client.get(ApiRoute.GOOGLE_CONNECT, options); }
  getGoogleStatus(options = {}) { return this.client.get(ApiRoute.GOOGLE_STATUS, options); }
  syncGoogleContacts(options = {}) { return this.client.post(ApiRoute.GOOGLE_SYNC, {}, options); }
  uploadAttachment(formData, options = {}) { return this.client.post(ApiRoute.UPLOAD_ATTACHMENT, formData, options); }
  uploadMedia(formData, options = {}) { return this.client.post(ApiRoute.MEDIA_UPLOAD, formData, options); }
  heartbeat(options = {}) { return this.client.post(ApiRoute.HEARTBEAT, {}, options); }
  registerDeviceToken(input, options = {}) { return this.client.post(ApiRoute.DEVICE_TOKEN, input, options); }
  unregisterDeviceToken(options = {}) { return this.client.delete(ApiRoute.DEVICE_TOKEN, options); }
  getNotificationPreferences(options = {}) { return this.client.get(ApiRoute.NOTIFICATION_PREFERENCES, options); }
  updateNotificationPreferences(input, options = {}) { return this.client.put(ApiRoute.NOTIFICATION_PREFERENCES, input, options); }
  listNotifications(options = {}) { return this.client.get(ApiRoute.NOTIFICATIONS, options); }
  markNotificationsRead(input, options = {}) { return this.client.post(ApiRoute.NOTIFICATIONS_READ, input, options); }
  updateChatNotificationState(chatId, input, options = {}) { return this.client.post(ApiRoute.CHAT_NOTIFICATION_STATE, input, { ...options, query: { ...options.query, chat_id: chatId } }); }
  reportScreenshot(chatId, options = {}) { return this.client.post(ApiRoute.SCREENSHOT_EVENT, { chat_id: chatId }, options); }
  listStories(options = {}) { return this.client.get(ApiRoute.STORIES, options); }
  createStory(input, options = {}) { return this.client.post(ApiRoute.STORIES, input, options); }
  viewStory(storyId, options = {}) { return this.client.post(ApiRoute.STORIES, { action: 'view', story_id: storyId }, options); }
  deleteStory(storyId, options = {}) { return this.client.delete(ApiRoute.STORIES, { ...options, query: { ...options.query, id: storyId } }); }
  listStoryViewers(storyId, options = {}) { return this.client.get(ApiRoute.STORIES, { ...options, query: { ...options.query, action: 'viewers', story_id: storyId } }); }
  replyToStory(storyId, body, options = {}) { return this.client.post(ApiRoute.STORIES, { action: 'reply', story_id: storyId, body }, options); }
  getStoryPrivacy(options = {}) { return this.client.get(ApiRoute.STORIES, { ...options, query: { ...options.query, action: 'privacy' } }); }
  updateStoryPrivacy(hiddenUserIds, options = {}) { return this.client.put(ApiRoute.STORIES, { action: 'privacy', hidden_user_ids: hiddenUserIds }, options); }
}

export const createCloudComAiApi = client => new CloudComAiApi(client);
