import 'server-only';
import { Fynk, FynkApiError } from '@fynk/sdk';
import type { DpaSession } from './session';

export interface Customer {
  company: string;
  address: string;
  firstName: string;
  lastName: string;
  email: string;
}

let client: Fynk | undefined;
let template: ReturnType<typeof loadTemplate> | undefined;

/** Created on the first request and not on import, so that the app can be built without a token. */
function fynk(): Fynk {
  client ??= new Fynk({ baseUrl: process.env.FYNK_BASE_URL });
  return client;
}

/** Creates the contract and sends it to the customer. Your signature comes from the pre-signed template. */
export async function createDpa(customer: Customer): Promise<DpaSession> {
  const { uuid, them, fieldNames } = await getTemplate();
  // Leaves out what your template does not have.
  const values = Object.entries(getValues(customer)).filter(([name]) => fieldNames.includes(name));

  const document = await fynk().documents.createFromTemplate({
    template_uuid: uuid,
    name: `DPA with ${customer.company}`,
    dynamic_field_values: Object.fromEntries(values),
    parties: { [them]: { entity_name: customer.company, address: customer.address } },
    signatories: {
      [them]: [{ email: customer.email, first_name: customer.firstName, last_name: customer.lastName }],
    },
    initial_stage: 'signing',
  });

  const customerParty = document.parties.find(({ ref_uuid }) => ref_uuid === them);
  const signatory = document.signatories?.find(
    ({ party_uuid, email }) => party_uuid === customerParty?.uuid && email?.toLowerCase() === customer.email,
  );
  // The contract is already on its way, so this is no reason to fail: the customer can sign from the email.
  if (!signatory) console.warn('Found no signatory for the customer. Does the token have the role Document Reader?');
  return { documentUuid: document.uuid, customerUuid: signatory?.uuid ?? 'unknown' };
}

/** The blanks that differ per customer, by the name of the dynamic field. Fill in all others in the template. */
function getValues(customer: Customer): Record<string, string> {
  return {
    'Customer contact person': `${customer.firstName} ${customer.lastName}, ${customer.email}`,
  };
}

/** Returns undefined if the contract was deleted. */
export async function getDpa({ documentUuid, customerUuid }: DpaSession) {
  try {
    const { name, stage, signatories = [] } = await fynk().documents.get(documentUuid);
    const customer = signatories.find(({ uuid }) => uuid === customerUuid);
    return {
      name,
      isSigned: stage === 'done',
      // There are no links for users of your own fynk account. They sign from the email.
      hasSigningLink: stage === 'signing' && customer?.has_account_user === false,
    };
  } catch (error) {
    if (hasStatus(error, 404)) return undefined;
    throw error;
  }
}

/** Whoever has this link can read the contract as the customer, so only ever give it to the customer. */
export async function getSigningLink({ documentUuid, customerUuid }: DpaSession): Promise<string> {
  const { personalLink } = fynk().documents.users;
  try {
    // Each person has at most one active link.
    return (await personalLink.get(documentUuid, customerUuid)).url;
  } catch (error) {
    if (!hasStatus(error, 404)) throw error;
  }
  try {
    return (await personalLink.create(documentUuid, customerUuid)).url;
  } catch (error) {
    // After a double click, the other request may have created the link in the meantime.
    if (!hasStatus(error, 409)) throw error;
    return (await personalLink.get(documentUuid, customerUuid)).url;
  }
}

function hasStatus(error: unknown, status: number): boolean {
  return error instanceof FynkApiError && error.status === status;
}

export function downloadDpa({ documentUuid }: DpaSession): Promise<Uint8Array> {
  return fynk().documents.pdf.download(documentUuid);
}

function getTemplate() {
  template ??= loadTemplate().catch((error) => {
    template = undefined;
    throw error;
  });
  return template;
}

/** Reads the template once, and finds out which of its two parties is the customer. */
async function loadTemplate() {
  const templateUuid = process.env.FYNK_DPA_TEMPLATE_UUID;
  if (!templateUuid) throw new Error('Set FYNK_DPA_TEMPLATE_UUID to the UUID of your DPA template');

  const { uuid, name, parties, signatories = [], dynamic_fields = [] } = await fynk().templates.get(templateUuid);
  // Whoever pre-signed the template is one of its signatories. The other party is the customer.
  const signer = signatories.find(({ has_account_user }) => has_account_user);
  const us = parties.find((party) => party.uuid === signer?.party_uuid);
  const them = parties.find((party) => party !== us);
  if (!us || !them)
    throw new Error(`Nobody has signed the template "${name}" for your company yet. Pre-sign it in fynk`);

  return { uuid, them: them.ref_uuid, fieldNames: dynamic_fields.map(({ name }) => name) };
}
