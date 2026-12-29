import { Card, CardBody, CardHeader, List, ListRow, SplitPane } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* SplitPane 陈列页:主从布局,窄工作区自动上下堆叠。 */

const CUSTOMERS = [
  { key: "c1", name: "华东贸易", region: "华东 · A 级" },
  { key: "c2", name: "北方物流", region: "华北 · B 级" },
  { key: "c3", name: "南方材料", region: "华南 · A 级" },
] as const;

function MasterDetail({ sidePosition = "left" }: { sidePosition?: "left" | "right" }) {
  const [selected, setSelected] = useState<string>(CUSTOMERS[0].key);
  const current = CUSTOMERS.find((item) => item.key === selected) ?? CUSTOMERS[0];
  return (
    <SplitPane
      height="auto"
      sideWidth="16rem"
      sidePosition={sidePosition}
      side={
        <Card flush>
          <CardHeader title="客户" count={CUSTOMERS.length} />
          <List divided>
            {CUSTOMERS.map((item) => (
              <ListRow key={item.key} title={item.name} meta={item.region} onClick={() => setSelected(item.key)} />
            ))}
          </List>
        </Card>
      }
      main={
        <Card>
          <CardHeader title={current.name} meta={current.region} />
          <CardBody>
            <p className="text-body text-ink-soft">本季度回款 68%,待办 3 项。</p>
          </CardBody>
        </Card>
      }
    />
  );
}

const SECTIONS = ["概况", "合同条款", "付款计划", "交付验收", "附件"] as const;

function DocumentMode() {
  return (
    <SplitPane
      mode="document"
      sideWidth="12rem"
      side={
        <Card flush>
          <CardHeader title="目录" />
          <List divided>
            {SECTIONS.map((title) => (
              <ListRow key={title} title={title} />
            ))}
          </List>
        </Card>
      }
      main={
        <div className="flex flex-col gap-4">
          {SECTIONS.map((title) => (
            <Card key={title}>
              <CardHeader title={title} />
              <CardBody>
                <p className="text-body text-ink-soft h-64">正文随页面滚动,左侧目录吸顶。</p>
              </CardBody>
            </Card>
          ))}
        </div>
      }
    />
  );
}

/** 有内边距的自建滚动根:标 `data-scroll-root`;sideStickyTop 0,目录贴在内容盒顶边、底边停在下内边距之上。 */
function PaddedScrollRoot() {
  return (
    <div data-scroll-root className="h-96 overflow-y-auto rounded-md border border-hairline bg-paper-deep p-10">
      <SplitPane
        mode="document"
        stackBelow="ws-md"
        sideWidth="12rem"
        testId="split-pane-band"
        side={
          <Card flush>
            <CardHeader title="目录" count={SECTIONS.length * 4} />
            <List divided>
              {[...SECTIONS, ...SECTIONS, ...SECTIONS, ...SECTIONS].map((title, index) => (
                <ListRow key={`${title}-${index}`} title={`${index + 1}. ${title}`} />
              ))}
            </List>
          </Card>
        }
        main={
          <div className="flex flex-col gap-4">
            {SECTIONS.map((title) => (
              <Card key={title}>
                <CardHeader title={title} />
                <CardBody>
                  <p className="text-body text-ink-soft h-48">滚动根有 40px 内边距:目录吸顶后上下都留出内边距,超出部分在目录内滚动。</p>
                </CardBody>
              </Card>
            ))}
          </div>
        }
      />
    </div>
  );
}

export default function SplitPanePage() {
  return (
    <div data-gallery-page="split-pane" className="flex flex-col gap-8">
      <Demo title="主从布局" description="点击左侧切换详情;工作区变窄时上下堆叠。" testId="split-pane-default">
        <MasterDetail />
      </Demo>
      <Demo title="侧栏位置">
        <StateGrid columns={2}>
          <Variant label="右侧">
            <MasterDetail sidePosition="right" />
          </Variant>
          <Variant label="固定高度(viewport)">
            <SplitPane
              chromeOffset="20rem"
              minHeight="16rem"
              maxHeight="20rem"
              sideWidth="12rem"
              gap="lg"
              side={
                <Card>
                  <CardHeader title="目录" />
                </Card>
              }
              main={
                <Card>
                  <CardHeader title="内容" meta="两栏各自滚动" />
                </Card>
              }
            />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="文档模式" description="整页一个滚动根:正文随页面滚动,目录吸顶。" testId="split-pane-document">
        <DocumentMode />
      </Demo>
      <Demo
        title="有内边距的滚动根"
        description="自建滚动容器标 data-scroll-root;吸顶从内容盒起算,封顶带取内容盒,侧栏不被下内边距裁掉。"
      >
        <PaddedScrollRoot />
      </Demo>
    </div>
  );
}
