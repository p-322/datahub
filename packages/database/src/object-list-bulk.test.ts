import {describe, expect, it, jest, beforeEach} from '@jest/globals';
import {iriToHash} from './iri-to-hash';

// Adding a whole search to a list (request 6, decided by the owner on
// 2026-12-14), and the list page in pages.
//
// The database is drizzle's proxy driver: drizzle builds the real SQL and
// hands every statement to the function below, which records it and answers
// from a queue. These tests check the statements; they cannot check what
// Postgres does with them (the unique key, ON CONFLICT). The proxy driver
// has no transactions, so `transaction` is recorded as begin and commit
// around the statements it runs.

type Statement = {sql: string; params: unknown[]; method: string};
const mockStatements: Statement[] = [];
const mockAnswers: unknown[][][] = [];

jest.mock('./db/connection', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const {drizzle} = require('drizzle-orm/pg-proxy');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const schema = require('./db/schema');
  const db = drizzle(
    async (sql: string, params: unknown[], method: string) => {
      mockStatements.push({sql, params, method});
      return {rows: mockAnswers.shift() ?? []};
    },
    {schema}
  );
  db.transaction = async (run: (tx: unknown) => Promise<unknown>) => {
    mockStatements.push({sql: 'begin', params: [], method: 'execute'});
    try {
      const result = await run(db);
      mockStatements.push({sql: 'commit', params: [], method: 'execute'});
      return result;
    } catch (err) {
      mockStatements.push({sql: 'rollback', params: [], method: 'execute'});
      throw err;
    }
  };
  return {db};
});

// eslint-disable-next-line import/first
import * as objectList from './object-list';

const iri = (n: number) => `https://data.example.org/objects/${n}`;
const iris = (count: number) => Array.from({length: count}, (_, n) => iri(n));

beforeEach(() => {
  mockStatements.length = 0;
  mockAnswers.length = 0;
});

describe('adding many objects to a list', () => {
  it('inserts in statements of 1,000, in one transaction, skipping objects already there', async () => {
    // Each insert answers with the ids of the rows it made: here every
    // object of the second statement except one was already in the list.
    mockAnswers.push(
      Array.from({length: 1000}, (_, n) => [n + 1]),
      Array.from({length: 999}, (_, n) => [n + 1001]),
      Array.from({length: 500}, (_, n) => [n + 2001])
    );

    const result = await objectList.addObjects({
      objectListId: 7,
      objectIris: iris(2500),
      createdBy: 'user_1',
    });

    expect(mockStatements.map(s => s.sql.split(' ')[0])).toEqual([
      'begin',
      'insert',
      'insert',
      'insert',
      'commit',
    ]);
    const inserts = mockStatements.filter(s => s.sql.startsWith('insert'));
    for (const insert of inserts) {
      expect(insert.sql).toMatch(/^insert into "object_item"/);
      expect(insert.sql).toMatch(/on conflict do nothing/);
      expect(insert.sql).toMatch(/returning "id"/);
    }
    // Rows per statement: each row carries its list, object, hash and maker.
    const rows = (s: Statement) => s.params.filter(p => p === 'user_1').length;
    expect(inserts.map(rows)).toEqual([1000, 1000, 500]);
    expect(inserts[0].params).toContain(iri(0));
    expect(inserts[0].params).toContain(iriToHash(iri(0)));
    expect(inserts[0].params).toContain(7);
    expect(result.addedIds).toHaveLength(2499);
    expect(result.addedIds[0]).toBe(1);
  });

  it('rolls everything back when one statement fails', async () => {
    let calls = 0;
    const answers = mockAnswers;
    answers.push([[1]]);
    const original = answers.shift.bind(answers);
    answers.shift = () => {
      calls += 1;
      if (calls === 2) throw new Error('connection lost');
      return original();
    };

    await expect(
      objectList.addObjects({
        objectListId: 7,
        objectIris: iris(1500),
        createdBy: 'user_1',
      })
    ).rejects.toThrow('connection lost');
    expect(mockStatements[mockStatements.length - 1].sql).toBe('rollback');
    answers.shift = original;
  });

  it('does nothing for no objects', async () => {
    const result = await objectList.addObjects({
      objectListId: 7,
      objectIris: [],
      createdBy: 'user_1',
    });
    expect(result.addedIds).toEqual([]);
    expect(mockStatements.filter(s => s.sql.startsWith('insert'))).toEqual([]);
  });
});

describe('counting which objects are already in a list', () => {
  it('counts by the objects hashes within the one list', async () => {
    mockAnswers.push([[44]]);

    const count = await objectList.countInList({
      objectListId: 7,
      objectIris: [iri(1), iri(2)],
    });

    expect(count).toBe(44);
    const [select] = mockStatements;
    expect(select.sql).toMatch(/from "object_item"/);
    expect(select.sql).toMatch(/"object_list_id" = \$\d/);
    expect(select.params).toEqual(
      expect.arrayContaining([7, iriToHash(iri(1)), iriToHash(iri(2))])
    );
  });

  it('is zero for no objects, without asking', async () => {
    expect(
      await objectList.countInList({objectListId: 7, objectIris: []})
    ).toBe(0);
    expect(mockStatements).toEqual([]);
  });
});

describe('undoing an add', () => {
  it('deletes exactly the given items, and only those in the list', async () => {
    await objectList.deleteObjects({objectListId: 7, ids: [11, 12, 13]});

    const [del] = mockStatements;
    expect(del.sql).toMatch(/^delete from "object_item"/);
    expect(del.sql).toMatch(/"object_list_id" = \$\d/);
    expect(del.sql).toMatch(/"id" in \(\$\d, \$\d, \$\d\)/);
    expect(del.params).toEqual(expect.arrayContaining([7, 11, 12, 13]));
  });
});

describe('a list and an item on their own', () => {
  it('reads a list without its objects', async () => {
    // The proxy maps an answer by position: id, name, description,
    // community, maker, as get() asks for them.
    mockAnswers.push([[7, 'Hoeden', null, 'org_1', 'user_1']]);

    const list = await objectList.get(7);

    expect(list).toMatchObject({
      id: 7,
      communityId: 'org_1',
      createdBy: 'user_1',
    });
    expect(mockStatements).toHaveLength(1);
    expect(mockStatements[0].sql).not.toMatch(/object_item/);
  });

  it('reads which list an item is in', async () => {
    mockAnswers.push([[11, 7]]);

    const item = await objectList.findItem(11);

    expect(item).toEqual({id: 11, objectListId: 7});
  });
});

describe('a page of a list', () => {
  it('reads one page of items in the order they were added, and the total', async () => {
    mockAnswers.push(
      [[100]],
      Array.from({length: 48}, (_, n) => [n + 49, iri(n + 48)])
    );

    const page = await objectList.pageOfList({
      objectListId: 7,
      page: 2,
      size: 48,
    });

    expect(page.total).toBe(100);
    expect(page.items).toHaveLength(48);
    expect(page.items[0]).toEqual({id: 49, objectIri: iri(48)});
    const select = mockStatements[1];
    expect(select.sql).toMatch(/order by "object_item"."id"/);
    expect(select.sql).toMatch(/limit \$\d/);
    expect(select.sql).toMatch(/offset \$\d/);
    expect(select.params).toEqual(expect.arrayContaining([7, 48]));
  });
});
