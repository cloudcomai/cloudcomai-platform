import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { mediaUrl, platformApi, uploadMediaAsset } from '../services/platform';
import { withAppLockExternalActivity } from '../utils/appLockActivity';
import { resolveChatTheme } from '../services/chatThemeDefinitions';
import { APP_BRAND } from '../utils/brand';
import ContactSelectionModal from './ContactSelectionModal';

export default function GroupManagement({ visible, group, user, onClose, onGroupUpdated, onGroupDeleted, themeSettings }) {
  const theme = resolveChatTheme(themeSettings);
  const [members, setMembers] = useState([]);
  const [attachmentGrants, setAttachmentGrants] = useState([]);
  const [name, setName] = useState(group?.name || '');
  const [description, setDescription] = useState(group?.group_description || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [memberTypeFilter, setMemberTypeFilter] = useState('all');
  const [permissionFilter, setPermissionFilter] = useState('all');
  const [attachmentPermissionFilter, setAttachmentPermissionFilter] = useState('all');
  const [attachmentSearch, setAttachmentSearch] = useState('');
  const [showAttachmentPermissionFilters, setShowAttachmentPermissionFilters] = useState(false);
  const currentUserId = Number(user?.id);
  const ownsGroup = Number(group?.owner_id) === currentUserId && members.some(member => Number(member.user_id) === currentUserId && member.role === 'owner');
  const isAdmin = members.some(member => Number(member.user_id) === currentUserId && member.role === 'admin');
  const canManageMembers = ownsGroup || isAdmin;
  const canEditGroupDetails = ownsGroup || isAdmin;
  const adminCount = members.filter(member => member.role === 'admin').length;
  const adminLimitReached = adminCount >= 3;
  const [imageVersion, setImageVersion] = useState(group?.image_version || Date.now());
  const [selectedMemberProfile, setSelectedMemberProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');



  const openMemberProfile = async member => {
    const memberId = Number(member?.user_id);
    if (!memberId) return;
    setSelectedMemberProfile({ id: memberId, name: member.name || member.username || 'Member', role: member.role || 'member', relationship: { status: 'unavailable' } });
    setProfileLoading(true);
    setProfileError('');
    try {
      const { data } = await platformApi.getUserProfile(memberId);
      setSelectedMemberProfile(current => current?.id === memberId ? { ...data.user, role: member.role || 'member' } : current);
    } catch (e) {
      setProfileError(e.message || 'Unable to load this member profile.');
    } finally {
      setProfileLoading(false);
    }
  };

  const updateMemberFriendship = async (responseAction = 'accept') => {
    const profile = selectedMemberProfile;
    if (!profile?.id || profileBusy || Number(profile.id) === currentUserId) return;
    const relationship = profile.relationship || { status: 'none' };
    if (relationship.status === 'accepted' || relationship.status === 'blocked') return;
    setProfileBusy(true);
    setProfileError('');
    try {
      if (relationship.status === 'pending' && relationship.direction === 'incoming') {
        await platformApi.respondToFriendRequest(Number(relationship.request_id), responseAction);
        setSelectedMemberProfile(current => ({ ...current, relationship: { status: responseAction === 'accept' ? 'accepted' : 'declined', direction: 'incoming', request_id: relationship.request_id } }));
      } else if (relationship.status !== 'pending') {
        await platformApi.sendFriendRequest(Number(profile.id));
        setSelectedMemberProfile(current => ({ ...current, relationship: { status: 'pending', direction: 'outgoing' } }));
      }
    } catch (e) {
      try {
        const { data } = await platformApi.getFriendRelationship(Number(profile.id));
        setSelectedMemberProfile(current => ({ ...current, relationship: data.relationship || { status: 'none' } }));
      } catch {}
      setProfileError(e.message || 'Unable to update friend request.');
    } finally {
      setProfileBusy(false);
    }
  };

  const load = useCallback(async () => {
    if (!visible || !group?.id) return;
    setBusy(true); setError('');
    try {
      const { data } = await platformApi.listGroupMembers(group.id);
      setMembers(data.members || []);
      setName(group.name || '');

      // The parent may hold a stale snapshot. Refresh the selected group once
      // and propagate the complete server version so every group field stays
      // consistent across Manage Group and the parent screen.
      try {
        const { data: groupsData } = await platformApi.listGroups();
        const latestGroup = (groupsData.groups || []).find(item => Number(item.id) === Number(group.id));
        if (latestGroup) {
          setName(String(latestGroup.name ?? group.name ?? ''));
          setDescription(String(latestGroup.group_description ?? group.group_description ?? ''));
          onGroupUpdated?.({ ...group, ...latestGroup });
        } else {
          setName(group.name || '');
          setDescription(String(group.group_description ?? ''));
        }
      } catch {
        // Keep group management usable if this optional refresh fails.
        setName(group.name || '');
        setDescription(String(group.group_description ?? ''));
      }

      const access = await platformApi.getGroupAttachmentAccess(group.id);
      setAttachmentGrants(access.data.grants || []);
    } catch (e) {
      setError(e.message || 'Unable to load group members.');
    } finally {
      setBusy(false);
    }
  }, [visible, group?.id, group?.name]);

  useEffect(() => { load(); }, [load]);

  const updateAttachmentAccess = async (action, memberId, durationHours) => {
    if (busy || !ownsGroup) return;
    setBusy(true); setError('');
    try {
      if (action === 'grant_member') await platformApi.grantGroupMemberAttachmentAccess(group.id, memberId);
      else if (action === 'revoke_member') await platformApi.revokeGroupMemberAttachmentAccess(group.id, memberId);
      else if (action === 'grant_group') await platformApi.grantGroupAttachmentAccess(group.id, durationHours);
      else await platformApi.revokeGroupAttachmentAccess(group.id);
      const { data } = await platformApi.getGroupAttachmentAccess(group.id);
      setAttachmentGrants(data.grants || []);
      Alert.alert('Attachment access updated', 'The group attachment permissions were saved.');
    } catch (e) {
      setError(e.message || 'Unable to update attachment access.');
    } finally { setBusy(false); }
  };

  const invite = async () => {
    setBusy(true); setError('');
    try {
      const { data } = await platformApi.createGroupInvite(group.id);
      const url = data.invite_url || data.invite_path || data.invite_token;
      if (!url) throw new Error('Invite link was not returned.');
      await Share.share({ title: `Join ${group.name}`, message: `Join my ${APP_BRAND.name} group: ${url}`, url });
    } catch (e) {
      setError(e.message || 'Unable to create group invitation.');
    } finally { setBusy(false); }
  };

  const selectGroupPhoto = async useCamera => {
    if (busy || !ownsGroup) return;
    setError('');
    try {
      const result = await withAppLockExternalActivity(async () => {
        if (useCamera) {
          const permission = await ImagePicker.requestCameraPermissionsAsync();
          if (!permission.granted) throw new Error('Camera permission is required to take a group photo.');
        }
        const options = {
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.72,
          preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        };
        return useCamera
          ? ImagePicker.launchCameraAsync(options)
          : ImagePicker.launchImageLibraryAsync(options);
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 12 * 1024 * 1024) { setError('Cropped image must be 12 MB or smaller.'); return; }
      setBusy(true);
      const { data } = await uploadMediaAsset(asset, { type: 'group', id: group.id });
      setImageVersion(data.updated_at || Date.now());
      onGroupUpdated?.({ ...group, image_url: data.image_url, image_version: data.updated_at });
      Alert.alert('Group photo updated', 'The cropped group photo was saved.');
    } catch (e) {
      setError(e.message || 'Unable to update group photo.');
    } finally { setBusy(false); }
  };

  const chooseGroupPhoto = () => {
    if (busy || !ownsGroup) return;
    Alert.alert('Change group photo', 'Take a new photo or choose one from your phone.', [
      { text: 'Camera', onPress: () => selectGroupPhoto(true) },
      { text: 'Photo library', onPress: () => selectGroupPhoto(false) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const save = async () => {
    if (!canEditGroupDetails || !name.trim() || busy) return;
    if (description.length > 256) { setError('Group description must be 256 characters or fewer.'); return; }
    if (description !== (group?.group_description || '') && !ownsGroup) { setError('Only the group owner can edit the group description.'); return; }
    setBusy(true); setError('');
    try {
      const requestedDescription = description.trim();
      const { data } = await platformApi.updateGroup(group.id, {
        name: name.trim(),
        group_category: group.group_category || 'Family Group',
        ...(ownsGroup ? { group_description: requestedDescription } : {}),
      });

      // The PUT response is read back from the database. Do not tell the
      // owner the description was saved unless the server confirms that value.
      const responseGroup = data.group || {};
      if (ownsGroup && String(responseGroup.group_description ?? '') !== requestedDescription) {
        throw new Error(`${APP_BRAND.name} could not confirm the saved group description. Please try again.`);
      }

      // The update endpoint's response is the save confirmation. Avoid a
      // second listGroups request; keep local and parent state aligned to it.
      const savedDescription = String(responseGroup.group_description ?? '');
      setName(String(responseGroup.name ?? name.trim()));
      setDescription(savedDescription);
      onGroupUpdated?.({ ...group, ...responseGroup, name: name.trim(), group_description: savedDescription });
      Alert.alert('Group updated', 'Group details were saved and verified.');
    } catch (e) {
      setError(e.message || 'Unable to update group.');
    } finally { setBusy(false); }
  };

  const search = async () => {
    if (!query.trim() || busy) return;
    setBusy(true); setError('');
    try {
      const { data } = await platformApi.searchUsers(query.trim());
      setResults(data.users || []);
    } catch (e) { setError(e.message || 'Unable to search users.'); }
    finally { setBusy(false); }
  };

  const add = async candidate => {
    setBusy(true); setError('');
    try {
      await platformApi.updateGroupMember(group.id, candidate.id, 'add');
      setResults(current => current.filter(item => Number(item.id) !== Number(candidate.id)));
      await load();
    } catch (e) { setError(e.message || 'Unable to add member.'); }
    finally { setBusy(false); }
  };

  const remove = member => {
    const memberId = Number(member.user_id);
    const isOwner = member.role === 'owner';
    if (isOwner) {
      if (memberId !== Number(user?.id)) { Alert.alert('Owner cannot be removed', 'Transfer ownership before removing the group owner.'); return; }
      const candidates = members.filter(item => Number(item.user_id) !== memberId && item.role !== 'owner');
      if (!candidates.length) { Alert.alert('Cannot leave yet', 'Add another active member before leaving the group.'); return; }
      Alert.alert('Transfer ownership before leaving?', 'Choose an active member to become the new owner. You will leave the group management screen after transfer.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Choose owner', onPress: () => Alert.alert('Choose new owner', 'Select the member who will own this group.', [
          ...candidates.slice(0, 3).map(candidate => ({ text: candidate.name || candidate.username || String(candidate.user_id), onPress: async () => {
            setBusy(true); setError('');
            try { await platformApi.transferGroupOwnership(group.id, Number(candidate.user_id)); onClose(); }
            catch (e) { setError(e.message || 'Unable to transfer ownership.'); }
            finally { setBusy(false); }
          }})),
          { text: 'Cancel', style: 'cancel' },
        ]) },
      ]);
      return;
    }
    const isSelf = memberId === currentUserId;
    const actionTitle = isSelf ? 'Leave group?' : 'Remove member?';
    const actionMessage = isSelf ? 'Leave this group? You will no longer receive its messages.' : `Remove ${member.name || member.username || 'this member'} from the group?`;
    const actionLabel = isSelf ? 'Leave' : 'Remove';
    Alert.alert(actionTitle, actionMessage, [
      { text: 'Cancel', style: 'cancel' },
      { text: actionLabel, style: 'destructive', onPress: async () => {
        setBusy(true); setError('');
        try {
          await platformApi.updateGroupMember(group.id, memberId, 'remove');
          if (memberId === Number(user?.id)) { onClose(); return; }
          await load();
        } catch (e) { setError(e.message || 'Unable to remove member.'); }
        finally { setBusy(false); }
      }},
    ]);
  };

  const setMemberRole = async (member, action) => {
    if (busy || !ownsGroup) return;
    const label = action === 'promote_admin' ? 'make this member an admin' : 'remove this member as an admin';
    Alert.alert('Update member role?', `Are you sure you want to ${label}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Confirm', onPress: async () => {
        setBusy(true); setError('');
        try {
          await platformApi.updateGroupMember(group.id, Number(member.user_id), action);
          await load();
        } catch (e) { setError(e.message || 'Unable to update member role.'); }
        finally { setBusy(false); }
      }},
    ]);
  };

  const transferOwnership = member => {
    if (busy) return;
    Alert.alert('Transfer ownership?', `Make ${member.name || 'this member'} the group owner? You will become an admin and existing invite links will stop working.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Transfer', onPress: async () => {
        setBusy(true); setError('');
        try {
          const { data } = await platformApi.transferGroupOwnership(group.id, Number(member.user_id));
          onGroupUpdated?.({ ...group, owner_id: data.owner_id });
          await load();
        } catch (e) { setError(e.message); }
        finally { setBusy(false); }
      } },
    ]);
  };

  const deleteGroup = () => {
    Alert.alert('Delete group?', 'You can transfer ownership to another active member instead of deleting the group.', [
      { text: 'Transfer ownership', onPress: () => {
        const candidates = members.filter(item => Number(item.user_id) !== Number(user?.id) && item.role !== 'owner');
        if (!candidates.length) { Alert.alert('No eligible members', 'Add another active member before transferring ownership.'); return; }
        Alert.alert('Choose new owner', 'Select the member who will own this group.', [
          ...candidates.slice(0, 3).map(candidate => ({ text: candidate.name || candidate.username || String(candidate.user_id), onPress: async () => {
            setBusy(true); setError('');
            try { await platformApi.transferGroupOwnership(group.id, Number(candidate.user_id)); onGroupUpdated?.({ ...group, owner_id: Number(candidate.user_id) }); onClose(); }
            catch (e) { setError(e.message || 'Unable to transfer ownership.'); }
            finally { setBusy(false); }
          }})),
          { text: 'Cancel', style: 'cancel' },
        ]);
      }},
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        setBusy(true); setError('');
        try {
          await platformApi.deleteGroup(group.id);
          onGroupDeleted?.(group.id);
          onClose();
        } catch (e) { setError(e.message || 'Unable to delete group.'); }
        finally { setBusy(false); }
      }},
    ]);
  };

  if (!visible) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.page,{backgroundColor:theme.colors.background}]} edges={['top', 'bottom', 'left', 'right']}>
        <View style={[styles.header,{backgroundColor:theme.colors.header}]}><Pressable onPress={onClose}><Text style={[styles.headerLink,{color:theme.colors.text}]}>‹ Back</Text></Pressable><Text style={[styles.headerTitle,{color:theme.colors.text}]}>Manage group</Text><Pressable onPress={invite}><Text style={[styles.headerLink,{color:theme.colors.text}]}>Invite</Text></Pressable></View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.card,{backgroundColor:theme.colors.background,borderColor:theme.colors.border,borderWidth:1}]}>
            <Text style={[styles.heading,{color:theme.colors.text}]}>Group details</Text>
            <View style={styles.photoWrap}>
              <Image source={{ uri: `${mediaUrl('group', group.id)}&v=${imageVersion}` }} style={styles.groupPhoto} />
              {ownsGroup ? <Pressable style={styles.linkButton} onPress={chooseGroupPhoto} disabled={busy}><Text style={[styles.link,{color:theme.colors.accent}]}>Change & crop group photo</Text></Pressable> : null}
            </View>
            <TextInput style={[styles.input,{color:theme.colors.text,borderColor:theme.colors.border,backgroundColor:theme.colors.background,opacity:canEditGroupDetails ? 1 : 0.75}]} value={name} onChangeText={setName} placeholder="Group name" editable={canEditGroupDetails && !busy} />
            <Text style={[styles.note,{color:theme.colors.secondary}]}>{group.group_category || 'Group'}</Text>
            <Text style={[styles.note,{color:theme.colors.text, marginTop: 12}]}>Group Description</Text>
            <TextInput
              style={[styles.input, styles.descriptionInput, {color:theme.colors.text,borderColor:theme.colors.border,backgroundColor:theme.colors.background, opacity: ownsGroup ? 1 : 0.75}]}
              value={description}
              onChangeText={value => { setDescription(value); if (error) setError(''); }}
              placeholder="Add a description about this group"
              multiline
              maxLength={256}
              editable={ownsGroup && !busy}
              accessibilityLabel="Group description"
            />
            <Text style={[styles.note,{color: description.length > 256 ? '#b91c1c' : theme.colors.secondary}]}>{description.length}/256 characters</Text>
            {!ownsGroup ? <Text style={[styles.note,{color:theme.colors.secondary}]}>Only the group owner can edit this description.</Text> : null}
            {canEditGroupDetails ? <Pressable style={[styles.primary,{backgroundColor:theme.colors.accent}]} onPress={save} disabled={busy}><Text style={styles.primaryText}>Save group</Text></Pressable> : null}
          </View>
          {canManageMembers ? (
          <View style={[styles.card,{backgroundColor:theme.colors.background,borderColor:theme.colors.border,borderWidth:1}]}>
            <Text style={[styles.heading,{color:theme.colors.text}]}>Add member</Text>
            <Text style={[styles.note,{color:theme.colors.secondary}]}>Select multiple contacts and add them together.</Text>
            <Pressable style={[styles.primary,{backgroundColor:theme.colors.accent}]} onPress={() => setAddMembersOpen(true)} disabled={!canManageMembers || busy}>
              <Text style={styles.primaryText}>Choose contacts</Text>
            </Pressable>
          </View>
          ) : null}
          <View style={[styles.card,{backgroundColor:theme.colors.background,borderColor:theme.colors.border,borderWidth:1}]}>
            <Text style={[styles.heading,{color:theme.colors.text}]}>Members · {members.length}</Text>
            {ownsGroup ? <Text style={[styles.note,{color:theme.colors.secondary}]}>Administrators · {adminCount}/3 selected by the owner</Text> : null}
            <Text style={[styles.note,{color:theme.colors.secondary}]}>Member Type</Text>
            <View style={styles.filterRow}>
              {[
                ['all', 'All Members'], ['owner', 'Owner'], ['admin', 'Admins'], ['member', 'Members'],
              ].map(([value, label]) => (
                <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: memberTypeFilter === value }} onPress={() => setMemberTypeFilter(value)} style={[styles.filterChip, { borderColor: theme.colors.border, backgroundColor: memberTypeFilter === value ? theme.colors.accent : theme.colors.background }]}>
                  <Text style={{ color: memberTypeFilter === value ? '#fff' : theme.colors.text, fontSize: 12 }}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[styles.note,{color:theme.colors.secondary}]}>Permissions</Text>
            <View style={styles.filterRow}>
              {[
                ['all', 'All Permissions'], ['can_download', 'Can Download Attachments'],
                ['cannot_download', 'Cannot Download Attachments'], ['can_forward', 'Can Forward Attachments'],
                ['cannot_forward', 'Cannot Forward Attachments'], ['can_message', 'Can Send Messages'], ['restricted', 'Restricted'],
              ].map(([value, label]) => (
                <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: permissionFilter === value }} onPress={() => setPermissionFilter(value)} style={[styles.filterChip, { borderColor: theme.colors.border, backgroundColor: permissionFilter === value ? theme.colors.accent : theme.colors.background }]}>
                  <Text style={{ color: permissionFilter === value ? '#fff' : theme.colors.text, fontSize: 12 }}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {members.filter(member => {
              const role = member.role || 'member';
              const memberGrant = attachmentGrants.find(item => item.grant_scope === 'member' && Number(item.member_id) === Number(member.user_id));
              const groupGrant = attachmentGrants.find(item => item.grant_scope === 'group');
              const memberGrantActive = Boolean(memberGrant && !memberGrant.revoked_at && (!memberGrant.expires_at || new Date(memberGrant.expires_at).getTime() > Date.now()));
              const groupGrantActive = Boolean(groupGrant && !groupGrant.revoked_at && (!groupGrant.expires_at || new Date(groupGrant.expires_at).getTime() > Date.now()));
              const selectedGrant = memberGrant ? (memberGrantActive ? memberGrant : null) : (groupGrantActive ? groupGrant : null);
              const canDownload = role === 'owner' || role === 'admin' || Boolean(selectedGrant?.download_enabled && Number(selectedGrant.download_enabled) === 1);
              const canForward = role === 'owner' || role === 'admin' || Boolean(selectedGrant?.forward_enabled && Number(selectedGrant.forward_enabled) === 1);
              const canMessage = member.status !== 'restricted' && member.can_send_messages !== false;
              const matchesType = memberTypeFilter === 'all' || role === memberTypeFilter;
              const matchesPermission = permissionFilter === 'all'
                || (permissionFilter === 'can_download' && canDownload)
                || (permissionFilter === 'cannot_download' && !canDownload)
                || (permissionFilter === 'can_forward' && canForward)
                || (permissionFilter === 'cannot_forward' && !canForward)
                || (permissionFilter === 'can_message' && canMessage)
                || (permissionFilter === 'restricted' && !canMessage);
              return matchesType && matchesPermission;
            }).map(member => {
              const role = member.role || 'member';
              const memberGrant = attachmentGrants.find(item => item.grant_scope === 'member' && Number(item.member_id) === Number(member.user_id));
              const grant = memberGrant && !memberGrant.revoked_at && (!memberGrant.expires_at || new Date(memberGrant.expires_at).getTime() > Date.now()) ? memberGrant : null;
              const photoVersion = member.image_version || member.photo_version || '1';
              return <View key={`${member.user_id}-${role}`} style={[styles.memberCard,{backgroundColor:theme.colors.background,borderColor:theme.colors.border}]}>
                <Pressable accessibilityRole="button" accessibilityLabel={`View ${member.name || 'member'} profile`} onPress={() => openMemberProfile(member)} disabled={busy}>
                  <Image source={{ uri: mediaUrl('user', Number(member.user_id), photoVersion) }} style={styles.memberAvatar} onError={() => {}} />
                </Pressable>
                <View style={styles.memberInfo}>
                  <Text style={[styles.name,{color:theme.colors.text}]}>{member.name || member.username || 'Member'}</Text>
                  <Text style={[styles.note,{color:theme.colors.secondary}]}>{member.username ? `@${member.username}` : `@${member.user_id}`} · {role.charAt(0).toUpperCase()+role.slice(1)}</Text>
                </View>
                <View style={styles.memberActions}>
                  {ownsGroup && role !== 'owner' && role !== 'admin' && !adminLimitReached ? <Pressable disabled={busy} onPress={() => setMemberRole(member, 'promote_admin')}><Text style={[styles.link,{color:theme.colors.accent}]}>Make admin</Text></Pressable> : null}
                  {ownsGroup && role === 'admin' ? <Pressable disabled={busy} onPress={() => setMemberRole(member, 'demote_admin')}><Text style={styles.danger}>Remove admin</Text></Pressable> : null}
                  {ownsGroup && role !== 'owner' && role !== 'admin' ? <Pressable disabled={busy} onPress={() => updateAttachmentAccess(grant ? 'revoke_member' : 'grant_member', Number(member.user_id))}><Text style={[styles.link,{color:theme.colors.accent}]}>{grant ? 'Revoke download' : 'Grant download'}</Text></Pressable> : null}
                  {role === 'owner' ? <Text style={[styles.note,{color:theme.colors.secondary}]}>Owner</Text> : Number(member.user_id) === currentUserId ? (
                    <Pressable disabled={busy} onPress={() => remove(member)}><Text style={styles.danger}>Leave group</Text></Pressable>
                  ) : canManageMembers ? (
                    <Pressable disabled={busy} onPress={() => remove(member)}><Text style={styles.danger}>Remove</Text></Pressable>
                  ) : null}
                </View>
              </View>;
            })}
          </View>
          {ownsGroup ? <View style={[styles.card,{backgroundColor:theme.colors.background,borderColor:theme.colors.border,borderWidth:1}]}>
            <Text style={[styles.heading,{color:theme.colors.text}]}>Attachment access</Text>
            <Text style={[styles.note,{color:theme.colors.secondary}]}>Manage who can download and forward group attachments. Group-wide access expires automatically; individual grants stay active until revoked.</Text>
            {(() => {
              const groupGrant = attachmentGrants.find(item => item.grant_scope === 'group' && Number(item.member_id) === 0);
              const groupGrantActive = Boolean(groupGrant && !groupGrant.revoked_at && (!groupGrant.expires_at || new Date(String(groupGrant.expires_at).replace(' ', 'T') + (String(groupGrant.expires_at).endsWith('Z') ? '' : 'Z')).getTime() > Date.now()));
              return <View style={[styles.accessSummary,{borderColor:theme.colors.border,backgroundColor:theme.colors.background}]}>
                <View style={styles.accessSummaryHeader}>
                  <Text style={[styles.name,{color:theme.colors.text}]}>Group-wide attachment access</Text>
                  <Text style={[styles.accessStatus,{color:groupGrantActive ? '#15803d' : theme.colors.secondary}]}>{groupGrantActive ? 'Active' : 'Inactive'}</Text>
                </View>
                {groupGrantActive ? <Text style={[styles.note,{color:theme.colors.secondary}]}>Expires: {new Date(String(groupGrant.expires_at).replace(' ', 'T') + (String(groupGrant.expires_at).endsWith('Z') ? '' : 'Z')).toLocaleString()}</Text> : <Text style={[styles.note,{color:theme.colors.secondary}]}>Download access closed</Text>}
                <View style={styles.memberActions}>
                  <Pressable disabled={busy} style={[styles.accessAction,{borderColor:theme.colors.accent}]} onPress={() => updateAttachmentAccess('grant_group', null, 24)}><Text style={[styles.link,{color:theme.colors.accent}]}>Allow everyone for 24 hours</Text></Pressable>
                  <Pressable disabled={busy} style={[styles.accessAction,{borderColor:theme.colors.accent}]} onPress={() => updateAttachmentAccess('grant_group', null, 48)}><Text style={[styles.link,{color:theme.colors.accent}]}>Allow everyone for 48 hours</Text></Pressable>
                  <Pressable disabled={busy} style={[styles.accessAction,{borderColor:'#b91c1c'}]} onPress={() => Alert.alert('Revoke group-wide access?', 'This closes the temporary group-wide grant. Existing individual member grants remain unchanged.', [{text:'Cancel',style:'cancel'},{text:'Revoke access',style:'destructive',onPress:()=>updateAttachmentAccess('revoke_group')}])}><Text style={styles.danger}>Revoke access for the entire group</Text></Pressable>
                </View>
              </View>;
            })()}
            <Text style={[styles.heading,{color:theme.colors.text,marginTop:16}]}>Individual member permissions</Text>
            <Pressable accessibilityRole="button" accessibilityState={{expanded:showAttachmentPermissionFilters}} onPress={() => setShowAttachmentPermissionFilters(value => !value)} style={[styles.filterDropdown,{borderColor:theme.colors.border}]}>
              <Text style={[styles.name,{color:theme.colors.text}]}>{({all:'All Permissions',can_download:'Can Download Attachments',cannot_download:'Cannot Download Attachments',can_forward:'Can Forward Attachments',cannot_forward:'Cannot Forward Attachments'})[attachmentPermissionFilter]}</Text>
              <Text style={[styles.name,{color:theme.colors.secondary}]}>{showAttachmentPermissionFilters ? '⌃' : '⌄'}</Text>
            </Pressable>
            {showAttachmentPermissionFilters ? <View style={[styles.filterMenu,{borderColor:theme.colors.border}]}>
              {[
                ['all','All Permissions'],['can_download','Can Download Attachments'],
                ['cannot_download','Cannot Download Attachments'],['can_forward','Can Forward Attachments'],
                ['cannot_forward','Cannot Forward Attachments'],
              ].map(([value,label]) => <Pressable key={value} accessibilityRole="button" accessibilityState={{selected:attachmentPermissionFilter===value}} onPress={() => {setAttachmentPermissionFilter(value);setShowAttachmentPermissionFilters(false);}} style={styles.filterOption}>
                <Text style={[styles.note,{color:attachmentPermissionFilter===value ? theme.colors.accent : theme.colors.text,fontWeight:attachmentPermissionFilter===value ? '800' : '500'}]}>{label}</Text>
              </Pressable>)}
            </View> : null}
            <TextInput
              style={[styles.input,{color:theme.colors.text,borderColor:theme.colors.border,backgroundColor:theme.colors.background,marginTop:10}]}
              value={attachmentSearch}
              onChangeText={setAttachmentSearch}
              placeholder="Search group members by name or User ID"
              autoCapitalize="none"
              accessibilityLabel="Search group members for attachment permissions"
            />
            {members.filter(member => Number(member.user_id) !== Number(user?.id) && member.role !== 'owner').filter(member => {
              const term = attachmentSearch.trim().toLowerCase();
              const matchesSearch = !term || String(member.name || '').toLowerCase().includes(term) || String(member.username || '').toLowerCase().includes(term) || String(member.user_id || '').includes(term);
              const grant = attachmentGrants.find(item => item.grant_scope === 'member' && Number(item.member_id) === Number(member.user_id));
              const groupGrant = attachmentGrants.find(item => item.grant_scope === 'group' && Number(item.member_id) === 0);
              const groupActive = Boolean(groupGrant && !groupGrant.revoked_at && (!groupGrant.expires_at || new Date(String(groupGrant.expires_at).replace(' ', 'T') + (String(groupGrant.expires_at).endsWith('Z') ? '' : 'Z')).getTime() > Date.now()));
              const active = Boolean(grant && !grant.revoked_at);
              const effectiveGrant = grant ? (active ? grant : null) : (groupActive ? groupGrant : null);
              const canDownload = Boolean(effectiveGrant && Number(effectiveGrant.download_enabled) === 1);
              const canForward = Boolean(effectiveGrant && Number(effectiveGrant.forward_enabled) === 1);
              const matchesPermission = attachmentPermissionFilter === 'all'
                || (attachmentPermissionFilter === 'can_download' && canDownload)
                || (attachmentPermissionFilter === 'cannot_download' && !canDownload)
                || (attachmentPermissionFilter === 'can_forward' && canForward)
                || (attachmentPermissionFilter === 'cannot_forward' && !canForward);
              return matchesSearch && matchesPermission;
            }).map(member => {
              const grant = attachmentGrants.find(item => item.grant_scope === 'member' && Number(item.member_id) === Number(member.user_id));
              const groupGrant = attachmentGrants.find(item => item.grant_scope === 'group' && Number(item.member_id) === 0);
              const groupActive = Boolean(groupGrant && !groupGrant.revoked_at && (!groupGrant.expires_at || new Date(String(groupGrant.expires_at).replace(' ', 'T') + (String(groupGrant.expires_at).endsWith('Z') ? '' : 'Z')).getTime() > Date.now()));
              const active = Boolean(grant && !grant.revoked_at);
              const includedInGroupGrant = !grant && groupActive;
              const photoVersion = member.image_version || member.photo_version || '1';
              return <View key={`attachment-${member.user_id}`} style={[styles.memberCard,{backgroundColor:theme.colors.background,borderColor:theme.colors.border}]}>
                <Image source={{uri:mediaUrl('user',Number(member.user_id),photoVersion)}} style={styles.memberAvatar} />
                <View style={styles.memberInfo}>
                  <Text style={[styles.name,{color:theme.colors.text}]}>{member.name || member.username || 'Member'}</Text>
                  <Text style={[styles.note,{color:theme.colors.secondary}]}>{member.username ? `@${member.username} · ` : ''}Member</Text>
                  <Text style={[styles.permissionText,{color:active ? '#15803d' : theme.colors.secondary}]}>{active ? 'Individual download and forwarding enabled' : includedInGroupGrant ? 'Included in active group-wide access' : grant?.revoked_at ? 'Individual access revoked' : 'No individual access grant'}</Text>
                </View>
                <Pressable disabled={busy} accessibilityRole="button" onPress={() => updateAttachmentAccess(active ? 'revoke_member' : 'grant_member', Number(member.user_id))} style={[styles.memberPermissionButton,{backgroundColor:active ? '#fee2e2' : '#e0eaff'}]}>
                  <Text style={{color:active ? '#b91c1c' : theme.colors.accent,fontWeight:'800'}}>{active ? 'Revoke' : 'Allow'}</Text>
                </Pressable>
              </View>;
            })}
            {members.filter(member => Number(member.user_id) !== Number(user?.id) && member.role !== 'owner' && member.role !== 'admin').length === 0 ? <Text style={[styles.note,{color:theme.colors.secondary}]}>No eligible members available for individual attachment access.</Text> : null}
          </View> : null}
          {ownsGroup ? <Pressable style={styles.deleteButton} onPress={deleteGroup}><Text style={styles.deleteText}>Delete group</Text></Pressable> : null}
        </ScrollView>
        {selectedMemberProfile ? <View style={styles.profileOverlay}>
          <Pressable style={styles.profileBackdrop} accessibilityRole="button" accessibilityLabel="Close member profile" onPress={() => { setSelectedMemberProfile(null); setProfileError(''); }} />
          <View style={[styles.profileCard,{backgroundColor:theme.colors.background,borderColor:theme.colors.border}]}>
            <Pressable style={styles.profileClose} onPress={() => { setSelectedMemberProfile(null); setProfileError(''); }}><Text style={[styles.profileCloseText,{color:theme.colors.secondary}]}>×</Text></Pressable>
            <Image source={{uri:mediaUrl('user',selectedMemberProfile.id,selectedMemberProfile.image_version || '')}} style={styles.profileAvatar} />
            <Text style={[styles.profileName,{color:theme.colors.text}]}>{selectedMemberProfile.name || `${APP_BRAND.name} user`}</Text>
            <Text style={[styles.profileMeta,{color:theme.colors.secondary}]}>@{selectedMemberProfile.user_id || selectedMemberProfile.id} · {(selectedMemberProfile.role || 'member').charAt(0).toUpperCase()+(selectedMemberProfile.role || 'member').slice(1)}</Text>
            {profileLoading ? <ActivityIndicator color={theme.colors.accent} style={{marginTop:12}} /> : <>
              <View style={styles.profileDetails}>
                <Text style={[styles.profileDetail,{color:theme.colors.text}]}>Age: {selectedMemberProfile.age == null ? (selectedMemberProfile.hidden_fields?.includes('age') ? 'Private' : 'Not set') : selectedMemberProfile.age}</Text>
                <Text style={[styles.profileDetail,{color:theme.colors.text}]}>Gender: {selectedMemberProfile.gender || (selectedMemberProfile.hidden_fields?.includes('gender') ? 'Private' : 'Not set')}</Text>
                <Text style={[styles.profileDetail,{color:theme.colors.text}]}>Status: {selectedMemberProfile.online ? 'Online' : 'Offline'}</Text>
              </View>
              {profileError ? <Text style={styles.profileError}>{profileError}</Text> : null}
              {selectedMemberProfile.relationship?.status === 'accepted' ? <Text style={[styles.profileFriendState,{color:theme.colors.accent}]}>Already Friends</Text> :
                selectedMemberProfile.relationship?.status === 'pending' && selectedMemberProfile.relationship?.direction === 'outgoing' ? <Text style={[styles.profileFriendState,{color:theme.colors.secondary}]}>Request Sent</Text> :
                selectedMemberProfile.relationship?.status === 'self' ? <Text style={[styles.profileFriendState,{color:theme.colors.secondary}]}>This is you</Text> : selectedMemberProfile.relationship?.status === 'unavailable' ? null : selectedMemberProfile.relationship?.status === 'blocked' ? <Text style={styles.profileError}>This profile is unavailable.</Text> :
                selectedMemberProfile.relationship?.status === 'pending' && selectedMemberProfile.relationship?.direction === 'incoming' ? <View style={{width:'100%',gap:8,marginTop:16}}>
                  <Pressable disabled={profileBusy} onPress={() => updateMemberFriendship('accept')} style={[styles.profileAction,{backgroundColor:theme.colors.accent,marginTop:0,opacity:profileBusy?0.6:1}]}>
                    <Text style={styles.profileActionText}>{profileBusy ? 'Please wait…' : 'Accept Request'}</Text>
                  </Pressable>
                  <Pressable disabled={profileBusy} onPress={() => updateMemberFriendship('decline')} style={[styles.profileAction,{backgroundColor:'transparent',borderWidth:1,borderColor:theme.colors.border,marginTop:0,opacity:profileBusy?0.6:1}]}>
                    <Text style={[styles.profileActionText,{color:theme.colors.text}]}>Reject Request</Text>
                  </Pressable>
                </View> : <Pressable disabled={profileBusy} onPress={updateMemberFriendship} style={[styles.profileAction,{backgroundColor:theme.colors.accent,opacity:profileBusy?0.6:1}]}>
                  <Text style={styles.profileActionText}>{profileBusy ? 'Please wait…' : 'Add Friend'}</Text>
                </Pressable>}
            </>}
          </View>
        </View> : null}
        {busy ? <View style={styles.busy}><ActivityIndicator color={theme.colors.accent} /></View> : null}
        <ContactSelectionModal
          visible={addMembersOpen}
          title="Add group members"
          theme={theme}
          excludeIds={members.map(member => Number(member.user_id))}
          onCancel={() => setAddMembersOpen(false)}
          onSave={async ids => {
            for (const id of ids) await platformApi.updateGroupMember(group.id, id, 'add');
            await load();
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  accessSummary: { borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 12 },
  accessSummaryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  accessStatus: { fontSize: 12, fontWeight: '800' },
  accessAction: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderRadius: 10 },
  filterDropdown: { minHeight: 46, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  filterMenu: { borderWidth: 1, borderRadius: 10, marginTop: 4, overflow: 'hidden' },
  filterOption: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e5e7eb' },
  memberPermissionButton: { minWidth: 72, minHeight: 38, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  filterChip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  page: { flex: 1, backgroundColor: '#f5f7fb' },
  header: { minHeight: 62, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, backgroundColor: '#3157d5' },
  headerTitle: { flex: 1, textAlign: 'center', color: '#fff', fontSize: 18, fontWeight: '800' },
  headerLink: { color: '#fff', fontWeight: '700', minWidth: 54 },
  content: { padding: 14, paddingBottom: 40 },
  card: { padding: 16, marginBottom: 12, borderRadius: 14, backgroundColor: '#fff' },
  photoWrap: { alignItems: 'center', marginBottom: 12 }, groupPhoto: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#e5e7eb' }, heading: { color: '#172033', fontSize: 16, fontWeight: '800', marginBottom: 10 },
  descriptionInput: { minHeight: 88, textAlignVertical: 'top', paddingTop: 10 },
  input: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: '#d8deea', borderRadius: 10, color: '#172033' },
  note: { color: '#68748a', fontSize: 11, marginTop: 4 },
  primary: { minHeight: 46, marginTop: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#3157d5' },
  primaryText: { color: '#fff', fontWeight: '800' },
  linkButton: { alignSelf: 'flex-start', paddingVertical: 10 },
  link: { color: '#3157d5', fontWeight: '800' },
  row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#edf0f5' },
  memberCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 12, borderBottomWidth: 1 },
  memberAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#e5e7eb' },
  profileOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', padding: 24, zIndex: 20 },
  profileBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: '#0009' },
  profileCard: { width: '100%', maxWidth: 360, borderWidth: 1, borderRadius: 20, padding: 22, alignItems: 'center', elevation: 12 },
  profileClose: { alignSelf: 'flex-end', paddingHorizontal: 4, marginTop: -8 },
  profileCloseText: { fontSize: 28, lineHeight: 30 },
  profileAvatar: { width: 82, height: 82, borderRadius: 41, backgroundColor: '#e5e7eb', marginTop: 4 },
  profileName: { fontSize: 18, fontWeight: '800', marginTop: 12 },
  profileMeta: { fontSize: 12, marginTop: 4 },
  profileDetails: { width: '100%', marginTop: 18, padding: 12, borderRadius: 12, backgroundColor: 'rgba(127,127,127,0.08)', gap: 8 },
  profileDetail: { fontSize: 13 },
  profileFriendState: { fontSize: 13, fontWeight: '800', marginTop: 16 },
  profileError: { color: '#b91c1c', fontSize: 12, marginTop: 12, textAlign: 'center' },
  profileAction: { minHeight: 44, width: '100%', borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  profileActionText: { color: '#fff', fontWeight: '800' },

  memberInfo: { flex: 1, minWidth: 0, paddingRight: 4 },
  permissionText: { fontSize: 11, marginTop: 4 },
  meta: { flex: 1, paddingRight: 10 },
  memberActions: { gap: 14, paddingVertical: 12 },
  name: { color: '#172033', fontWeight: '700' },
  danger: { color: '#b91c1c', fontWeight: '700' },
  disabledText: { color: '#94a3b8', fontWeight: '700' },
  deleteButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#fecaca', backgroundColor: '#fff' },
  deleteText: { color: '#b91c1c', fontWeight: '800' },
  error: { margin: 12, padding: 10, borderRadius: 8, color: '#b91c1c', backgroundColor: '#fee2e2' },
  busy: { position: 'absolute', right: 18, bottom: 18, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', elevation: 5 },
});
