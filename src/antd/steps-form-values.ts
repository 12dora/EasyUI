/**
 * StepsForm 的值合并(纯函数):最后提交时把各步 antd Form 的整份值深合并成一个对象。
 *
 * - 深合并:同一个顶层对象可以分在几步里填(第一步 `["contact","name"]`、第二步 `["contact","phone"]`),
 *   合并后两个字段都在;数组与非普通对象整体替换(列表字段不按下标拼)。
 * - 同一字段路径出现在两步里(或一步的路径是另一步的前缀)时,后面的步骤覆盖前面的,服务端报错只回到前一步:
 *   开发期提示一次 —— 每个字段只应属于一步。
 */

import type { FormInstance } from "antd";

import type { StepsFormValues } from "./steps-form-types";

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量(同 table-measure)。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

type FieldPath = ReadonlyArray<string | number>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

/** 深合并(后者优先);只递归普通对象。 */
export function deepMergeValues(target: StepsFormValues, source: StepsFormValues): StepsFormValues {
  const result: StepsFormValues = { ...target };
  for (const [key, value] of Object.entries(source)) {
    const previous = result[key];
    result[key] = isPlainObject(previous) && isPlainObject(value) ? deepMergeValues(previous, value) : value;
  }
  return result;
}

/** 两条路径重叠 = 相同,或一条是另一条的前缀。 */
function overlaps(a: FieldPath, b: FieldPath): boolean {
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    if (String(a[index]) !== String(b[index])) return false;
  }
  return true;
}

/** 各步已登记字段路径里,与更早步骤重叠的那些(`"步骤键: a.b"`)。 */
function overlappingPaths(forms: ReadonlyArray<{ key: string; form: FormInstance }>): string[] {
  const seen: FieldPath[] = [];
  const found: string[] = [];
  for (const { key, form } of forms) {
    const paths = form.getFieldsError().map((field) => field.name);
    paths.filter((path) => seen.some((other) => overlaps(other, path))).forEach((path) => found.push(`${key}: ${path.join(".")}`));
    seen.push(...paths);
  }
  return found;
}

let warned = false;

/** 开发期一次性提示字段路径跨步重叠。 */
function warnOverlappingPaths(forms: ReadonlyArray<{ key: string; form: FormInstance }>): void {
  if (process.env.NODE_ENV === "production" || warned) return;
  const found = overlappingPaths(forms);
  if (found.length === 0) return;
  warned = true;
  // eslint-disable-next-line no-console -- 开发期接线提示
  console.warn(`[easyui/StepsForm] 字段路径在多个步骤里重复,合并值时后者覆盖前者、服务端报错只回到前一步:${found.join(", ")}`);
}

/** 按步骤顺序深合并各步整份值(含未渲染字段的 initialValues)。 */
export function mergeStepValues(forms: ReadonlyArray<{ key: string; form: FormInstance }>): StepsFormValues {
  warnOverlappingPaths(forms);
  return forms.reduce<StepsFormValues>((merged, { form }) => deepMergeValues(merged, form.getFieldsValue(true) as StepsFormValues), {});
}
