import { describe, expect, it } from "vitest";

import { allowedActionOf, decideGuard, evaluateRule, type GuardDecision, type GuardInput } from "./permission-core";

const granted = new Set(["customer.edit", "customer.view"]);
const has = (code: string) => granted.has(code);

describe("evaluateRule", () => {
  it.each([
    ["single granted", "customer.edit", true],
    ["single missing", "customer.delete", false],
    ["anyOf hit", { anyOf: ["customer.delete", "customer.view"] }, true],
    ["anyOf miss", { anyOf: ["customer.delete", "order.view"] }, false],
    ["anyOf empty", { anyOf: [] }, false],
    ["allOf all", { allOf: ["customer.edit", "customer.view"] }, true],
    ["allOf partial", { allOf: ["customer.edit", "customer.delete"] }, false],
    ["allOf empty", { allOf: [] }, true],
  ] as const)("%s", (_name, rule, expected) => {
    expect(evaluateRule(rule, has)).toBe(expected);
  });
});

type Case = [name: string, input: Omit<GuardInput, "has">, expected: GuardDecision];

const REASON = "该客户已归档";
const CLIENT_REASON = "无此操作权限";

const cases: Case[] = [
  ["no rule, no action → enabled", {}, { state: "enabled", reason: null }],
  ["rule granted → enabled", { rule: "customer.edit" }, { state: "enabled", reason: null }],
  ["rule denied, no reason → hidden", { rule: "customer.delete" }, { state: "hidden", reason: null }],
  [
    "rule denied + provider reason → disabled",
    { rule: "customer.delete", deniedReason: CLIENT_REASON },
    { state: "disabled", reason: CLIENT_REASON },
  ],
  ["rule denied, empty reason → hidden", { rule: "customer.delete", deniedReason: "" }, { state: "hidden", reason: null }],
  ["rule denied, override text", { rule: "customer.delete", denied: "text" }, { state: "text", reason: null }],
  ["rule denied, override disabled w/o reason", { rule: "customer.delete", denied: "disabled" }, { state: "disabled", reason: null }],
  [
    "rule denied + reason, override hidden",
    { rule: "customer.delete", deniedReason: CLIENT_REASON, denied: "hidden" },
    { state: "hidden", reason: CLIENT_REASON },
  ],
  ["action null → hidden", { action: null }, { state: "hidden", reason: null }],
  ["action null ignores override", { action: null, denied: "disabled" }, { state: "hidden", reason: null }],
  ["action allowed → enabled", { action: { allowed: true } }, { state: "enabled", reason: null }],
  ["action allowed wins over denied rule", { action: { allowed: true }, rule: "customer.delete" }, { state: "enabled", reason: null }],
  ["action denied + reason → disabled", { action: { allowed: false, reason: REASON } }, { state: "disabled", reason: REASON }],
  ["action denied, no reason → hidden", { action: { allowed: false } }, { state: "hidden", reason: null }],
  ["action denied, null reason → hidden", { action: { allowed: false, reason: null } }, { state: "hidden", reason: null }],
  [
    "action denied ignores client deniedReason",
    { action: { allowed: false }, deniedReason: CLIENT_REASON },
    { state: "hidden", reason: null },
  ],
  [
    "action denied, no reason + fallback → disabled",
    { action: { allowed: false }, actionDeniedReason: "当前不可用" },
    { state: "disabled", reason: "当前不可用" },
  ],
  [
    "action denied, empty reason + fallback → fallback",
    { action: { allowed: false, reason: "" }, actionDeniedReason: "当前不可用" },
    { state: "disabled", reason: "当前不可用" },
  ],
  [
    "action reason wins over fallback",
    { action: { allowed: false, reason: REASON }, actionDeniedReason: "当前不可用" },
    { state: "disabled", reason: REASON },
  ],
  [
    "fallback + override hidden still hides",
    { action: { allowed: false }, actionDeniedReason: "当前不可用", denied: "hidden" },
    { state: "hidden", reason: "当前不可用" },
  ],
  [
    "rule denial ignores action fallback",
    { rule: "customer.delete", actionDeniedReason: "当前不可用" },
    { state: "hidden", reason: null },
  ],
  [
    "action denied wins over granted rule",
    { action: { allowed: false, reason: REASON }, rule: "customer.edit" },
    { state: "disabled", reason: REASON },
  ],
  ["action denied, override text", { action: { allowed: false, reason: REASON }, denied: "text" }, { state: "text", reason: REASON }],
  ["action denied, override disabled w/o reason", { action: { allowed: false }, denied: "disabled" }, { state: "disabled", reason: null }],
  [
    "loaded list missing key (allowedActionOf) → hidden",
    { action: allowedActionOf([{ key: "edit", allowed: true }], "delete") },
    { state: "hidden", reason: null },
  ],
  [
    "not loaded yet (allowedActionOf) → falls back to rule",
    { action: allowedActionOf(undefined, "delete"), rule: "customer.edit" },
    { state: "enabled", reason: null },
  ],
  ["action undefined falls back to rule", { action: undefined, rule: "customer.delete" }, { state: "hidden", reason: null }],
];

describe("decideGuard", () => {
  it.each(cases)("%s", (_name, input, expected) => {
    expect(decideGuard({ ...input, has })).toEqual(expected);
  });

  it("override does not affect allowed actions", () => {
    expect(decideGuard({ rule: "customer.edit", denied: "text", has })).toEqual({ state: "enabled", reason: null });
  });
});

describe("allowedActionOf", () => {
  const list = [
    { key: "edit", allowed: true },
    { key: "delete", allowed: false, reason: "该客户已归档" },
  ];
  const record = { edit: { allowed: true }, delete: { allowed: false, reason: "该客户已归档" } };

  it.each([
    ["undefined source → undefined (not loaded)", undefined, "edit", undefined],
    ["null source → undefined (not loaded)", null, "edit", undefined],
    ["list hit allowed", list, "edit", { allowed: true, reason: null }],
    ["list hit denied keeps reason", list, "delete", { allowed: false, reason: "该客户已归档" }],
    ["list missing key → null", list, "merge", null],
    ["empty list → null", [], "edit", null],
    ["record hit", record, "delete", { allowed: false, reason: "该客户已归档" }],
    ["record missing key → null", record, "merge", null],
    ["record ignores prototype keys", record, "toString", null],
  ] as const)("%s", (_name, source, key, expected) => {
    expect(allowedActionOf(source, key)).toEqual(expected);
  });
});
