/**
 * The spreadsheet block's formula engine (a small, safe Excel subset).
 *
 * Mirror of `newwebsitebackend/app/modules/labs/domain/engines/blocks/sheet.py`: the storefront
 * computes the grid live while the learner types; the server recomputes it on `sheet.submit` to bind
 * variables and score `answer.checks`. Keep the two files in step so both show the same numbers.
 *
 * Cells are numbers, texts, blanks or formulas (`=` first). Refs `A1`/`$A$1`, ranges `A1:C4`,
 * `+ - * / ^ &`, comparisons, `%`, and SUM AVERAGE MIN MAX COUNT ROUND ABS IF AND OR NOT IFERROR.
 * Errors are values (`#DIV/0!`, `#REF!`, `#NAME?`, `#VALUE!`, `#CYCLE!`, `#ERROR!`).
 */

export const MAX_ROWS = 200;
export const MAX_COLS = 26;
const MAX_FORMULA = 300;
const MAX_RANGE = 2000;

export class SheetErrorValue {
  constructor(readonly code: string) {}
  toString() {
    return this.code;
  }
}

export type SheetValue = number | string | boolean | SheetErrorValue | null;
export type RawCell = number | string | boolean | null | undefined;

class SheetError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const NUMERIC = /^\s*-?\d+(?:\.\d+)?\s*$/;
const CELL = /^\$?([A-Z])\$?([1-9][0-9]{0,2})$/;
// Capture groups in order: number, string, range, ref, name, operator.
const TOKEN_KINDS = ["num", "str", "range", "ref", "name", "op"] as const;
const TOKEN =
  /\s*(?:(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|("(?:[^"]|"")*")|(\$?[A-Za-z]\$?\d+:\$?[A-Za-z]\$?\d+)|(\$?[A-Za-z]\$?\d+(?![A-Za-z0-9_(]))|([A-Za-z][A-Za-z0-9_.]*)|(<>|<=|>=|[-+*/^&=<>%(),]))/y;

export function parseCell(ref: string): [number, number] | null {
  const match = CELL.exec(ref.trim().toUpperCase());
  if (!match) return null;
  const row = Number(match[2]) - 1;
  if (row >= MAX_ROWS) return null;
  return [row, match[1].charCodeAt(0) - 65];
}

export function cellName(row: number, col: number): string {
  return `${String.fromCharCode(65 + col)}${row + 1}`;
}

type Token = [kind: string, value: string];

function tokens(source: string): Token[] {
  const out: Token[] = [];
  const text = source.trimEnd();
  let position = 0;
  while (position < text.length) {
    TOKEN.lastIndex = position;
    const match = TOKEN.exec(text);
    if (!match || match.index !== position || TOKEN.lastIndex === position) throw new SheetError("#ERROR!");
    position = TOKEN.lastIndex;
    const index = TOKEN_KINDS.findIndex((_, group) => match[group + 1] !== undefined);
    if (index < 0) throw new SheetError("#ERROR!");
    out.push([TOKEN_KINDS[index], match[index + 1]]);
  }
  return out;
}

type Node =
  | ["num", number]
  | ["str", string]
  | ["bool", boolean]
  | ["ref", string]
  | ["range", string]
  | ["name", string]
  | ["neg", Node]
  | ["pct", Node]
  | ["bin", string, Node, Node]
  | ["call", string, Node[]];

class Parser {
  private index = 0;
  constructor(private readonly list: Token[]) {}

  private peek(): Token | undefined {
    return this.list[this.index];
  }
  private take(value?: string): Token {
    const token = this.peek();
    if (!token || (value !== undefined && token[1] !== value)) throw new SheetError("#ERROR!");
    this.index += 1;
    return token;
  }
  private at(...values: string[]): boolean {
    const token = this.peek();
    return Boolean(token && token[0] === "op" && values.includes(token[1]));
  }

  parse(): Node {
    const node = this.compare();
    if (this.peek()) throw new SheetError("#ERROR!");
    return node;
  }
  private compare(): Node {
    let node = this.concat();
    while (this.at("=", "<>", "<", ">", "<=", ">=")) node = ["bin", this.take()[1], node, this.concat()];
    return node;
  }
  private concat(): Node {
    let node = this.additive();
    while (this.at("&")) node = ["bin", this.take()[1], node, this.additive()];
    return node;
  }
  private additive(): Node {
    let node = this.term();
    while (this.at("+", "-")) node = ["bin", this.take()[1], node, this.term()];
    return node;
  }
  private term(): Node {
    let node = this.power();
    while (this.at("*", "/")) node = ["bin", this.take()[1], node, this.power()];
    return node;
  }
  private power(): Node {
    let node = this.unary();
    while (this.at("^")) node = ["bin", this.take()[1], node, this.unary()];
    return node;
  }
  private unary(): Node {
    if (this.at("-")) {
      this.take();
      return ["neg", this.unary()];
    }
    if (this.at("+")) {
      this.take();
      return this.unary();
    }
    let node = this.primary();
    while (this.at("%")) {
      this.take();
      node = ["pct", node];
    }
    return node;
  }
  private primary(): Node {
    const token = this.peek();
    if (!token) throw new SheetError("#ERROR!");
    const [kind, value] = token;
    if (kind === "num") {
      this.take();
      return ["num", Number(value)];
    }
    if (kind === "str") {
      this.take();
      return ["str", value.slice(1, -1).replaceAll('""', '"')];
    }
    if (kind === "ref") {
      this.take();
      return ["ref", value.toUpperCase()];
    }
    if (kind === "range") {
      this.take();
      return ["range", value.toUpperCase()];
    }
    if (kind === "name") {
      this.take();
      const name = value.toUpperCase();
      if (this.at("(")) {
        this.take("(");
        const args: Node[] = [];
        if (!this.at(")")) {
          args.push(this.compare());
          while (this.at(",")) {
            this.take();
            args.push(this.compare());
          }
        }
        this.take(")");
        return ["call", name, args];
      }
      if (name === "TRUE" || name === "FALSE") return ["bool", name === "TRUE"];
      return ["name", name];
    }
    if (kind === "op" && value === "(") {
      this.take();
      const node = this.compare();
      this.take(")");
      return node;
    }
    throw new SheetError("#ERROR!");
  }
}

function toNumber(value: SheetValue): number {
  if (value instanceof SheetErrorValue) throw new SheetError(value.code);
  if (value === null || value === "") return 0;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number") return value;
  const trimmed = value.trim();
  const number = Number(trimmed);
  if (!trimmed || Number.isNaN(number)) throw new SheetError("#VALUE!");
  return number;
}

export function formatNumber(value: number): string {
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  return value.toFixed(10).replace(/0+$/, "").replace(/\.$/, "");
}

function toText(value: SheetValue): string {
  if (value instanceof SheetErrorValue) throw new SheetError(value.code);
  if (value === null) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") return formatNumber(value);
  return value;
}

function truthy(value: SheetValue): boolean {
  if (value instanceof SheetErrorValue) throw new SheetError(value.code);
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase();
    if (upper === "TRUE" || upper === "FALSE") return upper === "TRUE";
  }
  return toNumber(value) !== 0;
}

