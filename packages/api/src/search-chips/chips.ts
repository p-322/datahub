// The search field reads what a user types into chips, and the search is
// built from the chips. Agreed with the owner on 2026-12-08; the design is the
// canvas "Datahub search field — chips and suggestions".

import {facetField} from '../objects/facet-fields';

// The facets a chip can name, as the searcher calls them.
export type ChipFacet =
  | 'types'
  | 'subjects'
  | 'locations'
  | 'materials'
  | 'cultures'
  | 'placesDepicted'
  | 'creators'
  | 'publishers'
  | 'centuries'
  | 'decades'
  // Ticked in the facet column; no typed name, and not suggested: their
  // values are codes such as openStart.
  | 'datePrecision'
  | 'dateOpenness';

// Every facet a chip can name, in the order the facet column shows them.
export const chipFacets: ChipFacet[] = [
  'locations',
  'centuries',
  'decades',
  'datePrecision',
  'dateOpenness',
  'types',
  'subjects',
  'materials',
  'placesDepicted',
  'cultures',
  'creators',
  'publishers',
];

// How a chip joins the chips before it. Ignored on the first chip.
export type Join = 'and' | 'or';

interface ChipBase {
  join: Join;
  // "is not": the chip leaves out what it would otherwise find.
  negated: boolean;
}

// Words for the text search, as sent to Elasticsearch: a word, a phrase in
// quotes, a word ending in *, or a typed expression kept as written.
export interface TextChip extends ChipBase {
  kind: 'text';
  text: string;
}

export interface ChipTerm {
  // The term's chain from the top of its thesaurus, as the index holds it.
  id: string;
  // The term itself, the last link of the chain.
  name: string;
}

export interface TermChip extends ChipBase, ChipTerm {
  kind: 'term';
  facet: ChipFacet;
  // Narrower terms the user unticked.
  excluded: ChipTerm[];
}

export interface DateChip extends ChipBase {
  kind: 'date';
  // Inclusive years; a missing side is open.
  from?: number;
  to?: number;
  // Set when the user typed ~ or ?: the year, decade or century they are
  // unsure about. from and to are then already widened.
  around?: string;
  // 'partly': the object's dating overlaps the years. 'entirely': it lies
  // within them.
  within: 'partly' | 'entirely';
  // Count objects whose dating is open, such as "before 1887".
  openDates: boolean;
  // Count objects whose dating is marked uncertain or approximate.
  uncertainDates: boolean;
}

export interface InventoryRangeChip extends ChipBase {
  kind: 'inventoryRange';
  from: string;
  to: string;
}

export type Chip = TextChip | TermChip | DateChip | InventoryRangeChip;

// Finds the terms of a facet whose name equals or starts with the text,
// ignoring case. Backed by the index; a plain function in tests.
export type FindTerms = (facet: ChipFacet, text: string) => Promise<ChipTerm[]>;

export type ReadResult =
  | {chips: Chip[]}
  | {error: {kind: 'noTerm'; facet: ChipFacet; value: string}};

// The names a researcher types before a colon, and the facet each names.
export const typedFacetNames: Record<string, ChipFacet> = {
  type: 'types',
  subject: 'subjects',
  placeMade: 'locations',
  material: 'materials',
  culture: 'cultures',
  placeDepicted: 'placesDepicted',
  maker: 'creators',
  museum: 'publishers',
  century: 'centuries',
  decade: 'decades',
};

const typedNameOf = Object.fromEntries(
  Object.entries(typedFacetNames).map(([name, facet]) => [facet, name])
) as Partial<Record<ChipFacet, string>>;

// ---- Reading what was typed -------------------------------------------------

interface Leaf {
  type: 'leaf';
  // As typed, quotes included.
  raw: string;
  quoted: boolean;
  facet?: ChipFacet;
  // The value after "name:", quotes removed.
  value?: string;
  negated: boolean;
}

interface Group {
  type: 'group';
  inner: Node;
  negated: boolean;
}

interface Binary {
  type: 'binary';
  op: Join;
  left: Node;
  right: Node;
}

type Node = Leaf | Group | Binary;

