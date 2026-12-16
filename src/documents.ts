import {
  type CreateDocumentFromPdfRequest,
  type DocumentDetailResource,
  DocumentsApi,
  type SignedUploadUrlResource,
} from './generated/resources.gen.js';
import type { Http, RequestOptions } from './http.js';

export interface CreateFromPdfFileRequest
  extends Omit<CreateDocumentFromPdfRequest, 'file_upload_uuid' | 'initial_stage'> {
  /** The content of the PDF, e.g. `await readFile('contract.pdf')`. */
  file: Blob | ArrayBuffer | Uint8Array;
  /** `draft` (the default) for a document that still has to be signed, `done` to store one that is already signed. */
  initial_stage?: CreateDocumentFromPdfRequest['initial_stage'];
}

export class Documents extends DocumentsApi {
  readonly #http: Http;

  constructor(http: Http) {
    super(http);
    this.#http = http;
  }

  /**
   * Create document from a PDF file
   *
   * Uploads the PDF and creates a document from it. This combines the three requests described in
   * [How to create a document from a PDF file](https://app.fynk.com/v1/docs#/#how-to-create-a-document-from-a-pdf-file).
   *
   * Requires an API token with the **Document Manager** role. The PDF can have at most 250 pages.
   */
  async createFromPdfFile(
    { file, initial_stage = 'draft', ...body }: CreateFromPdfFileRequest,
    options?: RequestOptions,
  ): Promise<DocumentDetailResource> {
    const upload = await this.#http.request<SignedUploadUrlResource>('POST', '/file-uploads/document-pdf', options);

    const form = new FormData();
    for (const [name, value] of Object.entries(upload.fields)) {
      form.append(name, value);
    }
    // The storage ignores every field after the file, so it has to be the last one.
    form.append('file', new Blob([file as Blob], { type: 'application/pdf' }));
    await this.#http.upload(upload.url, form, options);

    return this.createFromPdf({ ...body, initial_stage, file_upload_uuid: upload.uuid }, options);
  }
}
