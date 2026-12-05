import { MAX_CSS_ERRORS } from "./error.js";
import { IDENT_CHAR_PATTERN, isWhitespace } from "./text.js";

export class CssCursor {
  #source;
  #lines;
  #context;
  #pos = 0;
  #line = 1;
  #column = 1;
  #issues = [];
  #totalIssues = 0;

  constructor(source, context) {
    this.#source = source.replaceAll(/\r\n?/gu, "\n");
    this.#lines = this.#source.split("\n");
    this.#context = context;
  }

  get issues() {
    return this.#issues;
  }

  get totalIssues() {
    return this.#totalIssues;
  }

  loc() {
    return { line: this.#line, column: this.#column };
  }

  eof() {
    return this.#pos >= this.#source.length;
  }

  peek(offset = 0) {
    return this.#source[this.#pos + offset] ?? "";
  }

  advance() {
    const ch = this.#source[this.#pos];
    this.#pos += 1;
    if (ch === "\n") {
      this.#line += 1;
      this.#column = 1;
    } else {
      this.#column += 1;
    }
    return ch;
  }

  reportError(message, loc = this.loc()) {
    this.#totalIssues += 1;
    if (this.#issues.length >= MAX_CSS_ERRORS) return;

    const snippet = this.#lines[loc.line - 1] ?? "";
    const issue = {
      message,
      line: loc.line,
      column: loc.column,
      snippet,
    };
    if (this.#context.styleName !== undefined) {
      issue.styleName = this.#context.styleName;
    }
    if (this.#context.sectionIndex !== undefined) {
      issue.sectionIndex = this.#context.sectionIndex;
    }
    if (this.#context.domain !== undefined) {
      issue.domain = this.#context.domain;
    }
    this.#issues.push(issue);
  }

  skipComment() {
    const startLoc = this.loc();
    // Consume opening '/*'
    this.advance();
    this.advance();
    while (!this.eof()) {
      if (this.peek() === "*" && this.peek(1) === "/") {
        this.advance();
        this.advance();
        return true;
      }
      this.advance();
    }
    this.reportError("Unclosed CSS comment '/*'.", startLoc);
    return false;
  }

  skipWhitespaceAndComments() {
    while (!this.eof()) {
      const ch = this.peek();
      if (isWhitespace(ch)) {
        this.advance();
      } else if (ch === "/" && this.peek(1) === "*") {
        if (!this.skipComment()) return;
      } else {
        return;
      }
    }
  }

  readString() {
    const startLoc = this.loc();
    const quote = this.advance();
    let result = quote;

    while (!this.eof()) {
      const ch = this.advance();
      if (ch === "\\") {
        result += ch;
        if (this.eof()) {
          this.reportError(`Unclosed string literal (${quote}).`, startLoc);
          return result;
        }
        result += this.advance();
        continue;
      }
      if (ch === "\n") {
        this.reportError(`Unclosed string literal (${quote}).`, startLoc);
        return result;
      }
      result += ch;
      if (ch === quote) {
        return result;
      }
    }

    this.reportError(`Unclosed string literal (${quote}).`, startLoc);
    return result;
  }

  isUrlFunctionStart() {
    if (this.#pos + 4 > this.#source.length) return false;
    const slice = this.#source.slice(this.#pos, this.#pos + 4).toLowerCase();
    if (slice !== "url(") return false;
    if (this.#pos > 0 && IDENT_CHAR_PATTERN.test(this.#source[this.#pos - 1])) {
      return false;
    }
    return true;
  }

  #readUnquotedUrlBody(prefix, startLoc) {
    let result = prefix;
    while (!this.eof()) {
      const ch = this.peek();
      if (ch === ")") {
        return result + this.advance();
      }
      if (ch === "\n" || ch === "'" || ch === '"' || ch === "(") {
        const displayChar = ch === "\n" ? "\\n" : ch;
        this.reportError(
          `Unexpected character '${displayChar}' inside unquoted url(...).`,
          this.loc(),
        );
        return result;
      }
      if (ch === "\\") {
        result += this.advance();
        if (!this.eof()) {
          result += this.advance();
        }
        continue;
      }
      result += this.advance();
    }

    this.reportError("Unclosed url(...) function.", startLoc);
    return result;
  }

  readUrlFunction() {
    const startLoc = this.loc();
    // Consume 'u', 'r', 'l', '('
    let result = "";
    for (let i = 0; i < 4; i += 1) {
      result += this.advance();
    }

    this.skipWhitespaceAndComments();
    if (this.eof()) {
      this.reportError("Unclosed url(...) function.", startLoc);
      return result;
    }

    const next = this.peek();
    if (next === "'" || next === '"') {
      result += this.readString();
      this.skipWhitespaceAndComments();
      if (this.peek() === ")") {
        return result + this.advance();
      }
      this.reportError("Expected ')' to close url(...) function.", this.loc());
      return result;
    }

    return this.#readUnquotedUrlBody(result, startLoc);
  }

  skipBalancedBlock() {
    const startLoc = this.loc();
    if (this.peek() !== "{") return;
    this.advance();
    let depth = 1;

    while (!this.eof() && depth > 0) {
      const ch = this.peek();
      if (ch === "/" && this.peek(1) === "*") {
        this.skipComment();
      } else if (ch === "'" || ch === '"') {
        this.readString();
      } else if (ch === "{") {
        depth += 1;
        this.advance();
      } else if (ch === "}") {
        depth -= 1;
        this.advance();
      } else {
        this.advance();
      }
    }

    if (depth > 0) {
      this.reportError("Unclosed '{' block.", startLoc);
    }
  }

  skipUnsupportedAtRuleRemainder() {
    while (!this.eof()) {
      const ch = this.peek();
      if (ch === "/" && this.peek(1) === "*") {
        this.skipComment();
      } else if (ch === "'" || ch === '"') {
        this.readString();
      } else if (ch === ";") {
        this.advance();
        return;
      } else if (ch === "{") {
        this.skipBalancedBlock();
        return;
      } else if (ch === "}") {
        return;
      } else {
        this.advance();
      }
    }
  }
}
