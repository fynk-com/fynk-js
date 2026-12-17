/**
 * Creates a contract from one of your templates. It stays a draft, so nobody is notified, unless you add `--send`.
 *
 *   FYNK_TOKEN=... node examples/create-from-template.ts <template-uuid> <email>
 *   FYNK_TOKEN=... node examples/create-from-template.ts <template-uuid> <email> --send
 *
 * With `--send`, this is a real contract: fynk emails everyone who has to sign it. Use an address of your own. The
 * template then needs a signature block for each party, and a signatory for your own party.
 */
import { parseArgs } from 'node:util';
import { Fynk, FynkApiError } from '@fynk/sdk';

const { positionals, values } = parseArgs({ allowPositionals: true, options: { send: { type: 'boolean' } } });
const [templateUuid, email] = positionals;
if (!templateUuid || !email) {
  throw new Error('Usage: node examples/create-from-template.ts <template-uuid> <email> [--send]');
}

const fynk = new Fynk({ baseUrl: process.env.FYNK_BASE_URL });

try {
  const [template, { account }] = await Promise.all([fynk.templates.get(templateUuid), fynk.me()]);
  const otherParty = template.parties.find((party) => !party.is_internal_party && party.entity_name !== account.name);
  if (!otherParty) throw new Error('The template has no party outside of your account');

  // Parties and signatories are keyed by the party of the template: by its `ref_uuid`, `reference` or `entity_name`.
  const document = await fynk.documents.createFromTemplate({
    template_uuid: template.uuid,
    name: `${template.name} for Alex Smith`,
    parties: {
      [otherParty.ref_uuid]: { entity_name: 'Alex Smith', address: '1 Oxford Road, HB1 1PQ' },
    },
    signatories: {
      [otherParty.ref_uuid]: [{ email, first_name: 'Alex', last_name: 'Smith' }],
    },
    initial_stage: values.send ? 'signing' : 'draft',
  });
  console.log(`Created "${document.name}" (${document.uuid}), stage: ${document.stage}`);

  if (values.send) {
    const signatories = await fynk.documents.signatories.list(document.uuid);
    const signatory = signatories.find((signatory) => signatory.email === email);
    if (!signatory) throw new Error(`${email} is not a signatory of the document`);

    const link = await fynk.documents.users.personalLink.create(document.uuid, signatory.uuid);
    console.log(`Signing link: ${link.url}`);
  } else {
    console.log('Nobody was notified. Run it again with --send to send a contract for signing.');
  }
} catch (error) {
  if (!(error instanceof FynkApiError)) throw error;
  console.error(`${error.request} failed with ${error.status}: ${error.message}`, error.validationErrors);
  process.exitCode = 1;
}
