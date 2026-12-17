import 'server-only';
import { Fynk, FynkApiError } from '@fynk/sdk';

/** https://fynk.com/en/templates/mutual-nda/ */
const MUTUAL_NDA_UUID = '807870f0-0b0a-47c1-8a8b-7babb9818275';
const TEMPLATE_NAME = 'Mutual NDA (SDK demo)';

export interface Visitor {
  firstName: string;
  lastName: string;
  email: string;
  company: string;
}

let client: Fynk | undefined;
let template: ReturnType<typeof prepareTemplate> | undefined;

/** Created on the first request and not on import, so that the app can be built without a token. */
function fynk(): Fynk {
  client ??= new Fynk({ baseUrl: process.env.FYNK_BASE_URL });
  return client;
}

/** Creates the contract and sends it to both sides. Returns the UUID of the document. */
export async function createNda(visitor: Visitor): Promise<string> {
  const { uuid, us, them, fieldValues } = await getTemplate();

  const document = await fynk().documents.createFromTemplate({
    template_uuid: uuid,
    name: `NDA with ${visitor.company}`,
    dynamic_field_values: fieldValues(),
    parties: { [them]: { entity_name: visitor.company } },
    signatories: {
      [us]: [{ email: signerEmail() }],
      [them]: [{ email: visitor.email, first_name: visitor.firstName, last_name: visitor.lastName }],
    },
    initial_stage: 'signing',
  });
  return document.uuid;
}

/** Returns undefined for a document that this app did not create. */
export async function getNda(uuid: string) {
  const document = await fynk().documents.get(uuid);
  return document.template_uuid === (await getTemplate()).uuid ? document : undefined;
}

/** Whoever has this link can sign as the visitor, so only ever give it to the visitor. */
export async function getSigningLink(documentUuid: string): Promise<string> {
  const signatories = await fynk().documents.signatories.list(documentUuid);
  const visitor = signatories.find(({ email }) => email !== signerEmail());
  if (!visitor) throw new Error('The visitor is not a signatory of this document');

  const { personalLink } = fynk().documents.users;
  try {
    // Each person has at most one active link.
    return (await personalLink.get(documentUuid, visitor.uuid)).url;
  } catch (error) {
    if (!(error instanceof FynkApiError && error.status === 404)) throw error;
    return (await personalLink.create(documentUuid, visitor.uuid)).url;
  }
}

export function downloadNda(uuid: string): Promise<Uint8Array> {
  return fynk().documents.pdf.download(uuid);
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
  // One party is already filled in with the name of your account.
  const us = parties.find(({ entity_name }) => entity_name === account.name) ?? parties[0];
  const them = parties.find((party) => party !== us);
  if (!us || !them) throw new Error(`The template "${TEMPLATE_NAME}" needs two parties`);

  return {
    uuid,
    us: us.ref_uuid,
    them: them.ref_uuid,
    fieldValues: () => {
      const values: Record<string, string> = {
        'Effective Date': new Date().toISOString().slice(0, 10),
        'Agreement purpose': 'exploring a possible cooperation',
      };
      return Object.fromEntries(Object.entries(values).filter(([name]) => dynamic_fields.some((f) => f.name === name)));
    },
  };
}
