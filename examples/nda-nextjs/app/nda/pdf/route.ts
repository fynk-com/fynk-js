import { downloadNda, getNda } from '@/lib/nda';
import { getDocumentUuid } from '@/lib/session';

export async function GET() {
  const uuid = await getDocumentUuid();
  const document = uuid ? await getNda(uuid) : undefined;
  if (document?.stage !== 'done') return new Response('Not found', { status: 404 });

  const pdf = await downloadNda(document.uuid);
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="nda.pdf"',
      'Cache-Control': 'private, no-store',
    },
  });
}
