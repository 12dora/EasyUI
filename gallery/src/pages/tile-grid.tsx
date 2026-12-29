import { Badge, Button, Tile, TileGrid } from "@easy-enterprise/ui/primitives";

import { Demo, useGalleryParam } from "../demo";

/* 小块网格:同一行的块同高,三格固定(标题 / 状态 / 动作),没有动作的块动作格照样留高;窄容器里换行后各行仍同高(几何审计 `tile-grid-equal-height` 据此量)。 */

/** 可见文字「上传」,读屏名「上传 回单」:名字以可见文字开头(label-in-name)。 */
const upload = (target: string) => (
  <Button variant="link" size="xs" aria-label={`上传 ${target}`}>
    上传
  </Button>
);

/** 一组四块;`prefix` 区分各演示里的测试 id(页面内唯一)。`broken` = 反例:第一块改成 `block!` + `h-8!` + `self-start`(退出 subgrid,只单靠 self-start 时 subgrid 轨道仍会撑满),高度比同行其余块矮。 */
function Tiles({ prefix, broken = false }: { prefix: string; broken?: boolean }) {
  return (
    <>
      <Tile
        testId={`${prefix}-a`}
        title="回单"
        status={<Badge tone="success">已传</Badge>}
        action={upload("回单")}
        className={broken ? "self-start block! h-8! overflow-hidden" : undefined}
      />
      <Tile testId={`${prefix}-b`} title="箱单" status={<Badge tone="warning">未传</Badge>} action={upload("箱单")} />
      <Tile testId={`${prefix}-c`} title="回签数量" status={<span className="text-ink-faint">未录</span>} />
      <Tile testId={`${prefix}-d`} title="其他" status={<span className="text-ink-faint">可选</span>} action={upload("其他")} />
    </>
  );
}

function RowDemo() {
  return (
    <Demo title="一行四块" description="同行卡片等高，标题、状态与操作对齐。" testId="tile-grid-row">
      <TileGrid testId="tile-grid-demo">
        <Tiles prefix="tile-row" />
      </TileGrid>
    </Demo>
  );
}

function WrapDemo() {
  return (
    <Demo title="窄容器换行" testId="tile-grid-wrap">
      <div className="max-w-[22rem]">
        <TileGrid testId="tile-grid-wrapped" minTileWidth="9rem">
          <Tiles prefix="tile-wrap" />
        </TileGrid>
      </div>
    </Demo>
  );
}

function LongTitleDemo() {
  return (
    <Demo title="标题折行对齐" description="标题折行时，同行状态与操作仍在同一行。" testId="tile-grid-long">
      <TileGrid testId="tile-grid-long-grid" minTileWidth="8rem">
        <Tile testId="tile-long-a" title="华东区域重点客户季度对账回单" status={<Badge tone="success">已传</Badge>} action={upload("对账回单")} />
        <Tile testId="tile-long-b" title="箱单" status={<Badge tone="warning">未传</Badge>} action={upload("箱单")} />
        <Tile testId="tile-long-c" title="回签数量" status={<span className="text-ink-faint">未录</span>} />
      </TileGrid>
    </Demo>
  );
}

/** 反例(`?break=height`):一块不随同行拉伸,同行块高度不齐 —— 几何审计 `tile-grid-equal-height` 必须报。 */
function BrokenDemo() {
  return (
    <Demo title="反例：同行不等高" testId="tile-grid-broken">
      <TileGrid testId="tile-grid-broken-grid">
        <Tiles prefix="tile-broken" broken />
      </TileGrid>
    </Demo>
  );
}

export default function TileGridPage() {
  const broken = useGalleryParam("break") === "height";
  return (
    <div data-gallery-page="tile-grid" className="flex flex-col gap-8">
      {broken ? <BrokenDemo /> : null}
      <RowDemo />
      <WrapDemo />
      <LongTitleDemo />
    </div>
  );
}
