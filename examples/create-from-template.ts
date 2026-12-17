/**
 * Creates a contract from one of your templates. It stays a draft, so nobody is notified, unless you add `--send`.
 *
 *   FYNK_TOKEN=... node examples/create-from-template.ts <template-uuid> <email>
 *   FYNK_TOKEN=... node examples/create-from-template.ts <template-uuid> <email> --send
 *
 * With `--send`, this is a real contract: fynk emails everyone who has to sign it. Use an address of your own that is
 * not a user of your fynk account, e.g. you+test@your-company.com. The template then needs a signature block for each
 * party, and a signatory for your own party.
 *
 * If the script cannot tell which party of the template is the other side, name it with `--party`.
 */
import { parseArgs } from 'node:util';
import { Fynk, FynkApiError, type TemplateDetailResource } from '@fynk/sdk';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { send: { type: 'boolean' }, party: { type: 'string' } },
});
const [templateUuid, email] = positionals;
if (!templateUuid || !email) {
  throw new Error(
    'Usage: node examples/create-from-template.ts <template-uuid> <email> [--send] [--party <reference>]',
  );
}

const fynk = new Fynk({ baseUrl: process.env.FYNK_BASE_URL });

try {
  const template = await fynk.templates.get(templateUuid);
  const { account } = await fynk.me();
  const otherParty = findOtherParty(template);
  const ownParty = template.parties.length === 2 && template.parties.find((party) => party !== otherParty);

  // Parties and signatories are keyed by the party of the template: by its `ref_uuid`, `reference` or `entity_name`.
  const document = await fynk.documents.createFromTemplate({
    template_uuid: template.uuid,
    name: `${template.name} for Alex Smith`,
    parties: {
      // Templates from the fynk library may have no name for your own party yet.
      ...(ownParty && !ownParty.entity_name && { [ownParty.ref_uuid]: { entity_name: account.name } }),
      [otherParty.ref_uuid]: { entity_name: 'Alex Smith', address: '1 Oxford Road, HB1 1PQ' },
    },
    signatories: {
      [otherParty.ref_uuid]: [{ email, first_name: 'Alex', last_name: 'Smith' }],
    },
    initial_stage: values.send ? 'signing' : 'draft',
  });
  console.log(`Created "${document.name}" (${document.uuid}), stage: ${document.stage}`);

  if (values.send) await showSigningLink(document.uuid, email);
  else console.log('Nobody was notified. Run it again with --send to send a contract for signing.');
} catch (error) {
  if (!(error instanceof FynkApiError)) throw error;
  console.error(`${error.request} failed with ${error.status}: ${error.message}`, error.validationErrors);
  process.exitCode = 1;
}

/** Usually your own party has a name in the template, and the other one is filled in for each contract. */
function findOtherParty({ parties }: TemplateDetailResource) {
  const candidates = values.party
    ? parties.filter(({ reference }) => reference === values.party)
    : parties.filter((party) => !party.is_internal_party && !party.entity_name);
  const [party] = candidates;
  if (!party || candidates.length > 1) {
    const references = parties.map(({ reference }) => `"${reference}"`).join(', ');
    throw new Error(`Which party is the other side? Add --party with one of these: ${references}`);
  }
  return party;
}

async function showSigningLink(documentUuid: string, email: string) {
  const signatories = await fynk.documents.signatories.list(documentUuid);
  const signatory = signatories.find((signatory) => signatory.email?.toLowerCase() === email.toLowerCase());

  if (!signatory || signatory.has_account_user) {
    // fynk has no links for users of your account, because they sign after they logged in.
    console.log(`Sent. ${email} is a user of your fynk account and can sign from the email or in fynk.`);
    return;
  }
  const link = await fynk.documents.users.personalLink.create(documentUuid, signatory.uuid);
  console.log(`Sent. Signing link for ${email}: ${link.url}`);
}
