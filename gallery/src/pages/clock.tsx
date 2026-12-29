"use client";

import { DataAsOf, Field, Input, type DataAsOfLabels } from "@easy-enterprise/ui";
import { AppClockProvider, addDays, createAppClock, isIsoDay, useNow, useNowMs, type AppClock } from "@easy-enterprise/ui/clock";
import {
  DATE_PRESET_IDS,
  datePresetRange,
  formatDate,
  formatDateLabel,
  formatDateTime,
  formatMonth,
  formatTime,
} from "@easy-enterprise/ui/format";
import { DEFAULT_DATE_RANGE_LABELS } from "@easy-enterprise/ui/table";
import { useMemo, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* AppClockProvider 陈列页:钉住日历日或锚定时刻后,DataAsOf、日期标签与预设区间都按同一个「今天」计算。 */

const DEFAULT_FIXED_DATE = "2026-10-16";
const DEFAULT_ANCHOR = "2026-10-16T10:32:00+08:00";
const SAMPLE_INSTANT = "2026-10-16T06:05:09Z";

const AS_OF_LABELS: DataAsOfLabels = {
  at: (time) => `数据截至 ${time}`,
  closedThrough: (month) => `已月结至 ${month} 月`,
};

function SampleRows({ clock }: { clock: AppClock }) {
  const rows = [
    { call: "formatDate", value: formatDate(SAMPLE_INSTANT) },
    { call: "formatDateTime", value: formatDateTime(SAMPLE_INSTANT) },
    { call: "formatDateTime { seconds }", value: formatDateTime(SAMPLE_INSTANT, { seconds: true }) },
    { call: "formatTime", value: formatTime(SAMPLE_INSTANT) },
    { call: "formatMonth", value: formatMonth(SAMPLE_INSTANT) },
    { call: "formatDateLabel { clock }", value: formatDateLabel(SAMPLE_INSTANT, { clock }) },
    { call: "formatDateLabel { year: always }", value: formatDateLabel(SAMPLE_INSTANT, { year: "always" }) },
    { call: "formatDateLabel { locale: en }", value: formatDateLabel(SAMPLE_INSTANT, { locale: "en", clock }) },
    { call: "formatDateTime { timeZone: UTC }", value: formatDateTime(SAMPLE_INSTANT, { timeZone: "UTC" }) },
  ];
  return <KeyValueTable head={["调用", "结果"]} rows={rows.map((row) => [row.call, row.value])} />;
}

function PresetRows({ clock }: { clock: AppClock }) {
  const rows = DATE_PRESET_IDS.map((id): readonly [string, string] => {
    const range = datePresetRange(id, clock);
    return [DEFAULT_DATE_RANGE_LABELS.presets?.[id] ?? id, `${range.from} ~ ${range.to}`];
  });
  return <KeyValueTable head={["预设", "区间"]} rows={rows} />;
}

/** 锚定后的「现在」:按秒刷新,起点是 anchor,之后照常流逝。 */
function AnchoredNow({ clock }: { clock: AppClock }) {
  const now = useNow(1_000);
  return <span className="text-body text-ink tabular-nums">{formatDateTime(now, { seconds: true, timeZone: clock.timeZone })}</span>;
}

/** 毫秒时间戳:与上方 useNow(1_000) 共用同一个计时器,同一拍刷新。 */
function AnchoredNowMs() {
  const ms = useNowMs(1_000);
  return <span className="text-body text-ink tabular-nums">{ms}</span>;
}

/** 两列对照表;窄舞台下单元格可换行,不横向溢出。 */
function KeyValueTable({ head, rows }: { head: readonly [string, string]; rows: ReadonlyArray<readonly [string, string]> }) {
  return (
    <table className="w-full max-w-xl table-fixed border-collapse text-body" data-part="clock-table">
      <thead>
        <tr className="border-b border-hairline text-left text-caption text-ink-faint">
          <th className="w-1/2 py-2 pr-4 font-normal">{head[0]}</th>
          <th className="py-2 font-normal">{head[1]}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([key, value]) => (
          <tr key={key} className="border-b border-hairline last:border-b-0">
            <td className="break-words py-2 pr-4 text-ink-soft">{key}</td>
            <td className="break-words py-2 text-ink tabular-nums">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function ClockPage() {
  const [fixedDate, setFixedDate] = useState(DEFAULT_FIXED_DATE);
  // 输入未填完(空 / 非真实日历日)时退回真实日期,而不是让 createAppClock 抛错。
  const clock = useMemo(() => createAppClock({ fixedDate: isIsoDay(fixedDate) ? fixedDate : null }), [fixedDate]);
  const today = clock.today();
  const [anchor, setAnchor] = useState(DEFAULT_ANCHOR);
  // 输入未填完时退回不锚定,而不是让 createAppClock 抛 RangeError。
  const anchored = useMemo(() => {
    try {
      return createAppClock({ anchor });
    } catch {
      return createAppClock();
    }
  }, [anchor]);
  return (
    <div data-gallery-page="clock" className="flex flex-col gap-8">
      <AppClockProvider clock={clock}>
        <Demo title="固定日期" description="fixedDate 钉住日历日,时分秒取真实时间;要连时刻一起锚定见下方「演示时钟」。时区默认 Asia/Shanghai。">
          <StateGrid columns={3}>
            <Variant label="fixedDate">
              <Field label="演示日期">
                <Input type="date" value={fixedDate} onChange={(event) => setFixedDate(event.target.value)} />
              </Field>
            </Variant>
            <Variant label="DataAsOf · 今天">
              <DataAsOf at={`${today}T09:30:00`} labels={AS_OF_LABELS} />
            </Variant>
            <Variant label="DataAsOf · 昨天 + 月结">
              <DataAsOf at={`${addDays(today, -1)}T18:00:00`} closedThrough="2026-09" labels={AS_OF_LABELS} />
            </Variant>
          </StateGrid>
        </Demo>
      </AppClockProvider>
      <AppClockProvider clock={anchored}>
        <Demo title="演示时钟" description="演示时钟:锚定 2026-10-16 10:32,时间照常流逝;可与 fixedDate 叠加,让日期不随跨日滚动。同一时钟、同一间隔的 useNow / useNowMs 共用一个计时器。">
          <StateGrid columns={3}>
            <Variant label="anchor">
              <Field label="锚点">
                <Input value={anchor} onChange={(event) => setAnchor(event.target.value)} />
              </Field>
            </Variant>
            <Variant label="useNow · 现在">
              <AnchoredNow clock={anchored} />
            </Variant>
            <Variant label="useNowMs · 时间戳">
              <AnchoredNowMs />
            </Variant>
            <Variant label="DataAsOf · 1 小时前">
              <DataAsOf at={new Date(anchored.now().getTime() - 3_600_000).toISOString()} labels={AS_OF_LABELS} />
            </Variant>
          </StateGrid>
        </Demo>
      </AppClockProvider>
      <Demo title="日期格式化" description={`同一时刻 ${SAMPLE_INSTANT},默认按 Asia/Shanghai 显示。`}>
        <SampleRows clock={clock} />
      </Demo>
      <Demo title="日期预设" description={`datePresetRange(id, clock),今天 = ${today};周一为一周首日。`}>
        <PresetRows clock={clock} />
      </Demo>
    </div>
  );
}
