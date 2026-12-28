import { redirect } from 'next/navigation';
import { getNda } from '@/lib/nda';
import { readSession } from '@/lib/session';
import { AutoRefresh } from './auto-refresh';

export default async function Page() {
  const session = await readSession();
  const nda = session && (await getNda(session));
  if (!nda) redirect('/');
  const shownContract = <input type="hidden" name="documentUuid" value={session.documentUuid} />;

  if (nda.isSigned) {
    return (
      <section className="card done">
        <div className="seal" aria-hidden="true">
          ✓
        </div>
        <h1>Signed</h1>
        <p className="lead">Both sides have signed. Your copy is ready.</p>
        <form action="/nda/pdf" method="post">
          {shownContract}
          <button type="submit">Download the PDF</button>
        </form>
      </section>
    );
  }

  return (
    <section className="card">
      <p className="eyebrow">Your contract is ready</p>
      <h1>{nda.name}</h1>
      <ol className="steps">
        <li className="complete">Contract created</li>
        <li className="current">Waiting for both signatures</li>
        <li>Signed PDF</li>
      </ol>
      {nda.hasSigningLink ? (
        <>
          <form action="/nda/sign" method="post" target="_blank" rel="noopener">
            {shownContract}
            <button type="submit">Read and sign</button>
          </form>
          <p className="hint">The contract opens in a new tab. This page updates by itself.</p>
        </>
      ) : (
        <p className="hint">We have sent you the contract by email. This page updates by itself.</p>
      )}
      <AutoRefresh />
    </section>
  );
}