function finite(value: number): number {
  if (!Number.isFinite(value)) throw new SheetError("#VALUE!");
  return value;
}

export function roundHalfAway(value: number, digits: number): number {
  const factor = 10 ** digits;
  const scaled = Math.abs(value) * factor;
  const rounded = Math.floor(scaled + 0.5 + scaled * 1e-12) / factor;
  return value < 0 ? -rounded : rounded;
}

function compareValues(op: string, left: SheetValue, right: SheetValue): boolean {
  if (left instanceof SheetErrorValue) throw new SheetError(left.code);
  if (right instanceof SheetErrorValue) throw new SheetError(right.code);
  const numeric = [left, right].every((v) => v === null || typeof v === "number" || typeof v === "boolean");
  const a: number | string = numeric ? toNumber(left) : toText(left).toLowerCase();
  const b: number | string = numeric ? toNumber(right) : toText(right).toLowerCase();
  switch (op) {
    case "=":
      return a === b;
    case "<>":
      return a !== b;
    case "<":
      return a < b;
    case ">":
      return a > b;
    case "<=":
      return a <= b;
    default:
      return a >= b;
  }
}

function fsum(numbers: number[]): number {
  // Neumaier summation, close to Python's math.fsum for the sums a lab sheet holds.
  let sum = 0;
  let compensation = 0;
  for (const value of numbers) {
    const total = sum + value;
    compensation += Math.abs(sum) >= Math.abs(value) ? sum - total + value : value - total + sum;
    sum = total;
  }
  return sum + compensation;
}

