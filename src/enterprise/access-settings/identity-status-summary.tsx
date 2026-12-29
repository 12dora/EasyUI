import type { ReactNode } from "react";
import { Section } from "../../primitives/section";
import type { EnterpriseSettingsConfigurationLabels } from "./types";
import type { IdentitySettingsValue } from "./use-identity-settings";

/** View-only identity: business status language, no endpoint console. 画在「登录与权限」卡片里,是一个区块而不是另一张卡。 */
export function IdentityStatusSummary({
  value,
  labels,
  actions,
  testId,
}: {
  value: IdentitySettingsValue;
  labels: EnterpriseSettingsConfigurationLabels;
  /** Panel-owned header control — today only the retry, and only after a failed load. */
  actions?: ReactNode;
  testId: string;
}) {
  return (
    <Section flush title={labels.oidcTitle} description={labels.oidcDescription} actions={actions} testId={testId}>
      <dl className="grid gap-2 text-body ws-sm:grid-cols-2">
        <StatusFact label={labels.enabled} value={value.enabled ? labels.enabled : labels.notConfigured} />
        <StatusFact label={labels.clientSecret} value={value.hasClientSecret ? labels.configured : labels.notConfigured} />
      </dl>
    </Section>
  );
}

function StatusFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-hairline-soft py-2">
      <dt className="text-ink-faint">{label}</dt>
      <dd className="text-right text-ink">{value}</dd>
    </div>
  );
}