type Token =
  | {type: '(' | ')' | '-'}
  | {type: 'op'; op: Join | 'not'; raw: string}
  | {type: 'word'; raw: string; quoted: boolean};

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const c = input[i];
    if (/\s/.test(c)) {
      i++;
    } else if (c === '(' || c === ')') {
      tokens.push({type: c});
      i++;
    } else if (c === '|') {
      tokens.push({type: 'op', op: 'or', raw: c});
      i++;
    } else if (c === '+') {
      tokens.push({type: 'op', op: 'and', raw: c});
      i++;
    } else if (c === '-' && i + 1 < input.length && !/\s/.test(input[i + 1])) {
      tokens.push({type: '-'});
      i++;
    } else {
      // A word runs to the next space or bracket; quotes inside it, as in
      // placeMade:"Kalahari Desert", keep their spaces.
      let raw = '';
      while (i < input.length && !/[\s()]/.test(input[i])) {
        if (input[i] === '"') {
          const close = input.indexOf('"', i + 1);
          const end = close === -1 ? input.length : close + 1;
          raw += input.slice(i, end);
          i = end;
        } else {
          raw += input[i];
          i++;
        }
      }
      const word = raw.toLowerCase();
      if (word === 'or' || word === 'and' || word === 'not') {
        tokens.push({type: 'op', op: word, raw});
      } else {
        tokens.push({type: 'word', raw, quoted: raw.startsWith('"')});
      }
    }
  }
  return tokens;
}

function toLeaf(raw: string, quoted: boolean, negated: boolean): Leaf {
  const named = /^([A-Za-z]+):(.+)$/.exec(raw);
  if (!quoted && named && typedFacetNames[named[1]] !== undefined) {
    return {
      type: 'leaf',
      raw,
      quoted,
      facet: typedFacetNames[named[1]],
      value: named[2].replace(/^"|"$/g, ''),
      negated,
    };
  }
  return {type: 'leaf', raw, quoted, negated};
}

function rightmostLeaf(node: Node): Leaf | undefined {
  if (node.type === 'leaf') return node;
  if (node.type === 'binary') return rightmostLeaf(node.right);
  return undefined;
}

class Parser {
  private i = 0;
  constructor(private readonly tokens: Token[]) {}

  parse(): Node | undefined {
    const node = this.sequence();
    return this.i === this.tokens.length ? node : undefined;
  }

  private sequence(): Node | undefined {
    let node = this.unary(false);
    if (!node) return undefined;
    for (;;) {
      const token = this.tokens[this.i];
      if (!token || token.type === ')') return node;
      let op: Join = 'and';
      let negated = false;
      if (token.type === 'op') {
        this.i++;
        if (token.op === 'not') {
          negated = true;
        } else {
          op = token.op;
          const next = this.tokens[this.i];
          if (next?.type === 'op' && next.op === 'not') {
            this.i++;
            negated = true;
          }
        }
      }
      const right = this.unary(negated);
      if (!right) return undefined;
      // "placeMade:Suriname OR Indonesia": a value after OR keeps the facet
      // of the chip before it.
      const before = rightmostLeaf(node);
      if (
        op === 'or' &&
        right.type === 'leaf' &&
        right.facet === undefined &&
        before?.facet !== undefined
      ) {
        right.facet = before.facet;
        right.value = right.raw.replace(/^"|"$/g, '');
      }
      node = {type: 'binary', op, left: node, right};
    }
  }

  private unary(negated: boolean): Node | undefined {
    const token = this.tokens[this.i];
    if (!token) return undefined;
    if (token.type === '-') {
      this.i++;
      return this.unary(!negated);
    }
    if (token.type === 'op' && token.op === 'not') {
      this.i++;
      return this.unary(!negated);
    }
    if (token.type === '(') {
      this.i++;
      const inner = this.sequence();
      if (!inner || this.tokens[this.i]?.type !== ')') return undefined;
      this.i++;
      return {type: 'group', inner, negated};
    }
    if (token.type !== 'word' && token.type !== 'op') return undefined;
    this.i++;
    // An OR or AND with nothing before it is a word.
    const quoted = token.type === 'word' && token.quoted;
    return toLeaf(token.raw, quoted, negated);
  }
}

interface Placed {
  leaf: Leaf;
  join: Join;
}

// The leaves in an order that reads left to right, or undefined when the
// expression cannot be read so: two groups joined, or a group set to "not".
function flatten(node: Node): Placed[] | undefined {
  if (node.type === 'leaf') return [{leaf: node, join: 'and'}];
  if (node.type === 'group') {
    return node.negated ? undefined : flatten(node.inner);
  }
  if (node.right.type === 'leaf') {
    const left = flatten(node.left);
    return left && [...left, {leaf: node.right, join: node.op}];
  }
  if (node.left.type === 'leaf') {
    // A and (B or C) is (B or C) and A: the group goes first.
    const right = flatten(node.right);
    return right && [...right, {leaf: node.left, join: node.op}];
  }
  return undefined;
}

