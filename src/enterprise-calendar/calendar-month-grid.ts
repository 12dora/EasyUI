/** 月卡区按自身宽度排 1 / 2 / 3 / 4 列(容器名 `calendar-months`,档位见 `BREAKPOINTS_REM.calendarMonths`);年历与加载骨架共用。 */
export const CALENDAR_MONTHS_CLASS =
  "grid grid-cols-1 gap-3 @min-[36rem]/calendar-months:grid-cols-2 @min-[54rem]/calendar-months:grid-cols-3 @min-[72rem]/calendar-months:grid-cols-4";
