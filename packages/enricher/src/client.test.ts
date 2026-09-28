import {afterEach, describe, expect, it, jest} from '@jest/globals';
import {generateKeyPairSync} from 'node:crypto';
import {Parser, Quad} from 'n3';
import {DataFactory} from 'rdf-data-factory';
import {RdfStore} from 'rdf-stores';
import {nanopubId, NanopubClient} from './client';
import {nanopubAgentIri} from './definitions';

const DF = new DataFactory();

const registry = 'https://registry.example.org/np/';
const contributor = 'https://datahub.sawubona-commons.eu/id/0123456789abcdef';

const dctCreated = 'http://purl.org/dc/terms/created';
const dctCreator = 'http://purl.org/dc/terms/creator';
const npxSignedBy = 'http://purl.org/nanopub/x/signedBy';
const xsdDateTime = 'http://www.w3.org/2001/XMLSchema#dateTime';

// A key made for this test alone. Nothing it signs leaves the process.
const privateKey = generateKeyPairSync('rsa', {modulusLength: 2048})
  .privateKey.export({type: 'pkcs8', format: 'der'})
  .toString('base64');

/**
 * Runs the real client end to end, signing included, and returns what it
 * POSTed to the registry: the nanopublication exactly as the network would
 * receive it, after nanopub-js has signed it and minted its IRI.
 */
async function publishOne() {
  const posted: string[] = [];

  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (input: string | URL | Request, init) => {
      if (String(input) === registry && init?.method === 'POST') {
        posted.push(String(init.body));
        return new Response(null, {status: 201});
      }
      // Before signing, nanopub-js asks the network whether the key has been
      // introduced. Refusing that keeps the test offline; nanopub-js then
      // signs unchecked and says so on console.warn.
      throw new Error('This test does not go online');
    });
  jest.spyOn(console, 'warn').mockImplementation(() => {});

  const assertionStore = RdfStore.createDefault();
  assertionStore.addQuad(
    DF.quad(
      DF.blankNode(),
      DF.namedNode('http://www.w3.org/1999/02/22-rdf-syntax-ns#type'),
      DF.namedNode('http://www.w3.org/ns/oa#Annotation')
    )
  );

  const publicationStore = RdfStore.createDefault();
  publicationStore.addQuad(
    DF.quad(
      nanopubId,
      DF.namedNode('http://purl.org/dc/terms/license'),
      DF.namedNode('https://creativecommons.org/licenses/by/4.0/')
    )
  );

  const client = new NanopubClient({endpointUrl: registry, privateKey});
  const before = new Date();
  const {id} = await client.add({
    assertionStore,
    publicationStore,
    creator: {id: contributor, name: 'Name of person'},
  });
  const after = new Date();

  expect(posted).toHaveLength(1);
  const quads: Quad[] = new Parser({format: 'application/trig'}).parse(
    posted[0]
  );

  // The publication info statements about the nanopublication itself, under
  // the IRI nanopub-js minted for it.
  const about = (predicate: string) =>
    quads.filter(
      q =>
        q.subject.value === id &&
        q.predicate.value === predicate &&
        q.graph.value === `${id}/pubinfo`
    );

  return {id, before, after, quads, about};
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('add', () => {
  it('publishes under an IRI minted from the signed content', async () => {
    const {id} = await publishOne();

    expect(id).toMatch(/^https:\/\/w3id\.org\/np\/RA[\w-]{43}$/);
  });

  it('states when the nanopublication was made', async () => {
    const {before, after, about} = await publishOne();

    const created = about(dctCreated);
    expect(created).toHaveLength(1);

    const [{object}] = created;
    expect(object.termType).toBe('Literal');
    expect(object.termType === 'Literal' && object.datatype.value).toBe(
      xsdDateTime
    );
    // The form the Colonial Collections nanopubs carry, e.g.
    // "2026-06-09T14:31:28.488Z": UTC, to the millisecond.
    expect(object.value).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);

    const time = new Date(object.value).getTime();
    expect(time).toBeGreaterThanOrEqual(before.getTime());
    expect(time).toBeLessThanOrEqual(after.getTime());
  });

  it('names the contributor as its creator', async () => {
    const {about} = await publishOne();

    const creators = about(dctCreator);
    expect(creators.map(q => q.object.value)).toEqual([contributor]);
  });

  it('is signed by the bot, not by the contributor', async () => {
    const {quads} = await publishOne();

    const signers = quads.filter(q => q.predicate.value === npxSignedBy);
    expect(signers.map(q => q.object.value)).toEqual([nanopubAgentIri]);
  });
});
