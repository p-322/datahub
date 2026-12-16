import {describe, expect, it, jest, beforeEach} from '@jest/globals';
import {iriToHash} from './iri-to-hash';

// A list as a sub-collection (spec of 2026-12-16): its objects for the
// search on its page, and "remove from list" with no limit.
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

describe("a list's objects for its search", () => {
  it('reads every IRI of the list, with no limit', async () => {
    mockAnswers.push([[iri(1)], [iri(2)], [iri(3)]]);

    const result = await objectList.irisOfList(7);

    expect(result).toEqual([iri(1), iri(2), iri(3)]);
    expect(mockStatements).toHaveLength(1);
    const [select] = mockStatements;
    expect(select.sql).toMatch(/^select "object_iri" from "object_item"/);
    expect(select.sql).toMatch(/"object_list_id" = \$1/);
    expect(select.sql).not.toMatch(/limit/);
    expect(select.params).toEqual([7]);
  });
});

describe('removing everything from a list', () => {
  it('deletes every item of the one list and says how many', async () => {
    mockAnswers.push([[1], [2], [3]]);

    const removed = await objectList.deleteAllObjects(7);

    expect(removed).toBe(3);
    expect(mockStatements).toHaveLength(1);
    const [del] = mockStatements;
    expect(del.sql).toMatch(
      /^delete from "object_item" where "object_item"."object_list_id" = \$1/
    );
    expect(del.params).toEqual([7]);
    // The list itself stays.
    expect(del.sql).not.toMatch(/"object_list"[^_]/);
  });
});

describe('removing objects from a list by their IRIs', () => {
  it('deletes by hash within the one list, in statements of 1,000, in one transaction', async () => {
    mockAnswers.push(
      Array.from({length: 1000}, (_, n) => [n + 1]),
      Array.from({length: 499}, (_, n) => [n + 1001])
    );

    const removed = await objectList.deleteObjectsByIri({
      objectListId: 7,
      objectIris: iris(1500),
    });

    // One object of the 1,500 was not in the list.
    expect(removed).toBe(1499);
    expect(mockStatements.map(s => s.sql.split(' ')[0])).toEqual([
      'begin',
      'delete',
      'delete',
      'commit',
    ]);
    const [, first, second] = mockStatements;
    expect(first.sql).toMatch(/"object_list_id" = \$1/);
    expect(first.sql).toMatch(/"object_id" in \(/);
    expect(first.params).toEqual([7, ...iris(1000).map(iriToHash)]);
    expect(second.params).toEqual([
      7,
      ...iris(1500).slice(1000).map(iriToHash),
    ]);
  });

  it('does nothing for no objects', async () => {
    const removed = await objectList.deleteObjectsByIri({
      objectListId: 7,
      objectIris: [],
    });

    expect(removed).toBe(0);
    expect(mockStatements).toHaveLength(0);
  });
});
