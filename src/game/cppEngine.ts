import {
  CppValue,
  CppVarType,
  CppVariable,
  Difficulty,
  Direction,
  EnemyState,
  GameMode,
  StepActionEvent,
  WeaponSpec,
  WorldSnapshot,
} from './types';
import { getUpgradedWeaponStats } from './progression';
import {
  GRID_HEIGHT,
  WEAPON_CATALOG,
  cloneSnapshot,
  isKnownWeaponString,
  isWeaponLikeString,
  resolveWeaponSpec,
} from './waves';

// Bottom-left Cartesian coordinate helpers: (0,0) is bottom-left corner, +y is UP.
const toUserY = (internalY: number): number => GRID_HEIGHT - 1 - internalY;
const fromUserY = (userY: number): number => GRID_HEIGHT - 1 - userY;

const oppositeDirection = (dir: Direction): Direction => {
  if (dir === 'left') return 'right';
  if (dir === 'right') return 'left';
  if (dir === 'up') return 'down';
  return 'up';
};

const dirDelta = (dir: Direction): [number, number] => {
  if (dir === 'up') return [0, -1];
  if (dir === 'down') return [0, 1];
  if (dir === 'left') return [-1, 0];
  return [1, 0];
};

// ---------------- LEXER ----------------

type TokenKind =
  | 'ident'
  | 'number'
  | 'string'
  | 'symbol'
  | 'op'
  | 'eof';

interface Token {
  kind: TokenKind;
  value: string;
  line: number;
}

function tokenizeCpp(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  const len = source.length;

  while (i < len) {
    const ch = source[i];

    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++;
      continue;
    }
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }

    // Preprocessor (#include ...)
    if (ch === '#') {
      while (i < len && source[i] !== '\n') i++;
      continue;
    }

    // Single-line comment
    if (ch === '/' && source[i + 1] === '/') {
      while (i < len && source[i] !== '\n') i++;
      continue;
    }

    // Multi-line comment
    if (ch === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }

    // String literal
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let str = '';
      while (i < len && source[i] !== quote) {
        if (source[i] === '\\' && i + 1 < len) {
          const next = source[i + 1];
          if (next === 'n') str += '\n';
          else if (next === 't') str += '\t';
          else str += next;
          i += 2;
        } else {
          if (source[i] === '\n') {
            throw new Error(`Line ${line}: Unterminated string literal`);
          }
          str += source[i];
          i++;
        }
      }
      if (i >= len) {
        throw new Error(`Line ${line}: Unterminated string literal`);
      }
      i++;
      tokens.push({ kind: 'string', value: str, line });
      continue;
    }

    // Number literal
    if (/[0-9]/.test(ch)) {
      let numStr = '';
      while (i < len && /[0-9.]/.test(source[i])) {
        numStr += source[i];
        i++;
      }
      tokens.push({ kind: 'number', value: numStr, line });
      continue;
    }

    // Identifier (handle std:: prefix)
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < len && /[a-zA-Z0-9_]/.test(source[i])) {
        ident += source[i];
        i++;
      }
      if (ident === 'std' && source[i] === ':' && source[i + 1] === ':') {
        i += 2;
        let sub = '';
        while (i < len && /[a-zA-Z0-9_]/.test(source[i])) {
          sub += source[i];
          i++;
        }
        ident = sub || ident;
      }
      tokens.push({ kind: 'ident', value: ident, line });
      continue;
    }

    // Two-char operators
    const two = source.slice(i, i + 2);
    if (
      [
        '<<',
        '>>',
        '==',
        '!=',
        '<=',
        '>=',
        '&&',
        '||',
        '++',
        '--',
        '+=',
        '-=',
        '*=',
        '/=',
      ].includes(two)
    ) {
      tokens.push({ kind: 'op', value: two, line });
      i += 2;
      continue;
    }

    // Single-char operators
    if ('+-*/%<>=!'.includes(ch)) {
      tokens.push({ kind: 'op', value: ch, line });
      i++;
      continue;
    }

    // Punctuation symbols including '.' for member access and '?:' for ternary
    if ('(){}[];,.?:'.includes(ch)) {
      tokens.push({ kind: 'symbol', value: ch, line });
      i++;
      continue;
    }

    throw new Error(`Line ${line}: Unexpected character '${ch}'`);
  }

  tokens.push({ kind: 'eof', value: '', line });
  return tokens;
}

// ---------------- AST TYPES ----------------

type Expr =
  | { kind: 'literal'; value: CppValue }
  | { kind: 'array_lit'; elements: Expr[]; line: number }
  | { kind: 'var'; name: string; line: number }
  | { kind: 'index'; target: Expr; index: Expr; line: number }
  | { kind: 'member'; object: Expr; prop: string; line: number }
  | { kind: 'method'; object: Expr; method: string; args: Expr[]; line: number }
  | { kind: 'unary'; op: string; expr: Expr; line: number }
  | { kind: 'update'; op: '++' | '--'; name: string; prefix: boolean; line: number }
  | { kind: 'binary'; op: string; left: Expr; right: Expr; line: number }
  | { kind: 'ternary'; cond: Expr; thenExpr: Expr; elseExpr: Expr; line: number }
  | { kind: 'call'; name: string; args: Expr[]; line: number };

type Stmt =
  | { kind: 'block'; body: Stmt[] }
  | { kind: 'var_decl'; varType: CppVarType; name: string; init?: Expr; line: number }
  | { kind: 'assign'; name: string; op: string; value: Expr; line: number }
  | { kind: 'expr'; expr: Expr; line: number }
  | { kind: 'cout'; parts: Expr[]; line: number }
  | { kind: 'if'; cond: Expr; thenBranch: Stmt; elseBranch?: Stmt; line: number }
  | { kind: 'while'; cond: Expr; body: Stmt; line: number }
  | { kind: 'do_while'; cond: Expr; body: Stmt; line: number }
  | { kind: 'for'; init?: Stmt; cond?: Expr; update?: Stmt; body: Stmt; line: number }
  | {
      kind: 'func_decl';
      returnType: string;
      name: string;
      params: Array<{ varType: CppVarType; name: string }>;
      body: Stmt;
      line: number;
    }
  | { kind: 'return'; expr?: Expr; line: number }
  | { kind: 'break'; line: number }
  | { kind: 'continue'; line: number };

const TYPE_KEYWORDS = new Set([
  'string',
  'int',
  'float',
  'double',
  'bool',
  'auto',
  'void',
  'const',
  'vector',
  'size_t',
  'target',
  'gun',
  'weapon',
  'ammo',
  'sword',
  'bow',
]);

// ---------------- PARSER ----------------

class CppParser {
  private pos = 0;

  constructor(private tokens: Token[]) {}

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  private advance(): Token {
    const t = this.tokens[this.pos];
    if (t.kind !== 'eof') this.pos++;
    return t;
  }

  private match(kind: TokenKind, value?: string): boolean {
    const t = this.peek();
    if (t.kind !== kind) return false;
    if (value !== undefined && t.value !== value) return false;
    this.advance();
    return true;
  }

  private expect(kind: TokenKind, value: string, message?: string): Token {
    const t = this.peek();
    if (t.kind === kind && t.value === value) {
      return this.advance();
    }
    throw new Error(
      message ?? `Line ${t.line}: Expected '${value}' before '${t.value || 'end of input'}'`
    );
  }

  public parseProgram(): Stmt[] {
    const stmts: Stmt[] = [];
    while (this.peek().kind !== 'eof') {
      if (this.peek().kind === 'ident' && this.peek().value === 'using') {
        while (this.peek().kind !== 'eof' && !this.match('symbol', ';')) {
          this.advance();
        }
        continue;
      }
      stmts.push(this.parseStatement());
    }
    return stmts;
  }

  private isTypeStart(): boolean {
    const t = this.peek();
    return t.kind === 'ident' && TYPE_KEYWORDS.has(t.value);
  }

  private mapCppType(raw: string): CppVarType {
    if (
      raw === 'string' ||
      raw === 'gun' ||
      raw === 'weapon' ||
      raw === 'ammo' ||
      raw === 'sword' ||
      raw === 'bow'
    ) {
      return 'string';
    }
    if (raw === 'bool') return 'bool';
    if (raw === 'float' || raw === 'double') return 'float';
    if (raw === 'vector') return 'array';
    if (raw === 'target') return 'target';
    return 'int';
  }

  private parseStatement(requireSemicolon = true): Stmt {
    const t = this.peek();

    if (t.kind === 'symbol' && t.value === '{') {
      this.advance();
      const body: Stmt[] = [];
      while (this.peek().kind !== 'eof' && !(this.peek().kind === 'symbol' && this.peek().value === '}')) {
        body.push(this.parseStatement());
      }
      this.expect('symbol', '}', `Line ${t.line}: Expected closing '}'`);
      return { kind: 'block', body };
    }

    if (t.kind === 'symbol' && t.value === ';') {
      this.advance();
      return { kind: 'block', body: [] };
    }

    if (t.kind === 'ident' && t.value === 'if') return this.parseIf();
    if (t.kind === 'ident' && t.value === 'while') return this.parseWhile();
    if (t.kind === 'ident' && t.value === 'do') return this.parseDoWhile();
    if (t.kind === 'ident' && t.value === 'for') return this.parseFor();

    if (t.kind === 'ident' && t.value === 'return') {
      this.advance();
      let expr: Expr | undefined;
      if (!(this.peek().kind === 'symbol' && this.peek().value === ';')) {
        expr = this.parseExpr();
      }
      if (requireSemicolon) this.expect('symbol', ';', `Line ${t.line}: Missing ';' after return`);
      return { kind: 'return', expr, line: t.line };
    }
    if (t.kind === 'ident' && t.value === 'break') {
      this.advance();
      if (requireSemicolon) this.expect('symbol', ';', `Line ${t.line}: Missing ';' after break`);
      return { kind: 'break', line: t.line };
    }
    if (t.kind === 'ident' && t.value === 'continue') {
      this.advance();
      if (requireSemicolon) this.expect('symbol', ';', `Line ${t.line}: Missing ';' after continue`);
      return { kind: 'continue', line: t.line };
    }
    if (t.kind === 'ident' && t.value === 'cout') {
      return this.parseCout(requireSemicolon);
    }

    if (this.isTypeStart()) {
      return this.parseDeclOrFunc(requireSemicolon);
    }

    if (
      t.kind === 'ident' &&
      this.peek(1).kind === 'op' &&
      ['=', '+=', '-=', '*=', '/='].includes(this.peek(1).value)
    ) {
      const nameTok = this.advance();
      const opTok = this.advance();
      const val = this.parseExpr();
      if (requireSemicolon) {
        this.expect('symbol', ';', `Line ${nameTok.line}: Missing ';' after assignment`);
      }
      return { kind: 'assign', name: nameTok.value, op: opTok.value, value: val, line: nameTok.line };
    }

    const expr = this.parseExpr();
    if (requireSemicolon) {
      this.expect('symbol', ';', `Line ${t.line}: Missing ';' at end of statement`);
    }
    return { kind: 'expr', expr, line: t.line };
  }

  private parseDeclOrFunc(requireSemicolon: boolean): Stmt {
    const startTok = this.advance();
    let typeName = startTok.value;
    if (typeName === 'const') {
      if (!this.isTypeStart()) {
        throw new Error(`Line ${startTok.line}: Expected type after 'const'`);
      }
      typeName = this.advance().value;
    }

    // Handle vector<string> / vector<int>
    let isArrayType = false;
    if (typeName === 'vector' && this.match('op', '<')) {
      isArrayType = true;
      if (this.peek().kind === 'ident') this.advance();
      this.expect('op', '>', `Line ${startTok.line}: Expected '>' after vector type`);
    }

    const nameTok = this.peek();
    if (nameTok.kind !== 'ident') {
      throw new Error(`Line ${startTok.line}: Expected variable or function name`);
    }
    this.advance();

    // Function declaration: type name(params) { ... }
    if (this.match('symbol', '(')) {
      const params: Array<{ varType: CppVarType; name: string }> = [];
      if (!(this.peek().kind === 'symbol' && this.peek().value === ')')) {
        do {
          const pTypeTok = this.peek();
          if (pTypeTok.kind !== 'ident' || !TYPE_KEYWORDS.has(pTypeTok.value)) {
            throw new Error(`Line ${pTypeTok.line}: Expected parameter type`);
          }
          this.advance();
          const pNameTok = this.peek();
          if (pNameTok.kind !== 'ident') {
            throw new Error(`Line ${pTypeTok.line}: Expected parameter name`);
          }
          this.advance();
          params.push({ varType: this.mapCppType(pTypeTok.value), name: pNameTok.value });
        } while (this.match('symbol', ','));
      }
      this.expect('symbol', ')', `Line ${startTok.line}: Expected ')' after function parameters`);
      const body = this.parseStatement();
      return {
        kind: 'func_decl',
        returnType: typeName,
        name: nameTok.value,
        params,
        body,
        line: startTok.line,
      };
    }

    // C-style array brackets: string weapons[] = {...}; or string weapons[2] = {...};
    if (this.match('symbol', '[')) {
      isArrayType = true;
      if (!(this.peek().kind === 'symbol' && this.peek().value === ']')) {
        this.parseExpr();
      }
      this.expect('symbol', ']', `Line ${startTok.line}: Expected ']' in array declaration`);
    }

    let init: Expr | undefined;
    if (this.match('op', '=')) {
      init = this.parseInitializerOrExpr();
    }
    if (requireSemicolon) {
      this.expect('symbol', ';', `Line ${startTok.line}: Missing ';' after '${nameTok.value}' declaration`);
    }

    return {
      kind: 'var_decl',
      varType: isArrayType ? 'array' : this.mapCppType(typeName),
      name: nameTok.value,
      init,
      line: startTok.line,
    };
  }

