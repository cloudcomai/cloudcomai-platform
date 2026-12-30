import React from 'react';
import { APP_BRAND } from '../brand.js';

const logoFiles = {
  light: {
    small: 'brand/cloudcomai-logo-light-320.png',
    large: 'brand/cloudcomai-logo-light-640.png',
  },
  dark: {
    small: 'brand/cloudcomai-logo-dark-320.png',
    large: 'brand/cloudcomai-logo-dark-640.png',
  },
};

export default function BrandLogo({ variant = 'dark', className = '' }) {
  const assetUrl = path => `${import.meta.env.BASE_URL}${path}`;

  if (APP_BRAND.id === 'texttora') {
    return (
      <span
        className={`brand-wordmark ${className}`.trim()}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}
      >
        <img
          src={assetUrl('brands/texttora/icon-512x512.png')}
          width="48"
          height="48"
          alt=""
          aria-hidden="true"
          style={{ width: 48, height: 48, objectFit: 'contain' }}
        />
        <span style={{ fontWeight: 750, fontSize: 25, letterSpacing: '-0.04em' }}>TextTora</span>
      </span>
    );
  }

  const files = logoFiles[variant] || logoFiles.dark;
  return (
    <img
      className={`brand-image ${className}`.trim()}
      src={assetUrl(files.small)}
      srcSet={`${assetUrl(files.small)} 320w, ${assetUrl(files.large)} 640w`}
      sizes="(max-width: 480px) 220px, 320px"
      width="320"
      height="108"
      alt="CloudComAI — Secure Chats, Smart Features, Total Control"
      decoding="async"
    />
  );
}
