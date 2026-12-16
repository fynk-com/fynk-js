import { expect, test } from 'vitest';
import type { Fynk } from '../src/index.ts';
import { operationIds } from './mock-server.mjs';
import { createFynk, server, UUID, useMockServer } from './setup.ts';

useMockServer();

/** How each operation of the API is called. A new operation in the spec needs a line here. */
const calls: Record<string, (fynk: Fynk) => PromiseLike<unknown>> = {
  'v1.api-tokens.show-me': (fynk) => fynk.me(),

  'v1.documents.index': (fynk) => fynk.documents.list({ filter: { stages: ['draft', 'review'] } }),
  'v1.documents.show': (fynk) => fynk.documents.get(UUID),
  'v1.documents.create-from-pdf': (fynk) =>
    fynk.documents.createFromPdf({ file_upload_uuid: UUID, file_name: 'nda.pdf', initial_stage: 'draft' }),
  'v1.documents.create-from-template': (fynk) => fynk.documents.createFromTemplate({ template_uuid: UUID }),
  'v1.documents.update': (fynk) => fynk.documents.update(UUID, { name: 'NDA' }),
  'v1.documents.destroy': (fynk) => fynk.documents.delete(UUID),
  'v1.documents.archive': (fynk) => fynk.documents.archive(UUID),
  'v1.documents.unarchive': (fynk) => fynk.documents.unarchive(UUID),
  'v1.documents.stage-transitions.review': (fynk) => fynk.documents.moveToReview(UUID),
  'v1.documents.stage-transitions.signing': (fynk) => fynk.documents.moveToSigning(UUID, { sequential_signing: true }),
  'v1.documents.stage-transitions.done': (fynk) => fynk.documents.moveToDone(UUID),
  'v1.documents.revisions.latest.pdf.show': (fynk) => fynk.documents.pdf.get(UUID),
  'v1.documents.revisions.latest.pdf.download': (fynk) => fynk.documents.pdf.download(UUID),

  'v1.documents.attachments.index': (fynk) => fynk.documents.attachments.list(UUID),
  'v1.documents.attachments.show': (fynk) => fynk.documents.attachments.get(UUID, UUID),
  'v1.documents.attachments.store': (fynk) =>
    fynk.documents.attachments.create(UUID, { file_upload_uuid: UUID, file_name: 'a.pdf' }),
  'v1.documents.attachments.update': (fynk) => fynk.documents.attachments.update(UUID, UUID, { file_name: 'b.pdf' }),
  'v1.documents.attachments.destroy': (fynk) => fynk.documents.attachments.delete(UUID, UUID),
  'v1.documents.comments.index': (fynk) => fynk.documents.comments.list(UUID, { filter: { type: 'proposal' } }),
  'v1.documents.comments.show': (fynk) => fynk.documents.comments.get(UUID, UUID),
  'v1.documents.conditions.index': (fynk) => fynk.documents.conditions.list(UUID),
  'v1.documents.dynamic-fields.index': (fynk) =>
    fynk.documents.dynamicFields.list(UUID, { filter: { visibility: 'visible' } }),
  'v1.documents.dynamic-fields.update': (fynk) => fynk.documents.dynamicFields.update(UUID, UUID, { value: 100 }),
  'v1.documents.dynamic-fields.bulk-update': (fynk) =>
    fynk.documents.dynamicFields.bulkUpdate(UUID, { values: { Salary: 'EUR;75000', Days: 25 } }),
  'v1.documents.document-file-storage.index': (fynk) => fynk.documents.fileStorage.list(UUID),
  'v1.documents.document-file-storage.show': (fynk) => fynk.documents.fileStorage.get(UUID, UUID),
  'v1.documents.document-file-storage.store': (fynk) =>
    fynk.documents.fileStorage.create(UUID, { file_upload_uuid: UUID, file_name: 'a.pdf' }),
  'v1.documents.linked-documents.index': (fynk) => fynk.documents.linkedDocuments.list(UUID),
  'v1.documents.linked-documents.store': (fynk) =>
    fynk.documents.linkedDocuments.create(UUID, { other_document_uuid: UUID, relationship_type: 'amendment_to' }),
  'v1.documents.linked-documents.destroy': (fynk) => fynk.documents.linkedDocuments.delete(UUID, UUID),
  'v1.documents.metadata-values.index': (fynk) => fynk.documents.metadataValues.list(UUID),
  'v1.documents.metadata-values.store': (fynk) =>
    fynk.documents.metadataValues.create(UUID, { metadata_uuid: UUID, value: 100 }),
  'v1.documents.metadata-values.update': (fynk) => fynk.documents.metadataValues.update(UUID, UUID, { value: true }),
  'v1.documents.metadata-values.bulk-update': (fynk) =>
    fynk.documents.metadataValues.bulkUpdate(UUID, {
      changes: [{ identifier: 'purchase_price', operation: 'set', value: 'EUR;1000.10' }],
    }),
  'v1.documents.metadata-values.destroy': (fynk) => fynk.documents.metadataValues.delete(UUID, UUID),
  'v1.documents.parties.index': (fynk) => fynk.documents.parties.list(UUID),
  'v1.documents.parties.store': (fynk) => fynk.documents.parties.create(UUID, { reference: 'Employer' }),
  'v1.documents.parties.update': (fynk) => fynk.documents.parties.update(UUID, UUID, { entity_name: 'Demo Inc.' }),
  'v1.documents.public-link.show': (fynk) => fynk.documents.publicLink.get(UUID),
  'v1.documents.public-link.store': (fynk) => fynk.documents.publicLink.create(UUID),
  'v1.documents.public-link.update': (fynk) => fynk.documents.publicLink.update(UUID, { expires_at: null }),
  'v1.documents.public-link.destroy': (fynk) => fynk.documents.publicLink.delete(UUID),
  'v1.documents.signatories.index': (fynk) => fynk.documents.signatories.list(UUID),
  'v1.documents.signatories.store': (fynk) =>
    fynk.documents.signatories.create(UUID, { party_uuid: UUID, email: 'alex.smith@example.com' }),
  'v1.documents.signatories.update': (fynk) => fynk.documents.signatories.update(UUID, UUID, { title: 'CEO' }),
  'v1.documents.signatories.order': (fynk) => fynk.documents.signatories.setOrder(UUID, { signing_order: [UUID] }),
  'v1.documents.signatories.destroy': (fynk) => fynk.documents.signatories.delete(UUID, UUID),
  'v1.documents.users.index': (fynk) => fynk.documents.users.list(UUID, { role: 'owner' }),
  'v1.documents.users.store': (fynk) =>
    fynk.documents.users.create(UUID, { email: 'alex.smith@example.com', party_uuid: UUID, role: 'viewer' }),
  'v1.documents.users.update': (fynk) => fynk.documents.users.update(UUID, UUID, { role: 'collaborator' }),
  'v1.documents.users.destroy': (fynk) => fynk.documents.users.delete(UUID, UUID),
  'v1.documents.users.personal-link.show': (fynk) => fynk.documents.users.personalLink.get(UUID, UUID),
  'v1.documents.users.personal-link.store': (fynk) => fynk.documents.users.personalLink.create(UUID, UUID),
  'v1.documents.users.personal-link.update': (fynk) =>
    fynk.documents.users.personalLink.update(UUID, UUID, { message: 'Please review the contract.' }),
  'v1.documents.users.personal-link.destroy': (fynk) => fynk.documents.users.personalLink.delete(UUID, UUID),

  'v1.templates.index': (fynk) => fynk.templates.list({ filter: { status: 'published' } }),
  'v1.templates.show': (fynk) => fynk.templates.get(UUID),
  'v1.global-templates.show': (fynk) => fynk.globalTemplates.get(UUID),
  'v1.global-templates.clone': (fynk) =>
    fynk.globalTemplates.clone({ global_template_uuid: UUID, terms_confirmed: true }),

  'v1.file-uploads.document-pdf.create': (fynk) => fynk.fileUploads.documentPdf.create(),
  'v1.file-uploads.document-file-storage.create': (fynk) =>
    fynk.fileUploads.documentFileStorage.create({ content_type: 'application/pdf' }),
  'v1.file-uploads.document-attachment.create': (fynk) =>
    fynk.fileUploads.documentAttachment.create({ content_type: 'application/pdf' }),

  'v1.document-types.index': (fynk) => fynk.documentTypes.list(),
  'v1.metadata.index': (fynk) => fynk.metadata.list(),
  'v1.metadata.store': (fynk) =>
    fynk.metadata.create({ name: 'cost_center', display_name: 'Cost center', value_type: 'text' }),
  'v1.metadata.update': (fynk) => fynk.metadata.update(UUID, { display_name: 'Cost centre' }),
  'v1.metadata.destroy': (fynk) => fynk.metadata.delete(UUID),
  'v1.tags.index': (fynk) => fynk.tags.list(),
  'v1.tags.store': (fynk) => fynk.tags.create({ name: 'Sales', color: '#615fff' }),
  'v1.tags.update': (fynk) => fynk.tags.update(UUID, { name: 'Marketing' }),
  'v1.tags.destroy': (fynk) => fynk.tags.delete(UUID),
  'v1.teams.index': (fynk) => fynk.teams.list(),
};

test('covers every operation in the spec', () => {
  expect(Object.keys(calls).sort()).toEqual([...operationIds].sort());
});

test.each(Object.entries(calls))('%s', async (operationId, call) => {
  const result = await call(createFynk());

  expect(server.requests.map((request) => request.operationId)).toEqual([operationId]);
  if (operationId.endsWith('.destroy')) expect(result).toBeUndefined();
  else expect(result).toBeTruthy();
});
