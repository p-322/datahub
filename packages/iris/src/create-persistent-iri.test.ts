import {createPersistentIri} from './create-persistent-iri';
import {describe, expect, it} from '@jest/globals';

const prefix = 'https://datahub.example.org/id/';

describe('createPersistentIri', () => {
  it('returns a persistent IRI that starts with the prefix it is given', () => {
    expect(createPersistentIri(prefix)).toMatch(
      /^https:\/\/datahub\.example\.org\/id\/[0-9a-f]{32}$/
    );
  });

  it('returns a different IRI each time', () => {
    expect(createPersistentIri(prefix)).not.toEqual(
      createPersistentIri(prefix)
    );
  });
});
