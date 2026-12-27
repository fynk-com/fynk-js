import { downloadDpa, getDpa } from '@/lib/dpa';
import { readSession } from '@/lib/session';

export async function GET() {
  const session = await readSession();
  const dpa = session && (await getDpa(session));
  if (!session || !dpa?.isSigned) return new Response('Not found', { status: 404 });

  const pdf = await downloadDpa(session);
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="dpa.pdf"',
      'Cache-Control': 'private, no-store',
    },
  });
}
