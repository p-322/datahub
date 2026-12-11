import {describe, expect, it} from '@jest/globals';
import {objectDocumentSchema} from '../index-documents';
import {ExportLabels, exportItems, exportTables, toJson} from './tables';

// The two tables of the download (spec agreed with the owner on 2026-12-11):
// objects, one row per object, and provenance, one row per event of the
// museum's, linked by the object ID. In the language the user browses in;
// no images, no community contributions, no order of events.

const labels: ExportLabels = {
  objects: {
    objectId: 'Object ID',
    inventoryNumber: 'Inventory number',
    name: 'Name',
    description: 'Description',
    types: 'Types',
    subjects: 'Subjects',
    materials: 'Materials',
    techniques: 'Techniques',
    makers: 'Makers',
    placesMade: 'Places made',
    inscriptions: 'Inscriptions',
    dating: 'Dating (EDTF)',
    earliestYear: 'Earliest year',
    latestYear: 'Latest year',
    museum: 'Museum',
    objectPage: 'Object page',
    museumPage: "Museum's page",
  },
  provenance: {
    objectId: 'Object ID',
    inventoryNumber: 'Inventory number',
    eventType: 'Event type',
    qualifier: 'Qualifier',
    eventName: 'Event name',
    dating: 'Dating (EDTF)',
    earliestYear: 'Earliest year',
    latestYear: 'Latest year',
    transferredFrom: 'Transferred from',
    transferredTo: 'Transferred to',
    carriedOutBy: 'Carried out by',
    place: 'Place',
    description: 'Description',
    eventId: 'Event ID',
    startsAfter: 'Starts after',
    endsBefore: 'Ends before',
  },
  eventTypes: {
    acquisition: 'Acquisition',
    production: 'Production',
    transferOfCustody: 'Transfer of custody',
    historicalEvent: 'Historical event',
    destruction: 'Destruction',
    activity: 'Activity',
  },
};

const hat = objectDocumentSchema.parse({
  id: 'https://data.example.org/objects/1',
  object: {
    id: 'https://data.example.org/objects/1',
    identifier: 'RV-1234-5',
    name: {en: 'Hat', nl: 'Hoed'},
    description: {
      en: 'A hat.\nWorn at feasts.',
      nl: 'Een hoed.\nGedragen bij feesten.',
    },
    types: [
      {id: 'https://example.org/t/hats', name: {en: 'hats', nl: 'hoeden'}},
    ],
    subjects: [
      {id: 'https://example.org/s/feasts', name: {en: 'feasts', nl: 'feesten'}},
    ],
    materials: [
      {id: 'https://example.org/m/wood', name: {en: 'wood', nl: 'hout'}},
      {id: 'https://example.org/m/silver', name: {en: 'silver', nl: 'zilver'}},
    ],
    techniques: [
      {
        id: 'https://example.org/k/carving',
        name: {en: 'carving', nl: 'snijden'},
      },
    ],
    creators: [
      {
        id: 'https://example.org/a/maker',
        name: {en: 'Unknown maker', nl: 'Onbekende maker'},
        type: 'Unknown',
      },
    ],
    locationsCreated: [
      {
        id: 'https://example.org/p/suriname',
        name: {en: 'Suriname', nl: 'Suriname'},
      },
    ],
    inscriptions: ['1887', 'K.I.'],
    dateCreated: {
      edtf: '1887~',
      startDate: '1886-01-01T00:00:00Z',
      endDate: '1888-12-31T23:59:59Z',
    },
    images: [
      {
        id: 'https://img.example.org/1',
        contentUrl: 'https://img.example.org/1.jpg',
      },
    ],
    mainEntityOfPage: 'https://museum.example.org/objects/RV-1234-5',
  },
  organization: {
    id: 'https://example.org/o/wereldmuseum',
    name: {en: 'Wereldmuseum', nl: 'Wereldmuseum'},
  },
  events: [
    {
      id: 'https://data.example.org/objects/1/events/1',
      type: 'acquisition',
      additionalTypes: [
        {
          id: 'https://example.org/q/purchase',
          name: {en: 'purchase', nl: 'aankoop'},
        },
      ],
      date: {
        edtf: '1920/1925',
        startDate: '1920-01-01T00:00:00Z',
        endDate: '1925-12-31T23:59:59Z',
      },
      transferredFrom: {
        id: 'https://example.org/a/smith',
        name: {en: 'J. Smith', nl: 'J. Smith'},
        type: 'Person',
      },
      transferredTo: {
        id: 'https://example.org/a/institute',
        name: {en: 'Colonial Institute', nl: 'Koloniaal Instituut'},
        type: 'Organization',
      },
      label: {en: 'Bought from Smith', nl: 'Gekocht van Smith'},
      description: {
        en: 'Paid 10 guilders,\nreceipt lost.',
        nl: 'Betaald 10 gulden,\nkwitantie kwijt.',
      },
      location: {
        id: 'https://example.org/p/amsterdam',
        name: {en: 'Amsterdam', nl: 'Amsterdam'},
      },
    },
    {
      id: 'https://data.example.org/objects/1/events/2',
      type: 'transferOfCustody',
      startsAfter: 'https://data.example.org/objects/1/events/1',
      carriedOutBy: {
        id: 'https://example.org/a/institute',
        name: {en: 'Colonial Institute', nl: 'Koloniaal Instituut'},
        type: 'Organization',
      },
    },
  ],
});

