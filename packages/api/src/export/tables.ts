// The two tables of the download, and its JSON (spec agreed with the owner
// on 2026-12-11).
import {
  HeritageObject,
  Organization,
  ProvenanceEvent,
  ProvenanceEventType,
  Thing,
} from '../definitions';
import {
  Locale,
  ObjectDocument,
  toHeritageObject,
  toOrganization,
  toProvenanceEvents,
} from '../index-documents';

export const objectColumns = [
  'objectId',
  'inventoryNumber',
  'name',
  'description',
  'types',
  'subjects',
  'materials',
  'techniques',
  'makers',
  'placesMade',
  'inscriptions',
  'dating',
  'earliestYear',
  'latestYear',
  'museum',
  'objectPage',
  'museumPage',
] as const;
export type ObjectColumn = (typeof objectColumns)[number];

export const provenanceColumns = [
  'objectId',
  'inventoryNumber',
  'eventType',
  'qualifier',
  'eventName',
  'dating',
  'earliestYear',
  'latestYear',
  'transferredFrom',
  'transferredTo',
  'carriedOutBy',
  'place',
  'description',
  'eventId',
  'startsAfter',
  'endsBefore',
] as const;
export type ProvenanceColumn = (typeof provenanceColumns)[number];

// Headers and event types in the language the user browses in.
export interface ExportLabels {
  objects: Record<ObjectColumn, string>;
  provenance: Record<ProvenanceColumn, string>;
  eventTypes: Record<ProvenanceEventType, string>;
}

export interface Table {
  header: string[];
  rows: string[][];
}

export interface ExportItem {
  object: HeritageObject;
  museum?: Organization;
  events: ProvenanceEvent[];
}

export function exportItems(
  documents: ObjectDocument[],
  locale: Locale
): ExportItem[] {
  return documents.map(document => ({
    object: toHeritageObject(document, locale),
    museum: toOrganization(document, locale),
    events: toProvenanceEvents(document, locale),
  }));
}

// The names of things, those without a name in this language left out.
const names = (things: Thing[] | undefined) =>
  (things ?? [])
    .map(thing => thing.name)
    .filter((name): name is string => name !== undefined && name !== '');

const yearOf = (date: Date | undefined) => date?.getUTCFullYear();

const museumOf = (item: ExportItem) =>
  item.museum?.name ?? item.object.isPartOf?.publisher?.name;

// One object's values by column; several values as a list.
function objectValues(
  item: ExportItem,
  objectPage: (id: string) => string
): Record<ObjectColumn, string | string[] | number | undefined> {
  const {object} = item;
  return {
    objectId: object.id,
    inventoryNumber: object.identifier,
    name: object.name,
    description: object.description,
    types: names(object.types),
    subjects: names(object.subjects),
    materials: names(object.materials),
    techniques: names(object.techniques),
    makers: names(object.creators),
    placesMade: names(object.locationsCreated),
    inscriptions: object.inscriptions ?? [],
    dating: object.dateCreated?.edtf,
    earliestYear: yearOf(object.dateCreated?.startDate),
    latestYear: yearOf(object.dateCreated?.endDate),
    museum: museumOf(item),
    objectPage: objectPage(object.id),
    museumPage: object.mainEntityOfPage,
  };
}

function eventValues(
  item: ExportItem,
  event: ProvenanceEvent
): Record<ProvenanceColumn, string | string[] | number | undefined> {
  return {
    objectId: item.object.id,
    inventoryNumber: item.object.identifier,
    eventType: event.type,
    qualifier: names(event.additionalTypes),
    eventName: event.label,
    dating: event.date?.edtf,
    earliestYear: yearOf(event.date?.startDate),
    latestYear: yearOf(event.date?.endDate),
    transferredFrom: event.transferredFrom?.name,
    transferredTo: event.transferredTo?.name,
    carriedOutBy: event.carriedOutBy?.name,
    place: event.location?.name,
    description: event.description,
    eventId: event.id,
    startsAfter: event.startsAfter,
    endsBefore: event.endsBefore,
  };
}

// A value as one cell: several values separated by " | ", nothing as empty.
function cell(value: string | string[] | number | undefined): string {
  if (value === undefined) return '';
  if (Array.isArray(value)) return value.join(' | ');
  return String(value);
}

export function exportTables(
  items: ExportItem[],
  labels: ExportLabels,
  objectPage: (id: string) => string
): {objects: Table; provenance: Table} {
  return {
    objects: {
      header: objectColumns.map(column => labels.objects[column]),
      rows: items.map(item => {
        const values = objectValues(item, objectPage);
        return objectColumns.map(column => cell(values[column]));
      }),
    },
    provenance: {
      header: provenanceColumns.map(column => labels.provenance[column]),
      // In the order the index gives the events: the order of a timeline is
      // not settled (owner, 2026-12-11).
      rows: items.flatMap(item =>
        item.events.map(event => {
          const values = eventValues(item, event);
          return provenanceColumns.map(column =>
            column === 'eventType'
              ? labels.eventTypes[event.type] ?? event.type
              : cell(values[column])
          );
        })
      ),
    },
  };
}

// Only what is there: no empty strings, no empty lists.
function present<T extends string>(
  values: Record<T, string | string[] | number | undefined>
) {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([, value]) =>
        value !== undefined &&
        value !== '' &&
        !(Array.isArray(value) && value.length === 0)
    )
  );
}

// The objects with their events nested, keys in English; the event type is
// its code, not a translation.
export function toJson(
  items: ExportItem[],
  objectPage: (id: string) => string
): string {
  return JSON.stringify(
    items.map(item => {
      const {objectId, inventoryNumber, ...rest} = present(
        objectValues(item, objectPage)
      );
      return {
        objectId,
        ...(inventoryNumber === undefined ? {} : {inventoryNumber}),
        ...rest,
        provenance: item.events.map(event => {
          const values = present(eventValues(item, event));
          delete values.objectId;
          delete values.inventoryNumber;
          const {eventId, ...eventRest} = values;
          return {eventId, ...eventRest};
        }),
      };
    }),
    null,
    2
  );
}
