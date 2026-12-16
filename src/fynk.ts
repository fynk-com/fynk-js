import { Documents } from './documents.js';
import { FynkError } from './errors.js';
import { API_VERSION, BASE_URL, RootApi } from './generated/resources.gen.js';
import { Http } from './http.js';

export interface FynkOptions {
  /** Your API token. Defaults to the environment variable `FYNK_TOKEN`. */
  token?: string | undefined;
  /** Defaults to `https://app.fynk.com/v1/api`. */
  baseUrl?: string | undefined;
  /** The `Fynk-Api-Version` to request. Defaults to the version this SDK was made for, which its types describe. */
  apiVersion?: string | undefined;
  /** Used instead of the global `fetch`, e.g. to go through a proxy or to log requests. */
  fetch?: typeof fetch | undefined;
  /** How often a failed request is repeated, if that is safe. Defaults to 2. */
  maxRetries?: number | undefined;
}

/**
 * The fynk API. For servers only: anyone who has the token can read and change the documents in your account.
 *
 * @example
 * const fynk = new Fynk({ token: process.env.FYNK_TOKEN });
 * const { data: templates } = await fynk.templates.list();
 */
export class Fynk extends RootApi {
  override readonly documents: Documents;

  constructor(options: FynkOptions = {}) {
    const token = (options.token ?? process.env.FYNK_TOKEN)?.trim();
    if (!token) {
      throw new FynkError(
        'The API token is missing. Pass it as `new Fynk({ token })` or set the environment variable FYNK_TOKEN. ' +
          'The owner of your fynk account can create one at https://app.fynk.com/account-settings/integrations/api',
      );
    }

    const baseUrl = options.baseUrl ?? BASE_URL;
    if (!URL.canParse(baseUrl)) {
      throw new FynkError(`The base URL is not a valid URL: ${baseUrl}`);
    }

    const http = new Http({
      token,
      baseUrl: baseUrl.replace(/\/+$/, ''),
      apiVersion: options.apiVersion ?? API_VERSION,
      maxRetries: options.maxRetries ?? 2,
      fetch: options.fetch,
    });
    super(http);
    this.documents = new Documents(http);
  }
}