// The expression as Elasticsearch's simple query syntax, kept as one chip.
function serialize(node: Node, top = true): string {
  if (node.type === 'leaf') return (node.negated ? '-' : '') + node.raw;
  if (node.type === 'group') {
    return `${node.negated ? '-' : ''}(${serialize(node.inner)})`;
  }
  const side = (child: Node) =>
    child.type === 'binary'
      ? `(${serialize(child, false)})`
      : serialize(child, false);
  void top;
  return `${side(node.left)} ${node.op === 'or' ? '|' : '+'} ${side(
    node.right
  )}`;
}

const year = '(\\d{4})';

// A date in the notation the data uses, as years. ~ and ? (and %, both) say
// the searcher is unsure: a year widens by 1, a decade by 5, a century by 20
// (decided by the owner on 2026-12-08).
function readDate(
  text: string
): {from?: number; to?: number; around?: string} | undefined {
  let m = new RegExp(`^${year}\\.\\.${year}$`).exec(text);
  if (m) return {from: Number(m[1]), to: Number(m[2])};
  m = new RegExp(`^${year}/${year}$`).exec(text);
  if (m) return {from: Number(m[1]), to: Number(m[2])};
  m = new RegExp(`^\\.\\./${year}$`).exec(text);
  if (m) return {to: Number(m[1])};
  m = new RegExp(`^${year}/\\.\\.$`).exec(text);
  if (m) return {from: Number(m[1])};
  m = /^(\d{4})([~?%])$/.exec(text);
  if (m) {
    const y = Number(m[1]);
    return {from: y - 1, to: y + 1, around: m[1]};
  }
  m = /^(\d{3})X([~?%])?$/i.exec(text);
  if (m) {
    const start = Number(m[1]) * 10;
    const w = m[2] ? 5 : 0;
    return {
      from: start - w,
      to: start + 9 + w,
      ...(m[2] ? {around: text.slice(0, 4)} : {}),
    };
  }
  m = /^(\d{2})XX([~?%])?$/i.exec(text);
  if (m) {
    const start = Number(m[1]) * 100;
    const w = m[2] ? 20 : 0;
    return {
      from: start - w,
      to: start + 99 + w,
      ...(m[2] ? {around: text.slice(0, 4)} : {}),
    };
  }
  return undefined;
}

// Letters or digits joined by a dash or slash, with a digit somewhere:
// an inventory number, searched as a phrase so its pieces stay together.
function looksLikeNumber(text: string): boolean {
  return /\d/.test(text) && /[A-Za-z0-9][-/][A-Za-z0-9]/.test(text);
}

async function toChip(
  {leaf, join}: Placed,
  findTerms: FindTerms
): Promise<Chip | ReadResult> {
  const base = {join, negated: leaf.negated};
  if (leaf.facet !== undefined) {
    const value = leaf.value ?? '';
    const found = await findTerms(leaf.facet, value);
    const exact = found.filter(
      term => term.name.toLowerCase() === value.toLowerCase()
    );
    const term = exact[0] ?? (found.length === 1 ? found[0] : undefined);
    if (!term) return {error: {kind: 'noTerm', facet: leaf.facet, value}};
    return {
      kind: 'term',
      facet: leaf.facet,
      id: term.id,
      name: term.name,
      excluded: [],
      ...base,
    };
  }
  if (leaf.quoted) return {kind: 'text', text: leaf.raw, ...base};
  const date = readDate(leaf.raw);
  if (date) {
    return {
      kind: 'date',
      ...date,
      within: 'partly',
      openDates: true,
      uncertainDates: true,
      ...base,
    };
  }
  const range = /^(.+)\.\.(.+)$/.exec(leaf.raw);
  if (range) {
    return {kind: 'inventoryRange', from: range[1], to: range[2], ...base};
  }
  if (looksLikeNumber(leaf.raw)) {
    return {kind: 'text', text: `"${leaf.raw}"`, ...base};
  }
  return {kind: 'text', text: leaf.raw, ...base};
}

