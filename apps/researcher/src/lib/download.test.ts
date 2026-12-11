import {describe, expect, it, jest} from '@jest/globals';
import {createTranslator} from 'next-intl';
import {strFromU8, unzipSync} from 'fflate';
import {Chip} from '@p-322/api';
import {objectDocumentSchema} from '@p-322/api/src/index-documents';
import en from '@/messages/en/messages.json';
import nl from '@/messages/nl/messages.json';
import {buildDownload, downloadMax} from './download';
import {encodeRouteSegment} from './clerk-route-segment-transformer';

// The download of a search (spec agreed with the owner on 2026-12-11): a zip
// per format, CSV, Excel or JSON, each with a README; at most 10,000
// objects; in the language the user browses in.

const hat = objectDocumentSchema.parse({
  id: 'https://data.example.org/objects/1',
  object: {
    id: 'https://data.example.org/objects/1',
    identifier: 'RV-1234-5',
    name: {en: 'Hat', nl: 'Hoed'},
    dateCreated: {edtf: '1887~'},
  },
  events: [
    {id: 'https://data.example.org/objects/1/events/1', type: 'acquisition'},
  ],
});

const chips: Chip[] = [
  {kind: 'text', text: 'hoed', join: 'and', negated: false},
];

function download(
  format: 'csv' | 'xlsx' | 'json',
  options: {locale?: 'en' | 'nl'; total?: number} = {}
) {
  const locale = options.locale ?? 'en';
  const documents = jest.fn(async (max: number) => {
    void max;
    const total = options.total ?? 1;
    return {total, documents: total > downloadMax ? undefined : [hat]};
  });
  const result = buildDownload({
    format,
    chips,
    locale,
    documents,
    address: 'https://datahub.example.org/en/objects?q=abc',
    siteUrl: 'https://datahub.example.org',
    now: new Date('2026-12-11T15:30:00Z'),
    t: createTranslator({
      locale,
      messages: locale === 'en' ? en : nl,
    }) as never,
    searchInWords: () => 'hoed',
  });
  return {result, documents};
}

async function files(format: 'csv' | 'xlsx' | 'json', locale?: 'en' | 'nl') {
  const result = await download(format, {locale}).result;
  if (!('bytes' in result)) throw new Error('no download');
  return {filename: result.filename, files: unzipSync(result.bytes)};
}

describe('a download', () => {
  it.each([
    ['csv', ['README.txt', 'objects.csv', 'provenance.csv']],
    ['xlsx', ['README.txt', 'objects.xlsx']],
    ['json', ['README.txt', 'objects.json']],
  ] as ['csv' | 'xlsx' | 'json', string[]][])(
    'as %s: a zip with that format and a README',
    async (format, names) => {
      const {filename, files: zipped} = await files(format);
      expect(filename).toBe(`objects-2026-12-11-${format}.zip`);
      expect(Object.keys(zipped).sort()).toEqual(names);
    }
  );

  it('asks for at most 10,000 objects', async () => {
    const {documents, result} = download('csv');
    await result;
    expect(downloadMax).toBe(10000);
    expect(documents).toHaveBeenCalledWith(10000);
  });

  it('more than 10,000: no download, the number found', async () => {
    expect(await download('csv', {total: 23456}).result).toEqual({
      tooMany: 23456,
    });
  });

  it('links each object to its page on the site, as the site links to it', async () => {
    const csv = strFromU8((await files('csv')).files['objects.csv']);
    expect(csv).toContain(
      `https://datahub.example.org/en/objects/${encodeRouteSegment(hat.id)}`
    );
  });

  it('has its headers and event types in the language the user browses in', async () => {
    const zipped = (await files('csv', 'nl')).files;
    const objects = strFromU8(zipped['objects.csv']);
    const provenance = strFromU8(zipped['provenance.csv']);
    expect(objects.split('\r\n')[0]).toBe(
      Object.values(nl.Download.columns.objects).join(',')
    );
    expect(objects).toContain('Hoed');
    expect(provenance).toContain(nl.Download.eventTypes.acquisition);
  });
});

describe('the README', () => {
  async function readme(format: 'csv' | 'xlsx' | 'json' = 'csv') {
    return strFromU8((await files(format)).files['README.txt']);
  }

  it('says what was searched, when, how many objects and in which language', async () => {
    const text = await readme();
    expect(text).toContain('hoed');
    expect(text).toContain('https://datahub.example.org/en/objects?q=abc');
    expect(text).toContain('2026-12-11');
    expect(text).toContain('1 object');
    expect(text).toContain('English');
  });

  it('gives the licence: CC0', async () => {
    expect(await readme()).toContain('CC0');
  });

  it('says what is left out, and that events are in no particular order', async () => {
    const text = await readme();
    for (const words of [
      'community contributions',
      'Local Contexts',
      'images',
      'no particular order',
    ]) {
      expect(text).toContain(words);
    }
  });

  it('explains every column of both tables', async () => {
    const text = await readme();
    for (const header of [
      ...Object.values(en.Download.columns.objects),
      ...Object.values(en.Download.columns.provenance),
    ]) {
      expect(text).toContain(header);
    }
  });

  it.each([
    ['csv', ['objects.csv', 'provenance.csv']],
    ['xlsx', ['objects.xlsx']],
    ['json', ['objects.json']],
  ] as ['csv' | 'xlsx' | 'json', string[]][])(
    'as %s, names the files that came with it',
    async (format, names) => {
      const text = await readme(format);
      for (const name of names) expect(text).toContain(name);
    }
  );
});
