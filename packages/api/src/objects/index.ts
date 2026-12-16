import {
  GetByIdOptions,
  GetByIdsOptions,
  HeritageObjectFetcher,
} from './fetcher';
import {HeritageObjectSearcher, SearchOptions} from './searcher';
import {z} from 'zod';

// Re-export definitions for ease of use in consuming apps
export * from './definitions';

// Everything comes from the Elasticsearch alias (search, get, mget);
// there is no SPARQL endpoint any more.
const constructorOptionsSchema = z.object({
  elasticSearchEndpointUrl: z.string(),
});

export type HeritageObjectsConstructorOptions = z.infer<
  typeof constructorOptionsSchema
>;

export class HeritageObjects {
  private readonly heritageObjectFetcher: HeritageObjectFetcher;
  private readonly heritageObjectSearcher: HeritageObjectSearcher;

  constructor(options: HeritageObjectsConstructorOptions) {
    const opts = constructorOptionsSchema.parse(options);

    this.heritageObjectFetcher = new HeritageObjectFetcher({
      endpointUrl: opts.elasticSearchEndpointUrl,
    });
    this.heritageObjectSearcher = new HeritageObjectSearcher({
      endpointUrl: opts.elasticSearchEndpointUrl,
    });
  }

  async getById(options: GetByIdOptions) {
    return this.heritageObjectFetcher.getById(options);
  }

  async getByIds(options: GetByIdsOptions) {
    return this.heritageObjectFetcher.getByIds(options);
  }

  async facetValuesStartingWith(
    options: Parameters<HeritageObjectSearcher['facetValuesStartingWith']>[0]
  ) {
    return this.heritageObjectSearcher.facetValuesStartingWith(options);
  }

  async facetValuesUnder(
    options: Parameters<HeritageObjectSearcher['facetValuesUnder']>[0]
  ) {
    return this.heritageObjectSearcher.facetValuesUnder(options);
  }

  async documentsForExport(
    options: Parameters<HeritageObjectSearcher['documentsForExport']>[0]
  ) {
    return this.heritageObjectSearcher.documentsForExport(options);
  }

  async overviewPlaces(
    options: Parameters<HeritageObjectSearcher['overviewPlaces']>[0]
  ) {
    return this.heritageObjectSearcher.overviewPlaces(options);
  }

  async overviewSteps(
    options: Parameters<HeritageObjectSearcher['overviewSteps']>[0]
  ) {
    return this.heritageObjectSearcher.overviewSteps(options);
  }

  async idsOfSearch(
    options: Parameters<HeritageObjectSearcher['idsOfSearch']>[0]
  ) {
    return this.heritageObjectSearcher.idsOfSearch(options);
  }

  async allIdsOfSearch(
    options: Parameters<HeritageObjectSearcher['allIdsOfSearch']>[0]
  ) {
    return this.heritageObjectSearcher.allIdsOfSearch(options);
  }

  async collectionDating(
    options?: Parameters<HeritageObjectSearcher['collectionDating']>[0]
  ) {
    return this.heritageObjectSearcher.collectionDating(options);
  }

  async search(options?: SearchOptions) {
    return this.heritageObjectSearcher.search(options);
  }
}
