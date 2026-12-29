import type { AiModelOption, AiSettings, AiSettingsDraft } from "./ai-settings-types";

/** 设置表单的值;`token` 留空 = 不改。 */
export type SettingsValues = AiSettingsDraft;

export function formValuesOf(settings: AiSettings): SettingsValues {
  const { tokenSaved: _saved, publicKey: _key, ...rest } = settings;
  return { ...rest, token: "" };
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** 改了几处:普通字段一项算一处,识别任务一行算一处。 */
export function dirtyCount(before: SettingsValues, after: SettingsValues): number {
  const { tasks: oldTasks, ...oldRest } = before;
  const { tasks: newTasks, ...newRest } = after;
  const keys = Object.keys(oldRest) as (keyof typeof oldRest)[];
  const fields = keys.filter((key) => !same(oldRest[key], newRest[key])).length;
  const rows = oldTasks.filter((task, index) => (["enabled", "model", "effort"] as const).some((key) => !same(task[key], newTasks[index]?.[key]))).length;
  return fields + rows;
}

/** 提交内容:没填新令牌就不带这个键。 */
export function draftOf(values: SettingsValues): AiSettingsDraft {
  const { token, ...rest } = values;
  return token?.trim() ? { ...rest, token: token.trim() } : rest;
}

/** 某模型可用的推理强度;模型不在清单里时没有。 */
export function effortsOf(models: readonly AiModelOption[], model: string | undefined): readonly string[] {
  return models.find((item) => item.id === model)?.efforts ?? [];
}
