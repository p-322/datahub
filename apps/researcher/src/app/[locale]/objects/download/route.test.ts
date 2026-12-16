// The download on a list's page (a list as a sub-collection, spec of
// 2026-12-16): the same request with list=<id>; the server reads the list's
// objects and the download keeps to them. The address in the download is the
// list's page.

const mockDocuments = jest.fn();
jest.mock('@/lib/heritage-objects-instance', () => ({
  __esModule: true,
  default: {documentsForExport: (...a: unknown[]) => mockDocuments(...a)},
}));

const mockIrisOfList = jest.fn();
jest.mock('@p-322/database', () => ({
  objectList: {irisOfList: (...a: unknown[]) => mockIrisOfList(...a)},
}));

jest.mock('next-intl/server', () => ({
  getTranslations: async () => (key: string) => key,
}));

const mockBuild = jest.fn();
jest.mock('@/lib/download', () => ({
  downloadFormats: ['csv', 'xlsx', 'json'],
  buildDownload: (args: unknown) => mockBuild(args),
}));

// eslint-disable-next-line import/first
import {GET} from './route';

const iri = (n: number) => `https://data.example.org/objects/${n}`;
const request = (search: string) =>
  new Request(`https://datahub.example.org/nl/objects/download?${search}`);

beforeEach(() => {
  jest.clearAllMocks();
  mockBuild.mockImplementation(
    async (args: {documents: (max: number) => Promise<unknown>}) => {
      await args.documents(10000);
      return {bytes: new Uint8Array(), filename: 'download.zip'};
    }
  );
  mockDocuments.mockResolvedValue({total: 0, documents: []});
});

describe("the download of a list's page", () => {
  it("keeps to the list's objects and gives the list's page as the address", async () => {
    mockIrisOfList.mockResolvedValue([iri(1), iri(2)]);

    await GET(request('list=7&community=rotterdam&format=csv'), {
      params: {locale: 'nl'},
    });

    expect(mockIrisOfList).toHaveBeenCalledWith(7);
    expect(mockDocuments).toHaveBeenCalledWith(
      expect.objectContaining({objectIds: [iri(1), iri(2)], chips: []})
    );
    const [{address}] = mockBuild.mock.calls[0];
    expect(address).toBe(
      'https://datahub.example.org/nl/communities/rotterdam/7'
    );
  });

  it('keeps the search page as it was without a list', async () => {
    await GET(request('format=csv'), {params: {locale: 'nl'}});

    expect(mockIrisOfList).not.toHaveBeenCalled();
    const [args] = mockDocuments.mock.calls[0];
    expect(args.objectIds).toBeUndefined();
    const [{address}] = mockBuild.mock.calls[0];
    expect(address).toBe('https://datahub.example.org/nl/objects?');
  });

  it('does not take a community name that is not a slug into the address', async () => {
    mockIrisOfList.mockResolvedValue([iri(1)]);

    await GET(request('list=7&community=%3Cscript%3E&format=csv'), {
      params: {locale: 'nl'},
    });

    const [{address}] = mockBuild.mock.calls[0];
    expect(address).not.toContain('<script>');
  });
});
