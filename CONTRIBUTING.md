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

1. The workflow "Update specification" looks for changes every morning and opens a pull request. You can also start it by hand, or replace `openapi.json` and run `npm run generate`.
2. Check the name of the new method in `api.md`. If it does not read well, add it to `NAMES` in `scripts/resources.ts`.
3. Add a call to `test/operations.test.ts`. The test fails until every operation has one.

## Examples

The examples use the package as you would install it, so build it first. `FYNK_BASE_URL` points them to another server.

```bash
npm run build
FYNK_TOKEN=... node examples/quickstart.mts
```

The demo apps in `examples/dpa-nextjs` and `examples/nda-nextjs` are projects of their own. To run one with your local changes:

```bash
npm pack
cd examples/nda-nextjs
npm install --no-save ../../fynk-sdk-*.tgz
npm run dev
```

An example must not send a contract unless the reader asks for it, for example with `--send`.

## Pull requests

We merge with "Squash and merge", so the title of the pull request becomes the commit and the line in the changelog. Start it with:

- `feat:` for something new
- `fix:` for a correction
- `docs:` for the README, the guide and `AGENTS.md`, which are part of the package
- `chore:` for everything that does not change the package
- `feat!:` or `fix!:` if people have to change their code

## Releases

All of these except `chore:` lead to a release. The workflow "Release" keeps a pull request open with the next version. Merging it creates the GitHub release and hands the package to npm. Nobody can install the version until an owner of the `@fynk` organisation approves it with 2FA, on npmjs.com or with `npm stage approve`. The workflow comments on the pull request when a version is waiting for that. If a release does not reach npm, start the workflow by hand with "Run workflow".

Setup, once:

1. Remove `"private": true` from `package.json`. Until then npm refuses to publish the package.
2. Publish version 0.1.0 by hand: `npm stage publish --access public`, then approve it.
3. Create the GitHub release `v0.1.0` from the same commit. The workflow counts the next version from there.
4. npm: add a trusted publisher for this repository with the workflow `release.yml` and the environment `npm`. Do this shortly before the next release: npm removes it again if nothing was published with it within two days. After the first release it stays.
5. GitHub: create the environment `npm`, and allow Actions to create pull requests.
6. GitHub: set the Actions variable `RELEASES_ENABLED` to `true`.
