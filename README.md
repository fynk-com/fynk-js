# fynk SDK for TypeScript

The official SDK for the [fynk API](https://app.fynk.com/v1/docs): create contracts, send them for signing and get the signed PDFs.

- All operations of the API, with types for every request and response
- Retries, pagination, PDF upload and webhook signatures
- Node 20 and newer, ESM and CommonJS, no dependencies

> **For servers only.** Anyone who has your API token can read and change the documents in your account. Never use this package in a browser or a mobile app.

## Install

```bash
npm install @fynk/sdk
```

You need an API token with the role "Document Manager". The owner of your fynk account can [create one](https://app.fynk.com/account-settings/integrations/api). Put it into the environment variable `FYNK_TOKEN`.

## Create a contract and send it for signing

```ts
import { Fynk } from '@fynk/sdk';

const fynk = new Fynk(); // or new Fynk({ token })

const document = await fynk.documents.createFromTemplate({
  template_uuid: '4df1e60a-0114-4dce-89e7-8c5ad397fcf2',
  name: 'Employment Contract Alex Smith',
  dynamic_field_values: { 'Job Title': 'Software Engineer' },
  parties: { Employee: { entity_name: 'Alex Smith' } },
  signatories: { Employee: [{ email: 'alex.smith@example.com', first_name: 'Alex', last_name: 'Smith' }] },
  initial_stage: 'signing',
});
```

`Employee` is the `reference` of a party in the template. You can also use its `ref_uuid` or `entity_name`. `fynk.templates.get(uuid)` shows the parties of a template.

> This creates a real contract, and fynk emails everyone who has to sign it. Use your own address while you try things out. Without `initial_stage` the contract stays a draft and nobody is notified. Send it later with `fynk.documents.moveToSigning(document.uuid)`.

### Get the signing link

fynk emails each signatory an invitation. If you want to show the link in your own application instead of relying on the email, create a personal link:

```ts
const signatories = await fynk.documents.signatories.list(document.uuid);
const signatory = signatories.find(({ email }) => email === 'alex.smith@example.com')!;
const link = await fynk.documents.users.personalLink.create(document.uuid, signatory.uuid);
console.log(link.url);
```

Treat the link like a password: whoever has it acts as that person. It only works for people who are not users of your fynk account, and only once the document has left the draft stage.

### Download the PDF

```ts
import { writeFile } from 'node:fs/promises';

const pdf = await fynk.documents.pdf.download(document.uuid);
await writeFile('contract.pdf', pdf);
```

This is the latest version, signed or not. `document.stage` is `done` once everyone has signed.

## Create a document from a PDF

```ts
import { readFile } from 'node:fs/promises';

const document = await fynk.documents.createFromPdfFile({
  file: await readFile('contract.pdf'),
  file_name: 'contract.pdf',
});
```

This gets an upload URL, uploads the file and creates the document. Set `initial_stage: 'done'` to store a contract that is already signed.

## All methods

Methods follow the [API documentation](https://app.fynk.com/v1/docs) and are listed in [api.md](./api.md). IDs from the URL come first, then the body or the query:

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

## More

- [examples](./examples): scripts you can run
- [AGENTS.md](./AGENTS.md): a summary for coding agents
- [CONTRIBUTING.md](./CONTRIBUTING.md): how this repository works

[MIT](./LICENSE)
