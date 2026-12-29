/**
 * 新规则纳入基线的口径(splitByAdoption / baselineRules)。
 *
 * 新加一条门禁规则时,宿主的存量违规还不在基线里。若直接判回退,门禁全红、`--update`
 * 又因有回退拒绝写 —— 死锁。这里钉住:基线没纳入的规则只计数不判定,纳入后照常棘轮。
 */
import { describe, expect, it } from "vitest";

import {
  BASELINE_RULES,
  LEGACY_BASELINE_RULES,
  TRACKED_RULES,
  baselineRules,
  compareBaseline,
  splitByAdoption,
} from "./smells-core.mjs";

const CARD = "easy-ui/no-adhoc-card";
const PX = "easy-ui/no-arbitrary-type-spacing";

describe("baselineRules", () => {
  it("旧基线(没有 rules 字段)按引入前的那一批规则管辖,不含对齐类规则", () => {
    const rules = baselineRules({ files: {} });

    expect(rules).toEqual(LEGACY_BASELINE_RULES);
    expect(rules).not.toContain(CARD);
    expect(rules).not.toContain(PX);
  });

  it("新基线按自己记下的 rules 管辖", () => {
    expect(baselineRules({ rules: ["complexity", CARD], files: {} })).toEqual(["complexity", CARD]);
  });

  it("--update 写入的名单覆盖全部受管规则与文件规模", () => {
    expect(BASELINE_RULES).toEqual(expect.arrayContaining([...TRACKED_RULES, "file-sloc"]));
    expect(TRACKED_RULES).toEqual(expect.arrayContaining([CARD, PX]));
  });
});

describe("splitByAdoption", () => {
  const found = {
    "app/a.tsx": { [CARD]: [1, 1], complexity: [12] },
    "app/b.tsx": { [PX]: [1] },
  };

  it("未纳入的规则只计条数,不进判定", () => {
    const { adopted, pending } = splitByAdoption(found, LEGACY_BASELINE_RULES);

    expect(adopted).toEqual({ "app/a.tsx": { complexity: [12] } });
    expect(pending).toEqual({ [CARD]: 2, [PX]: 1 });
    expect(compareBaseline(adopted, { "app/a.tsx": { complexity: [12] } }).regressions).toEqual([]);
  });

  it("纳入之后照常棘轮:多出一条手写卡片算回退", () => {
    const baseline = { "app/a.tsx": { [CARD]: [1], complexity: [12] } };
    const { adopted, pending } = splitByAdoption(found, BASELINE_RULES);

    expect(pending).toEqual({});
    const { regressions } = compareBaseline(adopted, baseline);
    expect(regressions).toEqual([
      expect.stringContaining(`app/a.tsx [${CARD}] 违规 1 -> 2 条`),
      expect.stringContaining(`app/b.tsx [${PX}]`),
    ]);
  });
});

describe("霰弹门禁三条规则的纳入", () => {
  const found = { "app/a.tsx": { "shotgun-clone": [1], "shotgun-owner": [1, 1], complexity: [12] } };

  it("上一版基线(rules 里没有霰弹规则)-> 霰弹存量只计条数,不判回退", () => {
    const previous = [...TRACKED_RULES, "file-sloc"];
    const { adopted, pending } = splitByAdoption(found, previous);

    expect(pending).toEqual({ "shotgun-clone": 1, "shotgun-owner": 2 });
    expect(compareBaseline(adopted, { "app/a.tsx": { complexity: [12] } }).regressions).toEqual([]);
  });

  it("--update 之后纳入:同一文件多一处就是回退", () => {
    expect(BASELINE_RULES).toEqual(expect.arrayContaining(["shotgun-clone", "shotgun-valueset", "shotgun-owner"]));
    const { adopted } = splitByAdoption(found, BASELINE_RULES);

    const { regressions } = compareBaseline(adopted, { "app/a.tsx": { "shotgun-clone": [1], "shotgun-owner": [1], complexity: [12] } });

    expect(regressions).toEqual([expect.stringContaining("app/a.tsx [shotgun-owner] 违规 1 -> 2 条")]);
  });
});
