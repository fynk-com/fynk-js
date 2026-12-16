import { expect, test } from 'vitest';
import { FynkApiError, FynkError } from '../src/index.ts';
import { createFynk, server, UUID, useMockServer } from './setup.ts';

useMockServer();

async function failWith(status: number, body: unknown) {
  server.reply('v1.documents.create-from-template', () => ({ status, body }));
  const error = await createFynk()
    .documents.createFromTemplate({ template_uuid: UUID })
    .catch((error) => error);
  expect(error).toBeInstanceOf(FynkApiError);
  expect(error).toBeInstanceOf(FynkError);
  return error as FynkApiError;
}

test('has the messages per field of a validation error', async () => {
  const body = {
    message: 'The template uuid field is required.',
    errors: { template_uuid: ['The template uuid field is required.'] },
  };
  const error = await failWith(422, body);
  expect(error).toMatchObject({
    name: 'FynkApiError',
    message: 'The template uuid field is required.',
    status: 422,
    errorType: undefined,
    validationErrors: { template_uuid: ['The template uuid field is required.'] },
    body,
    request: `POST ${server.baseUrl}/documents/create-from-template`,
  });
});

test('has the error type', async () => {
  const error = await failWith(409, {
    message: 'These mandatory dynamic fields have no value: Start date.',
    error_type: 'mandatory_dynamic_field_without_value',
  });
  expect(error.errorType).toBe('mandatory_dynamic_field_without_value');
  expect(error.validationErrors).toEqual({});
});

test.each(['<html>Bad Gateway</html>', '', 'null'])('works if the body is %j', async (body) => {
  const error = await failWith(502, body);
  expect(error.message).toBe('The request failed with status 502');
  expect(error.body).toBe(body);
});

test('does not contain the token', async () => {
  const error = await failWith(403, { message: 'Forbidden' });
  expect(JSON.stringify({ ...error, headers: [...error.headers] }) + error.stack).not.toContain('secret-token');
});
