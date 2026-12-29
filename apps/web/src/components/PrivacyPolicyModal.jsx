import React from 'react';
import privacyPolicy from '../content/privacy-policy.txt?raw';
import LegalDocumentModal from './LegalDocumentModal';
import { APP_BRAND } from '../brand.js';
import { formatBrandLegalDocument } from './brandLegalDocument.js';

export default function PrivacyPolicyModal({ onClose, standalone = false }) {
  return (
    <LegalDocumentModal
      title={APP_BRAND.name + " Privacy Policy"}
      sourceText={formatBrandLegalDocument(privacyPolicy, APP_BRAND)}
      onClose={onClose}
      standalone={standalone}
      brandName={APP_BRAND.name}
    />
  );
}
