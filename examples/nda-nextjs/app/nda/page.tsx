import { redirect } from 'next/navigation';
import { getNda } from '@/lib/nda';
import { getDocumentUuid } from '@/lib/session';
import { AutoRefresh } from './auto-refresh';

export default async function Page() {
  const uuid = await getDocumentUuid();
  const document = uuid ? await getNda(uuid) : undefined;
  if (!document) redirect('/');

  if (document.stage === 'done') {
    return (
      <section className="card done">
        <div className="seal" aria-hidden="true">
          ✓
        </div>
        <h1>Signed</h1>
        <p className="lead">Both sides have signed. Your copy is ready.</p>
        <a className="button" href="/nda/pdf">
          Download the PDF
        </a>
      </section>
    );
  }

  return (
    <section className="card">
      <p className="eyebrow">Your contract is ready</p>
      <h1>{document.name}</h1>
      <ol className="steps">
        <li className="complete">Contract created</li>
        <li className="current">Waiting for both signatures</li>
        <li>Signed PDF</li>
      </ol>
      <form action="/nda/sign" method="post" target="_blank" rel="noopener">
        <button type="submit">Read and sign</button>
      </form>
      <p className="hint">The contract opens in a new tab. This page updates by itself.</p>
      <AutoRefresh />
    </section>
  );
}
