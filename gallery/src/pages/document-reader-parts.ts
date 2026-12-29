import type { DocumentHitRange, DocumentSection } from "@easy-enterprise/ui/reader";

/*
 * 长文阅读陈列数据:虚构的热管散热器专利(公开号为虚构,格式同真实公开号)。
 */

/** CN118765432A(虚构):中文原文,无译文。 */
export const CN_PATENT: readonly DocumentSection[] = [
  {
    key: "abstract",
    title: "摘要",
    paragraphs: [
      {
        id: "ab-1",
        text: "本发明公开了一种高导热热管散热器及其制造方法。以无氧铜管为壳体，内壁烧结铜粉形成毛细吸液芯，并灌注去离子水工作介质，经抽真空封口及翅片回流焊组装，得到热阻较常规方案降低25%以上的热管散热器。该热管散热器传热效率高，均温性能稳定，制造成本较均温板散热器降低约30%。",
      },
    ],
  },
  {
    key: "claims",
    title: "权利要求",
    paragraphs: [
      { id: "cl-1", kind: "claim", text: "一种高导热热管散热器的制造方法，其特征在于，包括以下步骤：\nS1、将铜粉与粘结剂混合后烧结于无氧铜管内壁，形成多孔毛细吸液芯；\nS2、向管内灌注工作介质并抽真空封口，制成热管单元；\nS3、将多根热管单元与铝制散热翅片组进行回流焊组装，得到所述热管散热器。" },
      { id: "cl-2", kind: "claim", dependsOn: [1], text: "根据权利要求1所述的制造方法，其特征在于，步骤S1中烧结温度为820℃~880℃，保温时间为1h~2h。" },
      { id: "cl-3", kind: "claim", dependsOn: [2], text: "根据权利要求2所述的制造方法，其特征在于，所述铜粉平均粒径为50μm~120μm，吸液芯孔隙率为45%~60%。" },
      { id: "cl-4", kind: "claim", dependsOn: [1], text: "根据权利要求1所述的制造方法，其特征在于，步骤S2中工作介质充液率为热管内部容积的20%~30%。" },
      { id: "cl-5", kind: "claim", text: "一种高导热热管散热器，其特征在于，采用权利要求1至4任一项所述的制造方法制得。" },
    ],
  },
  {
    key: "description",
    title: "说明书",
    paragraphs: [
      { id: "de-1", text: "【0001】本发明属于电子设备热管理技术领域，具体涉及一种高导热热管散热器及其制造方法。" },
      { id: "de-2", text: "【0002】热管散热器利用相变传热原理导出芯片热量，结构紧凑、可靠性高，但传统沟槽吸液芯在逆重力工况下传热极限较低，难以满足高功率器件的散热要求。" },
      {
        id: "de-3",
        text: "【0003】现有技术CN110123456A采用丝网吸液芯结构改善回流能力，等效导热率提高至1500W/(m·K)左右，但接触热阻仍偏大。",
      },
      {
        id: "de-4",
        text: "【0004】实施例1：取外径6mm的无氧铜管，内壁装填80μm球形铜粉，在氢气保护气氛下于850℃烧结1.5h形成0.6mm厚毛细吸液芯；灌注去离子水至25%充液率并真空封口；随后与40片0.3mm厚铝制散热翅片于220℃回流焊连接，得到热管散热器样品。",
      },
      { id: "de-5", text: "【0005】按GB/T 14811测试，在200W热负荷、风速2.5m/s条件下，热管散热器稳态热阻为0.18℃/W，表面温差不超过3.5℃。" },
      {
        id: "de-6",
        text: "【0006】所用散热翅片有效换热面积为0.12m2，热管等效导热系数keff为4.2×103W/(m·K)。",
        html: "【0006】所用散热翅片有效换热面积为0.12m<sup>2</sup>，热管等效导热系数k<sub>eff</sub>为4.2×10<sup>3</sup>W/(m·K)。",
      },
    ],
  },
];

