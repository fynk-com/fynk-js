/**
 * Downloads the PDF of every finished document that matches a search into the current folder.
 *
 *   FYNK_TOKEN=... node examples/download-signed.ts "Employment Contract"
 */
import { writeFile } from 'node:fs/promises';
import { Fynk } from '@fynk/sdk';

const [query] = process.argv.slice(2);
if (!query) throw new Error('Usage: node examples/download-signed.ts <search>');

const fynk = new Fynk({ baseUrl: process.env.FYNK_BASE_URL });

for await (const document of fynk.documents.list({ filter: { query, stages: ['done'] } })) {
  const pdf = await fynk.documents.pdf.download(document.uuid);
  await writeFile(`${document.uuid}.pdf`, pdf);
  console.log(`${document.uuid}.pdf: ${document.name}`);
}
