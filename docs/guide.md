# Guide

- [Templates, parties and fields](#templates-parties-and-fields)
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

To send a contract, every party with a signature block needs a signatory, also your own. If something is missing, you get a 409 error whose message says what, and no contract is created.

Responses leave out `dynamic_fields`, `signatories` and other parts that the roles of your token do not allow you to read.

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