// "placeMade:Botswana -placeMade:Kalahari" is one chip that leaves out the
// narrower term.
function mergeExclusions(chips: Chip[]): Chip[] {
  const merged: Chip[] = [];
  for (const chip of chips) {
    const before = merged[merged.length - 1];
    if (
      chip.kind === 'term' &&
      chip.negated &&
      chip.join === 'and' &&
      before?.kind === 'term' &&
      !before.negated &&
      before.facet === chip.facet &&
      chip.id.startsWith(`${before.id}|`)
    ) {
      merged[merged.length - 1] = {
        ...before,
        excluded: [...before.excluded, {id: chip.id, name: chip.name}],
      };
    } else {
      merged.push(chip);
    }
  }
  return merged;
}

// What Enter does with the text in the field.
export async function readTypedInput(
  input: string,
  options: {findTerms: FindTerms}
): Promise<ReadResult> {
  const typed = input.trim();
  if (typed === '') return {chips: []};
  const tree = new Parser(tokenize(typed)).parse();
  if (!tree) {
    // Brackets that do not close, an operator at the end: searched as typed.
    return {chips: [{kind: 'text', text: typed, join: 'and', negated: false}]};
  }
  const placed = flatten(tree);
  if (!placed) {
    return {
      chips: [
        {kind: 'text', text: serialize(tree), join: 'and', negated: false},
      ],
    };
  }
  const chips: Chip[] = [];
  for (const item of placed) {
    const chip = await toChip(item, options.findTerms);
    if ('error' in chip) return chip;
    chips.push(chip as Chip);
  }
  return {chips: mergeExclusions(chips)};
}

// ---- The search the chips make ------------------------------------------------

const openness = ['openStart', 'openEnd', 'unbounded'];
const doubtful = ['approximate', 'uncertain', 'approximateAndUncertain'];

function clauseFor(chip: Chip, locale: 'en' | 'nl'): Record<string, unknown> {
  switch (chip.kind) {
    case 'text':
      return {
        simple_query_string: {
          query: chip.text,
          fields: [`search.${locale}`],
          default_operator: 'and',
        },
      };
    case 'term': {
      const field = facetField(chip.facet, locale);
      const term = {term: {[field]: chip.id}};
      if (chip.excluded.length === 0) return term;
      return {
        bool: {
          must: [term],
          must_not: chip.excluded.map(e => ({term: {[field]: e.id}})),
        },
      };
    }
    case 'date': {
      const range = {
        range: {
          'facets.dateCreated': {
            ...(chip.from !== undefined ? {gte: chip.from} : {}),
            ...(chip.to !== undefined ? {lte: chip.to} : {}),
            relation: chip.within === 'entirely' ? 'within' : 'intersects',
          },
        },
      };
      const leftOut = [
        ...(chip.openDates ? [] : [{terms: {'facets.dateOpenness': openness}}]),
        ...(chip.uncertainDates
          ? []
          : [{terms: {'facets.dateQualifier': doubtful}}]),
      ];
      return leftOut.length === 0
        ? range
        : {bool: {must: [range], must_not: leftOut}};
    }
    case 'inventoryRange':
      return {
        range: {
          'sort.identifier': {
            gte: inventorySortKey(chip.from),
            lte: inventorySortKey(chip.to),
          },
        },
      };
  }
}

// The Elasticsearch query for the chips, read left to right.
export function chipsToQuery(
  chips: Chip[],
  locale: 'en' | 'nl'
): Record<string, unknown> {
  if (chips.length === 0) return {match_all: {}};
  const [first, ...rest] = chips;
  const firstClause = clauseFor(first, locale);
  let query: Record<string, unknown> = first.negated
    ? {bool: {must_not: [firstClause]}}
    : firstClause;
  for (const chip of rest) {
    const clause = clauseFor(chip, locale);
    if (chip.join === 'and') {
      query = chip.negated
        ? {bool: {must: [query], must_not: [clause]}}
        : {bool: {must: [query, clause]}};
    } else {
      query = {
        bool: {
          should: [query, chip.negated ? {bool: {must_not: [clause]}} : clause],
          minimum_should_match: 1,
        },
      };
    }
  }
  return query;
}

// An inventory number as the index's sort key holds it: lower case, every
// run of digits padded with zeros to 10. The pipelines write the same key.
export function inventorySortKey(inventoryNumber: string): string {
  return inventoryNumber
    .toLowerCase()
    .replace(/\d+/g, digits => digits.padStart(10, '0'));
}