  private parseInitializerOrExpr(): Expr {
    const t = this.peek();
    if (t.kind === 'symbol' && t.value === '{') {
      this.advance();
      const elements: Expr[] = [];
      if (!(this.peek().kind === 'symbol' && this.peek().value === '}')) {
        do {
          elements.push(this.parseExpr());
        } while (this.match('symbol', ','));
      }
      this.expect('symbol', '}', `Line ${t.line}: Expected '}' closing initializer list`);
      return { kind: 'array_lit', elements, line: t.line };
    }
    return this.parseExpr();
  }

  private parseCout(requireSemicolon: boolean): Stmt {
    const start = this.advance();
    const parts: Expr[] = [];
    while (this.match('op', '<<')) {
      if (this.peek().kind === 'ident' && this.peek().value === 'endl') {
        this.advance();
        parts.push({ kind: 'literal', value: '\n' });
      } else {
        parts.push(this.parseExpr());
      }
    }
    if (requireSemicolon) {
      this.expect('symbol', ';', `Line ${start.line}: Missing ';' after cout statement`);
    }
    return { kind: 'cout', parts, line: start.line };
  }

  private parseIf(): Stmt {
    const start = this.advance();
    this.expect('symbol', '(');
    const cond = this.parseExpr();
    this.expect('symbol', ')');
    const thenBranch = this.parseStatement();
    let elseBranch: Stmt | undefined;
    if (this.peek().kind === 'ident' && this.peek().value === 'else') {
      this.advance();
      elseBranch = this.parseStatement();
    }
    return { kind: 'if', cond, thenBranch, elseBranch, line: start.line };
  }

  private parseWhile(): Stmt {
    const start = this.advance();
    this.expect('symbol', '(', `Line ${start.line}: Expected '(' after 'while'`);
    if (this.peek().kind === 'symbol' && this.peek().value === ')') {
      throw new Error(`Line ${start.line}: Missing condition inside while(...)`);
    }
    const cond = this.parseExpr();
    this.expect('symbol', ')', `Line ${start.line}: Expected ')' after while condition`);
    const body = this.parseStatement();
    return { kind: 'while', cond, body, line: start.line };
  }

  private parseDoWhile(): Stmt {
    const start = this.advance();
    const body = this.parseStatement();
    if (!(this.peek().kind === 'ident' && this.peek().value === 'while')) {
      throw new Error(`Line ${start.line}: Expected 'while' after 'do' block`);
    }
    this.advance();
    this.expect('symbol', '(', `Line ${start.line}: Expected '(' after 'while'`);
    if (this.peek().kind === 'symbol' && this.peek().value === ')') {
      throw new Error(`Line ${start.line}: Missing condition inside while(...)`);
    }
    const cond = this.parseExpr();
    this.expect('symbol', ')', `Line ${start.line}: Expected ')' after while condition`);
    this.expect('symbol', ';', `Line ${start.line}: Missing ';' after do-while condition`);
    return { kind: 'do_while', cond, body, line: start.line };
  }

  private parseFor(): Stmt {
    const start = this.advance();
    this.expect('symbol', '(');

    let init: Stmt | undefined;
    if (!this.match('symbol', ';')) {
      init = this.parseStatement(true);
    }

    let cond: Expr | undefined;
    if (!this.match('symbol', ';')) {
      cond = this.parseExpr();
      this.expect('symbol', ';');
    }

    let update: Stmt | undefined;
    if (!(this.peek().kind === 'symbol' && this.peek().value === ')')) {
      update = this.parseStatement(false);
    }
    this.expect('symbol', ')');
    const body = this.parseStatement();
    return { kind: 'for', init, cond, update, body, line: start.line };
  }

  private parseExpr(): Expr {
    return this.parseTernary();
  }

  private parseTernary(): Expr {
    const cond = this.parseOr();
    if (this.peek().kind === 'symbol' && this.peek().value === '?') {
      const qTok = this.advance();
      const thenExpr = this.parseExpr();
      this.expect('symbol', ':', `Line ${qTok.line}: Expected ':' in ternary expression`);
      const elseExpr = this.parseExpr();
      return { kind: 'ternary', cond, thenExpr, elseExpr, line: qTok.line };
    }
    return cond;
  }

  private parseOr(): Expr {
    let left = this.parseAnd();
    while (this.peek().kind === 'op' && this.peek().value === '||') {
      const op = this.advance();
      const right = this.parseAnd();
      left = { kind: 'binary', op: op.value, left, right, line: op.line };
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseEquality();
    while (this.peek().kind === 'op' && this.peek().value === '&&') {
      const op = this.advance();
      const right = this.parseEquality();
      left = { kind: 'binary', op: op.value, left, right, line: op.line };
    }
    return left;
  }

  private parseEquality(): Expr {
    let left = this.parseCompare();
    while (this.peek().kind === 'op' && (this.peek().value === '==' || this.peek().value === '!=')) {
      const op = this.advance();
      const right = this.parseCompare();
      left = { kind: 'binary', op: op.value, left, right, line: op.line };
    }
    return left;
  }

  private parseCompare(): Expr {
    let left = this.parseAdd();
    while (
      this.peek().kind === 'op' &&
      ['<', '<=', '>', '>='].includes(this.peek().value)
    ) {
      const op = this.advance();
      const right = this.parseAdd();
      left = { kind: 'binary', op: op.value, left, right, line: op.line };
    }
    return left;
  }

  private parseAdd(): Expr {
    let left = this.parseMul();
    while (this.peek().kind === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.advance();
      const right = this.parseMul();
      left = { kind: 'binary', op: op.value, left, right, line: op.line };
    }
    return left;
  }

  private parseMul(): Expr {
    let left = this.parseUnary();
    while (this.peek().kind === 'op' && ['*', '/', '%'].includes(this.peek().value)) {
      const op = this.advance();
      const right = this.parseUnary();
      left = { kind: 'binary', op: op.value, left, right, line: op.line };
    }
    return left;
  }

  private parseUnary(): Expr {
    const t = this.peek();
    if (t.kind === 'op' && (t.value === '!' || t.value === '-')) {
      this.advance();
      return { kind: 'unary', op: t.value, expr: this.parseUnary(), line: t.line };
    }
    if (t.kind === 'op' && (t.value === '++' || t.value === '--')) {
      this.advance();
      const target = this.peek();
      if (target.kind !== 'ident') {
        throw new Error(`Line ${t.line}: Expected variable after '${t.value}'`);
      }
      this.advance();
      return { kind: 'update', op: t.value, name: target.value, prefix: true, line: t.line };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let expr = this.parsePrimary();

    while (true) {
      const t = this.peek();
      if (t.kind === 'symbol' && t.value === '[') {
        this.advance();
        const indexExpr = this.parseExpr();
        this.expect('symbol', ']', `Line ${t.line}: Missing ']' after index`);
        expr = { kind: 'index', target: expr, index: indexExpr, line: t.line };
        continue;
      }
      if (t.kind === 'symbol' && t.value === '.') {
        this.advance();
        const propTok = this.peek();
        if (propTok.kind !== 'ident') {
          throw new Error(`Line ${t.line}: Expected member name after '.'`);
        }
        this.advance();
        if (this.match('symbol', '(')) {
          const args: Expr[] = [];
          if (!(this.peek().kind === 'symbol' && this.peek().value === ')')) {
            do {
              args.push(this.parseExpr());
            } while (this.match('symbol', ','));
          }
          this.expect('symbol', ')', `Line ${propTok.line}: Missing ')' in .${propTok.value}()`);
          expr = { kind: 'method', object: expr, method: propTok.value, args, line: propTok.line };
        } else {
          expr = { kind: 'member', object: expr, prop: propTok.value, line: propTok.line };
        }
        continue;
      }
      if (
        expr.kind === 'var' &&
        t.kind === 'op' &&
        (t.value === '++' || t.value === '--')
      ) {
        this.advance();
        expr = { kind: 'update', op: t.value, name: expr.name, prefix: false, line: t.line };
        continue;
      }
      break;
    }

    return expr;
  }

  private parsePrimary(): Expr {
    const t = this.peek();
    if (t.kind === 'number') {
      this.advance();
      return { kind: 'literal', value: Number(t.value) };
    }
    if (t.kind === 'string') {
      this.advance();
      return { kind: 'literal', value: t.value };
    }
    if (t.kind === 'ident' && (t.value === 'true' || t.value === 'false')) {
      this.advance();
      return { kind: 'literal', value: t.value === 'true' };
    }
    if (t.kind === 'symbol' && t.value === '(') {
      this.advance();
      const expr = this.parseExpr();
      this.expect('symbol', ')');
      return expr;
    }
    if (t.kind === 'ident') {
      this.advance();
      if (this.match('symbol', '(')) {
        const args: Expr[] = [];
        if (!(this.peek().kind === 'symbol' && this.peek().value === ')')) {
          do {
            args.push(this.parseExpr());
          } while (this.match('symbol', ','));
        }
        this.expect('symbol', ')', `Line ${t.line}: Missing ')' in call to ${t.value}()`);
        return { kind: 'call', name: t.value, args, line: t.line };
      }
      return { kind: 'var', name: t.value, line: t.line };
    }

    throw new Error(`Line ${t.line}: Unexpected token '${t.value || 'end of input'}'`);
  }
}

// ---------------- SIMULATION & INTERPRETER ----------------

class ReturnSignal {
  constructor(public value: CppValue | undefined) {}
}
class BreakSignal {}
class ContinueSignal {}

function isTileWalkable(snap: WorldSnapshot, x: number, y: number, ignoreEnemyId?: string): boolean {
  if (x < 0 || y < 0 || x >= snap.map.width || y >= snap.map.height) return false;
  const tile = snap.map.tiles[y][x];
  if (tile === 'wall' || tile === 'water') return false;
  for (const e of snap.enemies) {
    if (e.alive && e.id !== ignoreEnemyId && e.x === x && e.y === y) return false;
  }
  return true;
}

function traceLineOfSight(
  snap: WorldSnapshot,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): { clear: boolean; blockTile: { x: number; y: number } | null } {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return { clear: true, blockTile: null };

  // Super-sampled raymarch from tile center to tile center so bullets cannot slip through walls or corners.
  const steps = Math.max(12, Math.ceil(dist * 12));
  let prevX = x0;
  let prevY = y0;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const fx = x0 + 0.5 + dx * t;
    const fy = y0 + 0.5 + dy * t;
    const cx = Math.floor(fx);
    const cy = Math.floor(fy);

    if (cx === x0 && cy === y0) continue;

    // Prevent sneaking diagonally between two touching wall corners (including 1-tile diagonal target).
    if (cx !== prevX && cy !== prevY) {
      const sideA = snap.map.tiles[prevY]?.[cx] === 'wall';
      const sideB = snap.map.tiles[cy]?.[prevX] === 'wall';
      if (sideA && sideB) {
        return { clear: false, blockTile: { x: cx, y: prevY } };
      }
    }

    if (cx === x1 && cy === y1) break;

    if (snap.map.tiles[cy]?.[cx] === 'wall') {
      return { clear: false, blockTile: { x: cx, y: cy } };
    }

    prevX = cx;
    prevY = cy;
  }

  return { clear: true, blockTile: null };
}

function hasLineOfSight(snap: WorldSnapshot, x0: number, y0: number, x1: number, y1: number): boolean {
  return traceLineOfSight(snap, x0, y0, x1, y1).clear;
}

function stepTowards(
  snap: WorldSnapshot,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  avoidHero = false
): { x: number; y: number } | null {
  const candidates: Array<{ x: number; y: number; dist: number }> = [];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dy] of dirs) {
    const nx = fromX + dx;
    const ny = fromY + dy;
    if (!isTileWalkable(snap, nx, ny)) continue;
    if (avoidHero && nx === snap.hero.x && ny === snap.hero.y) continue;
    if (snap.map.tiles[ny][nx] === 'hazard') continue;
    const d = Math.abs(toX - nx) + Math.abs(toY - ny);
    candidates.push({ x: nx, y: ny, dist: d });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.dist - b.dist);
  const currentDist = Math.abs(toX - fromX) + Math.abs(toY - fromY);
  if (candidates[0].dist >= currentDist) return null;
  return { x: candidates[0].x, y: candidates[0].y };
}

