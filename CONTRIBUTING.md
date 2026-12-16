# Contributing

You need Node 24. Node 20 is only supported for using the package.

```bash
npm ci
npm run check
```

## How it is built

| Path                   | Content                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| `openapi.json`         | The API specification. Everything in `src/generated` comes from it.                       |
| `scripts/overlay.ts`   | Corrects mistakes in the specification and makes filters easier to use                    |
| `scripts/resources.ts` | Generates the classes behind `fynk.documents.…` and `api.md`                              |
| `src/generated`        | The result. The types are made by [Hey API](https://heyapi.dev). Do not edit this folder. |
| `src`                  | The client: requests, retries, errors, pagination, PDF upload and webhooks                |

After a change to `openapi.json` or `scripts`, run `npm run generate` and commit the result. CI fails if it does not match.

TypeScript stays at 5.9, because Hey API 0.99 does not work with version 7.

## A new operation in the API

1. Start the workflow "Update specification", which opens a pull request. Or replace `openapi.json` and run `npm run generate`.
2. Check the name of the new method in `api.md`. If it does not read well, add it to `NAMES` in `scripts/resources.ts`.
3. Add a call to `test/operations.test.ts`. The test fails until every operation has one.

## Examples

The examples use the package as you would install it, so build it first. `FYNK_BASE_URL` points them to another server.

```bash
npm run build
FYNK_TOKEN=... node examples/create-from-template.ts <template-uuid> <email>
```

## Releases

There is no release workflow yet. `"private": true` in `package.json` keeps npm from publishing the package.
