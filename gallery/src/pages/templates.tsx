import {
  formatMoney,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Field,
  FormFooter,
  FormGrid,
  FormSection,
  InlineNotice,
  Input,
  List,
  ListRow,
  PageHeader,
  SegmentedToggle,
  Select,
  StatCard,
  StatGrid,
  Switch,
  Textarea,
} from "@easy-enterprise/ui";
import { FormPageTemplate, SettingsGroup, SettingsPageTemplate, WorkbenchTemplate } from "@easy-enterprise/ui/templates";
import { useEffect, useState } from "react";

import { Demo } from "../demo";
import { CalendarDividerMatrixDemo, MatrixListTemplateDemo } from "./templates-matrix";
import { DetailTemplateDemo, ListTemplateDemo, TemplateFrame } from "./templates-parts";

/*
 * 页面模板陈列页:列表 / 详情 / 工作台 / 设置 / 表单五种骨架,各填一份宿主式内容。
 * 顶部「保留上一屏」开关驱动 stale,演示切换筛选 / 视图期间旧内容淡化而不是闪空。
 */

type WorkbenchView = "mine" | "team";

const VIEW_OPTIONS = [
  { value: "mine", label: "我的" },
  { value: "team", label: "团队" },
] as const;

const TODOS = [
  { key: "t1", title: "差旅报销 · 王小明", meta: "待审批 · 2 小时前" },
  { key: "t2", title: "合同 HT-2026-118 法务审核", meta: "待处理 · 今天" },
  { key: "t3", title: "华东精工 回款确认", meta: "逾期 3 天" },
];

/** 演示用的请求时长:切换视图 / 首屏加载都等这么久再「落地」。 */
const DEMO_LATENCY_MS = 700;

type DemoPhase = "ready" | "loading" | "error";

/**
 * 模拟工作台数据流:选中的视图(selected)与已画出的视图(shown)分开 —— 新视图数据未到时 stale 保留上一视图,
 * 落地后 shown 换成新视图,模板整体淡入一次;「重新加载」走首屏骨架,「模拟失败」走 error。
 */
function useDemoWorkbench() {
  const [selected, setSelected] = useState<WorkbenchView>("mine");
  const [shown, setShown] = useState<WorkbenchView>("mine");
  const [phase, setPhase] = useState<DemoPhase>("ready");
  useEffect(() => {
    if (selected === shown && phase !== "loading") return undefined;
    const timer = window.setTimeout(() => {
      setShown(selected);
      setPhase((current) => (current === "loading" ? "ready" : current));
    }, DEMO_LATENCY_MS);
    return () => window.clearTimeout(timer);
  }, [selected, shown, phase]);
  return { selected, setSelected, shown, phase, setPhase, switching: selected !== shown };
}

function WorkbenchControls({ setPhase }: { setPhase: (phase: DemoPhase) => void }) {
  return (
    <div className="flex gap-2">
      <Button size="xs" variant="ghost" onClick={() => setPhase("loading")} testId="tpl-workbench-reload">
        重新加载
      </Button>
      <Button size="xs" variant="ghost" onClick={() => setPhase("error")} testId="tpl-workbench-fail">
        模拟失败
      </Button>
    </div>
  );
}

function WorkbenchDemo({ stale }: { stale: boolean }) {
  const demo = useDemoWorkbench();
  const scale = demo.shown === "mine" ? 1 : 6;
  return (
    <div className="flex flex-col gap-3">
      <WorkbenchControls setPhase={demo.setPhase} />
      <WorkbenchTemplate
        testId="tpl-workbench"
        view={demo.shown}
        stale={stale || demo.switching}
        loading={demo.phase === "loading"}
        error={demo.phase === "error" ? <InlineNotice tone="error" message="工作台加载失败" actionLabel="重试" onAction={() => demo.setPhase("loading")} testId="tpl-workbench-error" /> : undefined}
        header={
          <PageHeader
            title="销售工作台"
            dataAsOf="数据截至 10:30"
            views={<SegmentedToggle<WorkbenchView> value={demo.selected} options={VIEW_OPTIONS} onChange={demo.setSelected} aria-label="视图" />}
            actions={<Button variant="primary">新建拜访</Button>}
          />
        }
        kpis={
          <StatGrid columns={4}>
            <StatCard label="本月签约" value={12 * scale} unit="份" footnote="上月 9 份" />
            <StatCard label="签约金额" value={1_268_000 * scale} format={(n) => formatMoney(n, { currency: "CNY", decimals: 0 })} footnote="目标 ¥1,500,000" />
            <StatCard label="待回款" value={4 * scale} unit="笔" tone="attention" footnote="逾期 1 笔" />
            <StatCard label="拜访计划" value={5 * scale} unit="次" />
          </StatGrid>
        }
        main={[
          <Card key="todo">
            <CardHeader title="待办" count={TODOS.length} />
            <CardBody>
              <List divided>
                {TODOS.map((item) => (
                  <ListRow key={item.key} title={item.title} meta={item.meta} />
                ))}
              </List>
            </CardBody>
            <CardFooter>
              <Button variant="ghost" size="xs">
                查看全部
              </Button>
            </CardFooter>
          </Card>,
          <Card key="pipeline">
            <CardHeader title="商机进展" />
            <CardBody>
              <ul className="flex flex-col gap-2 text-body text-ink-soft">
                <li>方案评审 3 个</li>
                <li>报价中 2 个</li>
              </ul>
            </CardBody>
          </Card>,
        ]}
        side={
          <Card>
            <CardHeader title="本周拜访" />
            <CardBody>
              <ul className="flex flex-col gap-2 text-body text-ink-soft">
                <li>周二 星河物流</li>
                <li>周四 远航贸易、宏达机电</li>
              </ul>
            </CardBody>
          </Card>
        }
      />
    </div>
  );
}