function findSafePath(
  snap: WorldSnapshot,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  allowAdjacentFallback = false
): Array<{ x: number; y: number; dir: Direction }> | null {
  if (goalX < 0 || goalY < 0 || goalX >= snap.map.width || goalY >= snap.map.height) {
    return null;
  }

  const dirs: Array<{ dir: Direction; dx: number; dy: number }> = [
    { dir: 'right', dx: 1, dy: 0 },
    { dir: 'left', dx: -1, dy: 0 },
    { dir: 'up', dx: 0, dy: -1 },
    { dir: 'down', dx: 0, dy: 1 },
  ];

  const isGoalOk = (x: number, y: number): boolean => {
    const t = snap.map.tiles[y]?.[x];
    if (!t || t === 'wall' || t === 'water' || t === 'hazard') return false;
    return !snap.enemies.some((e) => e.alive && e.x === x && e.y === y);
  };

  if (startX === goalX && startY === goalY) return [];

  const targetList: Array<{ x: number; y: number }> = [];
  if (isGoalOk(goalX, goalY)) {
    targetList.push({ x: goalX, y: goalY });
  } else if (allowAdjacentFallback) {
    for (const d of dirs) {
      const ax = goalX + d.dx;
      const ay = goalY + d.dy;
      if (ax === startX && ay === startY) return [];
      if (isGoalOk(ax, ay)) {
        targetList.push({ x: ax, y: ay });
      }
    }
  }
  if (targetList.length === 0) return null;

  const targetSet = new Set(targetList.map((p) => `${p.x},${p.y}`));
  const visited = new Set<string>([`${startX},${startY}`]);
  const parent = new Map<string, { prev: string; x: number; y: number; dir: Direction }>();
  const queue: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];

  let foundKey: string | null = null;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curKey = `${cur.x},${cur.y}`;
    if (targetSet.has(curKey)) {
      foundKey = curKey;
      break;
    }
    for (const d of dirs) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= snap.map.width || ny >= snap.map.height) continue;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      if (!isGoalOk(nx, ny)) continue;
      visited.add(key);
      parent.set(key, { prev: curKey, x: nx, y: ny, dir: d.dir });
      queue.push({ x: nx, y: ny });
    }
  }

  if (!foundKey) return null;
  const path: Array<{ x: number; y: number; dir: Direction }> = [];
  let cursor = foundKey;
  while (cursor !== `${startX},${startY}`) {
    const node = parent.get(cursor);
    if (!node) break;
    path.push({ x: node.x, y: node.y, dir: node.dir });
    cursor = node.prev;
  }
  path.reverse();
  return path;
}

function computeNextEnemyIntents(snap: WorldSnapshot): void {
  for (const e of snap.enemies) {
    if (!e.alive) continue;
    if (e.archetype === 'dummy' || (e.damage === 0 && e.speed === 0)) {
      e.intent = 'wait';
      continue;
    }
    const dist = Math.abs(e.x - snap.hero.x) + Math.abs(e.y - snap.hero.y);
    if (dist <= e.range && (e.range <= 1 || hasLineOfSight(snap, e.x, e.y, snap.hero.x, snap.hero.y))) {
      e.intent = 'attack';
      e.intentTarget = { x: snap.hero.x, y: snap.hero.y };
    } else if (e.speed > 0) {
      e.intent = 'move';
      e.intentTarget = { x: snap.hero.x, y: snap.hero.y };
    } else {
      e.intent = 'wait';
    }
  }
}

function resolveEnemyTurn(snap: WorldSnapshot, events: StepActionEvent[]): void {
  if (snap.hero.hp <= 0 || snap.isTraining) return;

  for (const enemy of snap.enemies) {
    if (!enemy.alive || snap.hero.hp <= 0 || enemy.archetype === 'dummy') continue;

    let acted = false;
    const distBefore = Math.abs(enemy.x - snap.hero.x) + Math.abs(enemy.y - snap.hero.y);
    const inRange =
      distBefore <= enemy.range &&
      (enemy.range <= 1 || hasLineOfSight(snap, enemy.x, enemy.y, snap.hero.x, snap.hero.y));

    if (inRange && enemy.damage > 0) {
      snap.hero.hp = Math.max(0, snap.hero.hp - enemy.damage);
      events.push({
        type: 'enemy_attack',
        handle: enemy.handle,
        from: { x: enemy.x, y: enemy.y },
        to: { x: snap.hero.x, y: snap.hero.y },
        damage: enemy.damage,
        isRanged: enemy.range > 1,
      });
      acted = true;
    }

    if (!acted && enemy.speed > 0) {
      for (let s = 0; s < enemy.speed; s++) {
        const curDist = Math.abs(enemy.x - snap.hero.x) + Math.abs(enemy.y - snap.hero.y);
        if (curDist <= enemy.range) break;
        const nextCell = stepTowards(snap, enemy.x, enemy.y, snap.hero.x, snap.hero.y, true);
        if (!nextCell) break;
        const from = { x: enemy.x, y: enemy.y };
        enemy.x = nextCell.x;
        enemy.y = nextCell.y;
        events.push({
          type: 'enemy_move',
          handle: enemy.handle,
          from,
          to: { x: enemy.x, y: enemy.y },
        });
      }
    }
  }

  computeNextEnemyIntents(snap);
}

function checkPickupsAndHazards(
  snap: WorldSnapshot,
  events: StepActionEvent[],
  stdout?: string[]
): void {
  for (const pk of snap.pickups) {
    if (!pk.collected && pk.x === snap.hero.x && pk.y === snap.hero.y) {
      pk.collected = true;
      let eventWeaponKey: string | undefined;
      if (pk.kind === 'heal') {
        snap.hero.potions += 1;
        if (stdout) {
          stdout.push(
            `Picked up an Extra Heal potion! (${snap.hero.potions} available). Call heal(); when you need HP.`
          );
        }
      } else if (pk.kind === 'weapon' && pk.weaponValue) {
        const spec = resolveWeaponSpec(pk.weaponValue);
        eventWeaponKey = spec.key;
        if (!snap.unlockedWeapons) {
          snap.unlockedWeapons = ['fists', 'sword', 'arrows'];
        }
        if (!snap.unlockedWeapons.includes(spec.key)) {
          snap.unlockedWeapons.push(spec.key);
        }
        const varKey = spec.codeName.replace(/[^a-zA-Z0-9_]/g, '_');
        snap.variables[varKey] = {
          name: varKey,
          type: 'string',
          value: spec.codeName,
          isWeapon: true,
        };
        if (stdout) {
          const usage =
            spec.kind === 'ranged'
              ? `string a = "${spec.codeName}"; shoot(a, enemy[0]);`
              : `attack("${spec.codeName}", enemy[0]);`;
          stdout.push(
            `Chest opened! Claimed ${spec.label} ("${spec.codeName}") · Range: ${spec.range} tiles · ${spec.damage} dmg. Code: ${usage}`
          );
        }
      }
      events.push({
        type: 'pickup',
        x: pk.x,
        y: pk.y,
        label: pk.label,
        kind: pk.kind,
        weaponKey: eventWeaponKey,
      });
    }
  }

  if (snap.map.tiles[snap.hero.y]?.[snap.hero.x] === 'hazard') {
    snap.hero.hp = Math.max(0, snap.hero.hp - 10);
    events.push({ type: 'hazard_damage', amount: 10 });
  }
}

function findEnemyByArg(snap: WorldSnapshot, argVal?: CppValue): EnemyState | undefined {
  const aliveEnemies = snap.enemies.filter((e) => e.alive);
  if (argVal === undefined || argVal === '') {
    if (aliveEnemies.length === 0) return undefined;
    return [...aliveEnemies].sort(
      (a, b) =>
        Math.abs(a.x - snap.hero.x) +
        Math.abs(a.y - snap.hero.y) -
        (Math.abs(b.x - snap.hero.x) + Math.abs(b.y - snap.hero.y))
    )[0];
  }

  if (typeof argVal === 'number') {
    return snap.enemies[Math.trunc(argVal)];
  }

  const key = String(argVal).trim().toLowerCase();
  const bracketMatch = key.match(/^enem(?:y|ies)\[(\d+)\]$/);
  if (bracketMatch) {
    return snap.enemies[Number(bracketMatch[1])];
  }

  const byHandle = snap.enemies.find((e) => e.handle.toLowerCase() === key);
  if (byHandle) return byHandle;

  const numMatch = key.match(/^(?:enemy)?(\d+)$/);
  if (numMatch) {
    const idx = Number(numMatch[1]);
    if (snap.enemies[idx]) return snap.enemies[idx];
  }
  return undefined;
}

export interface ExecutionResult {
  ok: boolean;
  error?: string;
  stdout: string[];
  events: StepActionEvent[];
  worldTurnAdvanced: boolean;
  nextSnapshot: WorldSnapshot;
  declaredFunctionNames?: string[];
}

export interface ExecuteOptions {
  customFunctionsCode?: string;
  unlockedWeapons?: string[];
  weaponUpgrades?: Record<string, number>;
  mode?: GameMode;
  difficulty?: Difficulty;
}

export function evaluateCppVariables(code: string): {
  ok: boolean;
  error?: string;
  variables: Record<string, CppVariable>;
} {
  const trimmed = code.trim();
  if (!trimmed) {
    return { ok: false, error: 'Write C++ variable definitions first.', variables: {} };
  }
  const variables: Record<string, CppVariable> = {};
  let loopCount = 0;

  const evalSimple = (expr: Expr): CppValue => {
    switch (expr.kind) {
      case 'literal':
        return expr.value;
      case 'array_lit':
        return expr.elements.map((el) => {
          const v = evalSimple(el);
          return Array.isArray(v) ? String(v[0] ?? '') : v;
        });
      case 'var':
        if (variables[expr.name]) return variables[expr.name].value;
        throw new Error(`Line ${expr.line}: Variable '${expr.name}' is not declared`);
      case 'unary': {
        const v = evalSimple(expr.expr);
        if (expr.op === '-') return -Number(v);
        if (expr.op === '!') return !v;
        return v;
      }
      case 'binary': {
        const l = evalSimple(expr.left);
        const r = evalSimple(expr.right);
        if (expr.op === '+') {
          return typeof l === 'string' || typeof r === 'string'
            ? String(l) + String(r)
            : Number(l) + Number(r);
        }
        if (expr.op === '-') return Number(l) - Number(r);
        if (expr.op === '*') return Number(l) * Number(r);
        if (expr.op === '/') return Math.trunc(Number(l) / Number(r));
        if (expr.op === '<') return Number(l) < Number(r);
        if (expr.op === '<=') return Number(l) <= Number(r);
        if (expr.op === '>') return Number(l) > Number(r);
        if (expr.op === '>=') return Number(l) >= Number(r);
        if (expr.op === '==') return l === r;
        if (expr.op === '!=') return l !== r;
        return 0;
      }
      case 'update': {
        const prev = variables[expr.name];
        if (!prev) throw new Error(`Line ${expr.line}: Variable '${expr.name}' is not declared`);
        const oldVal = Number(prev.value);
        const nextVal = expr.op === '++' ? oldVal + 1 : oldVal - 1;
        prev.value = nextVal;
        return expr.prefix ? nextVal : oldVal;
      }
      case 'index': {
        const arr = evalSimple(expr.target);
        const idx = Math.trunc(Number(evalSimple(expr.index)));
        if (Array.isArray(arr)) return arr[idx] ?? '';
        if (typeof arr === 'string') return arr[idx] ?? '';
        throw new Error(`Line ${expr.line}: Value is not indexable`);
      }
      default:
        throw new Error('Only variable declarations, arrays, strings, and simple loops are allowed in Profile Code.');
    }
  };

  const execSimple = (stmt: Stmt): void => {
    if (stmt.kind === 'block') {
      stmt.body.forEach(execSimple);
      return;
    }
    if (stmt.kind === 'var_decl') {
      const val = stmt.init
        ? evalSimple(stmt.init)
        : stmt.varType === 'array'
        ? []
        : stmt.varType === 'string'
        ? ''
        : stmt.varType === 'bool'
        ? false
        : 0;
      variables[stmt.name] = {
        name: stmt.name,
        type: Array.isArray(val) ? 'array' : stmt.varType,
        value: val,
      };
      return;
    }
    if (stmt.kind === 'assign') {
      if (!variables[stmt.name]) {
        throw new Error(`Line ${stmt.line}: Variable '${stmt.name}' is not declared`);
      }
      variables[stmt.name].value = evalSimple(stmt.value);
      return;
    }
    if (stmt.kind === 'for') {
      if (stmt.init) execSimple(stmt.init);
      while (!stmt.cond || evalSimple(stmt.cond)) {
        if (++loopCount > 64) throw new Error(`Line ${stmt.line}: Loop limit exceeded (max 64)`);
        execSimple(stmt.body);
        if (stmt.update) execSimple(stmt.update);
      }
      return;
    }
    if (stmt.kind === 'if') {
      if (evalSimple(stmt.cond)) execSimple(stmt.thenBranch);
      else if (stmt.elseBranch) execSimple(stmt.elseBranch);
      return;
    }
    if (stmt.kind === 'expr') {
      evalSimple(stmt.expr);
      return;
    }
  };

  try {
    const tokens = tokenizeCpp(trimmed);
    const parser = new CppParser(tokens);
    const ast = parser.parseProgram();
    for (const stmt of ast) execSimple(stmt);
    return { ok: true, variables };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'C++ syntax error in profile code',
      variables: {},
    };
  }
}

