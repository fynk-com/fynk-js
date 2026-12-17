/**
 * Your first contract: copies the "Mutual NDA" from the fynk template library into your account and creates a draft
 * from it. Only people in your account see a draft, and nobody gets an email.
 *
 *   FYNK_TOKEN=... node examples/quickstart.mts
 *
 * The token needs the roles "Document Manager", "Template Reader" and "Template Manager".
 */
import { Fynk, FynkApiError } from '@fynk/sdk';

/** https://fynk.com/en/templates/mutual-nda/ */
const MUTUAL_NDA_UUID = '807870f0-0b0a-47c1-8a8b-7babb9818275';
const TEMPLATE_NAME = 'Mutual NDA (SDK quickstart)';

const fynk = new Fynk({ baseUrl: process.env.FYNK_BASE_URL });

try {
  const template = (await findTemplate()) ?? (await copyTemplate());
  const { account } = await fynk.me();
  // In some templates from the library, your own party already has the name of your account. In others, both are empty.
  const ownParty = template.parties.find((party) => party.entity_name) ?? template.parties[0];
  const otherParty = template.parties.find((party) => party !== ownParty);
  if (!ownParty || !otherParty) throw new Error(`The template "${template.name}" needs two parties`);

  const document = await fynk.documents.createFromTemplate({
    template_uuid: template.uuid,
    name: 'Mutual NDA with Acme Inc.',
    parties: {
      ...(!ownParty.entity_name && { [ownParty.ref_uuid]: { entity_name: account.name } }),
      [otherParty.ref_uuid]: { entity_name: 'Acme Inc.' },
    },
  });

  console.log(`Created the draft "${document.name}". Nobody was notified.`);
  console.log(`Open it: https://app.fynk.com/documents/${document.uuid}`);
  console.log(`Create more from the same template: ${template.uuid}`);
} catch (error) {
  if (!(error instanceof FynkApiError)) throw error;
  console.error(`${error.request} failed with ${error.status}: ${error.message}`);
  if (error.status === 403) {
    console.error('Check the roles of the token, and that the account is in its trial or on Business or Pro.');
  }
  process.exitCode = 1;
}

/** The copy from an earlier run, so that running this again does not fill your account with templates. */
async function findTemplate() {
  const { data } = await fynk.templates.list({ filter: { query: TEMPLATE_NAME, archived: false } });
  return data.find(({ name }) => name === TEMPLATE_NAME);
}

async function copyTemplate() {
  return fynk.globalTemplates.clone({
    global_template_uuid: MUTUAL_NDA_UUID,
    name: TEMPLATE_NAME,
    terms_confirmed: true,
  });
}