const SETTING_GROUPS = [
  { id: "notify", title: "通知" },
  { id: "security", title: "安全" },
  { id: "language", title: "语言与地区" },
];

function SettingsNav() {
  return (
    <nav aria-label="设置分组" className="flex flex-col gap-1 text-body">
      {SETTING_GROUPS.map((group) => (
        <a key={group.id} href="#/templates" className="px-2 py-1 text-ink-soft hover:text-ink">
          {group.title}
        </a>
      ))}
    </nav>
  );
}

/**
 * 设置页:每组 = SettingsGroup,左 1/3 标题 + 说明,右 2/3 一张 Card(只包控件);
 * 缺省占满工作区、左对齐。保存走整页保存栏(模板的 `footer` 槽,与页头同宽),不在每张卡里放「保存」。
 */
function SettingsDemo({ withNav = true }: { withNav?: boolean }) {
  const [mail, setMail] = useState(true);
  const [digest, setDigest] = useState(false);
  const [mfa, setMfa] = useState(true);
  return (
    <SettingsPageTemplate
      testId={withNav ? "tpl-settings" : "tpl-settings-plain"}
      header={<PageHeader title="个人设置" />}
      nav={withNav ? <SettingsNav /> : undefined}
      navLabel="设置分组"
    >
      <SettingsGroup title="通知" description="选择哪些事件需要邮件提醒你。" testId="tpl-settings-notify">
        <Card>
          <CardBody>
            <div className="flex flex-col gap-3">
              <Switch checked={mail} onChange={setMail} label="审批结果邮件通知" labelPlacement="start" />
              <Switch checked={digest} onChange={setDigest} label="每日待办摘要" labelPlacement="start" />
            </div>
          </CardBody>
        </Card>
      </SettingsGroup>
      <SettingsGroup title="安全" description="账号登录与二次验证。" testId="tpl-settings-security">
        <Card>
          <CardBody>
            <Switch checked={mfa} onChange={setMfa} label="登录时二次验证" labelPlacement="start" />
          </CardBody>
        </Card>
      </SettingsGroup>
    </SettingsPageTemplate>
  );
}

function FormDemo() {
  const [submitting, setSubmitting] = useState(false);
  const submit = () => {
    setSubmitting(true);
    setTimeout(() => setSubmitting(false), 800);
  };
  return (
    <FormPageTemplate
      testId="tpl-form"
      header={<PageHeader title="新建合同" back={{ href: "#/templates", label: "返回合同列表" }} />}
      footer={
        <FormFooter sticky={false}>
          <Button>取消</Button>
          <Button variant="primary" busy={submitting} onClick={submit}>
            保存
          </Button>
        </FormFooter>
      }
    >
      <FormSection title="基本信息" surface="card">
        <FormGrid>
          <Field label="客户" required htmlFor="tpl-customer">
            <Input id="tpl-customer" placeholder="选择或输入客户" />
          </Field>
          <Field label="合同类型" htmlFor="tpl-type">
            <Select id="tpl-type" defaultValue="sale">
              <option value="sale">销售合同</option>
              <option value="service">服务合同</option>
            </Select>
          </Field>
          <Field label="金额" required htmlFor="tpl-amount" hint="含税,单位元">
            <Input id="tpl-amount" inputMode="decimal" placeholder="0.00" />
          </Field>
          <Field label="签订日期" htmlFor="tpl-date">
            <Input id="tpl-date" type="date" />
          </Field>
        </FormGrid>
      </FormSection>
      <FormSection title="备注" surface="card">
        <Field label="说明" htmlFor="tpl-note">
          <Textarea id="tpl-note" rows={3} placeholder="交付、付款等特别约定" />
        </Field>
      </FormSection>
    </FormPageTemplate>
  );
}