type Evaluated = SheetValue | SheetValue[];

/** A grid of raw cells computed lazily with cycle detection. */
export class Sheet {
  private readonly raw = new Map<string, RawCell>();
  private readonly cache = new Map<string, SheetValue>();
  private readonly active = new Set<string>();

  constructor(rows: readonly (readonly RawCell[] | null | undefined)[]) {
    rows.slice(0, MAX_ROWS).forEach((row, r) =>
      (row ?? []).slice(0, MAX_COLS).forEach((cell, c) => {
        if (cell !== null && cell !== undefined && cell !== "") this.raw.set(`${r}:${c}`, cell);
      }),
    );
  }

  set(ref: string, value: RawCell): void {
    const at = parseCell(ref);
    if (!at) return;
    this.raw.set(`${at[0]}:${at[1]}`, value);
    this.cache.clear();
  }

  value(ref: string): SheetValue {
    const at = parseCell(ref);
    return at ? this.at(at[0], at[1]) : new SheetErrorValue("#REF!");
  }

  rawAt(row: number, col: number): RawCell {
    return this.raw.get(`${row}:${col}`);
  }

  at(row: number, col: number): SheetValue {
    const key = `${row}:${col}`;
    if (this.cache.has(key)) return this.cache.get(key) ?? null;
    if (this.active.has(key)) return new SheetErrorValue("#CYCLE!");
    this.active.add(key);
    let result: SheetValue;
    try {
      result = this.compute(this.raw.get(key));
    } finally {
      this.active.delete(key);
    }
    this.cache.set(key, result);
    return result;
  }

  formula(text: string): SheetValue {
    return this.compute(text);
  }

  private compute(raw: RawCell): SheetValue {
    if (raw === null || raw === undefined || raw === "") return null;
    if (typeof raw === "boolean") return raw;
    if (typeof raw === "number") return Number.isFinite(raw) ? raw : new SheetErrorValue("#VALUE!");
    if (!raw.startsWith("=")) return NUMERIC.test(raw) ? Number(raw) : raw;
    if (raw.length > MAX_FORMULA) return new SheetErrorValue("#ERROR!");
    try {
      const result = this.evaluate(new Parser(tokens(raw.slice(1))).parse());
      if (Array.isArray(result)) throw new SheetError("#VALUE!");
      if (typeof result === "number") finite(result);
      return result === null ? 0 : result;
    } catch (error) {
      if (error instanceof SheetError) return new SheetErrorValue(error.code);
      if (error instanceof RangeError) return new SheetErrorValue("#ERROR!");
      throw error;
    }
  }

  private range(text: string): SheetValue[] {
    const [start, end] = text.split(":");
    const a = parseCell(start);
    const b = parseCell(end);
    if (!a || !b) throw new SheetError("#REF!");
    const rows = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
    const cols = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    if ((rows[1] - rows[0] + 1) * (cols[1] - cols[0] + 1) > MAX_RANGE) throw new SheetError("#REF!");
    const out: SheetValue[] = [];
    for (let r = rows[0]; r <= rows[1]; r += 1) for (let c = cols[0]; c <= cols[1]; c += 1) out.push(this.at(r, c));
    return out;
  }

  private evaluate(node: Node): Evaluated {
    switch (node[0]) {
      case "num":
      case "str":
      case "bool":
        return node[1];
      case "ref": {
        const at = parseCell(node[1]);
        if (!at) throw new SheetError("#REF!");
        const value = this.at(at[0], at[1]);
        if (value instanceof SheetErrorValue) throw new SheetError(value.code);
        return value;
      }
      case "range":
        return this.range(node[1]);
      case "name":
        throw new SheetError("#NAME?");
      case "neg":
        return -toNumber(this.scalar(node[1]));
      case "pct":
        return toNumber(this.scalar(node[1])) / 100;
      case "bin":
        return this.binary(node[1], this.scalar(node[2]), this.scalar(node[3]));
      case "call":
        return this.call(node[1], node[2]);
    }
  }

  private scalar(node: Node): SheetValue {
    const value = this.evaluate(node);
    if (Array.isArray(value)) throw new SheetError("#VALUE!");
    return value;
  }

