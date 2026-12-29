import type { AiApplyResult, AiCheckResult, AiDetail, AiField, AiInboxItem, AiProposal, AiValues } from "@easy-enterprise/ui/ai-assistant";

/** 演示数据全部虚构:公司、人名、航线与价格均非真实。 */

const INQUIRY_TEXT = `王经理，您好：

我是示例制造（苏州）有限公司采购部的李明。我司新上一条机械制造生产线，想了解贵司的标准件产品，具体需求如下：

产品：标准件 A 型，箱装，25 kg 标准箱
数量：首批 25 吨，之后每月约 60 吨
目标价：每吨 4,000 元（含税到厂）
交货地点：江苏省苏州市示例路 18 号
希望到货：2026 年 11 月 20 日前

请提供样品 2 公斤、检测报告和正式报价。产品资料可查看 <b>www.example.com</b>。

我的电话：0512-5550 0136，微信同号。

祝商祺
李明
示例制造（苏州）有限公司`;

const CUSTOMER_FIELDS: AiField[] = [
  { key: "customer", label: "客户", kind: "entity", entity: "customer", required: true, wide: true },
  { key: "phone", label: "电话", kind: "text", existing: "0512-5550 0100" },
  { key: "industry", label: "行业", kind: "select", options: [{ value: "machinery", label: "机械制造" }, { value: "electronics", label: "电子装配" }], existing: "machinery" },
  { key: "address", label: "收货地址", kind: "text", wide: true },
];

const INQUIRY_PROPOSALS: AiProposal[] = [
  {
    id: "customer",
    title: "更新客户",
    subject: "示例制造（苏州）有限公司",
    state: "pending",
    fields: CUSTOMER_FIELDS,
    values: { customer: null, phone: "0512-5550 0136", industry: "machinery", address: "江苏省苏州市示例路 18 号" },
    evidence: {
      customer: { quote: "示例制造（苏州）有限公司采购部" },
      phone: { quote: "我的电话：0512-5550 0136" },
      industry: { quote: "新上一条机械制造生产线" },
      address: { quote: "江苏省苏州市示例路 18 号" },
    },
    matches: [
      {
        field: "customer",
        noun: "客户",
        state: "ambiguous",
        candidates: [
          { id: "c1", label: "示例制造（苏州）有限公司", detail: "KH-0136 · 苏州" },
          { id: "c2", label: "示例制造集团有限公司", detail: "KH-0082 · 上海" },
        ],
        newLabel: "示例制造（苏州）有限公司",
      },
    ],
  },
  {
    id: "contact",
    title: "新增联系人",
    subject: "李明",
    state: "pending",
    dependsOn: ["customer"],
    fields: [
      { key: "name", label: "姓名", kind: "text", required: true },
      { key: "mobile", label: "手机", kind: "text", required: true },
      { key: "position", label: "职务", kind: "text" },
    ],
    values: { name: "李明", mobile: null, position: "采购" },
    evidence: { name: { quote: "采购部的李明" }, position: { quote: "采购部的李明" } },
    matches: [{ field: "contact", noun: "联系人", state: "new" }],
  },
  {
    id: "inquiry",
    title: "新建询价",
    subject: "标准件 A 型 25 吨",
    state: "pending",
    fields: [
      { key: "product", label: "产品", kind: "entity", entity: "product", required: true },
      { key: "quantity", label: "数量", kind: "number", unit: "吨", required: true },
      { key: "price", label: "目标价", kind: "money", unit: "元" },
      { key: "due", label: "希望到货", kind: "date" },
      { key: "sample", label: "需要样品", kind: "bool" },
      { key: "note", label: "备注", kind: "textarea" },
    ],
    values: { product: { id: "p1", label: "标准件 A 型" }, quantity: 25, price: 4000, due: "2026-11-20", sample: true, note: "之后每月约 60 吨；需检测报告和正式报价。" },
    evidence: {
      product: { quote: "标准件 A 型，箱装" },
      quantity: { quote: "首批 25 吨" },
      price: { quote: "每吨 4,000 元（含税到厂）" },
      due: { quote: "2026 年 11 月 20 日前" },
      sample: { quote: "请提供样品 2 公斤" },
      note: { quote: "之后每月约 60 吨" },
    },
    matches: [{ field: "product", noun: "产品", state: "matched", record: { id: "p1", label: "标准件 A 型", detail: "EX-A01", href: "#/ai-assistant" } }],
    issues: [{ level: "warning", field: "price", message: "低于现行价格" }, { level: "warning", message: "该客户有一条未完成的询价", href: "/ai-assistant" }],
  },
];

