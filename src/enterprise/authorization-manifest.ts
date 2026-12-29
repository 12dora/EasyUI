/**
 * 平台 manifest 契约的纯函数部分:不依赖 React / antd,根入口可以直接导出(授权工作台本体在 `./enterprise/authorization`)。
 */

export interface EnterpriseManifestOverview { appKey?: string; name?: string; version?: string; capabilities?: readonly string[]; permissions?: readonly unknown[]; [key: string]: unknown; }

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

const asString = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

/** 字符串或数字都按字符串收(manifest 的 version 两种写法都出现过)。 */
function stringOrNumber(value: unknown): string | undefined {
  return typeof value === "string" || typeof value === "number" ? String(value) : undefined;
}

/** 平台 manifest 的 appKey 有 camelCase / snake_case、顶层 / app 子对象四种写法。 */
function pickAppKey(record: Record<string, unknown>, app: Record<string, unknown>): string | undefined {
  return asString(record.appKey ?? record.app_key ?? app.appKey ?? app.app_key);
}

const stringItems = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** Normalize the platform's snake_case manifest contract once for every host. */
export function normalizeEnterpriseManifest(raw: unknown): EnterpriseManifestOverview {
  const record = asRecord(raw);
  if (!record) return {};
  const app = asRecord(record.app) ?? {};
  return {
    ...record,
    appKey: pickAppKey(record, app),
    name: asString(record.name) ?? asString(app.name),
    version: stringOrNumber(record.version) ?? stringOrNumber(record.schemaVersion ?? record.schema_version),
    capabilities: stringItems(record.capabilities),
    permissions: Array.isArray(record.permissions) ? record.permissions : [],
  };
}
