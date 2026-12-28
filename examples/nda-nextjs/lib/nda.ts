import 'server-only';
import { Fynk, FynkApiError } from '@fynk/sdk';
import type { NdaSession } from './session';
import { getTerms } from './terms';

/** https://fynk.com/en/templates/mutual-nda/ */
const MUTUAL_NDA_UUID = '807870f0-0b0a-47c1-8a8b-7babb9818275';
const TEMPLATE_NAME = 'Mutual NDA (SDK demo)';

export interface Visitor {
  firstName: string;
  lastName: string;
  email: string;
  company: string;
  country: string;
}

let client: Fynk | undefined;
let template: ReturnType<typeof prepareTemplate> | undefined;

/** Created on the first request and not on import, so that the app can be built without a token. */
function fynk(): Fynk {
  client ??= new Fynk({ baseUrl: process.env.FYNK_BASE_URL });
  return client;
}

/** Creates the contract and sends it to both sides. */
export async function createNda(visitor: Visitor): Promise<NdaSession> {
  const { uuid, us, them, ourName, fieldNames } = await getTemplate();
  // Leaves out what you removed from the template.
  const terms = Object.entries(getTerms(visitor)).filter(([name]) => fieldNames.includes(name));

  const document = await fynk().documents.createFromTemplate({
    template_uuid: uuid,
    name: `NDA with ${visitor.company}`,
    dynamic_field_values: Object.fromEntries(terms),
    parties: {
      ...(ourName && { [us]: { entity_name: ourName } }),
      [them]: { entity_name: visitor.company },
    },
    signatories: {
      [us]: [{ email: signerEmail() }],
      [them]: [{ email: visitor.email, first_name: visitor.firstName, last_name: visitor.lastName }],
    },
    initial_stage: 'signing',
  });

  const visitorParty = document.parties.find(({ ref_uuid }) => ref_uuid === them);
  const signatory = document.signatories?.find(
    ({ party_uuid, email }) => party_uuid === visitorParty?.uuid && email?.toLowerCase() === visitor.email,
  );
  // The contract is already on its way, so this is no reason to fail: the visitor can sign from the email.
  if (!signatory) console.warn('Found no signatory for the visitor. Does the token have the role Document Reader?');
  return { documentUuid: document.uuid, visitorUuid: signatory?.uuid ?? 'unknown' };
}

/** Returns undefined if the contract was deleted. */
export async function getNda({ documentUuid, visitorUuid }: NdaSession) {
  try {
    const { name, stage, signatories = [] } = await fynk().documents.get(documentUuid);
    const visitor = signatories.find(({ uuid }) => uuid === visitorUuid);
    return {
      name,
      isSigned: stage === 'done',
      // There are no links for users of your own fynk account. They sign from the email.
      hasSigningLink: stage === 'signing' && visitor?.has_account_user === false,
    };
  } catch (error) {
    if (hasStatus(error, 404)) return undefined;
    throw error;
  }
}

/** Whoever has this link can read the contract as the visitor, so only ever give it to the visitor. */
export async function getSigningLink({ documentUuid, visitorUuid }: NdaSession): Promise<string> {
  const { personalLink } = fynk().documents.users;
  try {
    // Each person has at most one active link.
    return (await personalLink.get(documentUuid, visitorUuid)).url;
  } catch (error) {
    if (!hasStatus(error, 404)) throw error;
  }
  try {
    return (await personalLink.create(documentUuid, visitorUuid)).url;
  } catch (error) {
    // After a double click, the other request may have created the link in the meantime.
    if (!hasStatus(error, 409)) throw error;
    return (await personalLink.get(documentUuid, visitorUuid)).url;
  }
}

function hasStatus(error: unknown, status: number): boolean {
  return error instanceof FynkApiError && error.status === status;
}

export function downloadNda({ documentUuid }: NdaSession): Promise<Uint8Array> {
  return fynk().documents.pdf.download(documentUuid);
}

function signerEmail(): string {
  const email = process.env.FYNK_SIGNER_EMAIL;
  if (!email) throw new Error('Set FYNK_SIGNER_EMAIL to the address of the person who signs for your company');
  return email;
}

function getTemplate() {
  template ??= prepareTemplate().catch((error) => {
    template = undefined;
    throw error;
  });
  return template;
}

/** Copies the template from the fynk library into your account, unless an earlier run already did. */
async function prepareTemplate() {
  const { data } = await fynk().templates.list({ filter: { query: TEMPLATE_NAME, archived: false } });
  const { uuid } =
    data.find(({ name }) => name === TEMPLATE_NAME) ??
    (await fynk().globalTemplates.clone({
      global_template_uuid: MUTUAL_NDA_UUID,
      name: TEMPLATE_NAME,
      terms_confirmed: true,
    }));

  const [{ parties, dynamic_fields = [] }, { account }] = await Promise.all([fynk().templates.get(uuid), fynk().me()]);
  // Right after copying, both parties can be empty. Then you are the first one.
  const us = parties.find(({ is_internal_party, entity_name }) => is_internal_party || entity_name) ?? parties[0];
  const them = parties.find((party) => party !== us);
  if (!us || !them) throw new Error(`The template "${TEMPLATE_NAME}" needs two parties`);

  return {
    uuid,
    us: us.ref_uuid,
    them: them.ref_uuid,
    // If you link the party to a saved company in fynk, its name comes from there and cannot be changed here.
    ourName: us.is_internal_party ? undefined : account.name,
    fieldNames: dynamic_fields.map(({ name }) => name),
  };
}
