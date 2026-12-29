/**
 * 用户风险:跨天事项只在第一天出现(后几天看着像没安排);范围外的事项把格子撑乱;
 * 「还有 k 项」的数字和浮层里的条数对不上。
 */
import { describe, expect, it } from "vitest";

import { bucketEvents, splitVisible, type ScheduleEvent } from "./schedule-calendar-events";

const ev = (id: string, start: string, end?: string): ScheduleEvent => ({ id, start, end, title: id });

describe("bucketEvents", () => {
  it("带偏移的时刻按应用时区归日:跨 UTC 午夜的事项落在东八区的第二天", () => {
    const buckets = bucketEvents([ev("late", "2026-10-17T16:30:00Z")], "2026-10-12", "2026-10-25");
    expect([...buckets.keys()]).toEqual(["2026-10-18"]);
    expect(buckets.get("2026-10-18")?.[0]).toMatchObject({ time: "00:30" });
  });

  it("timeZone 可换;墙上时间与纯日期按字面", () => {
    const utc = bucketEvents([ev("late", "2026-10-17T16:30:00Z")], "2026-10-12", "2026-10-25", "UTC");
    expect(utc.get("2026-10-17")?.[0]).toMatchObject({ time: "16:30" });
    const wall = bucketEvents([ev("w", "2026-10-17T23:30"), ev("d", "2026-10-17")], "2026-10-12", "2026-10-25", "UTC");
    expect(wall.get("2026-10-17")?.map((item) => item.time)).toEqual([null, "23:30"]);
  });

  it("正好 00:00 结束的事项不占结束那一天", () => {
    const buckets = bucketEvents([ev("night", "2026-10-17T20:00", "2026-10-18T00:00")], "2026-10-12", "2026-10-25");
    expect([...buckets.keys()]).toEqual(["2026-10-17"]);
  });

  it("跨天事项每天一枚,首日带时刻,后续日标为延续", () => {
    const buckets = bucketEvents([ev("trip", "2026-10-14T09:30", "2026-10-16")], "2026-10-12", "2026-10-18");
    expect([...buckets.keys()]).toEqual(["2026-10-14", "2026-10-15", "2026-10-16"]);
    expect(buckets.get("2026-10-14")?.[0]).toMatchObject({ time: "09:30", continues: false });
    expect(buckets.get("2026-10-16")?.[0]).toMatchObject({ time: null, continues: true });
  });

  it("只为显示范围内的日子分桶", () => {
    const buckets = bucketEvents([ev("long", "2026-09-01", "2026-12-31"), ev("out", "2026-11-30")], "2026-10-12", "2026-10-13");
    expect([...buckets.keys()]).toEqual(["2026-10-12", "2026-10-13"]);
    expect(buckets.get("2026-10-12")?.[0].continues).toBe(true);
  });

  it("非法开始跳过;结束早于开始按单日", () => {
    const buckets = bucketEvents([ev("bad", "10/14"), ev("rev", "2026-10-14", "2026-10-01")], "2026-10-01", "2026-10-31");
    expect([...buckets.keys()]).toEqual(["2026-10-14"]);
    expect(buckets.get("2026-10-14")?.map((item) => item.event.id)).toEqual(["rev"]);
  });

  it("延续的事项排前,其余按时刻,同时刻保持传入顺序", () => {
    const events = [ev("b", "2026-10-14T10:00"), ev("a", "2026-10-14T08:00"), ev("c", "2026-10-14T10:00"), ev("span", "2026-10-13", "2026-10-14")];
    const ids = bucketEvents(events, "2026-10-14", "2026-10-14").get("2026-10-14")?.map((item) => item.event.id);
    expect(ids).toEqual(["span", "a", "b", "c"]);
  });
});

describe("splitVisible", () => {
  it("放得下全放,放不下时留一行给「+k」", () => {
    expect(splitVisible([1, 2, 3], 3)).toEqual({ visible: [1, 2, 3], hidden: 0 });
    expect(splitVisible([1, 2, 3, 4, 5], 3)).toEqual({ visible: [1, 2], hidden: 3 });
    expect(splitVisible([1, 2], 1)).toEqual({ visible: [], hidden: 2 });
    expect(splitVisible([1, 2], 0)).toEqual({ visible: [], hidden: 2 });
  });
});
