import { Button } from "@easy-enterprise/ui";
import { PublicZoneProvider, PublicZoneState } from "@easy-enterprise/ui/public-zone";
import { ExportChooser } from "@easy-enterprise/ui/export-ui";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * 外网模式:三种状态页(页内尺寸,整页版占满视口不便并排)与 PublicZoneProvider 收起导出入口的对照。
 */

function StatesDemo() {
  return (
    <Demo title="外网状态页" description="PublicZoneState:外网进不去 / 不能用时的画面;身份门与登录页缺省用整页尺寸,外壳内用页内尺寸(section)。">
      <StateGrid columns={3}>
        <Variant label="请在钉钉中打开">
          <PublicZoneState kind="open-in-dingtalk" size="section" headingLevel={3} testId="public-zone-open" />
        </Variant>
        <Variant label="未开通外网访问">
          <PublicZoneState kind="remote-access-denied" size="section" headingLevel={3} testId="public-zone-denied" />
        </Variant>
        <Variant label="外网不可用 · 带动作 · English">
          <PublicZoneState
            kind="unavailable-outside"
            size="section"
            locale="en"
            headingLevel={3}
            action={<Button variant="outline" href="#/public-zone">Back to home</Button>}
            testId="public-zone-blocked"
          />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function ProviderDemo() {
  return (
    <Demo title="外网收起下载入口" description="外网模式(PublicZoneProvider)内,ExportChooser / DownloadLinkDialog / 图片预览下载 / 附件下载链接不渲染,明水印强制打开。">
      <StateGrid columns={2}>
        <Variant label="公司网络">
          <PublicZoneProvider zone="internal">
            <ExportChooser onExportPage={() => undefined} onExportAll={() => undefined} testId="public-zone-export-internal" />
          </PublicZoneProvider>
        </Variant>
        <Variant label="外网(导出按钮不渲染)">
          <PublicZoneProvider zone="public">
            <ExportChooser onExportPage={() => undefined} onExportAll={() => undefined} testId="public-zone-export-public" />
          </PublicZoneProvider>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function PublicZonePage() {
  return (
    <div data-gallery-page="public-zone" className="flex flex-col gap-8">
      <StatesDemo />
      <ProviderDemo />
    </div>
  );
}