  private binary(op: string, left: SheetValue, right: SheetValue): SheetValue {
    if (op === "&") return toText(left) + toText(right);
    if (["=", "<>", "<", ">", "<=", ">="].includes(op)) return compareValues(op, left, right);
    const a = toNumber(left);
    const b = toNumber(right);
    if (op === "+") return finite(a + b);
    if (op === "-") return finite(a - b);
    if (op === "*") return finite(a * b);
    if (op === "/") {
      if (b === 0) throw new SheetError("#DIV/0!");
      return finite(a / b);
    }
    if (op === "^") return finite(a ** b);
    throw new SheetError("#ERROR!");
  }

  private numbers(args: Node[]): number[] {
    const out: number[] = [];
    for (const arg of args) {
      const value = this.evaluate(arg);
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item instanceof SheetErrorValue) throw new SheetError(item.code);
          if (typeof item === "number") out.push(item);
        }
      } else out.push(toNumber(value));
    }
    return out;
  }

  private arity(args: Node[], low: number, high: number): void {
    if (args.length < low || args.length > high) throw new SheetError("#VALUE!");
  }

  private call(name: string, args: Node[]): SheetValue {
    switch (name) {
      case "SUM":
        return finite(fsum(this.numbers(args)));
      case "AVERAGE": {
        const numbers = this.numbers(args);
        if (!numbers.length) throw new SheetError("#DIV/0!");
        return finite(fsum(numbers) / numbers.length);
      }
      case "MIN":
      case "MAX": {
        const numbers = this.numbers(args);
        return numbers.length ? (name === "MIN" ? Math.min(...numbers) : Math.max(...numbers)) : 0;
      }
      case "COUNT": {
        let count = 0;
        for (const arg of args) {
          const value = this.evaluate(arg);
          count += (Array.isArray(value) ? value : [value]).filter((item) => typeof item === "number").length;
        }
        return count;
      }
      case "ABS":
        this.arity(args, 1, 1);
        return Math.abs(toNumber(this.scalar(args[0])));
      case "ROUND": {
        this.arity(args, 1, 2);
        const digits = args.length > 1 ? Math.trunc(toNumber(this.scalar(args[1]))) : 0;
        return roundHalfAway(toNumber(this.scalar(args[0])), Math.max(-10, Math.min(10, digits)));
      }
      case "IF":
        this.arity(args, 2, 3);
        if (truthy(this.scalar(args[0]))) return this.scalar(args[1]);
        return args.length > 2 ? this.scalar(args[2]) : false;
      case "AND":
      case "OR": {
        if (!args.length) throw new SheetError("#VALUE!");
        const flags: boolean[] = [];
        for (const arg of args) {
          const value = this.evaluate(arg);
          if (Array.isArray(value)) {
            for (const item of value) if (item !== null && typeof item !== "string") flags.push(truthy(item));
          } else flags.push(truthy(value));
        }
        return name === "AND" ? flags.every(Boolean) : flags.some(Boolean);
      }
      case "NOT":
        this.arity(args, 1, 1);
        return !truthy(this.scalar(args[0]));
      case "IFERROR":
        this.arity(args, 2, 2);
        try {
          const value = this.scalar(args[0]);
          if (value instanceof SheetErrorValue) throw new SheetError(value.code);
          return value;
        } catch (error) {
          if (error instanceof SheetError) return this.scalar(args[1]);
          throw error;
        }
      default:
        throw new SheetError("#NAME?");
    }
  }
}

/** The cells the learner may edit, normalised (`b3` → `B3`). */
export function inputCells(inputs: readonly ({ cell?: string } | string)[] | undefined): string[] {
  const out: string[] = [];
  for (const item of inputs ?? []) {
    const ref = String(typeof item === "string" ? item : item?.cell ?? "").trim().toUpperCase().replaceAll("$", "");
    if (parseCell(ref) && !out.includes(ref)) out.push(ref);
  }
  return out;
}

export function computeSheet(rows: readonly (readonly RawCell[] | null | undefined)[], cells: Record<string, RawCell> = {}): Sheet {
  const sheet = new Sheet(rows);
  for (const [ref, value] of Object.entries(cells)) sheet.set(ref, value);
  return sheet;
}

/** A learner's typed text as a cell: a number when it reads as one, else text or a formula. */
export function cellFromInput(text: string): string | number {
  const trimmed = text.trim().slice(0, MAX_FORMULA);
  return trimmed && !trimmed.startsWith("=") && NUMERIC.test(trimmed) ? Number(trimmed) : trimmed;
}