const PORTS = ["釜山", "横滨", "胡志明", "曼谷", "巴生", "雅加达", "那瓦舍瓦", "杰贝阿里"];
const RATES = PORTS.map((port, index) => ({ port, gp20: 180 + index * 95, hq40: 320 + index * 170, days: 3 + index * 2, until: "2026-10-31" }));

const RATE_LINE = (row: (typeof RATES)[number]) => `上海 - ${row.port}    20GP ${row.gp20}    40HQ ${row.hq40}    ${row.days} 天`;

const RATE_DETAIL: AiDetail = {
  id: "rates",
  source: {
    title: "10 月下半月海运报价",
    from: "示例国际货运 赵敏",
    at: "2026-10-12T09:20:00+08:00",
    text: "您好，附件为 10 月下半月上海出口报价，有效期至 10 月 31 日，请查收。",
    files: [{ id: "f1", name: "海运报价 202610.pdf", size: 238_000, pages: [`海运报价（美元）\n起运港：上海\n有效期：2026-10-16 至 2026-10-31\n\n${RATES.slice(0, 5).map(RATE_LINE).join("\n")}`, RATES.slice(5).map(RATE_LINE).join("\n")] }],
  },
  run: { id: "r2", state: "done" },
  proposals: [
    {
      id: "rates-table",
      title: "登记货代运价",
      subject: "上海出口 8 条航线",
      state: "pending",
      fields: [
        { key: "forwarder", label: "货代", kind: "entity", entity: "forwarder", required: true, wide: true },
        { key: "pol", label: "起运港", kind: "text", required: true },
        { key: "currency", label: "币种", kind: "select", required: true, options: [{ value: "USD", label: "美元" }, { value: "CNY", label: "人民币" }] },
        {
          key: "rates",
          label: "运价",
          kind: "table",
          columns: [
            { key: "port", label: "目的港", kind: "text", required: true, width: 112 },
            { key: "gp20", label: "20GP", kind: "money", unit: "美元", required: true },
            { key: "hq40", label: "40HQ", kind: "money", unit: "美元", required: true },
            { key: "days", label: "航程", kind: "number", unit: "天", width: 72 },
            { key: "until", label: "有效期至", kind: "date", required: true },
          ],
        },
      ],
      values: {
        forwarder: { id: "w1", label: "示例国际货运代理有限公司" },
        pol: "上海",
        currency: "USD",
        rates: RATES.map((row, index) => (index === 6 ? { ...row, hq40: null } : row)),
      },
      evidence: Object.fromEntries([["pol", { quote: "起运港：上海", file: "f1", page: 1 }], ["currency", { quote: "海运报价（美元）", file: "f1", page: 1 }], ...RATES.map((row, index) => [`rates.${index}`, { quote: RATE_LINE(row), file: "f1", page: index < 5 ? 1 : 2 }])]) as AiProposal["evidence"],
      matches: [{ field: "forwarder", noun: "货代", state: "matched", record: { id: "w1", label: "示例国际货运代理有限公司", detail: "WL-012", href: "#/ai-assistant" } }],
      issues: [{ level: "warning", field: "rates.1.gp20", message: "比上期高 30%" }],
    },
  ],
};

const INQUIRY: AiDetail = {
  id: "inquiry",
  source: { title: "标准件采购询价", from: "示例制造 李明", at: "2026-10-12T10:42:00+08:00", text: INQUIRY_TEXT },
  run: { id: "r1", state: "done" },
  proposals: INQUIRY_PROPOSALS,
};

const HANDLED: AiDetail = {
  id: "handled",
  source: { title: "样品寄送地址", from: "演示建材 王小明", at: "2026-09-28T15:06:00+08:00", text: "样品请寄：江苏省苏州市示范大道 6 号，王小明收，电话 0512-5550 0188。" },
  run: { id: "r4", state: "done" },
  proposals: [
    { id: "h1", title: "新增联系人", subject: "王小明", state: "applied", fields: [], values: {}, target: { href: "#/ai-assistant", label: "查看联系人" } },
    { id: "h2", title: "新建询价", subject: "样品", state: "dismissed", fields: [], values: {} },
  ],
};

