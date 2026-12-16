/**
 * Receives webhooks and checks that they come from fynk. For a local test, make the port reachable with a tunnel and
 * add its URL at https://app.fynk.com/account-settings/webhook-targets, where you also find the signing secret.
 *
 *   FYNK_WEBHOOK_SECRET=whsec_... node examples/webhook-server.ts
 */
import { createServer } from 'node:http';
import { buffer } from 'node:stream/consumers';
import { FynkWebhookError, verifyWebhook } from '@fynk/sdk';

const secret = process.env.FYNK_WEBHOOK_SECRET;
if (!secret) throw new Error('Set FYNK_WEBHOOK_SECRET');

const server = createServer(async (request, response) => {
  try {
    const { events } = verifyWebhook({
      body: await buffer(request),
      headers: request.headers,
      url: request.url,
      secret,
    });
    for (const event of events) {
      console.log(event.timestamp, event.type, event.data.document.name);
    }
    response.writeHead(204).end();
  } catch (error) {
    if (!(error instanceof FynkWebhookError)) throw error;
    console.error(error.message);
    response.writeHead(400).end();
  }
});

server.listen(process.env.PORT ?? 3000, () => console.log('Waiting for webhooks', server.address()));
