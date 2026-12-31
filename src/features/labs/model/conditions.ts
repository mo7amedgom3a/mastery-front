/**
 * A deliberately small condition evaluator for mock/schema labs. It supports structured
 * `{left, op, right}` conditions, simple string expressions such as `field.risk_rating >= 4`
 * or `choice.stop_work == "yes"`, and groups (`{any: [...]}`, `{all: [...]}`, `{not: ...}`, at most
 * four deep, as on the server). It never evaluates arbitrary JavaScript.
 */
import type { LabCondition } from "../api/contract";

export type ConditionContext = Record<string, unknown>;

const OPS = ["gte", "lte", "neq", "eq", "gt", "lt", "in", "contains", "exists"] as const;

function readPath(context: ConditionContext, path: string): unknown {
  const parts = path.split(".").filter(Boolean);
  let current: unknown = context;
  for (const part of parts) {
    if (current == null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function compare(left: unknown, op: string, right: unknown): boolean {
  switch (op) {
    case "eq":
      return left === right;
    case "neq":
      return left !== right;
    case "gt":
      return Number(left) > Number(right);
    case "gte":
      return Number(left) >= Number(right);
    case "lt":
      return Number(left) < Number(right);
    case "lte":
      return Number(left) <= Number(right);
    case "in":
      return Array.isArray(right) ? right.includes(left) : false;
    case "contains":
      if (Array.isArray(left)) return left.includes(right);
      return String(left ?? "").includes(String(right ?? ""));
    case "exists":
      return left !== undefined && left !== null;
    default:
      return false;
  }
}

const MAX_DEPTH = 4;

type Group = { any?: LabCondition[] | null; all?: LabCondition[] | null; not?: LabCondition | null };

function isGroup(condition: object): condition is Group {
  if ("left" in condition) return false;
  const group = condition as Group;
  return group.any != null || group.all != null || group.not != null;
}

/** Every key present must hold: `any` (one of), `all`, `not`. Mirrors `_evaluate_group` on the server. */
function evaluateGroup(group: Group, context: ConditionContext, depth: number): boolean {
  if (depth > MAX_DEPTH) return false;
  const each = (item: LabCondition) => evaluateCondition(item, context, depth + 1);
  if (group.any != null && !group.any.some(each)) return false;
  if (group.all != null && !group.all.every(each)) return false;
  if (group.not != null && each(group.not)) return false;
  return true;
}

export function evaluateCondition(condition: LabCondition | undefined, context: ConditionContext, depth = 1): boolean {
  if (!condition) return true;
  if (typeof condition === "string") {
    const match = condition.trim().match(/^([\w.]+)\s*(>=|<=|==|!=|>|<)\s*(.+)$/);
    if (!match) return false;
    const [, left, operator, rawRight] = match;
    const rightText = rawRight.trim().replace(/^["']|["']$/g, "");
    const right = /^-?\d+(\.\d+)?$/.test(rightText) ? Number(rightText) : rightText === "true" ? true : rightText === "false" ? false : rightText;
    const op = ({ ">=": "gte", "<=": "lte", "==": "eq", "!=": "neq", ">": "gt", "<": "lt" } as const)[operator as ">=" | "<=" | "==" | "!=" | ">" | "<"];
    return compare(readPath(context, left), op, right);
  }

  if (isGroup(condition)) return evaluateGroup(condition, context, depth);
  const { left, op, right } = condition as { left: string; op: string; right?: unknown };
  if (!OPS.includes(op as (typeof OPS)[number])) return false;
  return compare(readPath(context, left), op, right);
}

export function evaluateConditions(conditions: readonly LabCondition[] | undefined, context: ConditionContext): boolean {
  return (conditions ?? []).every((condition) => evaluateCondition(condition, context));
}
