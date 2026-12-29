import { Button, Card, Checkbox, FormFooter, RecordNavigator, RecordNavigatorPosition } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, Variant } from "../demo";

/*
 * RecordNavigator 陈列页:逐条导航条(上一条 / 下一条)。主组(按钮 + 计数 + 位置)永远在第 1 行最左、组内不折行;
 * 副组(记录名 + 队列名 + 动作 + 返回)放得下跟在同一行,放不下整组换到第 2 行(`layout="auto"`);也可指定始终一行 / 始终两行。
 * 计数 / 位置按总数位数占位、记录名定宽槽:翻到 10、100 时宽度、行数、按钮位置都不变。
 * 悬浮版固定在视口底部居中、按几何让开吸底栏 / 版权页脚,默认不显示(勾选后出现);第 1 行最右的收起按钮把它停靠到视口右边缘。
 * 「核对条」「队列条」两个悬浮演示用业务系统常见长度的文案,供几何测试(gallery/tests/record-navigator-alignment.spec.ts)量一行 / 两行与按钮位置。
 */

const RECORDS = ["华东设备采购合同", "示例办公用品供货协议", "江苏某某纺织品年度框架合同", "示例物流服务补充协议", "山东某某机电设备销售合同"];
const LONG_NAME = "江苏省某某精密机械股份有限公司年度框架采购合同(补充协议三)-含附件清单及验收说明";

function useSequence(total: number, start = 0) {
  const [index, setIndex] = useState(start);
  return {
    index,
    setIndex,
    onPrev: index > 0 ? () => setIndex(index - 1) : undefined,
    onNext: index < total - 1 ? () => setIndex(index + 1) : undefined,
  };
}

function positionOf(index: number): string {
  return `第 ${Math.floor(index / 2) + 1} 页第 ${(index % 2) + 1} 个`;
}

const REVIEW_TOTAL = 412;
const REVIEW_PAGE_SIZE = 20;
const QUEUE_CAPTION = "客户「江苏省某某精密机械股份有限公司」的开票资料缺少纳税人识别号,且收货地址与合同不一致";

/** 跳到第 N 条(几何测试从 9 / 99 翻到 10 / 100 用)。 */
function JumpButtons({ setIndex, testId }: { setIndex: (index: number) => void; testId: string }) {
  return (
    <div className="flex gap-2">
      <Button size="sm" onClick={() => setIndex(8)} testId={`${testId}-jump-9`}>
        跳到第 9 条
      </Button>
      <Button size="sm" onClick={() => setIndex(98)} testId={`${testId}-jump-99`}>
        跳到第 99 条
      </Button>
    </div>
  );
}

/** 客户核对条演示:紧凑档,只有主组 + 收起(〔上一家〕〔下一家〕 9 / 412 第 1 页 · 第 9 条)。 */
function ReviewDemo() {
  const [shown, setShown] = useState(false);
  const sequence = useSequence(REVIEW_TOTAL, 8);
  const page = Math.floor(sequence.index / REVIEW_PAGE_SIZE) + 1;
  const n = (sequence.index % REVIEW_PAGE_SIZE) + 1;
  const pages = Math.ceil(REVIEW_TOTAL / REVIEW_PAGE_SIZE);
  return (
    <div className="flex flex-col gap-2">
      <Checkbox label="显示核对条" checked={shown} onChange={(event) => setShown(event.target.checked)} testId="record-navigator-review-toggle" />
      <JumpButtons setIndex={sequence.setIndex} testId="record-navigator-review" />
      {shown ? (
        <RecordNavigator
          keyboard={false}
          size="compact"
          storageKey="gallery-review"
          testId="record-navigator-review"
          counter={`${sequence.index + 1} / ${REVIEW_TOTAL}`}
          position={
            <RecordNavigatorPosition
              segments={[
                { prefix: "第", value: page, suffix: "页", reserve: pages },
                { prefix: "第", value: n, suffix: "条", reserve: REVIEW_PAGE_SIZE },
              ]}
            />
          }
          labels={{ prev: "上一家", next: "下一家" }}
          onPrev={sequence.onPrev}
          onNext={sequence.onNext}
        />
      ) : null}
    </div>
  );
}

function QueueBar({ testId, layout, placement }: { testId: string; layout?: "auto" | "single" | "stacked"; placement?: "inline" | "fixed" }) {
  const sequence = useSequence(120, 8);
  return (
    <div className="flex flex-col gap-2">
      <JumpButtons setIndex={sequence.setIndex} testId={testId} />
      <RecordNavigator
        keyboard={false}
        placement={placement}
        layout={layout}
        storageKey="gallery-queue"
        testId={testId}
        counter={`${sequence.index + 1} / 120`}
        label="数据异常 · 开票资料"
        caption={QUEUE_CAPTION}
        actions={
          <Button variant="link" size="xs" testId={`${testId}-locate`}>
            定位
          </Button>
        }
        onPrev={sequence.onPrev}
        onNext={sequence.onNext}
        onReturn={() => undefined}
      />
    </div>
  );
}

