import {HeritageObjects} from '@p-322/api';
import {env} from 'node:process';

// SEARCH_ENDPOINT_URL is the Elasticsearch alias base URL
// (http://<host>:9200/<alias>); everything object-related reads from it.
const heritageObjects = new HeritageObjects({
  elasticSearchEndpointUrl: env.SEARCH_ENDPOINT_URL as string,
});

export default heritageObjects;
