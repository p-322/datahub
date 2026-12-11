// CSV strictly to RFC 4180 (decided by the owner on 2026-12-11): comma,
// header row, every record ending in CRLF; a field holding a comma, a double
// quote or a line break is quoted, with its quotes doubled. Written as a
// string; the zip stores it as UTF-8, without a byte-order mark.
import {Table} from './tables';

function field(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(table: Table): string {
  return [table.header, ...table.rows]
    .map(record => record.map(field).join(',') + '\r\n')
    .join('');
}