export default function TemplatesPage() {
  const [stale, setStale] = useState(false);
  return (
    <div data-gallery-page="templates" className="flex flex-col gap-8">
      <Switch checked={stale} onChange={setStale} label="保留上一屏(stale)" data-test-id="tpl-stale-toggle" />
      <Demo
        title="列表页 ListPageTemplate"
        description="五层:页头只放标题与操作 → 卡顶视图页签(views,TabList inset,下划线到卡片边)→ 筛选行(左:部门、入职期间、姓名;右 trailing:显示方式 → 列设置)→ 表格。手机上筛选行只留第一项,其余收进「筛选」。surface.flush:表格贴边、筛选行保留内边距。"
      >
        <TemplateFrame testId="tpl-list-frame">
          <ListTemplateDemo stale={stale} />
        </TemplateFrame>
      </Demo>
      <Demo
        title="列表页 · 汇总行 + 密集矩阵"
        description="surface.flush 的正文区:表格以外的内容(汇总行、说明、空状态)自动补回卡片内边距,与筛选条同一左缘;表格仍贴到卡片内缘。矩阵用 cellPaddingInline={2} 收窄中间格子,首 / 末列外侧的表格边距保留 —— 不要在 onCell 里写 padding。"
      >
        <TemplateFrame testId="tpl-matrix-frame">
          <MatrixListTemplateDemo />
        </TemplateFrame>
      </Demo>
      <Demo
        title="表格分割线 · 日历矩阵"
        description="rowDivider:每个周一之前一条加粗行线(分周);列选项 divider「end」:列组结束侧一条加粗竖线,表头与表体贯通。线宽 2px、比行线深一档的中性灰(--eui-table-divider-width / --eui-table-divider-color),不改行高列宽;不要在 onCell 里手写 border。"
      >
        <TemplateFrame testId="tpl-calendar-frame">
          <CalendarDividerMatrixDemo />
        </TemplateFrame>
      </Demo>
      <Demo title="详情页 DetailPageTemplate" description="一张 PageHeader 页头卡:返回、标题、状态、数据时间、关键事实(facts)、操作、页签;ws-lg 起侧栏并排。">
        <TemplateFrame testId="tpl-detail-frame">
          <DetailTemplateDemo stale={stale} />
        </TemplateFrame>
      </Demo>
      <Demo title="工作台 WorkbenchTemplate" description="模板负责视图切换:新视图数据未到时 stale 保留上一视图,落地后 view 变化主体整体淡入一次,卡片只在首次出现时错峰;页头始终不动。loading 显示同形骨架,error 替代主体,三者同一淡入淡出。指标行 + 主区 / 侧区 ws-lg 起 2:1,横竖列缝同为 --ui-gap-lg。">
        <TemplateFrame testId="tpl-workbench-frame">
          <WorkbenchDemo stale={stale} />
        </TemplateFrame>
      </Demo>
      <Demo title="设置页 SettingsPageTemplate + SettingsGroup" description="缺省占满工作区、左对齐(页面不限宽,可读宽度归分组里的表单栅格);每组左 1/3 标题 + 说明、右 2/3 卡片,窄屏上下排。整页保存栏放 footer 槽。有分组导航(16rem,ws-lg 起吸顶)时两栏推迟到 ws-xl,以免右栏过窄。">
        <TemplateFrame testId="tpl-settings-frame">
          <SettingsDemo />
        </TemplateFrame>
      </Demo>
      <Demo title="设置页(无导航)" description="没有导航时分组从 ws-lg 起两栏。">
        <TemplateFrame testId="tpl-settings-plain-frame">
          <SettingsDemo withNav={false} />
        </TemplateFrame>
      </Demo>
      <Demo title="表单页 FormPageTemplate" description="缺省占满工作区:页头、表单栏与提交栏同一左右边,字段宽度由等宽列栅格决定。窄档(sm / md / lg)要写 narrowReason。">
        <TemplateFrame testId="tpl-form-frame">
          <FormDemo />
        </TemplateFrame>
      </Demo>
    </div>
  );
}
