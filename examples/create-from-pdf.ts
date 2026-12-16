/**
 * Uploads a PDF and creates a draft document from it.
 *
 *   FYNK_TOKEN=... node examples/create-from-pdf.ts contract.pdf
 */
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { Fynk } from '@fynk/sdk';

const [path] = process.argv.slice(2);
if (!path) throw new Error('Usage: node examples/create-from-pdf.ts <file>');

const fynk = new Fynk({ baseUrl: process.env.FYNK_BASE_URL });

const document = await fynk.documents.createFromPdfFile({
  file: await readFile(path),
  file_name: basename(path),
});
console.log(`Created ${document.name} (${document.uuid}), stage: ${document.stage}`);
