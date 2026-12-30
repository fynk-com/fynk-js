# Demo: customers sign your DPA on their own

A customer fills in a form, signs your data processing agreement and downloads the signed PDF. Your side has signed the template in advance, so nobody in your company has to do anything. Built with Next.js and [@fynk/sdk](https://github.com/fynk-com/fynk-js).

## Prepare the contract

You do this once, in fynk. You need a [fynk account](https://app.fynk.com/register): the API and pre-signed templates are part of the 14-day trial and of the Business and Pro plans.

1. Add a DPA template to your account, for example [ours](https://fynk.com/en/templates/data-processing-agreement/), or use your own.
2. Fill in everything that is the same for all customers, see [below](#what-the-template-needs).
3. Make yourself the signatory of your party, and [pre-sign the template](https://help.fynk.com/en/articles/0838468-pre-sign-templates). Do this last, because it locks the text, the fields and the parties. If you forgot something, remove your signature, add it and pre-sign again.

### What the template needs

fynk only checks this when a contract goes out. If something is missing, the form shows an error, and the log of the server says what fynk needs. For [our template](https://fynk.com/en/templates/data-processing-agreement/), this is the list:

- **Your company:** the name and the address of the party `Provider`. The text shows both.
- **Fields to fill in:** `Agreement`, `Service`, `Provider contact person`, `Provider Security Contact` and `Governing Member State`.
- **Fields to check:** these already have a value, but it may not fit your service. In `Approved Subprocessors`, replace `[link]` with the address of your list. The others are `Categories of Personal Data`, `Categories of Data Subjects`, `Special Category Data`, `Nature of Processing`, `Frequency of Transfer`, `Technical and organizational measures`, `Security Policy`, `Customer role`, `UK jurisdiction` and `CCPA service provider`.
- **Leave empty:** the name, the address and the signatory of the party `Customer`, and the field `Customer contact person`. The demo fills them in.

For your own template, the same rules apply: two parties with a signature block each, your side complete, the side of the customer empty. If other fields differ per customer, mark them as mandatory and add them to `getValues()` in [`lib/dpa.ts`](./lib/dpa.ts).

## Run it

Create an [API token](https://app.fynk.com/account-settings/integrations/api) with the roles Document Reader, Document Manager and Template Reader.

```bash
cp .env.example .env.local # and fill in both values
npm install
npm run dev
```

Open http://localhost:3000.

> This sends real contracts. fynk emails the address in the form, so use one of your own. Take one that is not a user of your fynk account, for example `you+customer@your-company.com`: only such people get a signing link, users of your account sign from the email.

## How it works

| File                                               | What it does                                                      |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| [`lib/dpa.ts`](./lib/dpa.ts)                       | Everything that talks to fynk: create, look up, signing link, PDF |
| [`app/actions.ts`](./app/actions.ts)               | Creates the contract when the form is sent                        |
| [`app/dpa/page.tsx`](./app/dpa/page.tsx)           | Shows the stage, and looks again when the customer has signed     |
| [`app/dpa/sign/route.ts`](./app/dpa/sign/route.ts) | Leads the customer to the signing page                            |
| [`app/dpa/pdf/route.ts`](./app/dpa/pdf/route.ts)   | Hands out the PDF once the customer has signed                    |

## Before you put it online

- Replace [`lib/limit.ts`](./lib/limit.ts) with a real rate limit and add a captcha, or put the form behind your login. Otherwise anybody can make your account send emails.
- Whoever fills in the form can read the contract and, once it is signed, download the PDF with both signatures, also with the email address of somebody else. fynk checks the address with a one-time code before they sign, but the demo does not check it. If only the customer should see the contract and the PDF, confirm the address before you create the contract.
- The demo does not store that the customer ticked the box. Save it with the time and the UUID of the contract.
- The contract belongs to the browser that created it, through a signed cookie. If customers should find it again later, store its UUID with their account.
- With more than a few customers, use a [webhook](../../docs/guide.md#webhooks) instead of asking fynk for the stage.
- Have a lawyer check the DPA before you sign the template.
- A signed DPA does not change when you change the template. If you add a subprocessor, tell your existing customers yourself.