/**
 * 只有奇数条才有「定位」(模拟部分条目没有定位参数):翻到有「定位」的那条,一行放不下就整组换行,翻回来不再变回一行、宽度不缩;
 * 「换队列」换 `resetKey`、回到第 1 条,从头排版。
 */
function ToggleActionsDemo() {
  const [shown, setShown] = useState(false);
  const [queue, setQueue] = useState(1);
  const sequence = useSequence(30);
  const switchQueue = () => {
    setQueue(queue + 1);
    sequence.setIndex(0);
  };
  return (
    <div className="flex flex-col gap-2">
      <Checkbox label="显示导航条(奇数条有「定位」)" checked={shown} onChange={(event) => setShown(event.target.checked)} testId="record-navigator-toggle-toggle" />
      <div className="flex gap-2">
        <Button size="sm" onClick={switchQueue} testId="record-navigator-toggle-switch">
          换队列
        </Button>
      </div>
      {shown ? (
        <RecordNavigator
          keyboard={false}
          storageKey="gallery-toggle"
          resetKey={queue}
          testId="record-navigator-toggle"
          counter={`${sequence.index + 1} / 30`}
          caption={`队列 ${queue} · ${RECORDS[sequence.index % RECORDS.length]}`}
          actions={
            sequence.index % 2 === 1 ? (
              <Button variant="link" size="xs" testId="record-navigator-toggle-locate">
                定位
              </Button>
            ) : undefined
          }
          onPrev={sequence.onPrev}
          onNext={sequence.onNext}
          onReturn={() => undefined}
        />
      ) : null}
    </div>
  );
}

/** 队列条演示:标准档,主组 + 副组(长说明 · 队列名 · 定位 · 返回列表)+ 收起;窄屏副组整组换到第 2 行。 */
function QueueDemo() {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Checkbox label="显示队列条" checked={shown} onChange={(event) => setShown(event.target.checked)} testId="record-navigator-queue-toggle" />
      {shown ? <QueueBar testId="record-navigator-queue" /> : null}
    </div>
  );
}

/** 紧凑档(只有第 1 行):中文 / 英文各一条;位置用结构化的 `RecordNavigatorPosition`(数字突出、词弱化、段间细线)。 */
function CompactDemo({ locale }: { locale: "zh-CN" | "en" }) {
  const sequence = useSequence(412);
  const page = Math.floor(sequence.index / 20) + 1;
  const n = (sequence.index % 20) + 1;
  const zh = locale === "zh-CN";
  return (
    <RecordNavigator
      placement="inline"
      size="compact"
      keyboard={false}
      locale={locale}
      testId={`record-navigator-compact-${zh ? "zh" : "en"}`}
      counter={`${sequence.index + 1} / 412`}
      position={
        <RecordNavigatorPosition
          segments={zh ? [{ prefix: "第", value: page, suffix: "页" }, { prefix: "第", value: n, suffix: "条" }] : [{ prefix: "Page", value: page }, { value: `#${n}` }]}
        />
      }
      onPrev={sequence.onPrev}
      onNext={sequence.onNext}
    />
  );
}

function BasicDemo() {
  const sequence = useSequence(RECORDS.length);
  const [returned, setReturned] = useState(0);
  return (
    <div className="flex flex-col gap-2">
      <RecordNavigator
        placement="inline"
        testId="record-navigator-basic"
        counter={`${sequence.index + 1} / ${RECORDS.length}`}
        position={positionOf(sequence.index)}
        label="待处理合同"
        caption={RECORDS[sequence.index]}
        onPrev={sequence.onPrev}
        onNext={sequence.onNext}
        onReturn={() => setReturned(returned + 1)}
      />
      <p className="text-caption text-ink-faint" data-test-id="record-navigator-returned">
        返回次数:{returned}
      </p>
    </div>
  );
}

function LongTextDemo() {
  const sequence = useSequence(412);
  return (
    <RecordNavigator
      placement="inline"
      keyboard={false}
      testId="record-navigator-long"
      counter={`${sequence.index + 1} / 412`}
      position={`第 ${Math.floor(sequence.index / 20) + 1} 页第 ${(sequence.index % 20) + 1} 个`}
      label="一个名称很长的待处理队列名称"
      caption={sequence.index % 2 === 0 ? LONG_NAME : "短名称"}
      onPrev={sequence.onPrev}
      onNext={sequence.onNext}
      onReturn={() => undefined}
      actions={
        <Button variant="link" size="xs" testId="record-navigator-locate">
          定位
        </Button>
      }
    />
  );
}

function FloatingDemo() {
  const [shown, setShown] = useState(false);
  const sequence = useSequence(RECORDS.length);
  return (
    <div className="flex flex-col gap-2">
      <Checkbox label="显示悬浮导航条" checked={shown} onChange={(event) => setShown(event.target.checked)} />
      {shown ? (
        <RecordNavigator
          keyboard={false}
          testId="record-navigator-floating"
          counter={`${sequence.index + 1} / ${RECORDS.length}`}
          position={positionOf(sequence.index)}
          caption={RECORDS[sequence.index]}
          onPrev={sequence.onPrev}
          onNext={sequence.onNext}
          onReturn={() => setShown(false)}
        />
      ) : null}
    </div>
  );
}

