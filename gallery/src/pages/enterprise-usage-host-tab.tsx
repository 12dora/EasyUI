"use client";

import { Select } from "@easy-enterprise/ui";
import { UsagePeriodHeader, useUsagePeriod } from "@easy-enterprise/ui/enterprise-usage";

import { Demo } from "../demo";

/*
 * 宿主自渲染的运营数据页签:角色 / 人员筛选经 `filters` 与周期条同在一个筛选条里(范围在前、周期在后;
 * 紧凑版式下周期改排最前);缺省周期取近 7 天(`defaultDays`)。单独一页是因为周期状态在地址栏 `?days=`,
 * 与「运营数据」页的 30 天缺省共用同一个参数,放一起会互相顶替。
 */

function HostTabHeader() {
  const { days, setDays, period, setPeriod, range } = useUsagePeriod({ defaultDays: "7" });
  return (
    <div className="flex flex-col gap-2" data-test-id="enterprise-usage-host-tab">
      <UsagePeriodHeader
        title="使用率"
        asOf={null}
        days={days}
        onDays={setDays}
        period={period}
        onPeriod={setPeriod}
        locale="zh-CN"
        testId="enterprise-usage-host"
        filters={[
          <Select key="role" width="auto" aria-label="角色">
            <option>全部角色</option>
            <option>销售</option>
            <option>内勤</option>
          </Select>,
          <Select key="person" width="auto" aria-label="人员">
            <option>全部人员</option>
            <option>王小明</option>
          </Select>,
        ]}
      />
      <output className="text-body text-ink-soft">{`${range.from} 至 ${range.to}`}</output>
    </div>
  );
}

export default function EnterpriseUsageHostTabPage() {
  return (
    <div data-gallery-page="enterprise-usage-host-tab" className="flex flex-col gap-8">
      <Demo
        title="宿主页签:筛选与周期同一行"
        description="UsagePeriodHeader 的 filters:宿主的角色 / 人员选择与周期条放进同一个筛选条;useUsagePeriod({ defaultDays: &quot;7&quot; }) 让该页签缺省近 7 天(缺省值不写地址栏)。"
      >
        <HostTabHeader />
      </Demo>
    </div>
  );
}
