# Demo: sign an NDA on your website

A visitor fills in a form, signs the contract and downloads the signed PDF. Built with Next.js and [@fynk/sdk](https://github.com/fynk-com/fynk-js).

## Run it

You need a [fynk account](https://app.fynk.com/register) (the API is part of the 14-day trial) and an [API token](https://app.fynk.com/account-settings/integrations/api) with the roles Document Reader, Document Manager, Template Reader and Template Manager.

```bash
cp .env.example .env.local # and fill in both values
npm install
npm run dev
```

Open http://localhost:3000. The first contract copies the [Mutual NDA](https://fynk.com/en/templates/mutual-nda/) into your account, where you can change its text.

> This sends real contracts. fynk emails the address in the form and the one in `FYNK_SIGNER_EMAIL`, so use two addresses of your own. For the form, take one that is not a user of your fynk account, for example `you+visitor@your-company.com`: only such people get a signing link, users of your account sign from the email.

## What the template needs

The copy of our Mutual NDA works as it is. The demo fills in the names of both parties, both signatories and all fields of the template, with the values from [`lib/terms.ts`](./lib/terms.ts). You can change the text of the copy in fynk. To use a template of your own instead, put its name into `TEMPLATE_NAME` in [`lib/nda.ts`](./lib/nda.ts): the demo finds the template by its exact name, and copies ours if there is none.

In both cases, make sure that the template has:

- two parties with a signature block each
- a value in `lib/terms.ts` for every mandatory field, under the exact name of the field
- no address in its text, or an `address` for that party, in the template or in `createNda()` in [`lib/nda.ts`](./lib/nda.ts)

fynk only checks this when a contract goes out. If something is missing, the form shows an error, and the log of the server says what fynk needs.

## How it works

| File                                               | What it does                                                      |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| [`lib/nda.ts`](./lib/nda.ts)                       | Everything that talks to fynk: create, look up, signing link, PDF |
| [`lib/terms.ts`](./lib/terms.ts)                   | What fills the blanks in the NDA, such as its term and the law    |
| [`app/actions.ts`](./app/actions.ts)               | Creates the contract when the form is sent                        |
| [`app/nda/page.tsx`](./app/nda/page.tsx)           | Shows the stage, and looks again when the visitor has signed      |
| [`app/nda/sign/route.ts`](./app/nda/sign/route.ts) | Leads the visitor to the signing page                             |
| [`app/nda/pdf/route.ts`](./app/nda/pdf/route.ts)   | Hands out the PDF once both sides have signed                     |

## Before you put it online

- Replace [`lib/limit.ts`](./lib/limit.ts) with a real rate limit and add a captcha. Otherwise anybody can make your account send emails.
- Whoever fills in the form can read the contract and download the signed PDF, also with the email address of somebody else. fynk checks the address with a one-time code before they sign. If only the person behind the address may see the contract, confirm the address before you create it.
- The contract belongs to the browser that created it, through a signed cookie. If visitors should find it again later, add a login.
- With more than a few visitors, use a [webhook](../../docs/guide.md#webhooks) instead of asking fynk for the stage.
- Put the terms of your company into [`lib/terms.ts`](./lib/terms.ts), and have a lawyer check the NDA.
