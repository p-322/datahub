import {describe, expect, it} from '@jest/globals';
import {strFromU8, unzipSync} from 'fflate';
import {zipFiles} from './zip';

describe('a zip of the download', () => {
  it('holds each file by its name, text as UTF-8', () => {
    const zipped = unzipSync(
      zipFiles({
        'README.txt': 'Read me',
        'objects.csv': 'Name\r\nHoed, Ü\r\n',
        'objects.xlsx': new Uint8Array([1, 2, 3]),
      })
    );
    expect(Object.keys(zipped).sort()).toEqual([
      'README.txt',
      'objects.csv',
      'objects.xlsx',
    ]);
    expect(strFromU8(zipped['objects.csv'])).toBe('Name\r\nHoed, Ü\r\n');
    expect([...zipped['objects.xlsx']]).toEqual([1, 2, 3]);
  });
});
