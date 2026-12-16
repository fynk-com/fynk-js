/** The base class of every error this SDK throws itself. */
export class FynkError extends Error {
  override name = 'FynkError';
}

/** The API could not be reached, or the connection broke before the response was complete. */
export class FynkConnectionError extends FynkError {
  override name = 'FynkConnectionError';
}

/** The signature of a webhook request is missing, wrong or too old. */
export class FynkWebhookError extends FynkError {
  override name = 'FynkWebhookError';
}

/** The API answered with an error status. */
export class FynkApiError extends FynkError {
  override name = 'FynkApiError';

  readonly status: number;
  /** The API's `error_type`, e.g. `mandatory_dynamic_field_without_value`. Not every error has one. */
  readonly errorType: string | undefined;
  /** Messages per field of the request, e.g. `{ template_uuid: ['The template uuid field is required.'] }`. */
  readonly validationErrors: Record<string, string[]>;
  /** The response body: parsed if it is JSON, otherwise the text. */
  readonly body: unknown;
  readonly headers: Headers;
  /** The method and URL of the request that failed. */
  readonly request: string;

  constructor(request: string, response: Response, text: string) {
    const body = parseJson(text) ?? text;
    const { message, error_type, errors } = body as { message?: string; error_type?: string; errors?: object };

    super(message || `The request failed with status ${response.status}`);
    this.status = response.status;
    this.errorType = error_type;
    this.validationErrors = { ...errors } as Record<string, string[]>;
    this.body = body;
    this.headers = response.headers;
    this.request = request;
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
