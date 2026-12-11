import {describe, expect, it} from '@jest/globals';
import ExcelJS from 'exceljs';
import {excelCellLimit, toXlsx} from './xlsx';

// The Excel file, built for Excel's quirks (decided by the owner on
// 2026-12-11): every cell text, so an inventory number or a date stays as
// written; line breaks kept, with wrap text; the header row frozen; a text
// longer than a cell holds is cut, with a note where the full text is.

const cutNote = '(full text available in the CSV and JSON downloads)';

async function read(bytes: Uint8Array) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(bytes));
  return workbook;
}

const sheets = [
  {
    name: 'Objects',
    table: {
      header: ['Inventory number', 'Dating (EDTF)', 'Description'],
      rows: [
        ['1234-5', '1887', 'A hat.\nWorn at feasts.'],
        ['0012', '1850/1900', ''],
      ],
    },
  },
  {
    name: 'Provenance',
    table: {header: ['Event type'], rows: [['Acquisition']]},
  },
];

describe('an Excel file', () => {
  it('has a sheet per table, header row first', async () => {
    const workbook = await read(await toXlsx(sheets, cutNote));
    expect(workbook.worksheets.map(w => w.name)).toEqual([
      'Objects',
      'Provenance',
    ]);
    expect(workbook.getWorksheet('Objects')!.getRow(1).values).toEqual([
      undefined,
      'Inventory number',
      'Dating (EDTF)',
      'Description',
    ]);
  });

  it('stores every cell as text, so nothing turns into a date or a number', async () => {
    const sheet = (await read(await toXlsx(sheets, cutNote))).getWorksheet(
      'Objects'
    )!;
    for (const [row, col, value] of [
      [2, 1, '1234-5'],
      [2, 2, '1887'],
      [3, 1, '0012'],
    ] as const) {
      const cell = sheet.getCell(row, col);
      expect(cell.value).toBe(value);
      expect(cell.numFmt).toBe('@');
    }
  });

  it('keeps line breaks in a cell, with wrap text', async () => {
    const sheet = (await read(await toXlsx(sheets, cutNote))).getWorksheet(
      'Objects'
    )!;
    expect(sheet.getCell(2, 3).value).toBe('A hat.\nWorn at feasts.');
    expect(sheet.getCell(2, 3).alignment?.wrapText).toBe(true);
  });

  it('freezes the header row', async () => {
    const sheet = (await read(await toXlsx(sheets, cutNote))).getWorksheet(
      'Objects'
    )!;
    expect(sheet.views[0]).toMatchObject({state: 'frozen', ySplit: 1});
  });

  it('cuts a text longer than a cell holds, and says where the full text is', async () => {
    const long = 'x'.repeat(40000);
    const sheet = (
      await read(
        await toXlsx(
          [{name: 'Objects', table: {header: ['Description'], rows: [[long]]}}],
          cutNote
        )
      )
    ).getWorksheet('Objects')!;
    const value = sheet.getCell(2, 1).value as string;
    expect(excelCellLimit).toBe(32767);
    expect(value.length).toBe(excelCellLimit);
    expect(value.endsWith(`… ${cutNote}`)).toBe(true);
    expect(
      long.startsWith(value.slice(0, value.length - cutNote.length - 2))
    ).toBe(true);
  });

  it('leaves a text that fits as it is', async () => {
    const fits = 'x'.repeat(32767);
    const sheet = (
      await read(
        await toXlsx(
          [{name: 'Objects', table: {header: ['Description'], rows: [[fits]]}}],
          cutNote
        )
      )
    ).getWorksheet('Objects')!;
    expect(sheet.getCell(2, 1).value).toBe(fits);
  });
});
