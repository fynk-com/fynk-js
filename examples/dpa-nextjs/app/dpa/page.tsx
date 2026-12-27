import { redirect } from 'next/navigation';
import { getDpa } from '@/lib/dpa';
import { readSession } from '@/lib/session';
import { AutoRefresh } from './auto-refresh';

export default async function Page() {
  const session = await readSession();
  const dpa = session && (await getDpa(session));
  if (!dpa) redirect('/');

  if (dpa.isSigned) {
    return (
      <section className="card done">
        <div className="seal" aria-hidden="true">
          ✓
        </div>
        <h1>Signed</h1>
        <p className="lead">Both sides have signed. Your copy is ready.</p>
        <a className="button" href="/dpa/pdf">
          Download the PDF
        </a>
      </section>
    );
  }

  return (
    <section className="card">
      <p className="eyebrow">Your contract is ready</p>
      <h1>{dpa.name}</h1>
      <ol className="steps">
        <li className="complete">Signed by us</li>
        <li className="current">Waiting for your signature</li>
        <li>Signed PDF</li>
      </ol>
      {dpa.hasSigningLink ? (
        <>
          <form action="/dpa/sign" method="post" target="_blank" rel="noopener">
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
