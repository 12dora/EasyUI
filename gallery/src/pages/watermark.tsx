"use client";

import { useMemo, useState } from "react";

import { Card, CardBody, CardHeader, Checkbox, Switch } from "@easy-enterprise/ui/primitives";
import { DEFAULT_WATERMARK_SETTINGS, type WatermarkIdentity, type WatermarkSession, type WatermarkSettings } from "@easy-enterprise/ui/watermark";
import { EasyWatermark, SiteWatermark } from "@easy-enterprise/ui/watermark/react";
import { WatermarkSettingsCard } from "@easy-enterprise/ui/watermark/settings";

import { Demo } from "../demo";
import { createMemoryWatermarkAdapter } from "./watermark-fixtures";

/* 水印陈列页:明水印 / 隐水印开关落在一张真实感的业务页上,外加管理员设置卡片(内存 adapter)。 */

const IDENTITY: WatermarkIdentity = { name: "王小明", username: "wangxm", employeeNumber: "ET-00123" };

/** 演示载荷:24 位数字(服务端算 HMAC;陈列站用固定值)。 */
const SESSION: WatermarkSession = { wmId: 42, siteId: 0, serverTime: new Date().toISOString(), minute: 123456, payloadDigits: "046116860212460836489249" };

const ROWS = [
  ["SO-2026-1018", "华东区域经销", "¥ 128,400.00", "待审批"],
  ["SO-2026-1017", "南方仓储服务", "¥ 46,200.00", "已通过"],
  ["SO-2026-1016", "北方物流有限公司", "¥ 9,860.00", "已通过"],
  ["SO-2026-1015", "西部设备租赁", "¥ 312,000.00", "已驳回"],
] as const;

function BusinessPage() {
  return (
    <div className="space-y-4 bg-paper-deep p-4">
      <Card>
        <CardHeader title="销售订单" />
        <CardBody>
          <p className="text-caption text-ink-soft">本月 4 笔,合计 ¥ 496,460.00</p>
        </CardBody>
      </Card>
      <Card flush overflow="hidden">
        <div>
          {ROWS.map((row) => (
            <div key={row[0]} className="grid grid-cols-4 gap-3 border-b border-hairline-soft px-4 py-2 text-body text-ink last:border-b-0">
              {row.map((cell) => (
                <span key={cell} className="truncate">
                  {cell}
                </span>
              ))}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Toggles({ value, onChange }: { value: WatermarkSettings; onChange: (next: WatermarkSettings) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <Switch checked={value.visibleEnabled} label="明水印" onChange={(visibleEnabled) => onChange({ ...value, visibleEnabled })} testId="watermark-demo-visible" />
      <Switch checked={value.invisibleEnabled} label="隐水印" onChange={(invisibleEnabled) => onChange({ ...value, invisibleEnabled })} testId="watermark-demo-invisible" />
      <Checkbox label="账号" checked={value.includeAccount} onChange={(event) => onChange({ ...value, includeAccount: event.target.checked })} />
      <Checkbox label="日期时间" checked={value.includeDatetime} onChange={(event) => onChange({ ...value, includeDatetime: event.target.checked })} />
    </div>
  );
}

export default function WatermarkPage() {
  const [settings, setSettings] = useState<WatermarkSettings>({ ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, includeDatetime: true });
  const adapter = useMemo(() => createMemoryWatermarkAdapter({ visibleEnabled: true, customText: "内部资料 请勿外传" }), []);
  return (
    <div data-gallery-page="watermark" className="flex flex-col gap-8">
      <Demo title="业务页上的水印" description="明水印覆盖整块内容;隐水印肉眼不可见(固定铺满视口,关掉即撤)。宿主用 EasyWatermark 包住应用外壳。">
        <div className="space-y-3">
          <Toggles value={settings} onChange={setSettings} />
          <div className="overflow-hidden rounded-[var(--radius-surface)] border border-hairline">
            <EasyWatermark settings={settings} identity={IDENTITY} session={SESSION} testId="watermark-demo">
              <BusinessPage />
            </EasyWatermark>
          </div>
        </div>
      </Demo>
      <Demo title="设置卡片" description="管理员在「外观」页开关水印、调明水印深浅 / 字号 / 密度;右侧预览即生产覆盖层。下面整块包在站点水印(SiteWatermark,与卡片共用数据口)里:站点明水印铺满这块区域,唯独预览框让位,框内只有草稿的水印;隐水印肉眼不可见,不让位。右上角「还原」打开还原工具(陈列站固定回示例账号)。">
        <div className="overflow-hidden rounded-[var(--radius-surface)] border border-hairline">
          <SiteWatermark adapter={adapter} accountKey="demo" identity={IDENTITY} invisible={false} testId="watermark-settings-site">
            <div className="bg-paper-deep p-4">
              <WatermarkSettingsCard adapter={adapter} previewIdentity={IDENTITY} testId="watermark-settings-demo" />
            </div>
          </SiteWatermark>
        </div>
      </Demo>
      <Demo title="宿主外壳接线" description="SiteWatermark 与上方设置卡片共用一个数据口:卡片保存后,这块的水印不刷新即换上新设置。陈列站按内网渲染:显示范围选「仅外网」时这块不显示明水印。">
        <div className="overflow-hidden rounded-[var(--radius-surface)] border border-hairline">
          <SiteWatermark adapter={adapter} accountKey="demo" identity={IDENTITY} testId="watermark-site-demo">
            <BusinessPage />
          </SiteWatermark>
        </div>
      </Demo>
    </div>
  );
}
