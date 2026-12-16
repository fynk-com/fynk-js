/**
 * Creates a contract from a template, sends it for signing and prints the signing link of the other party.
 *
 * This is a real contract in your account, and fynk emails everyone who has to sign it. Use an address of your own.
 *
 *   FYNK_TOKEN=... node examples/create-from-template.ts <template-uuid> <email>
 *
 * The template needs a signature block for each party, and a signatory for your own party.
 */
import { Fynk, FynkApiError } from '@fynk/sdk';

const [templateUuid, email] = process.argv.slice(2);
if (!templateUuid || !email) {
  throw new Error('Usage: node examples/create-from-template.ts <template-uuid> <email>');
}

const fynk = new Fynk({ baseUrl: process.env.FYNK_BASE_URL });

try {
  const template = await fynk.templates.get(templateUuid);
  const counterparty = template.parties.find((party) => !party.is_internal_party);
  if (!counterparty) throw new Error('The template has no party outside of your account');

  // Parties and signatories are keyed by the party of the template: by its `ref_uuid`, `reference` or `entity_name`.
  const document = await fynk.documents.createFromTemplate({
    template_uuid: template.uuid,
    name: `${template.name} for Alex Smith`,
    parties: {
      [counterparty.ref_uuid]: { entity_name: 'Alex Smith', address: '1 Oxford Road, HB1 1PQ' },
    },
    signatories: {
      [counterparty.ref_uuid]: [{ email, first_name: 'Alex', last_name: 'Smith' }],
    },
    initial_stage: 'signing',
  });
  console.log(`Created ${document.name} (${document.uuid}), stage: ${document.stage}`);

  const signatories = await fynk.documents.signatories.list(document.uuid);
  const signatory = signatories.find((signatory) => signatory.email === email);
  if (!signatory) throw new Error(`${email} is not a signatory of the document`);

  const link = await fynk.documents.users.personalLink.create(document.uuid, signatory.uuid);
  console.log(`Signing link: ${link.url}`);
} catch (error) {
  if (!(error instanceof FynkApiError)) throw error;
  console.error(`${error.request} failed with ${error.status}: ${error.message}`, error.validationErrors);
  process.exitCode = 1;
}
