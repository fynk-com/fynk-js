/**
 * Installs the packed package into an empty project outside of this folder and checks it there, once with `import` and
 * once with `require`. Takes the path of a tarball, or packs one if there is none.
 *
 * Plain JavaScript without dependencies, so that it also runs with Node 20.
 */
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { startMockServer } from '../test/mock-server.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const project = await mkdtemp(join(tmpdir(), 'fynk-sdk-'));
const server = await startMockServer();

try {
  const tarball = process.argv[2] ? resolve(process.argv[2]) : await pack();
  await writeFile(join(project, 'package.json'), '{ "private": true }');
  await run('npm', ['install', '--no-audit', '--no-fund', tarball], project);
  await copyFile(join(root, 'test/package/checks.cjs'), join(project, 'checks.cjs'));

  const imported = "import * as sdk from '@fynk/sdk'; import check from './checks.cjs'; await check(sdk);";
  await run('node', ['--input-type=module', '--eval', imported], project);
  await run('node', ['--eval', "require('./checks.cjs')(require('@fynk/sdk'))"], project);
  console.log(`The package works with import and require in Node ${process.version}`);
} finally {
  server.close();
  await rm(project, { recursive: true });
}

async function pack() {
  await run('npm', ['pack', '--pack-destination', project], root);
  const tarball = (await readdir(project)).find((name) => name.endsWith('.tgz'));
  return join(project, tarball ?? '');
}

/**
 * @param {string} command
 * @param {string[]} args
 * @param {string} cwd
 */
async function run(command, args, cwd) {
  const env = { ...process.env, FYNK_TOKEN: 'secret-token', FYNK_BASE_URL: server.baseUrl };
  await promisify(execFile)(command, args, { cwd, env });
}