// Dragging the chip at index from to index to. Each chip keeps its join; the
// chip that loses first place had none, and gets AND.
export function moveChip(chips: Chip[], from: number, to: number): Chip[] {
  const moved = [...chips];
  const [chip] = moved.splice(from, 1);
  moved.splice(to, 0, chip);
  const oldFirst = chips[0];
  return moved.map((c, i) =>
    c === oldFirst && i !== 0 ? {...c, join: 'and'} : c
  );
}

// ---- Suggestions ----------------------------------------------------------------

export interface FacetBucket {
  // A term's chain.
  key: string;
  doc_count: number;
}

export type Suggestion =
  | {
      kind: 'term';
      facet: ChipFacet;
      typedName: string;
      id: string;
      name: string;
      count: number;
      // Set on a place listed under the match it lies inside.
      inside?: string;
    }
  | {kind: 'text'; text: string};

const maxTermSuggestions = 8;

const leafOf = (chain: string) => chain.split('|').pop() ?? chain;

// The list shown while typing, from the facet values that match.
export function toSuggestions(
  typed: string,
  buckets: Partial<Record<ChipFacet, FacetBucket[]>>
): Suggestion[] {
  const named = /^([A-Za-z]+):(.*)$/.exec(typed);
  const onlyFacet = named ? typedFacetNames[named[1]] : undefined;
  const prefix = (onlyFacet ? named![2] : typed).toLowerCase();

  const facets = (
    onlyFacet ? [onlyFacet] : Object.keys(buckets)
  ) as ChipFacet[];
  const term = (facet: ChipFacet, b: FacetBucket, inside?: string) =>
    ({
      kind: 'term',
      facet,
      typedName: typedNameOf[facet] ?? facet,
      id: b.key,
      name: leafOf(b.key),
      count: b.doc_count,
      ...(inside ? {inside} : {}),
    }) as Suggestion;

  const matches = facets
    .flatMap(facet =>
      (buckets[facet] ?? [])
        .filter(b => leafOf(b.key).toLowerCase().startsWith(prefix))
        .map(b => ({facet, b}))
    )
    .sort((x, y) => y.b.doc_count - x.b.doc_count);

  if (onlyFacet) {
    const list: Suggestion[] = [];
    for (const {facet, b} of matches) {
      list.push(term(facet, b));
      const depth = b.key.split('|').length + 1;
      (buckets[facet] ?? [])
        .filter(
          c =>
            c.key.startsWith(`${b.key}|`) && c.key.split('|').length === depth
        )
        .sort((x, y) => y.doc_count - x.doc_count)
        .forEach(c => list.push(term(facet, c, b.key)));
    }
    return list.slice(0, maxTermSuggestions);
  }

  return [
    ...matches.slice(0, maxTermSuggestions).map(({facet, b}) => term(facet, b)),
    {kind: 'text', text: `${prefix}*`},
  ];
}

// ---- The page address -------------------------------------------------------

// The chips as one value in the page address, and back: the chips as JSON
// in base64url. Coded, not readable: decided by the owner on 2026-12-08, on
// the condition that addresses from before the chips keep working
// (chipsFromLegacy).
// btoa and atob, not Buffer: the browser builds these addresses too.
export function chipsToParam(chips: Chip[]): string {
  const bytes = new TextEncoder().encode(JSON.stringify(chips));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function chipsFromParam(param: string): Chip[] {
  const base64 = param.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

// An address from before the chips, with ?query= and one parameter per
// facet, read as chips that search exactly what it searched: the ticked
// values first, then the text as one chip, exactly as typed.
export function chipsFromLegacy(options: {
  query?: string;
  filters?: Partial<Record<ChipFacet, string[]>> & {
    dateCreatedStart?: number;
    dateCreatedEnd?: number;
  };
}): Chip[] {
  const chips: Chip[] = [];
  const filters = options.filters ?? {};
  for (const facet of chipFacets) {
    for (const id of filters[facet] ?? []) {
      chips.push({
        kind: 'term',
        facet,
        id,
        name: leafOf(id),
        excluded: [],
        join: 'and',
        negated: false,
      });
    }
  }
  if (
    filters.dateCreatedStart !== undefined ||
    filters.dateCreatedEnd !== undefined
  ) {
    chips.push({
      kind: 'date',
      from: filters.dateCreatedStart,
      to: filters.dateCreatedEnd,
      within: 'partly',
      openDates: true,
      uncertainDates: true,
      join: 'and',
      negated: false,
    });
  }
  if (options.query && options.query !== '*') {
    chips.push({
      kind: 'text',
      text: options.query,
      join: 'and',
      negated: false,
    });
  }
  return chips;
}