export function executeCppStep(
  code: string,
  currentSnapshot: WorldSnapshot,
  options?: ExecuteOptions
): ExecutionResult {
  const trimmed = code.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Type at least one C++ statement before running.',
      stdout: [],
      events: [],
      worldTurnAdvanced: false,
      nextSnapshot: currentSnapshot,
    };
  }

  const snap = cloneSnapshot(currentSnapshot);
  if (options?.unlockedWeapons) {
    snap.unlockedWeapons = Array.from(
      new Set([...(snap.unlockedWeapons ?? []), ...options.unlockedWeapons])
    );
  }
  const stdout: string[] = [];
  const events: StepActionEvent[] = [];
  const declaredFunctionNames: string[] = [];
  let worldTurnAdvanced = false;
  let loopSafetyCounter = 0;
  let callDepth = 0;

  const weaponUpgrades = options?.weaponUpgrades;
  const getEffectiveStats = (spec: WeaponSpec) =>
    getUpgradedWeaponStats(spec, weaponUpgrades);

  const isUnlocked = (weaponKey: string): boolean => {
    if (snap.isTraining) return true;
    if (!snap.unlockedWeapons) return true;
    return snap.unlockedWeapons.includes(weaponKey);
  };

  const triggerMayaLantern = (): number => {
    if (snap.secretLanternUsed) {
      stdout.push("Maya's lantern is already burning bright this wave.");
      return 0;
    }
    snap.secretLanternUsed = true;
    const healAmount = 15;
    snap.hero.hp = Math.min(snap.hero.maxHp, snap.hero.hp + healAmount);
    events.push({ type: 'heal', amount: healAmount });

    if (!snap.unlockedWeapons) {
      snap.unlockedWeapons = ['fists', 'sword', 'arrows'];
    }
    const alreadyHadBlade = snap.unlockedWeapons.includes('lantern_blade');
    if (!alreadyHadBlade) {
      snap.unlockedWeapons.push('lantern_blade');
      events.push({
        type: 'pickup',
        x: snap.hero.x,
        y: snap.hero.y,
        label: "Maya's Lantern Blade",
        kind: 'weapon',
        weaponKey: 'lantern_blade',
      });
    }
    stdout.push(
      alreadyHadBlade
        ? `[SECRET] Maya's paper lantern glows warm gold: "Keep going, Bassam." (+${healAmount} HP)`
        : `[SECRET] Maya's paper lantern glows warm gold: "I never stopped waiting, Bassam." (+${healAmount} HP & unlocked "lantern_blade"!)`
    );
    return 1;
  };

  const awardKill = (enemy: EnemyState) => {
    enemy.alive = false;
    snap.hero.kills += 1;
    snap.hero.score += enemy.maxHp * 2;
    if (!snap.isTraining) {
      const coinBonus = Math.max(20, Math.round(enemy.maxHp * 0.65));
      snap.hero.coins = (snap.hero.coins ?? 0) + coinBonus;
      stdout.push(`+${coinBonus} coins`);
    }
  };

  const userFunctions = new Map<
    string,
    { params: Array<{ varType: CppVarType; name: string }>; body: Stmt }
  >();
  const localScopes: Array<Map<string, CppVariable>> = [];

  const getVar = (name: string, line: number): CppVariable => {
    for (let i = localScopes.length - 1; i >= 0; i--) {
      const found = localScopes[i].get(name);
      if (found) return found;
    }
    if (snap.variables[name]) return snap.variables[name];
    if (name === 'enemy' || name === 'enemies') {
      return { name, type: 'array', value: snap.enemies.map((e) => e.handle) };
    }
    if (name === 'hero' || name === 'player') {
      return { name, type: 'target', value: 'hero' };
    }
    if (['up', 'down', 'left', 'right', 'UP', 'DOWN', 'LEFT', 'RIGHT'].includes(name)) {
      return { name, type: 'string', value: name.toLowerCase() };
    }
    const legacyEnemy = name.match(/^enemy(\d+)$/i);
    if (legacyEnemy) {
      return { name, type: 'target', value: `enemy[${Number(legacyEnemy[1])}]` };
    }
    throw new Error(`Line ${line}: Variable '${name}' is not declared in this scope`);
  };

  const setVar = (
    name: string,
    value: CppValue,
    line: number,
    forceDeclareType?: CppVarType
  ) => {
    if (forceDeclareType !== undefined) {
      const isWeapon =
        forceDeclareType === 'string' && !Array.isArray(value) && isWeaponLikeString(String(value));
      const v: CppVariable = { name, type: forceDeclareType, value, isWeapon };
      if (localScopes.length > 0) {
        localScopes[localScopes.length - 1].set(name, v);
      } else {
        snap.variables[name] = v;
        events.push({
          type: 'declare_var',
          varName: name,
          varType: forceDeclareType,
          value,
          isWeapon,
        });
      }
      return;
    }

    for (let i = localScopes.length - 1; i >= 0; i--) {
      if (localScopes[i].has(name)) {
        const prev = localScopes[i].get(name)!;
        prev.value = value;
        return;
      }
    }
    if (snap.variables[name]) {
      snap.variables[name].value = value;
      if (snap.variables[name].type === 'string' && !Array.isArray(value)) {
        snap.variables[name].isWeapon = isWeaponLikeString(String(value));
      }
      return;
    }
    throw new Error(`Line ${line}: Cannot assign to undeclared variable '${name}'`);
  };

  const performWalk = (
    dirRaw: string,
    stepsCount: number,
    line: number,
    skipEnemyTurn = false
  ) => {
    const dir = dirRaw.toLowerCase() as Direction;
    if (!['up', 'down', 'left', 'right'].includes(dir)) {
      throw new Error(
        `Line ${line}: Invalid direction '${dirRaw}'. Use "up", "down", "left", or "right".`
      );
    }
    const count = Math.max(1, Math.min(8, Math.round(stepsCount)));
    const deltas: Record<Direction, [number, number]> = {
      up: [0, -1],
      down: [0, 1],
      left: [-1, 0],
      right: [1, 0],
    };
    const [dx, dy] = deltas[dir];
    snap.hero.facing = dir;

    for (let s = 0; s < count; s++) {
      if (snap.hero.hp <= 0) break;
      const nx = snap.hero.x + dx;
      const ny = snap.hero.y + dy;
      const from = { x: snap.hero.x, y: snap.hero.y };
      if (isTileWalkable(snap, nx, ny)) {
        snap.hero.x = nx;
        snap.hero.y = ny;
        events.push({ type: 'walk', from, to: { x: nx, y: ny }, dir });
        checkPickupsAndHazards(snap, events, stdout);
      } else {
        events.push({ type: 'walk', from, to: from, dir, blocked: true });
        stdout.push(`Blocked at (${nx}, ${toUserY(ny)})`);
        break;
      }
    }
    if (!skipEnemyTurn) {
      worldTurnAdvanced = true;
      resolveEnemyTurn(snap, events);
    }
  };

  const isPathBlockedDir = (dirRaw: string, stepsCount = 1): boolean => {
    const dir = dirRaw.toLowerCase() as Direction;
    if (!['up', 'down', 'left', 'right'].includes(dir)) return true;
    const [dx, dy] = dirDelta(dir);
    const count = Math.max(1, Math.min(12, Math.round(stepsCount || 1)));
    let cx = snap.hero.x;
    let cy = snap.hero.y;
    for (let s = 0; s < count; s++) {
      cx += dx;
      cy += dy;
      if (!isTileWalkable(snap, cx, cy)) return true;
    }
    return false;
  };

  const isOffsetBlocked = (dxRaw: number, dyRaw: number): boolean => {
    const dx = Number.isFinite(dxRaw) ? Math.max(-12, Math.min(12, Math.trunc(dxRaw))) : 0;
    const dy = Number.isFinite(dyRaw) ? Math.max(-12, Math.min(12, Math.trunc(dyRaw))) : 0;
    if (dx === 0 && dy === 0) return false;
    let cx = snap.hero.x;
    let cy = snap.hero.y;
    const sx = dx > 0 ? 1 : -1;
    for (let i = 0; i < Math.abs(dx); i++) {
      cx += sx;
      if (!isTileWalkable(snap, cx, cy)) return true;
    }
    // Bottom-left coords: positive user dy moves UP (internal y decreases).
    const sy = dy > 0 ? -1 : 1;
    for (let j = 0; j < Math.abs(dy); j++) {
      cy += sy;
      if (!isTileWalkable(snap, cx, cy)) return true;
    }
    return false;
  };

  const performMoveOffset = (dxRaw: number, dyRaw: number, line: number) => {
    const dx = Number.isFinite(dxRaw) ? Math.max(-12, Math.min(12, Math.trunc(dxRaw))) : 0;
    const dy = Number.isFinite(dyRaw) ? Math.max(-12, Math.min(12, Math.trunc(dyRaw))) : 0;
    if (dx === 0 && dy === 0) {
      stdout.push('Held position.');
      return;
    }
    if (dx !== 0) {
      performWalk(dx > 0 ? 'right' : 'left', Math.abs(dx), line, dy !== 0);
    }
    if (dy !== 0 && snap.hero.hp > 0) {
      // Bottom-left (0,0) coordinates: +dy walks UP, -dy walks DOWN.
      performWalk(dy > 0 ? 'up' : 'down', Math.abs(dy), line, false);
    }
  };

  const performMoveAway = (targetArg: CppValue | undefined, stepsRaw: number, line: number) => {
    const hasExplicitTarget = targetArg !== undefined && String(targetArg).trim() !== '';
    const target = hasExplicitTarget ? findEnemyByArg(snap, targetArg) : undefined;
    if (hasExplicitTarget && (!target || !target.alive)) {
      stdout.push(`Skipped moveAway: target '${String(targetArg)}' not found or defeated.`);
      return;
    }
    const alive = snap.enemies.filter((e) => e.alive);
    const ref =
      target && target.alive
        ? target
        : alive.sort(
            (a, b) =>
              Math.hypot(a.x - snap.hero.x, a.y - snap.hero.y) -
              Math.hypot(b.x - snap.hero.x, b.y - snap.hero.y)
          )[0];
    if (!ref) {
      stdout.push('No living enemy to move away from.');
      return;
    }
    const steps = Math.max(1, Math.min(5, Math.round(stepsRaw || 1)));
    const dirs: Array<{ dir: Direction; dx: number; dy: number }> = [
      { dir: 'left', dx: -1, dy: 0 },
      { dir: 'right', dx: 1, dy: 0 },
      { dir: 'up', dx: 0, dy: -1 },
      { dir: 'down', dx: 0, dy: 1 },
    ];
    let moved = false;
    let rerouted = false;
    for (let s = 0; s < steps; s++) {
      if (snap.hero.hp <= 0) break;
      const currentDist = Math.hypot(ref.x - snap.hero.x, ref.y - snap.hero.y);
      const walkable = dirs
        .map((d) => ({
          ...d,
          nx: snap.hero.x + d.dx,
          ny: snap.hero.y + d.dy,
        }))
        .filter((cand) => isTileWalkable(snap, cand.nx, cand.ny))
        .map((cand) => ({
          ...cand,
          dist: Math.hypot(ref.x - cand.nx, ref.y - cand.ny),
        }))
        .sort((a, b) => b.dist - a.dist);

      if (walkable.length === 0) break;

      // Prefer strictly retreating; if blocked by a wall, sidestep or take the opposite open path.
      let chosen = walkable[0];
      if (chosen.dist < currentDist - 0.01) {
        rerouted = true;
      }
      const from = { x: snap.hero.x, y: snap.hero.y };
      snap.hero.facing = chosen.dir;
      snap.hero.x = chosen.nx;
      snap.hero.y = chosen.ny;
      events.push({ type: 'walk', from, to: { x: chosen.nx, y: chosen.ny }, dir: chosen.dir });
      checkPickupsAndHazards(snap, events, stdout);
      moved = true;
    }
    if (moved) {
      stdout.push(
        `${rerouted ? 'Wall blocked retreat — walked opposite/open path' : `Retreated from ${ref.handle}`} to (${snap.hero.x}, ${toUserY(snap.hero.y)}) — dist now ${Math.hypot(ref.x - snap.hero.x, ref.y - snap.hero.y).toFixed(2)}`
      );
      worldTurnAdvanced = true;
      resolveEnemyTurn(snap, events);
    } else {
      stdout.push(`Cannot retreat from ${ref.handle} (all directions blocked).`);
    }
    void line;
  };

  const performGoTo = (
    arg0: CppValue | undefined,
    arg1: CppValue | undefined,
    arg2: CppValue | undefined
  ) => {
    let goalX: number;
    let goalY: number;
    let allowAdjacent = false;
    let maxSteps = 24;
    let targetLabel = '';

    if (typeof arg0 === 'number' && typeof arg1 === 'number') {
      goalX = Math.trunc(arg0);
      const userY = Math.trunc(arg1);
      goalY = fromUserY(userY);
      targetLabel = `(${goalX}, ${userY})`;
      if (typeof arg2 === 'number' && arg2 > 0) {
        maxSteps = Math.max(1, Math.min(24, Math.trunc(arg2)));
      }
      if (goalX < 0 || goalX >= snap.map.width || userY < 0 || userY >= snap.map.height) {
        stdout.push(
          `Cannot go to ${targetLabel}: outside arena bounds (x: 0–${snap.map.width - 1}, y: 0–${snap.map.height - 1}).`
        );
        return;
      }
      const destTile = snap.map.tiles[goalY]?.[goalX];
      if (destTile === 'wall') {
        stdout.push(`Cannot go to ${targetLabel}: blocked by a bulletproof wall!`);
        return;
      }
      if (destTile === 'water') {
        stdout.push(`Cannot go to ${targetLabel}: blocked by water!`);
        return;
      }
      if (destTile === 'hazard') {
        stdout.push(`Cannot go to ${targetLabel}: unsafe hazard tile avoided!`);
        return;
      }
    } else {
      const target = findEnemyByArg(snap, arg0);
      if (!target || !target.alive) {
        stdout.push('Cannot go: target enemy not found or already defeated.');
        return;
      }
      goalX = target.x;
      goalY = target.y;
      allowAdjacent = true;
      targetLabel = `${target.name} (${target.handle})`;
      if (typeof arg1 === 'number' && arg1 > 0) {
        maxSteps = Math.max(1, Math.min(24, Math.trunc(arg1)));
      }
    }

    const path = findSafePath(snap, snap.hero.x, snap.hero.y, goalX, goalY, allowAdjacent);
    if (path === null) {
      stdout.push(`No safe path to ${targetLabel} — blocked by walls, hazards, or enemies.`);
      return;
    }
    if (path.length === 0) {
      stdout.push(
        allowAdjacent
          ? `Already next to ${targetLabel} at (${snap.hero.x}, ${toUserY(snap.hero.y)}).`
          : `Already at ${targetLabel}.`
      );
      return;
    }

    const stepsToTake = path.slice(0, maxSteps);
    for (const step of stepsToTake) {
      if (snap.hero.hp <= 0) break;
      const from = { x: snap.hero.x, y: snap.hero.y };
      snap.hero.facing = step.dir;
      snap.hero.x = step.x;
      snap.hero.y = step.y;
      events.push({ type: 'walk', from, to: { x: step.x, y: step.y }, dir: step.dir });
      checkPickupsAndHazards(snap, events, stdout);
    }

    const arrived = path.length <= maxSteps;
    stdout.push(
      arrived
        ? `Safely walked ${stepsToTake.length} tile${stepsToTake.length === 1 ? '' : 's'} to (${snap.hero.x}, ${toUserY(snap.hero.y)})${allowAdjacent ? ` next to ${targetLabel}` : ''}.`
        : `Walked ${stepsToTake.length}/${path.length} safe tiles toward ${targetLabel} — now at (${snap.hero.x}, ${toUserY(snap.hero.y)}).`
    );
    worldTurnAdvanced = true;
    resolveEnemyTurn(snap, events);
  };

  const performEquip = (itemRaw: string) => {
    if (!isKnownWeaponString(itemRaw)) {
      stdout.push(
        `Unknown weapon "${itemRaw}". Try "sword", "arrow", "fire_arrow", "pistol", "rifle", "laser", or "plasma".`
      );
      return;
    }
    const spec = resolveWeaponSpec(itemRaw);
    if (!isUnlocked(spec.key)) {
      stdout.push(
        `Not claimed yet: "${spec.codeName}" (${spec.label}). Open a glowing chest in the arena to unlock it!`
      );
      return;
    }
    snap.hero.equippedWeapon = spec.key;
    snap.hero.equippedLabel = itemRaw;
    events.push({
      type: 'equip',
      weaponKey: spec.key,
      label: itemRaw,
    });
    stdout.push(`Switched to ${spec.label} ("${spec.codeName}" · ${spec.damage} dmg · range ${spec.range} tiles)`);
  };

  const performAttack = (targetArg: CppValue | undefined, overrideWeapon?: string) => {
    let spec = WEAPON_CATALOG.sword;

    if (overrideWeapon !== undefined) {
      if (!isKnownWeaponString(overrideWeapon)) {
        stdout.push(
          `Unknown weapon "${overrideWeapon}". Use attack("sword", enemy[0]); for melee or shoot("arrow", enemy[0]); for ranged.`
        );
        return;
      }
      const specOverride = resolveWeaponSpec(overrideWeapon);
      if (specOverride.kind === 'ranged') {
        stdout.push(
          `"${specOverride.codeName}" (${specOverride.label}) is a ranged ${specOverride.category} — use shoot("${specOverride.codeName}", enemy[0]); instead!`
        );
        return;
      }
      if (!isUnlocked(specOverride.key)) {
        stdout.push(
          `Not claimed yet: "${specOverride.codeName}" (${specOverride.label}). Open a glowing chest to claim it!`
        );
        return;
      }
      spec = specOverride;
      snap.hero.equippedWeapon = specOverride.key;
      snap.hero.equippedLabel = overrideWeapon;
    } else {
      const currentSpec = resolveWeaponSpec(snap.hero.equippedLabel || snap.hero.equippedWeapon);
      spec = currentSpec.kind === 'melee' && isKnownWeaponString(snap.hero.equippedLabel || snap.hero.equippedWeapon)
        ? currentSpec
        : WEAPON_CATALOG.sword;
      snap.hero.equippedWeapon = spec.key;
      snap.hero.equippedLabel = spec.codeName;
    }

    const enemy = findEnemyByArg(snap, targetArg);
    if (!enemy) {
      stdout.push(`Skipped: target ${String(targetArg ?? 'enemy')} not found.`);
      return;
    }
    if (!enemy.alive) {
      stdout.push(`${enemy.handle} already defeated — skipped.`);
      return;
    }

    const eff = getEffectiveStats(spec);
    const dist = Math.hypot(enemy.x - snap.hero.x, enemy.y - snap.hero.y);
    const meleeLos = hasLineOfSight(snap, snap.hero.x, snap.hero.y, enemy.x, enemy.y);
    if (!meleeLos) {
      stdout.push(`Strike blocked by wall between you and ${enemy.handle}!`);
      events.push({
        type: 'attack',
        from: { x: snap.hero.x, y: snap.hero.y },
        to: { x: enemy.x, y: enemy.y },
        targetHandle: enemy.handle,
        weaponKey: spec.key,
        damage: 0,
        hit: false,
        killed: false,
        reason: 'Blocked by wall',
      });
    } else if (dist > eff.range + 0.05) {
      stdout.push(
        `Missed! ${enemy.handle} is ${dist.toFixed(1)} tiles away (${spec.label} range: ${eff.range} tiles). Move closer or use a gun!`
      );
      events.push({
        type: 'attack',
        from: { x: snap.hero.x, y: snap.hero.y },
        to: { x: enemy.x, y: enemy.y },
        targetHandle: enemy.handle,
        weaponKey: spec.key,
        damage: 0,
        hit: false,
        killed: false,
        reason: 'Out of melee range',
      });
    } else {
      enemy.hp = Math.max(0, enemy.hp - eff.damage);
      const killed = enemy.hp <= 0;
      if (killed) {
        awardKill(enemy);
      }
      events.push({
        type: 'attack',
        from: { x: snap.hero.x, y: snap.hero.y },
        to: { x: enemy.x, y: enemy.y },
        targetHandle: enemy.handle,
        weaponKey: spec.key,
        damage: eff.damage,
        hit: true,
        killed,
      });
      stdout.push(
        `Hit ${enemy.handle} with ${spec.label} for ${eff.damage} dmg${killed ? ' [DEFEATED]' : ` (${enemy.hp}/${enemy.maxHp} HP)`}`
      );
    }

    worldTurnAdvanced = true;
    resolveEnemyTurn(snap, events);
  };

  const performShoot = (ammoArg: CppValue | undefined, targetArg?: CppValue) => {
    let weaponValue = 'arrow';
    let resolvedTarget = targetArg;

    const ammoStr = ammoArg !== undefined ? String(ammoArg) : '';
    if (
      targetArg === undefined &&
      ammoArg !== undefined &&
      (/^enem(?:y|ies)\[\d+\]$/i.test(ammoStr) || /^enemy\d+$/i.test(ammoStr))
    ) {
      resolvedTarget = ammoArg;
      weaponValue =
        isKnownWeaponString(snap.hero.equippedLabel) &&
        resolveWeaponSpec(snap.hero.equippedLabel).kind === 'ranged'
          ? snap.hero.equippedLabel
          : 'arrow';
    } else if (ammoArg !== undefined) {
      weaponValue = ammoStr;
    }

    if (!isKnownWeaponString(weaponValue)) {
      stdout.push(
        `Unknown weapon "${weaponValue}". Use "arrow", "fire_arrow", "pistol", "rifle", "laser", or "plasma" with shoot().`
      );
      return;
    }

    const spec = resolveWeaponSpec(weaponValue);
    if (spec.kind !== 'ranged') {
      stdout.push(
        `"${spec.codeName}" (${spec.label}) is a melee weapon — you can't shoot it! Use attack("${spec.codeName}", enemy[0]); instead.`
      );
      return;
    }
    const rangedSpec = spec;

    if (!isUnlocked(rangedSpec.key)) {
      stdout.push(
        `Not claimed yet: "${rangedSpec.codeName}" (${rangedSpec.label}). Walk onto a glowing chest in the arena to claim it!`
      );
      return;
    }

    // Automatically ready the chosen ranged weapon — no separate equip() needed
    snap.hero.equippedWeapon = rangedSpec.key;
    snap.hero.equippedLabel = weaponValue;

    const enemy = findEnemyByArg(snap, resolvedTarget);
    if (!enemy) {
      stdout.push(`Skipped: target '${String(resolvedTarget ?? 'enemy')}' not found.`);
      return;
    }
    if (!enemy.alive) {
      stdout.push(`${enemy.handle} already defeated — skipped.`);
      return;
    }

    const effRanged = getEffectiveStats(rangedSpec);
    const dist = Math.hypot(enemy.x - snap.hero.x, enemy.y - snap.hero.y);
    const losTrace = traceLineOfSight(snap, snap.hero.x, snap.hero.y, enemy.x, enemy.y);

    if (!losTrace.clear) {
      const impact = losTrace.blockTile ?? { x: enemy.x, y: enemy.y };
      stdout.push(`Shot blocked by bulletproof wall at (${impact.x}, ${toUserY(impact.y)}) before reaching ${enemy.handle}!`);
      events.push({
        type: 'shoot',
        from: { x: snap.hero.x, y: snap.hero.y },
        to: impact,
        targetHandle: enemy.handle,
        weaponKey: rangedSpec.key,
        projectileStyle: rangedSpec.projectileStyle ?? 'arrow',
        damage: 0,
        hit: false,
        killed: false,
        reason: 'Blocked by wall',
      });
    } else if (dist > effRanged.range + 0.05) {
      stdout.push(
        `${enemy.handle} is out of ${rangedSpec.subcategory ?? rangedSpec.category} range (${dist.toFixed(1)} > ${effRanged.range} tiles).`
      );
      events.push({
        type: 'shoot',
        from: { x: snap.hero.x, y: snap.hero.y },
        to: { x: enemy.x, y: enemy.y },
        targetHandle: enemy.handle,
        weaponKey: rangedSpec.key,
        projectileStyle: rangedSpec.projectileStyle ?? 'arrow',
        damage: 0,
        hit: false,
        killed: false,
        reason: 'Out of range',
      });
    } else {
      // Realistic ballistics: shotgun falloff, sniper long-range crit, RPG splash
      let finalDamage = effRanged.damage;
      let tag = '';
      if (rangedSpec.ballistics === 'shotgun') {
        if (dist <= 2.5) {
          finalDamage = Math.round(effRanged.damage * 1.12);
          tag = ' [POINT BLANK]';
        } else {
          const frac = Math.min(1, Math.max(0, (dist - 2.5) / Math.max(1, effRanged.range - 2.5)));
          finalDamage = Math.round(effRanged.damage * (1.0 - frac * 0.48));
          tag = frac > 0.35 ? ' [SPREAD]' : '';
        }
      } else if (rangedSpec.ballistics === 'sniper' && dist >= 6.5) {
        finalDamage = Math.round(effRanged.damage * 1.22);
        tag = ' [CRIT]';
      }

      enemy.hp = Math.max(0, enemy.hp - finalDamage);
      const killed = enemy.hp <= 0;
      if (killed) {
        awardKill(enemy);
      }

      // RPG-7 splash shockwave damages adjacent living enemies
      let splashHits = 0;
      if (rangedSpec.ballistics === 'explosive') {
        const splashDmg = Math.round(finalDamage * 0.55);
        for (const other of snap.enemies) {
          if (other.id === enemy.id || !other.alive) continue;
          const sd = Math.hypot(other.x - enemy.x, other.y - enemy.y);
          if (sd <= 2.1) {
            other.hp = Math.max(0, other.hp - splashDmg);
            splashHits++;
            if (other.hp <= 0) awardKill(other);
          }
        }
        if (splashHits > 0) tag += ` [+${splashHits} SPLASH]`;
      }

      events.push({
        type: 'shoot',
        from: { x: snap.hero.x, y: snap.hero.y },
        to: { x: enemy.x, y: enemy.y },
        targetHandle: enemy.handle,
        weaponKey: rangedSpec.key,
        projectileStyle: rangedSpec.projectileStyle ?? 'arrow',
        damage: finalDamage,
        hit: true,
        killed,
      });
      const lvLabel = effRanged.level > 1 ? ` Lv.${effRanged.level}` : '';
      stdout.push(
        `Shot ${rangedSpec.label}${lvLabel} at ${enemy.handle} for ${finalDamage} dmg${tag}${killed ? ' [DEFEATED]' : ` (${enemy.hp}/${enemy.maxHp} HP)`}`
      );
    }

    worldTurnAdvanced = true;
    resolveEnemyTurn(snap, events);
  };

  const evalExpr = (expr: Expr): CppValue => {
    switch (expr.kind) {
      case 'literal':
        return expr.value;
      case 'array_lit':
        return expr.elements.map((el) => {
          const val = evalExpr(el);
          return Array.isArray(val) ? String(val[0] ?? '') : val;
        });
      case 'var':
        return getVar(expr.name, expr.line).value;
      case 'index': {
        const idx = Math.trunc(Number(evalExpr(expr.index)));
        if (expr.target.kind === 'var' && (expr.target.name === 'enemy' || expr.target.name === 'enemies')) {
          return `enemy[${idx}]`;
        }
        const targetVal = evalExpr(expr.target);
        if (Array.isArray(targetVal)) {
          if (idx < 0 || idx >= targetVal.length) {
            throw new Error(`Line ${expr.line}: Array index ${idx} out of bounds (size ${targetVal.length})`);
          }
          return targetVal[idx];
        }
        if (typeof targetVal === 'string') {
          return targetVal[idx] ?? '';
        }
        throw new Error(`Line ${expr.line}: Value is not indexable`);
      }
      case 'member': {
        if (expr.object.kind === 'var' && (expr.object.name === 'hero' || expr.object.name === 'player')) {
          if (expr.prop === 'hp') return snap.hero.hp;
          if (expr.prop === 'maxHp') return snap.hero.maxHp;
          if (expr.prop === 'x') return snap.hero.x;
          if (expr.prop === 'y') return toUserY(snap.hero.y);
          if (expr.prop === 'potions') return snap.hero.potions;
          if (expr.prop === 'weapon') return snap.hero.equippedLabel;
        }
        const objVal = evalExpr(expr.object);
        if (objVal === '') {
          if (expr.prop === 'alive' || expr.prop === 'inSight' || expr.prop === 'visible' || expr.prop === 'canSee') {
            return false;
          }
          if (expr.prop === 'dist' || expr.prop === 'distance') return 999;
          if (expr.prop === 'name') return '';
          return 0;
        }
        const enemyMatch = typeof objVal === 'string' ? objVal.match(/^enemy\[(\d+)\]$/) : null;
        if (enemyMatch) {
          const e = snap.enemies[Number(enemyMatch[1])];
          if (!e) {
            if (expr.prop === 'alive' || expr.prop === 'inSight' || expr.prop === 'visible' || expr.prop === 'canSee') {
              return false;
            }
            if (expr.prop === 'dist' || expr.prop === 'distance') return 999;
            if (expr.prop === 'name') return '';
            return 0;
          }
          if (expr.prop === 'alive') return e.alive;
          if (expr.prop === 'hp') return e.hp;
          if (expr.prop === 'maxHp') return e.maxHp;
          if (expr.prop === 'x') return e.x;
          if (expr.prop === 'y') return toUserY(e.y);
          if (expr.prop === 'name') return e.name;
          if (expr.prop === 'dist' || expr.prop === 'distance') {
            return Number(Math.hypot(e.x - snap.hero.x, e.y - snap.hero.y).toFixed(2));
          }
          if (expr.prop === 'inSight' || expr.prop === 'visible' || expr.prop === 'canSee') {
            return e.alive && hasLineOfSight(snap, snap.hero.x, snap.hero.y, e.x, e.y);
          }
        }
        throw new Error(`Line ${expr.line}: Unknown property '.${expr.prop}'`);
      }
      case 'method': {
        if (expr.object.kind === 'var' && (expr.object.name === 'enemies' || expr.object.name === 'enemy')) {
          if (expr.method === 'size' || expr.method === 'length') {
            return snap.enemies.length;
          }
        }
        const objVal = evalExpr(expr.object);
        if (Array.isArray(objVal)) {
          if (expr.method === 'size' || expr.method === 'length') return objVal.length;
          if (expr.method === 'push_back' && expr.args.length > 0) {
            const item = evalExpr(expr.args[0]);
            objVal.push(Array.isArray(item) ? String(item[0] ?? '') : item);
            return objVal.length;
          }
        }
        if (typeof objVal === 'string') {
          if (expr.method === 'size' || expr.method === 'length') return objVal.length;
          if (expr.method === 'empty') return objVal.length === 0;
        }
        throw new Error(`Line ${expr.line}: Unknown method '.${expr.method}()'`);
      }
      case 'unary': {
        const val = evalExpr(expr.expr);
        if (expr.op === '!') return !val;
        if (expr.op === '-') return -Number(val);
        return val;
      }
      case 'update': {
        const v = getVar(expr.name, expr.line);
        const oldNum = Number(v.value);
        const nextNum = expr.op === '++' ? oldNum + 1 : oldNum - 1;
        setVar(expr.name, nextNum, expr.line);
        return expr.prefix ? nextNum : oldNum;
      }
      case 'binary': {
        if (expr.op === '&&') return Boolean(evalExpr(expr.left)) && Boolean(evalExpr(expr.right));
        if (expr.op === '||') return Boolean(evalExpr(expr.left)) || Boolean(evalExpr(expr.right));
        const l = evalExpr(expr.left);
        const r = evalExpr(expr.right);
        switch (expr.op) {
          case '+':
            if (typeof l === 'string' || typeof r === 'string') return String(l) + String(r);
            return Number(l) + Number(r);
          case '-':
            return Number(l) - Number(r);
          case '*':
            return Number(l) * Number(r);
          case '/': {
            const d = Number(r);
            if (d === 0) throw new Error(`Line ${expr.line}: Division by zero`);
            const ln = Number(l);
            return Number((ln / d).toFixed(2));
          }
          case '%': {
            const mod = Number(r);
            if (mod === 0) throw new Error(`Line ${expr.line}: Modulo by zero`);
            return Number(l) % mod;
          }
          case '==':
            return l === r;
          case '!=':
            return l !== r;
          case '<':
            return Number(l) < Number(r);
          case '<=':
            return Number(l) <= Number(r);
          case '>':
            return Number(l) > Number(r);
          case '>=':
            return Number(l) >= Number(r);
          default:
            return 0;
        }
      }
      case 'ternary': {
        return evalExpr(expr.cond) ? evalExpr(expr.thenExpr) : evalExpr(expr.elseExpr);
      }
      case 'call': {
        const fnName = expr.name;
        const args = expr.args.map(evalExpr);

        const customFn = userFunctions.get(fnName);
        const builtinFallbackForOverload =
          (fnName === 'attack' || fnName === 'shoot') &&
          customFn &&
          args.length !== customFn.params.length;
        if (customFn && !builtinFallbackForOverload) {
          if (++callDepth > 18) {
            throw new Error(`Line ${expr.line}: Stack overflow — '${fnName}()' called itself too many times`);
          }
          const scope = new Map<string, CppVariable>();
          customFn.params.forEach((p, idx) => {
            scope.set(p.name, {
              name: p.name,
              type: p.varType,
              value: args[idx] ?? 0,
            });
          });
          localScopes.push(scope);
          try {
            execStmt(customFn.body);
          } catch (sig) {
            if (sig instanceof ReturnSignal) {
              localScopes.pop();
              callDepth--;
              return sig.value ?? 0;
            }
            localScopes.pop();
            callDepth--;
            throw sig;
          }
          localScopes.pop();
          callDepth--;
          return 0;
        }

        const builtinAliases: Record<string, string> = {
          alivecount: 'aliveCount',
          enemycount: 'enemyCount',
          getenemy: 'getEnemy',
          nearestenemy: 'nearestEnemy',
          closestenemy: 'nearestEnemy',
          nearestvisibleenemy: 'nearestVisibleEnemy',
          closestvisibleenemy: 'nearestVisibleEnemy',
          hassightline: 'hasSightLine',
          haslineofsight: 'hasLineOfSight',
          lineofsight: 'lineOfSight',
          cansee: 'canSee',
          inrange: 'inRange',
          isalive: 'isAlive',
          distanceto: 'distanceTo',
          moveto: 'moveTo',
          goto: 'goTo',
          moveaway: 'moveAway',
          safemoveaway: 'moveAway',
          moveoropposite: 'moveOrOpposite',
          moveorflip: 'moveOrOpposite',
          movex: 'moveX',
          movey: 'moveY',
          isblocked: 'isBlocked',
          willhitwall: 'willHitWall',
          canmove: 'canMove',
          iswalkable: 'isWalkable',
          iswallat: 'isWallAt',
          hasweapon: 'hasWeapon',
          setweapon: 'setWeapon',
          getweapondamage: 'getWeaponDamage',
          damageof: 'getWeaponDamage',
          getweaponrange: 'getWeaponRange',
          rangeof: 'getWeaponRange',
          getweaponkind: 'getWeaponKind',
          bestgun: 'bestGun',
          coins: 'coins',
          wave: 'wave',
          level: 'level',
          difficulty: 'difficulty',
          swingblade: 'swingBlade',
          fireprojectile: 'fireProjectile',
          dealdamage: 'dealDamage',
          endturn: 'endTurn',
          gethp: 'getHp',
          getx: 'getX',
          gety: 'getY',
          tostring: 'to_string',
          formaya: 'forMaya',
          lightlantern: 'lightLantern',
          remembermaya: 'rememberMaya',
        };
        const resolvedFnName = builtinAliases[fnName.toLowerCase()] ?? fnName;

        switch (resolvedFnName) {
          case 'enemy':
          case 'getEnemy': {
            const idx = Math.trunc(Number(args[0] ?? 0));
            return `enemy[${idx}]`;
          }
          case 'to_string':
            return String(args[0] ?? '');
          case 'abs':
            return Math.abs(Number(args[0] ?? 0));
          case 'sqrt':
            return Number(Math.sqrt(Math.max(0, Number(args[0] ?? 0))).toFixed(2));
          case 'pow':
            return Math.pow(Number(args[0] ?? 0), Number(args[1] ?? 1));
          case 'min':
            return Math.min(Number(args[0] ?? 0), Number(args[1] ?? 0));
          case 'max':
            return Math.max(Number(args[0] ?? 0), Number(args[1] ?? 0));
          case 'moveX': {
            const dx = Math.trunc(Number(args[0] ?? 0));
            if (dx === 0) return 0;
            performWalk(dx > 0 ? 'right' : 'left', Math.abs(dx), expr.line);
            return snap.hero.x;
          }
          case 'moveY': {
            const dy = Math.trunc(Number(args[0] ?? 0));
            if (dy === 0) return toUserY(snap.hero.y);
            // Bottom-left (0,0) coordinates: +dy walks UP, -dy walks DOWN.
            performWalk(dy > 0 ? 'up' : 'down', Math.abs(dy), expr.line);
            return toUserY(snap.hero.y);
          }
          case 'isBlocked':
          case 'willHitWall': {
            if (args.length >= 2 && typeof args[0] === 'number' && typeof args[1] === 'number') {
              return isOffsetBlocked(args[0], args[1]);
            }
            const dir = String(args[0] ?? 'right');
            const steps = args[1] !== undefined ? Number(args[1]) : 1;
            return isPathBlockedDir(dir, steps);
          }
          case 'canMove':
          case 'isWalkable': {
            if (args.length >= 2 && typeof args[0] === 'number' && typeof args[1] === 'number') {
              return !isOffsetBlocked(args[0], args[1]);
            }
            const dir = String(args[0] ?? 'right');
            const steps = args[1] !== undefined ? Number(args[1]) : 1;
            return !isPathBlockedDir(dir, steps);
          }
          case 'isWallAt': {
            const ux = Math.trunc(Number(args[0] ?? 0));
            const uy = Math.trunc(Number(args[1] ?? 0));
            const iy = fromUserY(uy);
            const tile = snap.map.tiles[iy]?.[ux];
            return tile === undefined || tile === 'wall';
          }
          case 'moveOrOpposite':
          case 'moveOrFlip': {
            if (args.length >= 2 && typeof args[0] === 'number' && typeof args[1] === 'number') {
              const dx = Number(args[0]);
              const dy = Number(args[1]);
              if (isOffsetBlocked(dx, dy)) {
                stdout.push('Path blocked by wall — walking the opposite way!');
                performMoveOffset(-dx, -dy, expr.line);
              } else {
                performMoveOffset(dx, dy, expr.line);
              }
              return 1;
            }
            const rawDir = String(args[0] ?? 'right').toLowerCase() as Direction;
            const steps = args[1] !== undefined ? Number(args[1]) : 1;
            if (!['up', 'down', 'left', 'right'].includes(rawDir)) {
              throw new Error(`Line ${expr.line}: Invalid direction '${rawDir}'.`);
            }
            if (isPathBlockedDir(rawDir, steps)) {
              const opp = oppositeDirection(rawDir);
              stdout.push(`Blocked going ${rawDir} — walking ${opp} instead!`);
              performWalk(opp, steps, expr.line);
            } else {
              performWalk(rawDir, steps, expr.line);
            }
            return 1;
          }
          case 'moveAway':
          case 'safeMoveAway':
          case 'retreat':
          case 'dodge':
          case 'flee': {
            const steps = args.length >= 2 ? Number(args[1]) : 1;
            performMoveAway(args[0], steps, expr.line);
            return 1;
          }
          case 'nearestEnemy':
          case 'closestEnemy': {
            const alive = snap.enemies.filter((e) => e.alive);
            if (alive.length === 0) return '';
            alive.sort(
              (a, b) =>
                Math.hypot(a.x - snap.hero.x, a.y - snap.hero.y) -
                Math.hypot(b.x - snap.hero.x, b.y - snap.hero.y)
            );
            return alive[0].handle;
          }
          case 'nearestVisibleEnemy':
          case 'closestVisibleEnemy': {
            const visible = snap.enemies.filter(
              (e) => e.alive && hasLineOfSight(snap, snap.hero.x, snap.hero.y, e.x, e.y)
            );
            if (visible.length === 0) return '';
            visible.sort(
              (a, b) =>
                Math.hypot(a.x - snap.hero.x, a.y - snap.hero.y) -
                Math.hypot(b.x - snap.hero.x, b.y - snap.hero.y)
            );
            return visible[0].handle;
          }
          case 'hasWeapon': {
            const raw = String(args[0] ?? '');
            if (!isKnownWeaponString(raw)) return false;
            return isUnlocked(resolveWeaponSpec(raw).key);
          }
          case 'walk':
          case 'move':
          case 'step': {
            // Support move(dx, dy) numeric offsets directly!
            if (
              args.length >= 2 &&
              typeof args[0] === 'number' &&
              typeof args[1] === 'number'
            ) {
              performMoveOffset(args[0], args[1], expr.line);
              return 1;
            }
            // Support move(enemy[0]) to step toward an enemy
            if (
              args.length >= 1 &&
              typeof args[0] === 'string' &&
              /^enem(?:y|ies)\[\d+\]$/i.test(args[0])
            ) {
              const target = findEnemyByArg(snap, args[0]);
              if (target && target.alive) {
                const next = stepTowards(snap, snap.hero.x, snap.hero.y, target.x, target.y);
                if (next) {
                  const dx = next.x - snap.hero.x;
                  const dy = next.y - snap.hero.y;
                  const dir: Direction = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up';
                  performWalk(dir, 1, expr.line);
                }
              }
              return 1;
            }
            const dir = String(args[0] ?? 'right');
            const steps = args[1] !== undefined ? Number(args[1]) : 1;
            performWalk(dir, steps, expr.line);
            return 1;
          }
          case 'up':
          case 'down':
          case 'left':
          case 'right': {
            const steps = args[0] !== undefined ? Number(args[0]) : 1;
            performWalk(fnName, steps, expr.line);
            return 1;
          }
          case 'moveTo': {
            if (args.length >= 2 && typeof args[0] === 'number' && typeof args[1] === 'number') {
              const targetX = Math.trunc(args[0]);
              const targetY = fromUserY(Math.trunc(args[1]));
              const next = stepTowards(snap, snap.hero.x, snap.hero.y, targetX, targetY);
              if (next) {
                const dx = next.x - snap.hero.x;
                const dy = next.y - snap.hero.y;
                const dir: Direction = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up';
                performWalk(dir, 1, expr.line);
              } else {
                stdout.push('Already at target or path blocked.');
              }
              return 1;
            }
            const target = findEnemyByArg(snap, args[0]);
            if (!target || !target.alive) {
              stdout.push('Target enemy not found.');
              return 0;
            }
            const next = stepTowards(snap, snap.hero.x, snap.hero.y, target.x, target.y);
            if (next) {
              const dx = next.x - snap.hero.x;
              const dy = next.y - snap.hero.y;
              const dir: Direction = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up';
              performWalk(dir, 1, expr.line);
            } else {
              stdout.push(`Cannot step closer to ${target.handle}.`);
            }
            return 1;
          }
          case 'go':
          case 'goTo': {
            performGoTo(args[0], args[1], args[2]);
            return 1;
          }
          case 'equip': {
            if (args.length < 1) {
              throw new Error(`Line ${expr.line}: equip() requires a weapon name or variable`);
            }
            performEquip(String(args[0]));
            return 1;
          }
          case 'attack':
          case 'slash':
          case 'hit': {
            if (args.length >= 2) {
              performAttack(args[1], String(args[0]));
            } else {
              performAttack(args[0]);
            }
            return 1;
          }
          case 'shoot':
          case 'fire': {
            performShoot(args[0], args[1]);
            return 1;
          }
          case 'heal': {
            if (snap.hero.potions <= 0) {
              stdout.push('Cannot heal: 0 extra heal potions left! Pick up a potion bottle in the arena first.');
              return 0;
            }
            if (snap.hero.hp >= snap.hero.maxHp) {
              stdout.push(`HP is already full (${snap.hero.hp}/${snap.hero.maxHp}) — extra heal saved!`);
              return 0;
            }
            snap.hero.potions -= 1;
            const amount = 35;
            snap.hero.hp = Math.min(snap.hero.maxHp, snap.hero.hp + amount);
            events.push({ type: 'heal', amount });
            stdout.push(
              `Used 1 extra heal: +${amount} HP (${snap.hero.hp}/${snap.hero.maxHp}) · ${snap.hero.potions} left.`
            );
            worldTurnAdvanced = true;
            resolveEnemyTurn(snap, events);
            return 1;
          }
          case 'wait': {
            events.push({ type: 'wait' });
            stdout.push('Held position for 1 turn.');
            worldTurnAdvanced = true;
            resolveEnemyTurn(snap, events);
            return 1;
          }
          case 'distance':
          case 'distanceTo':
          case 'scan': {
            if (args.length >= 4) {
              const x1 = Number(args[0] ?? 0);
              const y1 = Number(args[1] ?? 0);
              const x2 = Number(args[2] ?? 0);
              const y2 = Number(args[3] ?? 0);
              return Number(Math.hypot(x2 - x1, y2 - y1).toFixed(2));
            }
            const target = findEnemyByArg(snap, args[0]);
            if (!target || !target.alive) return 999;
            return Number(Math.hypot(target.x - snap.hero.x, target.y - snap.hero.y).toFixed(2));
          }
          case 'isAlive': {
            const target = findEnemyByArg(snap, args[0]);
            return Boolean(target && target.alive);
          }
          case 'enemyCount':
            return snap.enemies.length;
          case 'aliveCount':
            return snap.enemies.filter((e) => e.alive).length;
          case 'getHp':
            return snap.hero.hp;
          case 'getX':
            return snap.hero.x;
          case 'getY':
            return toUserY(snap.hero.y);
          // --- Low-level primitives for user-authored attack() / shoot() ---
          case 'setWeapon': {
            if (args.length < 1) {
              throw new Error(`Line ${expr.line}: setWeapon() requires a weapon string`);
            }
            const rawW = String(args[0]);
            if (!isKnownWeaponString(rawW)) {
              stdout.push(
                `Unknown weapon "${rawW}". Use "sword", "arrow", "fire_arrow", "pistol", "rifle", "laser", or "plasma".`
              );
              return 0;
            }
            const wSpec = resolveWeaponSpec(rawW);
            if (!isUnlocked(wSpec.key)) {
              stdout.push(
                `Not claimed yet: "${wSpec.codeName}" (${wSpec.label}). Open a glowing chest in the arena to claim it!`
              );
              return 0;
            }
            snap.hero.equippedWeapon = wSpec.key;
            snap.hero.equippedLabel = rawW;
            events.push({ type: 'equip', weaponKey: wSpec.key, label: rawW });
            return 1;
          }
          case 'getWeaponDamage': {
            const wName = args[0] !== undefined ? String(args[0]) : snap.hero.equippedLabel;
            return getEffectiveStats(resolveWeaponSpec(wName)).damage;
          }
          case 'getWeaponRange': {
            const wName = args[0] !== undefined ? String(args[0]) : snap.hero.equippedLabel;
            return getEffectiveStats(resolveWeaponSpec(wName)).range;
          }
          case 'getWeaponKind': {
            const wName = args[0] !== undefined ? String(args[0]) : snap.hero.equippedLabel;
            return resolveWeaponSpec(wName).kind;
          }
          case 'bestGun': {
            const ownedKeys = snap.unlockedWeapons ?? ['arrows'];
            let bestSpec = WEAPON_CATALOG.arrows;
            let bestDmg = -1;
            for (const k of ownedKeys) {
              const s = WEAPON_CATALOG[k];
              if (!s || s.kind !== 'ranged') continue;
              const d = getEffectiveStats(s).damage;
              if (d > bestDmg) {
                bestDmg = d;
                bestSpec = s;
              }
            }
            return bestSpec.codeName;
          }
          case 'coins':
            return snap.hero.coins ?? 0;
          case 'wave':
          case 'level':
            return snap.waveNumber;
          case 'difficulty':
            return options?.difficulty ?? snap.difficulty ?? 'normal';
          case 'inRange': {
            const target = findEnemyByArg(snap, args[0]);
            if (!target || !target.alive) return false;
            const maxR =
              args[1] !== undefined
                ? Number(args[1])
                : getEffectiveStats(resolveWeaponSpec(snap.hero.equippedLabel || snap.hero.equippedWeapon)).range;
            const d = Math.hypot(target.x - snap.hero.x, target.y - snap.hero.y);
            return d <= maxR + 0.05;
          }
          case 'hasLineOfSight':
          case 'hasSightLine':
          case 'lineOfSight':
          case 'canSee': {
            if (args.length >= 2 && typeof args[0] === 'number' && typeof args[1] === 'number') {
              return hasLineOfSight(
                snap,
                snap.hero.x,
                snap.hero.y,
                Math.trunc(args[0]),
                fromUserY(Math.trunc(args[1]))
              );
            }
            const target = findEnemyByArg(snap, args[0]);
            if (!target || !target.alive) return false;
            return hasLineOfSight(snap, snap.hero.x, snap.hero.y, target.x, target.y);
          }
          case 'swingBlade': {
            const target = findEnemyByArg(snap, args[0]);
            if (!target || !target.alive) {
              stdout.push('No living enemy to swing at.');
              return false;
            }
            const currentSpec = resolveWeaponSpec(snap.hero.equippedLabel || snap.hero.equippedWeapon);
            const wSpec = currentSpec.kind === 'melee' && isKnownWeaponString(snap.hero.equippedLabel || snap.hero.equippedWeapon)
              ? currentSpec
              : WEAPON_CATALOG.sword;
            snap.hero.equippedWeapon = wSpec.key;
            snap.hero.equippedLabel = wSpec.codeName;
            const dmg = args[1] !== undefined ? Math.max(0, Math.round(Number(args[1]))) : wSpec.damage;
            let killed = false;
            if (dmg > 0) {
              target.hp = Math.max(0, target.hp - dmg);
              killed = target.hp <= 0;
              if (killed) {
                awardKill(target);
              }
            }
            events.push({
              type: 'attack',
              from: { x: snap.hero.x, y: snap.hero.y },
              to: { x: target.x, y: target.y },
              targetHandle: target.handle,
              weaponKey: wSpec.key,
              damage: dmg,
              hit: true,
              killed,
            });
            stdout.push(
              `Hit ${target.handle} with ${wSpec.label} for ${dmg} dmg${killed ? ' [DEFEATED]' : ` (${target.hp}/${target.maxHp} HP)`}`
            );
            return killed;
          }
          case 'fireProjectile': {
            const ammoVal = args[0] !== undefined ? String(args[0]) : 'arrow';
            const target = findEnemyByArg(snap, args[1]);
            if (!target || !target.alive) {
              stdout.push('No living enemy to shoot.');
              return false;
            }
            if (!isKnownWeaponString(ammoVal)) {
              stdout.push(
                `Unknown weapon "${ammoVal}". Use "arrow", "fire_arrow", "pistol", "rifle", "laser", or "plasma".`
              );
              return false;
            }
            const spec = resolveWeaponSpec(ammoVal);
            if (spec.kind !== 'ranged') {
              stdout.push(
                `"${spec.codeName}" (${spec.label}) is a melee weapon — use swingBlade() or attack() instead!`
              );
              return false;
            }
            const rangedSpec = spec;
            if (!isUnlocked(rangedSpec.key)) {
              stdout.push(
                `Not claimed yet: "${rangedSpec.codeName}" (${rangedSpec.label}). Open a glowing chest in the arena to claim it!`
              );
              return false;
            }
            snap.hero.equippedWeapon = rangedSpec.key;
            snap.hero.equippedLabel = ammoVal;
            const dmg =
              args[2] !== undefined ? Math.max(0, Math.round(Number(args[2]))) : rangedSpec.damage;
            const losTrace = traceLineOfSight(snap, snap.hero.x, snap.hero.y, target.x, target.y);
            if (!losTrace.clear) {
              const impact = losTrace.blockTile ?? { x: target.x, y: target.y };
              events.push({
                type: 'shoot',
                from: { x: snap.hero.x, y: snap.hero.y },
                to: impact,
                targetHandle: target.handle,
                weaponKey: rangedSpec.key,
                projectileStyle: rangedSpec.projectileStyle ?? 'arrow',
                damage: 0,
                hit: false,
                killed: false,
                reason: 'Blocked by wall',
              });
              stdout.push(`Shot blocked by bulletproof wall at (${impact.x}, ${toUserY(impact.y)}) before reaching ${target.handle}!`);
              return false;
            }
            let killed = false;
            if (dmg > 0) {
              target.hp = Math.max(0, target.hp - dmg);
              killed = target.hp <= 0;
              if (killed) {
                awardKill(target);
              }
            }
            events.push({
              type: 'shoot',
              from: { x: snap.hero.x, y: snap.hero.y },
              to: { x: target.x, y: target.y },
              targetHandle: target.handle,
              weaponKey: rangedSpec.key,
              projectileStyle: rangedSpec.projectileStyle ?? 'arrow',
              damage: dmg,
              hit: true,
              killed,
            });
            stdout.push(
              `Shot ${rangedSpec.label} at ${target.handle} for ${dmg} dmg${killed ? ' [DEFEATED]' : ` (${target.hp}/${target.maxHp} HP)`}`
            );
            return killed;
          }
          case 'dealDamage': {
            const target = findEnemyByArg(snap, args[0]);
            if (!target || !target.alive) return false;
            const dmg = Math.max(0, Math.round(Number(args[1] ?? 0)));
            target.hp = Math.max(0, target.hp - dmg);
            const killed = target.hp <= 0;
            if (killed) {
              awardKill(target);
            }
            return killed;
          }
          case 'forMaya':
          case 'lightLantern':
          case 'rememberMaya': {
            return triggerMayaLantern();
          }
          case 'log': {
            const msg = args.map((a) => String(a)).join(' ');
            stdout.push(msg);
            if (!snap.secretLanternUsed && msg.toLowerCase().includes('maya')) {
              triggerMayaLantern();
            }
            return 1;
          }
          case 'endTurn': {
            worldTurnAdvanced = true;
            resolveEnemyTurn(snap, events);
            return 1;
          }
          default:
            throw new Error(`Line ${expr.line}: Unknown C++ function '${fnName}()'`);
        }
      }
    }
  };

  let totalOps = 0;
  const MAX_TOTAL_OPS = 2500;

  const execStmt = (stmt: Stmt): void => {
    if (snap.hero.hp <= 0) return;
    if (++totalOps > MAX_TOTAL_OPS) {
      const prefix = 'line' in stmt ? `Line ${stmt.line}: ` : '';
      throw new Error(`${prefix}Program stopped — exceeded ${MAX_TOTAL_OPS} steps (infinite loop protection).`);
    }

    switch (stmt.kind) {
      case 'block': {
        const scope = new Map<string, CppVariable>();
        localScopes.push(scope);
        try {
          for (const inner of stmt.body) {
            execStmt(inner);
          }
        } finally {
          localScopes.pop();
        }
        return;
      }
      case 'var_decl': {
        const rawVal: CppValue = stmt.init
          ? evalExpr(stmt.init)
          : stmt.varType === 'array'
          ? []
          : stmt.varType === 'string'
          ? ''
          : stmt.varType === 'bool'
          ? false
          : 0;
        const resolvedType: CppVarType = Array.isArray(rawVal) ? 'array' : stmt.varType;
        const val: CppValue =
          resolvedType === 'int' && typeof rawVal === 'number' ? Math.trunc(rawVal) : rawVal;
        setVar(stmt.name, val, stmt.line, resolvedType);
        if (localScopes.length === 0) {
          const isW =
            resolvedType === 'string' && !Array.isArray(val) && isWeaponLikeString(String(val));
          stdout.push(
            isW
              ? `Declared ${stmt.name} = "${val}" [Weapon Ready]`
              : Array.isArray(val)
              ? `Declared ${stmt.name}[${val.length}]`
              : `Declared ${resolvedType} ${stmt.name} = ${typeof val === 'string' ? `"${val}"` : val}`
          );
        }
        return;
      }
      case 'assign': {
        const current = getVar(stmt.name, stmt.line).value;
        const rhs = evalExpr(stmt.value);
        let nextVal: CppValue = rhs;
        if (stmt.op === '+=') {
          nextVal =
            typeof current === 'string' || typeof rhs === 'string'
              ? String(current) + String(rhs)
              : Number(current) + Number(rhs);
        } else if (stmt.op === '-=') {
          nextVal = Number(current) - Number(rhs);
        } else if (stmt.op === '*=') {
          nextVal = Number(current) * Number(rhs);
        } else if (stmt.op === '/=') {
          const denom = Number(rhs);
          if (denom === 0) throw new Error(`Line ${stmt.line}: Division by zero`);
          nextVal = Number((Number(current) / denom).toFixed(2));
        }
        setVar(stmt.name, nextVal, stmt.line);
        return;
      }
      case 'expr': {
        evalExpr(stmt.expr);
        return;
      }
      case 'cout': {
        const out = stmt.parts.map((p) => String(evalExpr(p))).join('').replace(/\n+$/, '');
        if (out) {
          stdout.push(out);
          if (!snap.secretLanternUsed && out.toLowerCase().includes('maya')) {
            triggerMayaLantern();
          }
        }
        return;
      }
      case 'if': {
        if (evalExpr(stmt.cond)) {
          execStmt(stmt.thenBranch);
        } else if (stmt.elseBranch) {
          execStmt(stmt.elseBranch);
        }
        return;
      }
      case 'while': {
        const condHasMutation = (e: Expr): boolean => {
          if (e.kind === 'update') return true;
          if (e.kind === 'unary') return condHasMutation(e.expr);
          if (e.kind === 'binary') return condHasMutation(e.left) || condHasMutation(e.right);
          if (e.kind === 'ternary') {
            return condHasMutation(e.cond) || condHasMutation(e.thenExpr) || condHasMutation(e.elseExpr);
          }
          if (e.kind === 'call') return e.args.some(condHasMutation);
          return false;
        };
        const isEmptyBody = stmt.body.kind === 'block' && stmt.body.body.length === 0;
        if (isEmptyBody && !condHasMutation(stmt.cond)) {
          if (evalExpr(stmt.cond)) {
            stdout.push(
              `Line ${stmt.line}: Empty while(...) loop — put an action inside { }, e.g. shoot("arrow", nearestEnemy());`
            );
          }
          return;
        }
        const condIsAlwaysTrue =
          stmt.cond.kind === 'literal' &&
          (stmt.cond.value === true ||
            (typeof stmt.cond.value === 'number' && stmt.cond.value !== 0));
        let stallCount = 0;
        let localIters = 0;
        while (evalExpr(stmt.cond)) {
          if (snap.hero.hp <= 0) break;
          if (condIsAlwaysTrue && snap.enemies.length > 0 && snap.enemies.every((e) => !e.alive)) {
            stdout.push('Wave cleared — stopped while-loop.');
            break;
          }
          if (++loopSafetyCounter > 160) {
            if (worldTurnAdvanced) {
              stdout.push(
                `Line ${stmt.line}: Stopped while-loop at 160 iterations (actions completed so far were kept).`
              );
              break;
            }
            throw new Error(
              `Line ${stmt.line}: Loop exceeded 160 iterations — make sure your condition becomes false or add break;.`
            );
          }

          localIters++;
          const beforeState = `${snap.hero.x},${snap.hero.y},${snap.hero.hp},${snap.hero.potions}|${snap.enemies
            .map((e) => `${e.alive ? 1 : 0}:${e.x},${e.y},${e.hp}`)
            .join(';')}`;
          const beforeEvents = events.length;
          const hadTurnBefore = worldTurnAdvanced;

          const scope = new Map<string, CppVariable>();
          localScopes.push(scope);
          let shouldBreak = false;
          try {
            execStmt(stmt.body);
          } catch (sig) {
            if (sig instanceof BreakSignal) {
              shouldBreak = true;
            } else if (!(sig instanceof ContinueSignal)) {
              throw sig;
            }
          } finally {
            localScopes.pop();
          }
          if (shouldBreak) break;

          if (snap.hero.hp <= 0) break;
          if (condIsAlwaysTrue && snap.enemies.length > 0 && snap.enemies.every((e) => !e.alive)) {
            stdout.push('Wave cleared — stopped while-loop.');
            break;
          }

          // Detect stuck combat loops (e.g., blocked by a wall or no valid target) without breaking pure math loops
          const afterState = `${snap.hero.x},${snap.hero.y},${snap.hero.hp},${snap.hero.potions}|${snap.enemies
            .map((e) => `${e.alive ? 1 : 0}:${e.x},${e.y},${e.hp}`)
            .join(';')}`;
          const didWorldCheck = worldTurnAdvanced !== hadTurnBefore || events.length > beforeEvents;
          if (localIters > 2 && afterState === beforeState && (didWorldCheck || worldTurnAdvanced)) {
            stallCount++;
            if (stallCount >= 8) {
              stdout.push(
                `Line ${stmt.line}: Stopped while-loop — no further movement or damage possible.`
              );
              break;
            }
          } else if (afterState !== beforeState) {
            stallCount = 0;
          }
        }
        return;
      }
      case 'do_while': {
        let stallCount = 0;
        let localIters = 0;
        do {
          if (snap.hero.hp <= 0) break;
          if (++loopSafetyCounter > 160) {
            if (worldTurnAdvanced) {
              stdout.push(
                `Line ${stmt.line}: Stopped do-while loop at 160 iterations (actions completed so far were kept).`
              );
              break;
            }
            throw new Error(
              `Line ${stmt.line}: Loop exceeded 160 iterations — make sure your condition becomes false or add break;.`
            );
          }

          localIters++;
          const beforeState = `${snap.hero.x},${snap.hero.y},${snap.hero.hp},${snap.hero.potions}|${snap.enemies
            .map((e) => `${e.alive ? 1 : 0}:${e.x},${e.y},${e.hp}`)
            .join(';')}`;
          const beforeEvents = events.length;
          const hadTurnBefore = worldTurnAdvanced;

          const scope = new Map<string, CppVariable>();
          localScopes.push(scope);
          let shouldBreak = false;
          try {
            execStmt(stmt.body);
          } catch (sig) {
            if (sig instanceof BreakSignal) {
              shouldBreak = true;
            } else if (!(sig instanceof ContinueSignal)) {
              throw sig;
            }
          } finally {
            localScopes.pop();
          }
          if (shouldBreak) break;

          const afterState = `${snap.hero.x},${snap.hero.y},${snap.hero.hp},${snap.hero.potions}|${snap.enemies
            .map((e) => `${e.alive ? 1 : 0}:${e.x},${e.y},${e.hp}`)
            .join(';')}`;
          const didWorldCheck = worldTurnAdvanced !== hadTurnBefore || events.length > beforeEvents;
          if (localIters > 2 && afterState === beforeState && (didWorldCheck || worldTurnAdvanced)) {
            stallCount++;
            if (stallCount >= 8) {
              stdout.push(
                `Line ${stmt.line}: Stopped do-while loop — no further movement or damage possible.`
              );
              break;
            }
          } else if (afterState !== beforeState) {
            stallCount = 0;
          }
        } while (snap.hero.hp > 0 && evalExpr(stmt.cond));
        return;
      }
      case 'for': {
        const scope = new Map<string, CppVariable>();
        localScopes.push(scope);
        try {
          if (stmt.init) execStmt(stmt.init);
          while (!stmt.cond || evalExpr(stmt.cond)) {
            if (snap.hero.hp <= 0) break;
            if (++loopSafetyCounter > 160) {
              if (worldTurnAdvanced) {
                stdout.push(
                  `Line ${stmt.line}: Stopped for-loop at 160 iterations (actions completed so far were kept).`
                );
                break;
              }
              throw new Error(`Line ${stmt.line}: For-loop exceeded 160 iterations`);
            }
            try {
              execStmt(stmt.body);
            } catch (sig) {
              if (sig instanceof BreakSignal) break;
              if (sig instanceof ContinueSignal) {
                if (stmt.update) execStmt(stmt.update);
                continue;
              }
              throw sig;
            }
            if (stmt.update) execStmt(stmt.update);
          }
        } finally {
          localScopes.pop();
        }
        return;
      }
      case 'func_decl': {
        userFunctions.set(stmt.name, { params: stmt.params, body: stmt.body });
        if (stmt.name !== 'main') {
          declaredFunctionNames.push(stmt.name);
          stdout.push(`Defined function ${stmt.name}()`);
        }
        return;
      }
      case 'return': {
        throw new ReturnSignal(stmt.expr ? evalExpr(stmt.expr) : undefined);
      }
      case 'break':
        throw new BreakSignal();
      case 'continue':
        throw new ContinueSignal();
    }
  };

  try {
    // Pre-register user-defined functions from the Function Lab (attack, shoot, helpers)
    if (options?.customFunctionsCode && options.customFunctionsCode.trim()) {
      const libTokens = tokenizeCpp(options.customFunctionsCode.trim());
      const libParser = new CppParser(libTokens);
      const libAst = libParser.parseProgram();
      for (const stmt of libAst) {
        if (stmt.kind === 'func_decl') {
          userFunctions.set(stmt.name, { params: stmt.params, body: stmt.body });
        }
      }
    }

    const tokens = tokenizeCpp(trimmed);
    const parser = new CppParser(tokens);
    const ast = parser.parseProgram();
    let hasTopLevelExec = false;

    for (const stmt of ast) {
      if (snap.hero.hp <= 0) break;
      if (stmt.kind !== 'func_decl' && stmt.kind !== 'var_decl') {
        hasTopLevelExec = true;
      }
      execStmt(stmt);
    }

    // If user wrote standard C++ int main() { ... }, automatically run main()!
    const mainFn = userFunctions.get('main');
    if (mainFn && !hasTopLevelExec && snap.hero.hp > 0) {
      try {
        execStmt(mainFn.body);
      } catch (sig) {
        if (!(sig instanceof ReturnSignal)) throw sig;
      }
    }

    return {
      ok: true,
      stdout,
      events,
      worldTurnAdvanced,
      nextSnapshot: snap,
      declaredFunctionNames,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'C++ execution error',
      stdout,
      events: [],
      worldTurnAdvanced: false,
      nextSnapshot: currentSnapshot,
    };
  }
}
