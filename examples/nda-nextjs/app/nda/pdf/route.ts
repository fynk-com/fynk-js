import { downloadNda, getNda } from '@/lib/nda';
import { readSession } from '@/lib/session';

export async function GET() {
  const session = await readSession();
  const nda = session && (await getNda(session));
  if (!session || !nda?.isSigned) return new Response('Not found', { status: 404 });

  const pdf = await downloadNda(session);
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="nda.pdf"',
      'Cache-Control': 'private, no-store',
    },
  });
}
