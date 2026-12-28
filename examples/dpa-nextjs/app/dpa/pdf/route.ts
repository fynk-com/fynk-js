import { downloadDpa, getDpa } from '@/lib/dpa';
import { readSessionOfForm } from '@/lib/session';

/** A POST, so that the page can say which contract it shows without a UUID in the address. */
export async function POST(request: Request) {
  const session = await readSessionOfForm(request);
  const dpa = session && (await getDpa(session));
  if (!session || !dpa?.isSigned) return new Response(null, { status: 303, headers: { Location: '/dpa' } });

  const pdf = await downloadDpa(session);
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="dpa.pdf"',
      'Cache-Control': 'private, no-store',
    },
  });
}