// An object with little more than an id: every other cell stays empty.
const bare = objectDocumentSchema.parse({
  id: 'https://data.example.org/objects/2',
  object: {id: 'https://data.example.org/objects/2'},
});

const objectPage = (id: string) =>
  `https://datahub.example.org/objects/${encodeURIComponent(id)}`;

describe('the objects table', () => {
  const tables = exportTables(
    exportItems([hat, bare], 'en'),
    labels,
    objectPage
  );

  it('has a header row with the columns in the agreed order', () => {
    expect(tables.objects.header).toEqual(Object.values(labels.objects));
  });

  it('has one row per object, several values in one cell separated by " | "', () => {
    expect(tables.objects.rows[0]).toEqual([
      'https://data.example.org/objects/1',
      'RV-1234-5',
      'Hat',
      'A hat.\nWorn at feasts.',
      'hats',
      'feasts',
      'wood | silver',
      'carving',
      'Unknown maker',
      'Suriname',
      '1887 | K.I.',
      '1887~',
      '1886',
      '1888',
      'Wereldmuseum',
      objectPage('https://data.example.org/objects/1'),
      'https://museum.example.org/objects/RV-1234-5',
    ]);
  });

  it('leaves a cell empty where the object has nothing', () => {
    expect(tables.objects.rows[1]).toEqual([
      'https://data.example.org/objects/2',
      ...Array(14).fill(''),
      objectPage('https://data.example.org/objects/2'),
      '',
    ]);
  });

  it('holds no images and no image links', () => {
    expect(JSON.stringify(tables)).not.toContain('img.example.org');
  });

  it('is in the language the user browses in', () => {
    const nl = exportTables(exportItems([hat], 'nl'), labels, objectPage);
    expect(nl.objects.rows[0].slice(2, 7)).toEqual([
      'Hoed',
      'Een hoed.\nGedragen bij feesten.',
      'hoeden',
      'feesten',
      'hout | zilver',
    ]);
  });
});

describe('the provenance table', () => {
  const tables = exportTables(
    exportItems([hat, bare], 'en'),
    labels,
    objectPage
  );

  it('has a header row with the columns in the agreed order, and no order column', () => {
    expect(tables.provenance.header).toEqual(Object.values(labels.provenance));
  });

  it('has one row per event, in the order the index gives them', () => {
    expect(tables.provenance.rows).toEqual([
      [
        'https://data.example.org/objects/1',
        'RV-1234-5',
        'Acquisition',
        'purchase',
        'Bought from Smith',
        '1920/1925',
        '1920',
        '1925',
        'J. Smith',
        'Colonial Institute',
        '',
        'Amsterdam',
        'Paid 10 guilders,\nreceipt lost.',
        'https://data.example.org/objects/1/events/1',
        '',
        '',
      ],
      [
        'https://data.example.org/objects/1',
        'RV-1234-5',
        'Transfer of custody',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        'Colonial Institute',
        '',
        '',
        'https://data.example.org/objects/1/events/2',
        'https://data.example.org/objects/1/events/1',
        '',
      ],
    ]);
  });
});

describe('the JSON', () => {
  const json = JSON.parse(
    toJson(exportItems([hat, bare], 'en'), objectPage)
  ) as Record<string, unknown>[];

  it('holds the objects with their events nested, keys in English', () => {
    expect(json[0]).toEqual({
      objectId: 'https://data.example.org/objects/1',
      inventoryNumber: 'RV-1234-5',
      name: 'Hat',
      description: 'A hat.\nWorn at feasts.',
      types: ['hats'],
      subjects: ['feasts'],
      materials: ['wood', 'silver'],
      techniques: ['carving'],
      makers: ['Unknown maker'],
      placesMade: ['Suriname'],
      inscriptions: ['1887', 'K.I.'],
      dating: '1887~',
      earliestYear: 1886,
      latestYear: 1888,
      museum: 'Wereldmuseum',
      objectPage: objectPage('https://data.example.org/objects/1'),
      museumPage: 'https://museum.example.org/objects/RV-1234-5',
      provenance: [
        {
          eventId: 'https://data.example.org/objects/1/events/1',
          eventType: 'acquisition',
          qualifier: ['purchase'],
          eventName: 'Bought from Smith',
          dating: '1920/1925',
          earliestYear: 1920,
          latestYear: 1925,
          transferredFrom: 'J. Smith',
          transferredTo: 'Colonial Institute',
          place: 'Amsterdam',
          description: 'Paid 10 guilders,\nreceipt lost.',
        },
        {
          eventId: 'https://data.example.org/objects/1/events/2',
          eventType: 'transferOfCustody',
          carriedOutBy: 'Colonial Institute',
          startsAfter: 'https://data.example.org/objects/1/events/1',
        },
      ],
    });
  });

  it('leaves out what an object does not have', () => {
    expect(json[1]).toEqual({
      objectId: 'https://data.example.org/objects/2',
      objectPage: objectPage('https://data.example.org/objects/2'),
      provenance: [],
    });
  });
});
