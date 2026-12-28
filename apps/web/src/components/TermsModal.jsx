import React from 'react';
import termsOfService from '../content/terms-of-service.txt?raw';
import LegalDocumentModal from './LegalDocumentModal';
import { APP_BRAND } from '../brand.js';

export default function TermsModal({ onClose }) {
  return (
    <LegalDocumentModal
      title={APP_BRAND.name + " Terms of Service"}
      sourceText={termsOfService.replaceAll('support@cloudcomai.com', APP_BRAND.legal.supportEmail || 'support@cloudcomai.com')}
      onClose={onClose}
    />
  );
}
