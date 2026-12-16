const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');

const UUID = '14e82085-6e94-48c7-9b9b-15bc5c4656d4';

/**
 * Goes through the main parts of the package once. `scripts/test-package.mjs` runs this in a project that has the
 * packed package installed, with FYNK_TOKEN and FYNK_BASE_URL set.
 *
 * @param {import('../../src/index.ts')} sdk
 */
module.exports = async function check({ Fynk, FynkApiError, verifyWebhook }) {
  const fynk = new Fynk({ baseUrl: process.env.FYNK_BASE_URL });

  const document = await fynk.documents.createFromTemplate({
    template_uuid: UUID,
    parties: { Employee: { entity_name: 'Alex Smith' } },
    signatories: { Employee: [{ email: 'alex.smith@example.com' }] },
    initial_stage: 'signing',
  });
  assert.ok(document.uuid);

  const [signatory] = await fynk.documents.signatories.list(document.uuid);
  assert.ok(signatory);
  const link = await fynk.documents.users.personalLink.create(document.uuid, signatory.uuid);
  assert.ok(link.url);

  const pdf = await fynk.documents.pdf.download(document.uuid);
  assert.equal(Buffer.from(pdf).toString(), '%PDF-1.7 mock');
  assert.ok(await fynk.documents.createFromPdfFile({ file: Buffer.from(pdf), file_name: 'contract.pdf' }));

  let count = 0;
  for await (const _ of fynk.templates.list({ filter: { status: 'published' } })) count++;
  assert.equal(count, 1);

  await assert.rejects(new Fynk({ baseUrl: `${process.env.FYNK_BASE_URL}/nowhere` }).me(), FynkApiError);

  const body = JSON.stringify({ events: [], timestamp: '2026-01-08T14:32:59Z' });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = Buffer.from('a secret for this test');
  const signature = createHmac('sha256', key).update(`1.${timestamp}.${body}`).digest('base64');
  const headers = { 'webhook-id': '1', 'webhook-timestamp': timestamp, 'webhook-signature': `v1,${signature}` };
  const secret = `whsec_${key.toString('base64')}`;
  assert.deepEqual(verifyWebhook({ body, headers, secret }).events, []);
  assert.throws(() => verifyWebhook({ body: `${body} `, headers, secret }), { name: 'FynkWebhookError' });
};