/** 卡片内吸底页脚(FormFooter placement="card"):滚到页面最底时页脚脱离吸附、停在版权页脚之上,导航条仍在「取消 / 保存」之上。 */
function CardFooterDemo() {
  const [shown, setShown] = useState(false);
  const sequence = useSequence(RECORDS.length);
  return (
    <div className="flex flex-col gap-3">
      <Checkbox label="显示悬浮导航条(滚到页面最底看让位)" checked={shown} onChange={(event) => setShown(event.target.checked)} />
      <Card testId="record-navigator-card">
        <div className="flex flex-col gap-2">
          <p className="text-body font-semibold text-ink">客户资料(编辑中)</p>
          {Array.from({ length: 12 }, (_, index) => (
            <p key={index} className="text-body text-ink-soft">
              第 {index + 1} 行资料:{RECORDS[(sequence.index + index) % RECORDS.length]}
            </p>
          ))}
        </div>
        <FormFooter placement="card" testId="record-navigator-card-footer">
          <Button>取消</Button>
          <Button variant="primary">保存</Button>
        </FormFooter>
      </Card>
      {shown ? (
        <RecordNavigator
          keyboard={false}
          testId="record-navigator-card-floating"
          counter={`${sequence.index + 1} / ${RECORDS.length}`}
          position={positionOf(sequence.index)}
          caption={RECORDS[sequence.index]}
          onPrev={sequence.onPrev}
          onNext={sequence.onNext}
        />
      ) : null}
    </div>
  );
}

export default function RecordNavigatorPage() {
  return (
    <div data-gallery-page="record-navigator" className="flex flex-col gap-8">
      <Demo title="逐条导航条" description="按钮在最左,换记录时位置不变;← / → 键翻动(焦点在输入框、弹层或模态层里时不响应);第一条 / 最后一条时对应按钮置灰。" testId="record-navigator">
        <Variant label="原位(inline)">
          <BasicDemo />
        </Variant>
      </Demo>
      <Demo title="紧凑档(单行)" description="size=&quot;compact&quot;:只有按钮、计数与位置一行时用,宽度随内容、上限更窄;位置用 RecordNavigatorPosition 分段呈现,数字突出、词弱化、段间一个小间隔点。" testId="record-navigator-compact-demo">
        <div className="flex flex-col gap-3">
          <Variant label="中文">
            <CompactDemo locale="zh-CN" />
          </Variant>
          <Variant label="English">
            <CompactDemo locale="en" />
          </Variant>
        </div>
      </Demo>
      <Demo title="长文本与动作槽" description="计数、位置、记录名长短变化时宽度与按钮都不动(计数 / 位置按总数位数占位,记录名定宽槽);记录名与队列名超出就截断,悬停看全文。" testId="record-navigator-long-demo">
        <LongTextDemo />
      </Demo>
      <Demo
        title="行数:自动 / 始终一行 / 始终两行"
        description="layout=&quot;auto&quot;(缺省)放得下一行、放不下副组整组换行;single 始终一行,窄时依次收队列名、位置、截断记录名;stacked 始终两行。"
        testId="record-navigator-layout-demo"
      >
        <div className="flex flex-col gap-3">
          <Variant label="single">
            <QueueBar testId="record-navigator-single" layout="single" placement="inline" />
          </Variant>
          <Variant label="stacked">
            <QueueBar testId="record-navigator-stacked" layout="stacked" placement="inline" />
          </Variant>
        </div>
      </Demo>
      <Demo title="核对条(悬浮,紧凑档)" description="上一家 / 下一家 + 计数 + 第 N 页 · 第 M 条 + 收起:一行放下,手机上位置收进读屏文字(计数悬停可见)。" testId="record-navigator-review-demo">
        <ReviewDemo />
      </Demo>
      <Demo title="队列条(悬浮,标准档)" description="主组在第 1 行最左;长说明 · 队列名 · 定位 · 返回列表作为一组,放不下时整组换到第 2 行。" testId="record-navigator-queue-demo">
        <QueueDemo />
      </Demo>
      <Demo title="动作时有时无 + 换队列(悬浮)" description="同一队列里翻记录,排版只单向增长(变两行后翻回来不变回一行、宽度不缩);换队列或改变视口宽度时从头排版。" testId="record-navigator-toggle-demo">
        <ToggleActionsDemo />
      </Demo>
      <Demo title="悬浮" description="固定在视口底部居中,层级低于模态层;手机上按视口宽度收窄。第 1 行最右的「收起」把它滑到视口右边缘成小标签,点标签还原;收起状态换记录、换页面都保持。" testId="record-navigator-floating-demo">
        <FloatingDemo />
      </Demo>
      <Demo title="悬浮 + 卡片吸底页脚" description="导航条按几何让开吸底栏:页脚吸附在视口底时抬到它之上;滚到页面最底、页脚脱离吸附停在版权页脚之上时,同样停在「取消 / 保存」之上 1rem。" testId="record-navigator-card-demo">
        <CardFooterDemo />
      </Demo>
    </div>
  );
}