const plain = (id: string, source: AiDetail["source"], run?: AiDetail["run"]): AiDetail => ({ id, source, run, proposals: [] });

export const DEMO_DETAILS: Readonly<Record<string, AiDetail>> = Object.fromEntries(
  [
    INQUIRY,
    RATE_DETAIL,
    plain("new", { title: "采购订单 PO-2026-1088", from: "演示建材 王小明", at: "2026-10-12T08:15:00+08:00", text: "附件为本月采购订单，请确认交期。" }),
    plain("running", { title: "装船通知 SHIP-0091", from: "示例国际货运 赵敏", at: "2026-10-11T17:30:00+08:00", text: "船名：示例之星  航次：026E\n开船：2026-10-18\n预计到港：2026-10-27" }, { id: "r3", state: "running" }),
    plain("failed", { title: "扫描合同", from: "示范电子 周婷", at: "2026-10-10T11:02:00+08:00", text: "合同扫描件见附件。" }, { id: "r5", state: "failed", message: "文件已加密，请上传未加密的文件。" }),
    plain("nothing", { title: "国庆放假通知", from: "示例物业 服务中心", at: "2026-09-29T09:00:00+08:00", text: "国庆期间园区正常供水供电。" }, { id: "r6", state: "done" }),
    HANDLED,
  ].map((detail) => [detail.id, detail]),
);

function itemOf(detail: AiDetail): AiInboxItem {
  const pending = detail.proposals.filter((proposal) => proposal.state === "pending").length;
  return { id: detail.id, title: detail.source.title, from: detail.source.from, at: detail.source.at ?? "", files: detail.source.files?.map((file) => file.name), state: detail.run?.state, pending };
}

export const DEMO_ITEMS: readonly AiInboxItem[] = Object.values(DEMO_DETAILS)
  .map(itemOf)
  .map((item) => (item.id === "new" ? { ...item, files: ["PO-2026-1088.pdf", "技术要求.docx"] } : item))
  .sort((a, b) => b.at.localeCompare(a.at));

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function demoApply(id: string, _values: AiValues, _edited: readonly string[]): Promise<AiApplyResult> {
  await pause(400);
  return { ok: true, target: { href: "#/ai-assistant", label: id === "rates-table" ? "查看运价" : "查看记录" } };
}

/** 更换客户后推出的值。 */
const CUSTOMER_DEFAULTS: Readonly<Record<string, AiValues>> = {
  c1: { currency: "USD", port: "釜山" },
  c2: { currency: "EUR", port: "汉堡" },
};

const ORDER_VALUES: AiValues = { customer: null, currency: null, port: null, quantity: 25 };

export const DEMO_ORDER: AiProposal = {
  id: "order",
  title: "登记合同",
  subject: "PO-2026-1088",
  state: "pending",
  fields: [
    { key: "customer", label: "客户", kind: "entity", entity: "customer", required: true, reload: true },
    { key: "currency", label: "币种", kind: "select", required: true, options: [{ value: "USD", label: "美元" }, { value: "EUR", label: "欧元" }] },
    { key: "port", label: "目的港", kind: "text", required: true },
    { key: "quantity", label: "数量", kind: "number", unit: "吨", required: true },
  ],
  values: ORDER_VALUES,
  matches: [{ field: "customer", noun: "客户", state: "ambiguous", candidates: [{ id: "c1", label: "示例制造（苏州）有限公司" }, { id: "c2", label: "示例制造集团有限公司" }] }],
};

/** 本人改过的以页面为准,其余按所选客户重算。 */
export async function demoCheck(_id: string, values: AiValues, edited: readonly string[]): Promise<AiCheckResult> {
  await pause(200);
  const own = Object.fromEntries(edited.map((key) => [key, values[key]]));
  const customer = own.customer as { id: string | null } | null | undefined;
  const baseline = { ...ORDER_VALUES, ...CUSTOMER_DEFAULTS[customer?.id ?? ""] };
  return { issues: [], values: { ...baseline, ...own }, baseline };
}

export const demoDismiss = (): Promise<void> => pause(200);
