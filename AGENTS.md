# @fynk/sdk for coding agents

How to use this package in an application. To change the package itself, read `CONTRIBUTING.md` in its repository.

## Where to look

- `api.md`: every method with its signature and a link to the API documentation. Search it before you guess a name.
- `dist/index.d.mts`: the types, with a description of each method and field.
- `docs/guide.md`: PDFs, signing links, lists, errors, retries, webhooks and options.
- https://app.fynk.com/v1/docs: the documentation of the API.

## Rules

- Only use it on a server. `FYNK_TOKEN` is a secret: no client components, no `NEXT_PUBLIC_` variables, no logs.
- Every call changes the real account of the token. There is no test environment.
- Create drafts while you build and test: without `initial_stage`, nobody is notified. `initial_stage: 'signing'` and `moveToSigning()` email everyone who has to sign. Ask the user before you run such a call, and which addresses to use. Never invent an address.
- Never send in a loop or in an automated test. fynk suspends trial accounts that send many emails in a short time. Use a fake `fetch` in tests: `new Fynk({ token: 'test', fetch })`.
- You can prepare and send a contract, but only a person can sign it.
- A trial account has 20 requests a minute. Use a webhook instead of asking for the stage every few seconds.
- Field names are the ones from the API, in snake_case: `template_uuid`, not `templateUuid`.
- Methods return the content of `data`: `const document = await fynk.documents.get(uuid)`, then `document.name`.
- `POST` requests are not repeated after a failure. Do not wrap `create…` calls in a retry loop: that can create the contract twice.
- Verify webhooks with the raw body. `JSON.stringify(request.body)` breaks the signature.

## Create a contract and get the signing link

```ts
import { Fynk } from '@fynk/sdk';

const fynk = new Fynk(); // reads FYNK_TOKEN

const document = await fynk.documents.createFromTemplate({
  template_uuid: templateUuid,
  // Keyed by the party in the template (its `ref_uuid`, `reference` or `entity_name`). These are objects, not arrays.
  parties: { Employee: { entity_name: 'Alex Smith' } },
  signatories: { Employee: [{ email: signer.email, first_name: signer.firstName, last_name: signer.lastName }] },
  initial_stage: 'signing', // sends the emails
});

const signatories = await fynk.documents.signatories.list(document.uuid);
const signatory = signatories.find(({ email }) => email === signer.email)!;
const { url } = await fynk.documents.users.personalLink.create(document.uuid, signatory.uuid);
```

The link only works for people with `has_account_user: false`. Users of the fynk account, often the person you are working for, sign from the email or in fynk, and `create()` fails for them. Each person has at most one active link. A second `create()` fails with 409, so use `personalLink.get()` first when the link may exist. Give the link only to the person it is for, and do not log it.

## Other tasks

| Task                               | Call                                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Try it without a template          | Copy a ready-made one: `fynk.globalTemplates.clone({ global_template_uuid: '807870f0-0b0a-47c1-8a8b-7babb9818275', terms_confirmed: true })` is a mutual NDA |
| Find a template                    | `for await (const template of fynk.templates.list({ filter: { query: 'NDA' } }))`                                                                            |
| See its parties and dynamic fields | `fynk.templates.get(templateUuid)`                                                                                                                           |
| Create from a PDF                  | `fynk.documents.createFromPdfFile({ file: await readFile(path), file_name })`                                                                                |
| Send a draft for signing           | `fynk.documents.moveToSigning(documentUuid)`                                                                                                                 |
| Is it signed?                      | `(await fynk.documents.get(documentUuid)).stage === 'done'`, or the webhook `document.signed_by_all_parties`                                                 |
| Download the PDF                   | `fynk.documents.pdf.download(documentUuid)` returns a `Uint8Array`                                                                                           |

## When a request fails

`FynkApiError` has `status`, `message`, `errorType`, `validationErrors` and `body`.

| Status | Usual reason                                                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 401    | Wrong or expired token                                                                                                                           |
| 403    | The role of the token does not allow this, or the plan of the account does not include the API (trial, Business and Pro do, Free does not)       |
| 409    | The state of the document does not allow this. `message` says why, e.g. a mandatory dynamic field without a value or a party without a signatory |
| 422    | Invalid input, see `validationErrors`                                                                                                            |
