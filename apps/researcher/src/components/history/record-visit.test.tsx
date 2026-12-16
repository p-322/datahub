/**
 * @jest-environment jsdom
 */
import {afterEach, beforeEach, describe, expect, it} from '@jest/globals';
import {cleanup, render} from '@testing-library/react';
import {RecordVisit} from './record-visit';

// Request 14 (spec of 2026-12-16): the object page adds its object to the
// history, in the browser, only while history is on. It shows nothing.

const key = 'datahub.history.v1:test';
const masker = {
  id: 'https://example.org/id/1',
  name: 'Masker',
  publisher: 'Wereldmuseum',
  identifier: 'RV-2973-1',
};

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe('recording the object of the page', () => {
  it('adds it while history is on, and shows nothing', () => {
    window.localStorage.setItem(key, JSON.stringify({on: true, objects: []}));
    const {container} = render(
      <RecordVisit storageKey={key} object={masker} />
    );
    expect(container.innerHTML).toBe('');
    const {objects} = JSON.parse(window.localStorage.getItem(key)!);
    expect(objects).toHaveLength(1);
    expect(objects[0]).toMatchObject(masker);
  });

  it('keeps nothing while history is off', () => {
    render(<RecordVisit storageKey={key} object={masker} />);
    expect(window.localStorage.getItem(key)).toBeNull();
  });
});
