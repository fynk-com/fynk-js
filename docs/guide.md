# Guide

- [Templates, parties and fields](#templates-parties-and-fields)
- [What a template needs](#what-a-template-needs)
- [Pre-signed templates](#pre-signed-templates)
- [Create a document from a PDF](#create-a-document-from-a-pdf)
- [Signing links](#signing-links)
- [Download the PDF](#download-the-pdf)
- [Methods and types](#methods-and-types)
- [Lists](#lists)
- [Errors](#errors)
- [Webhooks](#webhooks)
- [Options](#options)

## Templates, parties and fields

`fynk.templates.get(uuid)` shows what a template needs: its `parties`, and its `dynamic_fields`.

```ts
const document = await fynk.documents.createFromTemplate({
  template_uuid: '4df1e60a-0114-4dce-89e7-8c5ad397fcf2',
  dynamic_field_values: { 'Job Title': 'Software Engineer' },
  parties: { Employee: { entity_name: 'Alex Smith' } },
  signatories: { Employee: [{ email: employee.email, first_name: 'Alex', last_name: 'Smith' }] },
});
```

`parties` and `signatories` are objects, not lists. The key says which party of the template you mean: its `reference` (`Employee` in this example), its `ref_uuid` or its `entity_name`.

Responses leave out `dynamic_fields`, `signatories` and other parts that the roles of your token do not allow you to read.

## What a template needs

fynk checks a contract when it goes out for signature, not when you create a draft. So a draft can work although something is missing. Each party gets its details either in the template or in your call:

|                          | In the template, when it is the same for every contract                | In the call, when it differs                |
| ------------------------ | ---------------------------------------------------------------------- | ------------------------------------------- |
| Name of each party       | Name of the party                                                      | `parties: { Employee: { entity_name } }`    |
| Address of each party    | Address of the party. Only needed if the text of the contract shows it | `parties: { Employee: { address } }`        |
| Who signs for each party | Signatory of the party                                                 | `signatories: { Employee: [{ email, … }] }` |
| Mandatory dynamic fields | Value of the field                                                     | `dynamic_field_values: { 'Job Title': … }`  |
| Signature blocks         | One for each party that signs                                          | Not possible                                |

This applies to your own party too. If something is missing when you send, you get a 409 error whose message says what, for example `These parties have no address, although it is used in the document content`. With `initial_stage: 'signing'`, no contract is created then. After `moveToSigning()`, it stays a draft.

fynk does not complain about an empty field that is not mandatory. Mark every field that must not stay empty as mandatory.

You prepare the template in fynk. The SDK can read templates and copy ready-made ones, but not change them.

## Pre-signed templates

If you [pre-sign a template](https://help.fynk.com/en/articles/0838468-pre-sign-templates), fynk adds your signature as soon as a contract goes out, and only the other side has to sign. Pre-signing locks the text, the fields and the parties of the template, so do it last:

1. Fill in your own party: its name, its address if the text shows it, and every field that is the same for all contracts.
2. Leave the name, the address and the signatory of the other party empty, and mark the fields that stay open as mandatory.
3. Make yourself the signatory of your party and pre-sign.

If you forgot something, remove your signature, add what is missing and pre-sign again. The UUID of the template stays the same.

Your code then only adds the other party. It can find out by itself which one that is and what is still open:

```ts
const { parties, signatories, dynamic_fields } = await fynk.templates.get(templateUuid);
if (!signatories || !dynamic_fields) throw new Error('The token needs the roles Template Reader and Document Reader');

// Whoever pre-signed is a signatory of the template. The party without one is your customer.
const customer = parties.find((party) => !signatories.some(({ party_uuid }) => party_uuid === party.uuid));
const openFields = dynamic_fields.filter(({ value }) => value === null || value === '');
```

The API does not say whether a template is pre-signed, and the PDF of a draft shows `Signature pending` for both sides. Check it in fynk: without your signature, contracts go out all the same, but fynk emails you to sign each one.

## Create a document from a PDF

```ts
import { readFile } from 'node:fs/promises';

const document = await fynk.documents.createFromPdfFile({
  file: await readFile('contract.pdf'),
  file_name: 'contract.pdf',
});
```

This gets an upload URL, uploads the file and creates the document. Set `initial_stage: 'done'` to store a contract that is already signed.

## Signing links

fynk emails each signatory an invitation. To show the signing page in your own application, use a personal link. It works once the document has left the draft stage, and only for people who are not users of your fynk account: for them, `has_account_user` is `false`. Users of your account sign from the email or in fynk.

```ts
const signatories = await fynk.documents.signatories.list(document.uuid);
const signatory = signatories.find(({ email }) => email === customer.email)!;
const link = await fynk.documents.users.personalLink.create(document.uuid, signatory.uuid);
console.log(link.url);
```

Whoever has the link can read the contract, so give it only to the person it is for. Before they sign, fynk sends them a one-time code by email.

Each person has at most one active link. A second `create()` fails with status 409 and the error type `active_shareable_link_exists`. Use `personalLink.get()` to get the link again.

## Download the PDF

```ts
import { writeFile } from 'node:fs/promises';

const pdf = await fynk.documents.pdf.download(document.uuid);
await writeFile('contract.pdf', pdf);
```

This is the latest version, signed or not. `document.stage` is `done` once everyone has signed.

## Methods and types

Methods follow the [API documentation](https://app.fynk.com/v1/docs) and are listed in [api.md](../api.md). IDs from the URL come first, then the body or the query:

```ts
await fynk.documents.get(documentUuid);
await fynk.documents.update(documentUuid, { name: 'NDA' });
await fynk.documents.signatories.delete(documentUuid, signatoryUuid);
```

Fields have the same names as in the API. Methods return the content of `data` from the response. The types are exported too, for example `DocumentDetailResource`.

## Lists

`documents`, `templates`, `tags` and `teams` are loaded page by page. Loop over the list to get all items:

```ts
for await (const document of fynk.documents.list({ filter: { stages: ['draft', 'review'] } })) {
  console.log(document.name);
}
```

Or `await` it to get one page:

```ts
const { data, meta } = await fynk.documents.list({ page: 2, per_page: 50 });
```

If the loop changes the documents it goes through, collect them first. Otherwise items move between pages while you read them, and you miss some.

All other lists are complete arrays.

## Errors

```ts
import { FynkApiError } from '@fynk/sdk';

try {
  await fynk.documents.moveToSigning(documentUuid);
} catch (error) {
  if (!(error instanceof FynkApiError)) throw error;
  error.status; // 409
  error.message; // "These mandatory dynamic fields have no value: Start date."
  error.errorType; // "mandatory_dynamic_field_without_value"
  error.validationErrors; // for status 422, e.g. { name: ['The name field is required.'] }
  error.body; // the whole response
}
```

`FynkConnectionError` means that there was no complete answer. Both extend `FynkError`.

| Status | Usual reason                                                                                                |
| ------ | ----------------------------------------------------------------------------------------------------------- |
| 401    | The token is wrong, deleted or expired                                                                      |
| 403    | The token does not have the role, or the plan of the account does not include the API, e.g. after the trial |
| 409    | The state of the document does not allow this. The message says why                                         |
| 422    | Invalid input, see `validationErrors`                                                                       |
| 429    | Too many requests. The SDK has already waited and tried again                                               |

### Retries

The SDK repeats a failed request up to two times. Change this with `new Fynk({ maxRetries })`.

- **Rate limit (429):** every request, after the time in `Retry-After`. If that is more than a minute, you get the error.
- **Server errors and broken connections:** only `GET`, `PUT` and `DELETE`. A `POST` is never repeated, because the first one may have created a document. Check with `fynk.documents.list()` before you send it again.

### Timeouts

Every method takes an `AbortSignal` as part of its last argument:

```ts
await fynk.documents.get(documentUuid, { signal: AbortSignal.timeout(10_000) });
```

## Webhooks

`verifyWebhook()` checks that a request comes from fynk and returns its content. The signing secret is in the [webhook settings](https://app.fynk.com/account-settings/webhook-targets).

```ts
import { FynkWebhookError, verifyWebhook } from '@fynk/sdk';

export async function POST(request: Request) {
  try {
    const { events } = verifyWebhook({
      body: await request.text(), // the raw body, not the parsed JSON
      headers: request.headers,
      secret: process.env.FYNK_WEBHOOK_SECRET!,
    });
    for (const event of events) {
      if (event.type === 'document.signed_by_all_parties') {
        console.log(`${event.data.document.name} is signed`);
      }
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    if (!(error instanceof FynkWebhookError)) throw error;
    return new Response(null, { status: 400 });
  }
}
```

In Express, use `express.raw({ type: 'application/json' })` for this route and pass `request.body`.

fynk repeats a delivery if you don't answer with a 2XX status, so you can get an event twice. `event.uuid` stays the same.

If the signature location of your webhook is "Query parameter", also pass `url: request.url`.

## Options

| Option       | Default                           |                                                                                                          |
| ------------ | --------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `token`      | `FYNK_TOKEN`                      | Your API token                                                                                           |
| `baseUrl`    | `https://app.fynk.com/v1/api`     |                                                                                                          |
| `apiVersion` | The version this SDK was made for | Sent as [`Fynk-Api-Version`](https://app.fynk.com/v1/docs#/#versioning). The types describe the default. |
| `fetch`      | The global `fetch`                | For a proxy, logging or tests                                                                            |
| `maxRetries` | `2`                               |                                                                                                          |
