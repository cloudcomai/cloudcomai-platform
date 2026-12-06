import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { getAvatarInitial, getAvatarPalette } from '@cloudcomai/chat-core';

export default function ContactAvatar({ userId, name, username, imageUri, size = 48, presenceStatus = 'OFFLINE' }) {
  const [failedUri, setFailedUri] = useState(null);
  const palette = getAvatarPalette(userId || username || name);
  const showImage = Boolean(imageUri) && failedUri !== imageUri;

  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: palette.backgroundColor }]}>
      {showImage ? (
        <Image
          key={imageUri}
          source={{ uri: imageUri }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          resizeMode="cover"
          onError={() => setFailedUri(imageUri)}
        />
      ) : (
        <Text style={[styles.initial, { color: palette.textColor, fontSize: Math.round(size * 0.38) }]}>
          {getAvatarInitial(name, username)}
        </Text>
      )}
      {presenceStatus === 'ONLINE' ? <View style={[styles.presenceDot, { width: Math.max(10, Math.round(size * 0.25)), height: Math.max(10, Math.round(size * 0.25)), borderRadius: Math.max(5, Math.round(size * 0.125)) }]} accessibilityLabel="Online" /> : presenceStatus === 'AWAY' ? <View style={[styles.presenceDot, styles.awayDot, { width: Math.max(10, Math.round(size * 0.25)), height: Math.max(10, Math.round(size * 0.25)), borderRadius: Math.max(5, Math.round(size * 0.125)) }]} accessibilityLabel="Away" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' },
  presenceDot: { position: 'absolute', right: 0, bottom: 0, backgroundColor: '#22c55e', borderWidth: 2, borderColor: '#fff', zIndex: 5 },
  awayDot: { backgroundColor: '#f59e0b' },
  initial: { fontWeight: '800', textAlign: 'center' },
});
