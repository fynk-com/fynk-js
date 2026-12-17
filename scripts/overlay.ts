/**
 * Adjusts the spec in memory before code is generated from it. `openapi.json` itself stays as the API publishes it.
 *
 * `corrections` work around mistakes in the spec. Each one reports when the spec no longer needs it, so it can be
 * deleted. The other functions make the result more natural to use in TypeScript and apply to every operation.
 */

// biome-ignore lint/suspicious/noExplicitAny: an OpenAPI document is untyped JSON here
export type Json = any;

export const DOCS_URL = 'https://app.fynk.com/v1/docs';

interface Correction {
  reason: string;
  /** Returns false if the spec is already right. */
  apply(schemas: Json, spec: Json): boolean;
}

const corrections: Correction[] = [
  {
    reason: 'A bulk update of metadata values without `changes` does nothing',
    apply: (schemas) => addRequired(schemas.BulkUpdateMetadataValueRequest, 'changes'),
  },
];

/** The values that a comma-separated list may contain, where the spec only names them in the description. */
const LIST_ITEMS: Record<string, string> = {
  'filter[stages]': '#/components/schemas/DocumentStage',
  'filter[origins]': '#/components/schemas/DocumentOrigin',
};

export function prepareSpec(source: Json): Json {
  const spec = absolutizeLinks(structuredClone(source));
  const schemas = spec.components.schemas;

  for (const operation of operations(spec)) {
    foldInlineBodyIntoSchema(operation, schemas);
  }
  for (const correction of corrections) {
    if (!correction.apply(schemas, spec)) {
      console.warn(`The spec no longer needs this correction, delete it from scripts/overlay.ts: ${correction.reason}`);
    }
  }
  for (const operation of operations(spec)) {
    groupFilters(operation);
  }

  return spec;
}

function operations(spec: Json): Json[] {
  return Object.values(spec.paths).flatMap((path: Json) => Object.values(path).filter((o: Json) => o.operationId));
}

/** Links in the spec are relative to the documentation page, which would be dead links in an editor. */
function absolutizeLinks(node: Json): Json {
  if (typeof node === 'string') return node.replaceAll('](/', `](${DOCS_URL}#/`);
  if (Array.isArray(node)) return node.map(absolutizeLinks);
  if (node && typeof node === 'object') {
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, absolutizeLinks(value)]));
  }
  return node;
}

/** Turns `allOf: [NamedRequest, { properties }]` into a plain reference, so each body has one named type. */
function foldInlineBodyIntoSchema(operation: Json, schemas: Json): void {
  const content = operation.requestBody?.content['application/json'];
  if (!content?.schema.allOf) return;

  const [{ $ref }, inline] = content.schema.allOf;
  const schema = schemas[$ref.split('/').pop()];
  schema.properties = { ...schema.properties, ...inline.properties };
  schema.required = [...new Set([...(schema.required ?? []), ...(inline.required ?? [])])];
  content.schema = { $ref };
}

/**
 * Replaces the `filter[name]` parameters with one `filter` object. Comma-separated lists become arrays, and the
 * strings "true" and "false" become booleans. `toQueryString()` in src/http.ts turns them back.
 */
function groupFilters(operation: Json): void {
  const parameters: Json[] = operation.parameters ?? [];
  const filters = parameters.filter((parameter) => parameter.name.startsWith('filter['));
  if (filters.length === 0) return;

  const properties = Object.fromEntries(
    filters.map((parameter) => {
      const description = parameter.description?.replace(/^Comma-separated list of/, 'List of');
      return [parameter.name.slice('filter['.length, -1), { ...filterSchema(parameter), description }];
    }),
  );
  // Documents can also be filtered by the values of any metadata field.
  const filtersByMetadata = operation.description?.includes('filter by the [metadata]');

  operation.parameters = [
    ...parameters.filter((parameter) => !filters.includes(parameter)),
    {
      name: 'filter',
      in: 'query',
      schema: { type: 'object', properties, ...(filtersByMetadata && { additionalProperties: { type: 'string' } }) },
    },
  ];
}

function filterSchema({ name, schema, description, example }: Json): Json {
  if (description?.startsWith('Comma-separated list')) {
    const $ref = LIST_ITEMS[name];
    return { type: 'array', items: $ref ? { $ref } : { type: 'string' } };
  }
  const allowed: string[] | undefined = schema.const === undefined ? schema.enum : [schema.const];
  const values = allowed ?? [example];
  if (values.every((value) => value === 'true' || value === 'false')) {
    // Some filters reject "false".
    return allowed?.length === 1 ? { type: 'boolean', const: true } : { type: 'boolean' };
  }
  return schema;
}

function addRequired(schema: Json, property: string): boolean {
  if (schema.required?.includes(property)) return false;
  schema.required = [...(schema.required ?? []), property];
  return true;
}
