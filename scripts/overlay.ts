/**
 * Adjusts the spec in memory before code is generated from it. `openapi.json` itself stays as the API publishes it.
 *
 * `corrections` work around mistakes in the spec. Each one reports when the spec no longer needs it, so it can be
 * deleted. The other functions make the result more natural to use in TypeScript and apply to every operation.
 */

// biome-ignore lint/suspicious/noExplicitAny: an OpenAPI document is untyped JSON here
export type Json = any;

export const DOCS_URL = 'https://app.fynk.com/v1/docs';

const REQUEST_VALUE = {
  anyOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }, { type: 'array', items: {} }, { type: 'null' }],
};

interface Correction {
  reason: string;
  /** Returns false if the spec is already right. */
  apply(schemas: Json, spec: Json): boolean;
}

const corrections: Correction[] = [
  {
    reason: 'A number field takes JSON numbers, but `value` does not list them',
    apply(schemas) {
      const changes = schemas.BulkUpdateMetadataValueRequest.properties.changes.items.properties;
      const holders: [Json, string][] = [
        [schemas.UpdateDynamicFieldRequest.properties, 'value'],
        [schemas.StoreMetadataValueRequest.properties, 'value'],
        [schemas.UpdateMetadataValueRequest.properties, 'value'],
        [schemas.BulkUpdateDynamicFieldRequest.properties.values, 'additionalProperties'],
        [schemas.CreateDocumentFromTemplateRequest.properties.dynamic_field_values, 'additionalProperties'],
        [changes, 'value'],
      ];
      const wrong = holders.filter(([holder, key]) => !JSON.stringify(holder[key]).includes('"number"'));
      for (const [holder, key] of wrong) {
        const { type: _, anyOf: __, ...annotations } = holder[key];
        holder[key] = { ...annotations, ...REQUEST_VALUE };
      }
      return wrong.length > 0;
    },
  },
  {
    reason: 'A metadata value needs `metadata_uuid`, and a bulk update without `changes` does nothing',
    apply: (schemas) =>
      [
        addRequired(schemas.StoreMetadataValueRequest, 'metadata_uuid'),
        addRequired(schemas.BulkUpdateMetadataValueRequest, 'changes'),
      ].some(Boolean),
  },
  {
    reason: 'The template and the type of a document are null when it has none',
    apply: (schemas) =>
      [
        makeNullable(schemas.DocumentDetailResource.properties.template_uuid),
        makeNullable(schemas.DocumentDetailResource.properties.document_type_uuid),
        makeNullable(schemas.DocumentMinimalResource.properties.template_uuid),
      ].some(Boolean),
  },
  {
    reason: '`initial_stage` of create-from-pdf only takes two values',
    apply: (schemas) => addEnum(schemas.CreateDocumentFromPdfRequest.properties.initial_stage, ['draft', 'done']),
  },
  {
    reason: 'The query parameters of the document list are all typed as strings',
    apply(_, spec) {
      const parameters: Json[] = spec.paths['/documents'].get.parameters;
      const find = (name: string) => parameters.find((parameter) => parameter.name === name);
      const page = find('page');
      const perPage = find('per_page');
      const wrong = page.schema.type === 'string';
      page.schema = { type: 'integer', minimum: 1 };
      perPage.schema = { type: 'integer', minimum: 1, maximum: 100 };
      addEnum(find('sort_direction').schema, ['asc', 'desc']);
      addEnum(find('filter[discussions]').schema, ['has_any', 'has_open']);
      find('filter[stages]').schema.itemRef = '#/components/schemas/DocumentStage';
      find('filter[origins]').schema.itemRef = '#/components/schemas/DocumentOrigin';
      return wrong;
    },
  },
];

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

function filterSchema({ schema, description, example }: Json): Json {
  if (description?.startsWith('Comma-separated list')) {
    return { type: 'array', items: schema.itemRef ? { $ref: schema.itemRef } : { type: 'string' } };
  }
  const values: string[] = schema.enum ?? [example];
  if (values.every((value) => value === 'true' || value === 'false')) {
    // Some filters reject "false".
    return schema.enum?.length === 1 ? { type: 'boolean', const: true } : { type: 'boolean' };
  }
  return schema;
}

function addRequired(schema: Json, property: string): boolean {
  if (schema.required?.includes(property)) return false;
  schema.required = [...(schema.required ?? []), property];
  return true;
}

function makeNullable(schema: Json): boolean {
  if (schema.type !== 'string') return false;
  schema.type = ['string', 'null'];
  return true;
}

function addEnum(schema: Json, values: string[]): boolean {
  if (schema.enum) return false;
  schema.enum = values;
  return true;
}
