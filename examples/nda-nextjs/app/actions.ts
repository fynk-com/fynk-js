'use server';

import { FynkApiError } from '@fynk/sdk';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isAllowed } from '@/lib/limit';
import { createNda, type Visitor } from '@/lib/nda';
import { NDA_COOKIE } from '@/lib/session';

export interface FormState {
  error?: string;
  /** What was entered, because the browser empties the form after it was sent. */
  visitor?: Visitor;
}

export async function submitForm(_previous: FormState, form: FormData): Promise<FormState> {
  const read = (name: keyof Visitor) => String(form.get(name) ?? '').trim();
  const visitor: Visitor = {
    firstName: read('firstName'),
    lastName: read('lastName'),
    company: read('company'),
    email: read('email').toLowerCase(),
  };
  if (Object.values(visitor).some((value) => !value)) {
    return { visitor, error: 'Please fill in all fields.' };
  }
  if (!isAllowed()) return { visitor, error: 'Too many requests. Please try again in a minute.' };

  try {
    const documentUuid = await createNda(visitor);
    // The UUID stays in a cookie and out of the address bar: whoever has it could open the signing link here.
    (await cookies()).set(NDA_COOKIE, documentUuid, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
  } catch (error) {
    console.error(error);
    const isInvalid = error instanceof FynkApiError && error.status === 422;
    return { visitor, error: isInvalid ? error.message : 'The contract could not be created. Please try again later.' };
  }
  redirect('/nda');
}
