'use client';

import { useActionState } from 'react';
import { submitForm } from './actions';

export function NdaForm() {
  const [state, formAction, isPending] = useActionState(submitForm, {});
  const { error, visitor } = state;

  return (
    <form action={formAction}>
      <div className="row">
        <label>
          First name
          <input
            name="firstName"
            defaultValue={visitor?.firstName}
            autoComplete="given-name"
            required
            maxLength={100}
          />
        </label>
        <label>
          Last name
          <input name="lastName" defaultValue={visitor?.lastName} autoComplete="family-name" required maxLength={100} />
        </label>
      </div>
      <label>
        Company
        <input name="company" defaultValue={visitor?.company} autoComplete="organization" required maxLength={100} />
      </label>
      <label>
        Country of the company
        <input name="country" defaultValue={visitor?.country} autoComplete="country-name" required maxLength={100} />
      </label>
      <label>
        Work email
        <input name="email" type="email" defaultValue={visitor?.email} autoComplete="email" required maxLength={255} />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={isPending}>
        {isPending ? 'Creating your contract…' : 'Create my NDA'}
      </button>
    </form>
  );
}
