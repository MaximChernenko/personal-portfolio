// A small model of GitHub's workflow expressions, for the wiring tests of
// ci.yml and deploy-site.yml. It covers what those files use and throws on
// anything else; it is a model, not GitHub (ci-workflow-wiring.test.mjs).

export const STATUS_FUNCTIONS = ["success", "failure", "cancelled", "always"];

function tokenize(text) {
  const tokens = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (/\s/.test(c)) {
      i += 1;
    } else if (c === "'") {
      let value = "";
      i += 1;
      for (;;) {
        if (i >= text.length) throw new Error(`unterminated string: ${text}`);
        if (text[i] === "'" && text[i + 1] === "'") {
          value += "'";
          i += 2;
        } else if (text[i] === "'") {
          i += 1;
          break;
        } else {
          value += text[i];
          i += 1;
        }
      }
      tokens.push({ type: "string", value });
    } else if (["==", "!=", "&&", "||"].includes(text.slice(i, i + 2))) {
      tokens.push({ type: "op", value: text.slice(i, i + 2) });
      i += 2;
    } else if ("!(),".includes(c)) {
      tokens.push({ type: "op", value: c });
      i += 1;
    } else {
      const match = /^[A-Za-z_][A-Za-z0-9_.-]*/.exec(text.slice(i));
      if (!match) throw new Error(`unsupported expression syntax: ${text}`);
      tokens.push({ type: "name", value: match[0] });
      i += match[0].length;
    }
  }
  return tokens;
}

function parseExpression(text) {
  const tokens = tokenize(text);
  let at = 0;
  const peek = () => tokens[at];
  const take = (value) => {
    const token = tokens[at];
    if (value !== undefined && token?.value !== value) {
      throw new Error(`expected ${value} in: ${text}`);
    }
    at += 1;
    return token;
  };
  const binary = (next, ops) => () => {
    let node = next();
    while (peek()?.type === "op" && ops.includes(peek().value)) {
      const op = take().value;
      node = { op, left: node, right: next() };
    }
    return node;
  };
  const primary = () => {
    const token = take();
    if (!token) throw new Error(`unexpected end of: ${text}`);
    if (token.value === "(" && token.type === "op") {
      const node = or();
      take(")");
      return node;
    }
    if (token.value === "!" && token.type === "op") {
      return { op: "!", operand: primary() };
    }
    if (token.type === "string") return { literal: token.value };
    if (token.type !== "name") throw new Error(`unexpected ${token.value}`);
    if (token.value === "true") return { literal: true };
    if (token.value === "false") return { literal: false };
    if (token.value === "null") return { literal: null };
    if (peek()?.value === "(") {
      take("(");
      const args = [];
      while (peek()?.value !== ")") {
        args.push(or());
        if (peek()?.value === ",") take(",");
      }
      take(")");
      return { call: token.value, args };
    }
    return { path: token.value.split(".") };
  };
  const equality = binary(primary, ["==", "!="]);
  const and = binary(equality, ["&&"]);
  const or = binary(and, ["||"]);
  const tree = or();
  if (at !== tokens.length) throw new Error(`trailing tokens in: ${text}`);
  return tree;
}

export const truthy = (v) =>
  !(v === false || v === 0 || v === "" || v === null || Number.isNaN(v));

function toNumber(v) {
  if (v === null) return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") return v.trim() === "" ? 0 : Number(v);
  return typeof v === "number" ? v : Number.NaN;
}

function looseEqual(a, b) {
  if (typeof a === "string" && typeof b === "string") {
    return a.toLowerCase() === b.toLowerCase();
  }
  if (typeof a === typeof b && a !== null && b !== null) return a === b;
  if (a === null && b === null) return true;
  const x = toNumber(a);
  const y = toNumber(b);
  return !Number.isNaN(x) && !Number.isNaN(y) && x === y;
}

function evaluate(node, ctx) {
  if ("literal" in node) return node.literal;
  if (node.path) {
    let value = ctx;
    for (const key of node.path) {
      value =
        value !== null && typeof value === "object" ? value[key] : undefined;
      if (value === undefined) return null;
    }
    return value;
  }
  if (node.call) {
    const args = node.args.map((arg) => evaluate(arg, ctx));
    switch (node.call) {
      case "success":
        return ctx.$status.success;
      case "failure":
        return ctx.$status.failure;
      case "cancelled":
        return ctx.$status.cancelled;
      case "always":
        return true;
      case "format":
        return String(args[0]).replace(/\{(\d+)\}/g, (_, n) =>
          String(args[Number(n) + 1] ?? ""),
        );
      default:
        throw new Error(`unsupported function ${node.call}`);
    }
  }
  switch (node.op) {
    case "!":
      return !truthy(evaluate(node.operand, ctx));
    case "&&": {
      const left = evaluate(node.left, ctx);
      return truthy(left) ? evaluate(node.right, ctx) : left;
    }
    case "||": {
      const left = evaluate(node.left, ctx);
      return truthy(left) ? left : evaluate(node.right, ctx);
    }
    case "==":
      return looseEqual(evaluate(node.left, ctx), evaluate(node.right, ctx));
    case "!=":
      return !looseEqual(evaluate(node.left, ctx), evaluate(node.right, ctx));
    default:
      throw new Error(`unsupported operator ${node.op}`);
  }
}

export const unwrap = (text) => {
  const match = /^\s*\$\{\{([\s\S]*)\}\}\s*$/.exec(String(text));
  return match ? match[1] : String(text);
};

/** A value written as `${{ expr }}`, evaluated as GitHub would. */
export const value = (text, ctx) =>
  evaluate(parseExpression(unwrap(text)), ctx);

/** An `if:`; without a status function GitHub adds `success() &&`. */
export function condition(text, ctx) {
  if (text === undefined) return ctx.$status.success;
  const source = unwrap(text);
  const explicit = STATUS_FUNCTIONS.some((name) =>
    new RegExp(`\\b${name}\\s*\\(`).test(source),
  );
  const result = truthy(evaluate(parseExpression(source), ctx));
  return explicit ? result : ctx.$status.success && result;
}

/** An env value: GitHub stores the expression's result as a string; a
 * value without `${{ }}` is a literal. */
export const envString = (text, ctx) => {
  if (!/^\s*\$\{\{/.test(String(text))) return String(text);
  const v = value(text, ctx);
  return v === null ? "" : String(v);
};
