import {afterEach, describe, expect, it} from '@jest/globals';
import {cpSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkContentFolder} from './check-folder';
import {placesFileContent} from './places';

// The places of creation and their points, for the map in the results'
// overview (spec of 2026-12-14): `places.json` in a content folder, one
// [latitude, longitude] per place path as the index holds it. Optional: a
// site without it has no map. The application always imports the file, so
// a folder without one gets an empty one.

const exampleFolder = join(__dirname, '..', 'example');
const copies: string[] = [];

function copyOfExample() {
  const folder = mkdtempSync(join(tmpdir(), 'content-folder-'));
  cpSync(exampleFolder, folder, {recursive: true});
  copies.push(folder);
  return folder;
}

afterEach(() => {
  for (const folder of copies.splice(0)) {
    rmSync(folder, {recursive: true, force: true});
  }
});

const check = (folder: string) => checkContentFolder({folder});

describe('places.json in a content folder', () => {
  it('may be left out', () => {
    expect(check(copyOfExample())).toEqual([]);
  });

  it('is accepted with a point per place path', () => {
    const folder = copyOfExample();
    writeFileSync(
      join(folder, 'places.json'),
      JSON.stringify({
        Asia: [26.1, 76.6],
        'Asia|South-eastern Asia|Indonesia|Java': [-7.49, 110.0],
      })
    );
    expect(check(folder)).toEqual([]);
  });

  it('is named when it is not JSON', () => {
    const folder = copyOfExample();
    writeFileSync(join(folder, 'places.json'), '{"Asia": [26.1, ');
    expect(check(folder)).toEqual([
      expect.stringMatching(/^places\.json is not valid JSON/),
    ]);
  });

  it('names a place whose point is not a latitude and a longitude', () => {
    const folder = copyOfExample();
    writeFileSync(
      join(folder, 'places.json'),
      JSON.stringify({
        Asia: [26.1, 76.6],
        Africa: [95, 20],
        Europe: [50],
        Oceania: ['-15', 150],
      })
    );
    expect(check(folder)).toEqual([
      'places.json: "Africa" needs [latitude, longitude], latitude from -90 to 90 and longitude from -180 to 180.',
      'places.json: "Europe" needs [latitude, longitude], latitude from -90 to 90 and longitude from -180 to 180.',
      'places.json: "Oceania" needs [latitude, longitude], latitude from -90 to 90 and longitude from -180 to 180.',
    ]);
  });
});

describe('the places file the application reads', () => {
  it("is the folder's own file", () => {
    const folder = copyOfExample();
    writeFileSync(join(folder, 'places.json'), '{"Asia": [26.1, 76.6]}');
    expect(JSON.parse(placesFileContent(folder))).toEqual({Asia: [26.1, 76.6]});
  });

  it('is empty for a folder without one', () => {
    expect(placesFileContent(copyOfExample())).toBe('{}\n');
  });
});
