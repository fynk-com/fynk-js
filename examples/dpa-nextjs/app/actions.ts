'use server';

import { FynkApiError } from '@fynk/sdk';
import { redirect } from 'next/navigation';
import { type Customer, createDpa } from '@/lib/dpa';
import { isAllowed } from '@/lib/limit';
import { saveSession } from '@/lib/session';

export interface FormState {
  error?: string;
  /** What was entered, because the browser empties the form after it was sent. */
  customer?: Customer;
}

export async function submitForm(_previous: FormState, form: FormData): Promise<FormState> {
  const read = (name: keyof Customer) => String(form.get(name) ?? '').trim();
  const customer: Customer = {
    company: read('company'),
    address: read('address'),
    firstName: read('firstName'),
    lastName: read('lastName'),
    email: read('email').toLowerCase(),
  };
  if (Object.values(customer).some((value) => !value)) {
    return { customer, error: 'Please fill in all fields.' };
  }
  if (!form.has('maySign')) {
    return { customer, error: 'Please confirm that you may sign for your company.' };
  }
  if (!isAllowed()) return { customer, error: 'Too many requests. Please try again in a minute.' };

  try {
    await saveSession(await createDpa(customer));
  } catch (error) {
    console.error(error);
    const isInvalid = error instanceof FynkApiError && error.status === 422;
    return {
      customer,
      error: isInvalid ? error.message : 'The contract could not be created. Please try again later.',
    };
  }
  redirect('/dpa');
}
