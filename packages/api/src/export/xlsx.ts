// The Excel file, built for Excel's quirks (decided by the owner on
// 2026-12-11): every cell stored as text, so Excel does not turn an
// inventory number such as 1234-5 into a date or drop the zeros of 0012;
// line breaks kept, with wrap text; the header row frozen. A text longer
// than a cell holds is cut, with a note where the full text is.
import ExcelJS from 'exceljs';
import {Table} from './tables';

// The most characters an Excel cell holds.
export const excelCellLimit = 32767;

function fit(value: string, cutNote: string) {
  if (value.length <= excelCellLimit) return value;
  const ending = `… ${cutNote}`;
  return value.slice(0, excelCellLimit - ending.length) + ending;
}

export async function toXlsx(
  sheets: {name: string; table: Table}[],
  cutNote: string
): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  for (const {name, table} of sheets) {
    const sheet = workbook.addWorksheet(name, {
      views: [{state: 'frozen', ySplit: 1}],
    });
    for (const record of [table.header, ...table.rows]) {
      const row = sheet.addRow(record.map(value => fit(value, cutNote)));
      row.eachCell({includeEmpty: true}, cell => {
        cell.numFmt = '@';
        if (/[\r\n]/.test(String(cell.value ?? ''))) {
          cell.alignment = {wrapText: true, vertical: 'top'};
        }
      });
    }
    sheet.getRow(1).font = {bold: true};
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
