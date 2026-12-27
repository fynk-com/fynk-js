# fynk SDK for TypeScript

**Contracts your code and your AI agents can legally act on.**

Create contracts from your own templates, send them for signature and get the signed PDF back. Your code or agent does the work. People sign, with a simple, advanced or qualified electronic signature (SES, AES, QES) under eIDAS. Hosted in the EU, with every step in the audit trail.

[![npm](https://img.shields.io/npm/v/%40fynk%2Fsdk?color=0066ff)](https://www.npmjs.com/package/@fynk/sdk)
[![CI](https://github.com/fynk-com/fynk-js/actions/workflows/ci.yml/badge.svg)](https://github.com/fynk-com/fynk-js/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-0066ff)](./LICENSE)

![Code on the left, the signed contract it created on the right](https://raw.githubusercontent.com/fynk-com/fynk-js/main/assets/readme.png)

[Quickstart](#quickstart) · [Guide](./docs/guide.md) · [All methods](./api.md) · [Examples](./examples) · [For coding agents](./AGENTS.md) · [API docs](https://app.fynk.com/v1/docs)

## JSON in. Signed contract out.

```ts
import { Fynk } from '@fynk/sdk';

const fynk = new Fynk(); // reads FYNK_TOKEN

const contract = await fynk.documents.createFromTemplate({
  template_uuid: '4df1e60a-0114-4dce-89e7-8c5ad397fcf2',
  name: `Service agreement with ${customer.company}`,
  dynamic_field_values: { Project: 'Website relaunch' },
  parties: { Customer: { entity_name: customer.company } },
  signatories: {
    Customer: [{ email: customer.email, first_name: customer.firstName, last_name: customer.lastName }],
  },
  initial_stage: 'signing', // leave this out to create a draft
});

// Once everyone has signed:
const pdf = await fynk.documents.pdf.download(contract.uuid);
```

- **The whole API:** all 73 operations, with types for every request and response
- **Safe by default:** waits when it reaches the rate limit, and never repeats a request that could create a contract twice
- **Small:** no dependencies, for Node 20 and newer, ESM and CommonJS

> **For servers only.** Anyone who has your API token can read and change the documents in your account, so never use this package in a browser or a mobile app.

## Quickstart

This creates your first contract as a draft. Only people in your fynk account can see it, and nobody gets an email.

1. [Create a fynk account](https://app.fynk.com/register). The API is included in the 14-day trial.
2. [Create an API token](https://app.fynk.com/account-settings/integrations/api) with the roles Document Reader, Document Manager, Template Reader and Template Manager.
3. Run the example. It copies a ready-made NDA into your account and creates a draft from it:

```bash
npm install @fynk/sdk
curl -O https://raw.githubusercontent.com/fynk-com/fynk-js/main/examples/quickstart.mts
FYNK_TOKEN=your-token node quickstart.mts
```

Node runs TypeScript files from version 22.18. With an older one, use `npx tsx quickstart.mts`.

### Send it for signature

With `initial_stage: 'signing'`, or later with `moveToSigning()`, it becomes a real contract: fynk emails everyone who has to sign. Each party needs at least one signatory, also yours. While you try things out, use addresses of your own, for example `you+customer@your-company.com`.

```ts
await fynk.documents.moveToSigning(contract.uuid);
```

You can also show the signing page in your own application, for everyone who is not a user of your fynk account. Give the link only to the person it is for. Before they sign, fynk checks who they are with a one-time code by email.

```ts
const signatories = await fynk.documents.signatories.list(contract.uuid);
const signatory = signatories.find(({ email }) => email === customer.email)!;
const { url } = await fynk.documents.users.personalLink.create(contract.uuid, signatory.uuid);
```

`contract.stage` becomes `done` when everyone has signed. To hear about it right away, [use a webhook](./docs/guide.md#webhooks).

## What you can build

- **Customer portal:** a customer fills in a form and signs the contract on the spot. The [DPA demo](./examples/dpa-nextjs) and the [NDA demo](./examples/nda-nextjs) do exactly this with Next.js.
- **CRM and billing:** a deal is won, and the contract is on its way with the right names and prices.
- **HR:** a new hire in your HR tool becomes an employment contract, without anyone copying data.
- **AI agents:** your agent prepares the contract from a conversation. A person checks it and presses send.

## Use it with your coding agent

The package brings its own [instructions for coding agents](./AGENTS.md). Paste this into Claude Code, Cursor or Codex:

```text
Add contract signing to this app with the npm package @fynk/sdk.
Read node_modules/@fynk/sdk/AGENTS.md first.
Create contracts as drafts, and ask me before you send one to anybody.
```

Do you want to work with your contracts in a chat instead? Connect Claude, ChatGPT or Copilot to the [fynk MCP server](https://github.com/fynk-com/fynk-mcp-server).

## Plans and limits

| Plan             | API                                     | Requests per minute |
| ---------------- | --------------------------------------- | ------------------- |
| 14-day trial     | Included                                | 20                  |
| Business and Pro | Included                                | 200                 |
| Free             | Not included, tokens stop working (403) |                     |

Every call works on your real account, so drafts are the safe way to try things: they notify nobody. A trial account that sends many emails in a short time is suspended to prevent spam, so never send in a loop.

## More

- [Guide](./docs/guide.md): PDFs, lists, errors, retries, webhooks and options
- [All methods](./api.md), with links to the [API documentation](https://app.fynk.com/v1/docs)
- [Changelog](./CHANGELOG.md) and [how this repository works](./CONTRIBUTING.md)

Found a bug or missing something in the SDK? [Open an issue](https://github.com/fynk-com/fynk-js/issues). For questions about your account, write to support@fynk.com. Please report security problems [privately](./SECURITY.md).

[MIT](./LICENSE). The fynk name and logo are [not part of the license](./NOTICE).
