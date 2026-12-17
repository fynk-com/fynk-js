export interface Page<T> {
  data: T[];
  links: {
    first: string | null;
    last: string | null;
    prev: string | null;
    next: string | null;
  };
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    /** Number of items on all pages together. */
    total: number;
    /** Position of the first item of this page, starting from 1. */
    from: number | null;
    /** Position of the last item of this page. */
    to: number | null;
    path: string | null;
  };
}

// biome-ignore lint/suspicious/noExplicitAny: the same type as in Promise
type OnRejected<T> = (reason: any) => T | PromiseLike<T>;

/**
 * A list that is loaded page by page. Nothing is requested until you use it:
 *
 * - `for await (const item of list)` goes through all items and loads further pages as needed.
 * - `await list` gives you one page, with `data` and `meta`.
 */
export class PagedList<T> implements PromiseLike<Page<T>>, AsyncIterable<T> {
  readonly #fetchPage: (page?: number) => Promise<Page<T>>;
  #firstPage: Promise<Page<T>> | undefined;

  constructor(fetchPage: (page?: number) => Promise<Page<T>>) {
    this.#fetchPage = fetchPage;
  }

  // biome-ignore lint/suspicious/noThenProperty: this is what makes the list awaitable
  then<Result = Page<T>, Failure = never>(
    onFulfilled?: ((page: Page<T>) => Result | PromiseLike<Result>) | null,
    onRejected?: OnRejected<Failure> | null,
  ): Promise<Result | Failure> {
    this.#firstPage ??= this.#fetchPage();
    return this.#firstPage.then(onFulfilled, onRejected);
  }

  catch<Failure = never>(onRejected?: OnRejected<Failure> | null): Promise<Page<T> | Failure> {
    return this.then(undefined, onRejected);
  }

  finally(onFinally?: (() => void) | null): Promise<Page<T>> {
    return this.then().finally(onFinally);
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    let page: Page<T> = await this;
    yield* page.data;
    while (page.meta.current_page < page.meta.last_page) {
      page = await this.#fetchPage(page.meta.current_page + 1);
      yield* page.data;
    }
  }
}
