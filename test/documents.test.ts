import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { PDF } from './mock-server.mjs';
import { createFynk, server, UUID, useMockServer } from './setup.ts';

useMockServer();

test('creates a document from a PDF file', async () => {
  const document = await createFynk().documents.createFromPdfFile({
    file: new TextEncoder().encode(PDF),
    file_name: 'contract.pdf',
    name: 'Contract',
  });

  expect(document.uuid).toBeTruthy();
  expect(server.requests.map(({ operationId }) => operationId)).toEqual([
    'v1.file-uploads.document-pdf.create',
    'v1.documents.create-from-pdf',
  ]);
  expect(server.requests[1]?.body).toEqual({
    file_upload_uuid: 'ab2665c1-9a7c-4230-a431-21682eb302aa',
    file_name: 'contract.pdf',
    initial_stage: 'draft',
    name: 'Contract',
  });
});

test('uploads the fields first and the file last, without the token', async () => {
  // A Buffer from readFile is what most people will pass.
  const file = await readFile(new URL('../LICENSE', import.meta.url));
  await createFynk().documents.createFromPdfFile({ file, file_name: 'vertrag-für-müller.pdf', initial_stage: 'done' });

  const upload = server.storageRequests[0] as (typeof server.storageRequests)[number];
  const names = [...upload.body.matchAll(/form-data; name="([^"]+)"/g)].map((match) => match[1]);
  expect(names).toEqual(['key', 'Content-Type', 'policy', 'file']);
  expect(upload.body).toContain(`Content-Type: application/pdf\r\n\r\n${file}`);
  expect(upload.headers.authorization).toBeUndefined();
  // The storage does not accept an upload of unknown length.
  expect(Number(upload.headers['content-length'])).toBeGreaterThan(file.length);
  expect(server.requests[1]?.body.initial_stage).toBe('done');
});

test('does not create a document if the upload fails', async () => {
  const fynk = createFynk({
    fetch: (url, init) =>
      String(url).startsWith(server.storageUrl)
        ? Promise.resolve(new Response('<Error><Code>AccessDenied</Code></Error>', { status: 403 }))
        : fetch(url, init),
  });
  const request = fynk.documents.createFromPdfFile({ file: new Blob([PDF]), file_name: 'contract.pdf' });
  await expect(request).rejects.toMatchObject({ status: 403, body: '<Error><Code>AccessDenied</Code></Error>' });
  expect(server.requests).toHaveLength(1);
});

test('downloads the PDF from the storage without passing on the token', async () => {
  const pdf = await createFynk().documents.pdf.download(UUID);
  expect(pdf).toBeInstanceOf(Uint8Array);
  expect(new TextDecoder().decode(pdf)).toBe(PDF);
  expect(server.storageRequests[0]?.headers.authorization).toBeUndefined();
});
