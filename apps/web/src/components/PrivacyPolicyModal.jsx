import React from 'react';
import privacyPolicy from '../content/privacy-policy.txt?raw';
import LegalDocumentModal from './LegalDocumentModal';
import { APP_BRAND } from '../brand.js';

export default function PrivacyPolicyModal({ onClose }) {
  return (
    <LegalDocumentModal
      title={APP_BRAND.name + " Privacy Policy"}
      sourceText={privacyPolicy.replaceAll('support@cloudcomai.com', APP_BRAND.legal.supportEmail || 'support@cloudcomai.com')}
      onClose={onClose}
    />
  );
}
