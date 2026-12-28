'use client';

import { useActionState } from 'react';
import { submitForm } from './actions';

export function DpaForm() {
  const [state, formAction, isPending] = useActionState(submitForm, {});
  const { customer, error } = state;

  return (
    <form action={formAction}>
      <label>
        Company
        <input name="company" defaultValue={customer?.company} autoComplete="organization" required maxLength={100} />
      </label>
      <label>
        Address of the company
        <input name="address" defaultValue={customer?.address} autoComplete="street-address" required maxLength={255} />
      </label>
      <div className="row">
        <label>
          First name
          <input
            name="firstName"
            defaultValue={customer?.firstName}
            autoComplete="given-name"
            required
            maxLength={100}
          />
        </label>
        <label>
          Last name
          <input
            name="lastName"
            defaultValue={customer?.lastName}
            autoComplete="family-name"
            required
            maxLength={100}
          />
        </label>
      </div>
      <label>
        Work email
        <input name="email" type="email" defaultValue={customer?.email} autoComplete="email" required maxLength={255} />
      </label>
      <label className="check">
        <input name="maySign" type="checkbox" required />I may sign contracts for this company
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={isPending}>
        {isPending ? 'Creating your contract…' : 'Create my DPA'}
      </button>
    </form>
  );
}
