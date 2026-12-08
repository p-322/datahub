import {describe, expect, it} from '@jest/globals';
import {reloadsWhenSignInStalls} from './reload-setting';

describe('reloadsWhenSignInStalls', () => {
  it('reloads when nothing is set', () => {
    expect(reloadsWhenSignInStalls(undefined)).toBe(true);
  });

  it('does not reload when the setting is "off"', () => {
    expect(reloadsWhenSignInStalls('off')).toBe(false);
  });

  // A mistyped value must not switch the reload off by accident.
  it.each(['', 'OFF', 'false', '0', 'on'])(
    'reloads when the setting is "%s"',
    setting => {
      expect(reloadsWhenSignInStalls(setting)).toBe(true);
    }
  );
});
