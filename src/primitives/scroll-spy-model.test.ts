import { describe, expect, it } from "vitest";

import { ACTIVE_LINE_PX, activeSectionId, nextActiveSectionId, type SpySection } from "./scroll-spy-model";

/**
 * 滚动跟随的判定规则。
 *
 * 断言面:当前项是「正盖住判定线」的那个分区、滚到最顶上时取第一个、一个都看不见时不动、
 * 程序化跳转期间不跟随、滚到底取最靠下的那个、到站那一帧刚落位的目标不会被上一项 / 末项顶掉。
 */

function card(id: string, top: number, visible = true): SpySection {
  return { id, top, visible };
}

describe("滚动跟随的当前项", () => {
  it("取跨过顶边的分区里最靠下的那个(正盖住顶边的那个)", () => {
    const cards = [card("a", -620), card("b", -120), card("c", 380)];
    expect(activeSectionId(cards, "a")).toBe("b");
  });

  it("滚到最顶上(一个都没跨过顶边)时取最靠上的那个", () => {
    expect(activeSectionId([card("a", 40), card("b", 460)], null)).toBe("a");
  });

  it("滚出视野的分区不参与判定", () => {
    const cards = [card("a", -900, false), card("b", -20), card("c", 300)];
    expect(activeSectionId(cards, "a")).toBe("b");
  });

  it("一个都看不见时当前项不动(两项之间的空档不该把选中清掉)", () => {
    expect(activeSectionId([card("a", -900, false)], "a")).toBe("a");
    expect(activeSectionId([], "b")).toBe("b");
  });

  it("判定线略低于顶边:落点差几像素不会退回上一项", () => {
    const cards = [card("a", -500), card("b", ACTIVE_LINE_PX)];
    expect(activeSectionId(cards, "a")).toBe("b");
  });
});

describe("滚到底", () => {
  it("末项够不到判定线时仍然是它(最后几项加起来不够一屏)", () => {
    // 末项的顶边永远停在判定线下方,按常规规则会被上一项顶掉。
    const cards = [card("a", -400), card("b", 200)];
    expect(activeSectionId(cards, "b")).toBe("a");
    expect(activeSectionId(cards, "b", true)).toBe("b");
  });

  it("到底时取最靠下的那个**可见**分区", () => {
    const cards = [card("a", -400), card("b", 200), card("c", 900, false)];
    expect(activeSectionId(cards, null, true)).toBe("b");
  });

  it("到底但一个都看不见时当前项不动", () => {
    expect(activeSectionId([card("a", -900, false)], "a", true)).toBe("a");
  });

  it("抑制优先于到底:跳转在路上时谁也改不了当前项", () => {
    const cards = [card("a", -400), card("b", 200)];
    expect(nextActiveSectionId({ sections: cards, current: "a", suppressed: true, atEnd: true })).toBe("a");
    expect(nextActiveSectionId({ sections: cards, current: "a", suppressed: false, atEnd: true })).toBe("b");
  });
});

describe("程序化滚动期间的抑制", () => {
  const cards = [card("a", -600), card("b", -100), card("c", 320)];

  it("跳转在路上时当前项不动(一路掠过的分区不改选中)", () => {
    expect(nextActiveSectionId({ sections: cards, current: "c", suppressed: true, atEnd: false })).toBe("c");
  });

  it("跳转结束后照常跟随", () => {
    expect(nextActiveSectionId({ sections: cards, current: "c", suppressed: false, atEnd: false })).toBe("b");
  });
});

describe("跳转目标只在到站那一帧认领", () => {
  it("到站那一帧:够不到判定线的落点也算刚点的那一项", () => {
    // 点 c,滚动区已经到底,c 的顶边只到判定线下方 200px:常规规则判成上一项(b)。
    const cards = [card("a", -900), card("b", -400), card("c", 200)];
    expect(nextActiveSectionId({ sections: cards, current: "c", suppressed: false, atEnd: false })).toBe("b");
    expect(nextActiveSectionId({ sections: cards, current: "c", suppressed: false, atEnd: false, jumped: "c" })).toBe("c");
  });

  it("到站之后用户往回滚一点:不传 `jumped` 了,照常规规则退回上一项", () => {
    // 同一份几何,只差「是不是到站那一帧」:落点 6px 的差已经由补落 + `ACTIVE_LINE_PX` 兜住,
    // 真滚出 6px 时(b 盖住了判定线)高亮必须跟着走 —— 认领带留着就会把它钉在 c 上。
    const cards = [card("a", -900), card("b", -400), card("c", 6)];
    expect(nextActiveSectionId({ sections: cards, current: "c", suppressed: false, atEnd: false, jumped: "c" })).toBe("c");
    expect(nextActiveSectionId({ sections: cards, current: "c", suppressed: false, atEnd: false })).toBe("b");
  });

  it("补落之后剩下的亚像素本来就压着线,不靠认领也判得对", () => {
    // `relandSection` 把顶边落回判定线上,残差不超过 `ACTIVE_LINE_PX`:常规规则已经判成目标项。
    for (const top of [-ACTIVE_LINE_PX, 0, ACTIVE_LINE_PX]) {
      const cards = [card("a", -400), card("b", top), card("c", 600)];
      expect(nextActiveSectionId({ sections: cards, current: "b", suppressed: false, atEnd: false })).toBe("b");
    }
  });

  it("认领压过「滚到底」:跳到末尾几项时不会被最靠下那个顶掉", () => {
    const cards = [card("a", -400), card("b", 3), card("c", 320)];
    expect(nextActiveSectionId({ sections: cards, current: "b", suppressed: false, atEnd: true })).toBe("c");
    expect(nextActiveSectionId({ sections: cards, current: "b", suppressed: false, atEnd: true, jumped: "b" })).toBe("b");
  });

  it("抑制仍然优先:跳转在路上时谁也改不了当前项", () => {
    const cards = [card("a", -400), card("b", 3)];
    expect(nextActiveSectionId({ sections: cards, current: "a", suppressed: true, atEnd: false, jumped: "b" })).toBe("a");
  });

  it("目标已经滚出视野时不认领(整个分区都看不见了)", () => {
    const cards = [card("a", -400), card("b", 0, false), card("c", 300)];
    expect(nextActiveSectionId({ sections: cards, current: "b", suppressed: false, atEnd: false, jumped: "b" })).toBe("a");
  });
});
