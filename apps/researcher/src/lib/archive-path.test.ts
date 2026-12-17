import {isArchivePath} from './archive-path';

// Which addresses belong to the archive page (spec of 2026-12-17): every
// address that starts with /ark:, in either spelling of an ARK, whatever
// follows the name. Nothing else, so no other page loses its language.

describe('which addresses belong to the archive', () => {
  it.each([
    '/ark:/27023/352ac3d883a848206acd7a5dec9f5653',
    '/ark:27023/352ac3d883a848206acd7a5dec9f5653',
    '/ark:/27023/352ac3d883a848206acd7a5dec9f5653/anything',
    '/ark:/48229/p322:blog:01HX',
  ])('%s does', path => {
    expect(isArchivePath(path)).toBe(true);
  });

  it.each(['/', '/objects', '/en/ark:/27023/abc', '/arkansas', '/ark', '/nl'])(
    '%s does not',
    path => {
      expect(isArchivePath(path)).toBe(false);
    }
  );
});
