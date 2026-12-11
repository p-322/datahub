// The download of a search (spec agreed with the owner on 2026-12-11): a
// zip per format, CSV, Excel or JSON, each with a README; at most 10,000
// objects; in the language the user browses in. Community contributions
// and images are left out.
import {Chip, ProvenanceEventType} from '@p-322/api';
// Not from '@p-322/api' itself: the Excel writer is for the server only.
import {
  ExportLabels,
  ObjectColumn,
  ProvenanceColumn,
  exportItems,
  exportTables,
  objectColumns,
  provenanceColumns,
  toCsv,
  toJson,
  toXlsx,
  zipFiles,
} from '@p-322/api/src/export';
import type {ObjectDocument} from '@p-322/api/src/index-documents';
import {encodeRouteSegment} from './clerk-route-segment-transformer';
import {downloadMax} from './download-limit';

export {downloadMax};

export type DownloadFormat = 'csv' | 'xlsx' | 'json';
export const downloadFormats: DownloadFormat[] = ['csv', 'xlsx', 'json'];

export interface DownloadOptions {
  format: DownloadFormat;
  chips: Chip[];
  locale: 'en' | 'nl';
  documents: (
    max: number
  ) => Promise<{total: number; documents: ObjectDocument[] | undefined}>;
  // The address of the search, for the README.
  address: string;
  // The site's own address, for the links to the object pages.
  siteUrl: string;
  now: Date;
  t: (key: string, values?: Record<string, string | number>) => string;
  // The search as the chip row says it.
  searchInWords: (chips: Chip[]) => string;
}

function labelsFor(t: DownloadOptions['t']): ExportLabels {
  return {
    objects: Object.fromEntries(
      objectColumns.map(c => [c, t(`Download.columns.objects.${c}`)])
    ) as Record<ObjectColumn, string>,
    provenance: Object.fromEntries(
      provenanceColumns.map(c => [c, t(`Download.columns.provenance.${c}`)])
    ) as Record<ProvenanceColumn, string>,
    eventTypes: Object.fromEntries(
      Object.values(ProvenanceEventType).map(v => [
        v,
        t(`Download.eventTypes.${v}`),
      ])
    ) as Record<ProvenanceEventType, string>,
  };
}

function readme(
  options: DownloadOptions,
  total: number,
  labels: ExportLabels
): string {
  const {t, format, chips} = options;
  const heading = (text: string) => `${text}\n${'-'.repeat(text.length)}`;
  const title = t('Download.readme.title', {
    site: new URL(options.siteUrl).host,
  });
  const columns = (
    table: 'objects' | 'provenance',
    keys: readonly string[],
    headers: Record<string, string>
  ) =>
    [
      `${t(`Download.sheets.${table}`)}:`,
      ...keys.map(key => {
        const name =
          format === 'json' ? `${headers[key]} ("${key}")` : headers[key];
        return `- ${name}: ${t(`Download.readme.explain.${table}.${key}`)}`;
      }),
    ].join('\n');

  return (
    [
      `${title}\n${'='.repeat(title.length)}`,
      [
        t('Download.readme.search', {
          search:
            chips.length === 0
              ? t('Download.readme.everything')
              : options.searchInWords(chips),
        }),
        t('Download.readme.address', {address: options.address}),
        t('Download.readme.made', {
          date: `${options.now
            .toISOString()
            .slice(0, 16)
            .replace('T', ' ')} UTC`,
        }),
        t('Download.readme.count', {count: total}),
        t('Download.readme.language', {language: t('Download.language')}),
      ].join('\n'),
      t('Download.readme.licence'),
      heading(t('Download.readme.filesTitle')),
      t(`Download.readme.files.${format}`, {
        objects: t('Download.sheets.objects'),
        provenance: t('Download.sheets.provenance'),
      }),
      heading(t('Download.readme.readingTitle')),
      [
        t('Download.readme.several'),
        t('Download.readme.dating'),
        t('Download.readme.order'),
        t('Download.readme.leftOut'),
      ].join('\n\n'),
      heading(t('Download.readme.columnsTitle')),
      columns('objects', objectColumns, labels.objects),
      columns('provenance', provenanceColumns, labels.provenance),
    ].join('\n\n') + '\n'
  );
}

export async function buildDownload(
  options: DownloadOptions
): Promise<{tooMany: number} | {filename: string; bytes: Uint8Array}> {
  const {total, documents} = await options.documents(downloadMax);
  if (documents === undefined || total > downloadMax) return {tooMany: total};

  const {t, format, locale} = options;
  const items = exportItems(documents, locale);
  const labels = labelsFor(t);
  const objectPage = (id: string) =>
    `${options.siteUrl}/${locale}/objects/${encodeRouteSegment(id)}`;

  const files: Record<string, string | Uint8Array> = {
    'README.txt': readme(options, total, labels),
  };
  if (format === 'json') {
    files['objects.json'] = toJson(items, objectPage);
  } else {
    const tables = exportTables(items, labels, objectPage);
    if (format === 'csv') {
      files['objects.csv'] = toCsv(tables.objects);
      files['provenance.csv'] = toCsv(tables.provenance);
    } else {
      files['objects.xlsx'] = await toXlsx(
        [
          {name: t('Download.sheets.objects'), table: tables.objects},
          {name: t('Download.sheets.provenance'), table: tables.provenance},
        ],
        t('Download.cutNote')
      );
    }
  }

  const date = options.now.toISOString().slice(0, 10);
  return {filename: `objects-${date}-${format}.zip`, bytes: zipFiles(files)};
}