/** 检索引擎返回的高亮区间(权利要求 1 的「热管散热器」两处)。 */
export const CN_HIT_RANGES: readonly DocumentHitRange[] = [
  { paragraphId: "cl-1", start: 5, end: 10 },
  { paragraphId: "cl-1", start: 121, end: 126 },
];

/** US20250123456A1(虚构):英文原文 + 机器译文。 */
export const US_PATENT: readonly DocumentSection[] = [
  {
    key: "abstract",
    title: "Abstract",
    paragraphs: [
      {
        id: "us-ab-1",
        text: "A sintered-wick heat pipe radiator for power electronics is disclosed. An oxygen-free copper tube with a sintered copper-powder wick is charged with working fluid and bonded to aluminum cooling fins, lowering thermal resistance by 22% and reducing junction temperature under high heat flux.",
      },
    ],
  },
  {
    key: "claims",
    title: "Claims",
    paragraphs: [
      { id: "us-cl-1", kind: "claim", text: "A method for manufacturing a heat pipe radiator, comprising sintering copper powder onto an inner wall of a copper tube to form a capillary wick and brazing the sealed heat pipe to an array of aluminum cooling fins." },
      { id: "us-cl-2", kind: "claim", dependsOn: [1], text: "The method of claim 1, wherein the porosity of the sintered capillary wick is 45% to 60%." },
      { id: "us-cl-3", kind: "claim", dependsOn: [1], text: "The method of claim 1, wherein the sintering is carried out at 820 °C to 880 °C for 1 to 2 hours." },
    ],
  },
  {
    key: "description",
    title: "Description",
    paragraphs: [
      { id: "us-de-1", text: "[0001] The present invention relates to thermal management assemblies, and more particularly to a heat pipe radiator for high-power electronic modules." },
      { id: "us-de-2", text: "[0002] Solid aluminum extrusions are simple to machine but exhibit high thermal resistance when heat flux exceeds 50 W/cm²." },
    ],
  },
];

export const US_TRANSLATION: readonly DocumentSection[] = [
  {
    key: "abstract",
    title: "摘要",
    paragraphs: [
      { id: "us-ab-1", text: "本申请公开了一种用于电力电子器件的烧结芯热管散热器。在无氧铜管内壁烧结铜粉吸液芯并充注工作介质，再与铝制散热翅片焊接，可使热阻降低22%，并在高热流密度下降低结温。" },
    ],
  },
  {
    key: "claims",
    title: "权利要求",
    paragraphs: [
      { id: "us-cl-1", text: "一种热管散热器的制造方法，包括在铜管内壁烧结铜粉以形成毛细吸液芯，并将封口后的热管与铝制冷却翼片阵列钎焊连接。" },
      { id: "us-cl-2", text: "根据权利要求1所述的方法，其中烧结毛细吸液芯的孔隙率为45%~60%。" },
      { id: "us-cl-3", text: "根据权利要求1所述的方法，其中烧结在820℃~880℃下进行1~2小时。" },
    ],
  },
  {
    key: "description",
    title: "说明书",
    paragraphs: [{ id: "us-de-1", text: "[0001]本发明涉及热管理组件，更具体地涉及一种用于高功率电子模块的热管散热器。" }],
  },
];

const TOPICS = ["毛细烧结", "回流焊组装", "真空充液", "风道仿真", "稳态热阻"] as const;

/** 长说明书(360 段,超过缺省 300 段阈值):视口外段落跳过渲染。 */
export const LONG_PATENT: readonly DocumentSection[] = [
  {
    key: "description",
    title: "说明书",
    paragraphs: Array.from({ length: 360 }, (_, index) => {
      const number = String(index + 1).padStart(4, "0");
      const topic = TOPICS[index % TOPICS.length];
      return { id: `long-${index + 1}`, text: `【${number}】实施例${index + 1}：${topic}条件下，热管散热器在${150 + (index % 9) * 10}W热负荷下的稳态热阻为0.${15 + (index % 7)}${index % 10}℃/W。` };
    }),
  },
];
