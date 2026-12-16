// A server component gets a reference, not the value, for anything it imports
// from a 'use client' module; jest does not make that split, so the History
// link once rendered with class "[object Object]" on version 2 (2026-12-16).
import {readFileSync, existsSync} from 'fs';
import path from 'path';

const src = path.join(__dirname, '..', '..');

function resolve(spec: string, from: string) {
  const base = spec.startsWith('@/')
    ? path.join(src, spec.slice(2))
    : path.join(path.dirname(from), spec);
  return ['.ts', '.tsx', '/index.ts', '/index.tsx']
    .map(ext => base + ext)
    .find(file => existsSync(file));
}

describe('the History link', () => {
  it('imports nothing from a client module', () => {
    const file = path.join(__dirname, 'history-link.tsx');
    const code = readFileSync(file, 'utf8');
    expect(code).not.toMatch(/^['"]use client['"]/m);
    const local = [...code.matchAll(/from '((?:@\/|\.)[^']+)'/g)].map(
      m => m[1]
    );
    for (const spec of local) {
      const target = resolve(spec, file);
      expect(target).toBeDefined();
      expect(readFileSync(target!, 'utf8')).not.toMatch(/^['"]use client['"]/m);
    }
  });
});
