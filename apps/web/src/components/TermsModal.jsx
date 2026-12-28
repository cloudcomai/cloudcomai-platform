import React from 'react';
import termsOfService from '../content/terms-of-service.txt?raw';
import LegalDocumentModal from './LegalDocumentModal';
import { APP_BRAND } from '../brand.js';
import { formatBrandLegalDocument } from './brandLegalDocument.js';

export default function TermsModal({ onClose }) {
  return (
    <LegalDocumentModal
      title={APP_BRAND.name + " Terms of Service"}
      sourceText={formatBrandLegalDocument(termsOfService, APP_BRAND)}
      onClose={onClose}
    />
  );
}
