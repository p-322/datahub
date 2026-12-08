// The field in the index each facet counts on, and that a ticked value or a
// chip for that facet searches. A localized field takes the interface
// language as a last part.
export const facetFields = {
  types: {field: 'facets.typesPath', localized: true},
  subjects: {field: 'facets.subjectsPath', localized: true},
  locations: {field: 'facets.locationsCreatedPath', localized: true},
  materials: {field: 'facets.materialsPath', localized: true},
  cultures: {field: 'facets.culturesPath', localized: true},
  placesDepicted: {field: 'facets.placesDepicted', localized: true},
  creators: {field: 'facets.creators', localized: false},
  publishers: {field: 'facets.publisher', localized: true},
  // Derived from the EDTF statement at index time; see packages/api/src/edtf.ts.
  centuries: {field: 'facets.centuries', localized: false},
  decades: {field: 'facets.decades', localized: false},
  datePrecision: {field: 'facets.datePrecision', localized: false},
  dateOpenness: {field: 'facets.dateOpenness', localized: false},
} as const;

export type FacetName = keyof typeof facetFields;

export function facetField(name: FacetName, locale: 'en' | 'nl') {
  const {field, localized} = facetFields[name];
  return localized ? `${field}.${locale}` : field;
}
