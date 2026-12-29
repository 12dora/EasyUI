import type { EntityLoad } from "@easy-enterprise/ui/antd";
import { rankChineseHits, type ChineseQuerySubject } from "@easy-enterprise/ui/search";

/*
 * 实体选择器页的演示数据:30 家虚构客户(名称 / 全拼 / 首字母 / 简称 / 编码)与一个内存「远程」加载。
 * 加载固定 200ms,遵守 AbortSignal:新关键字到来时旧请求立即作废,不会晚到覆盖。
 */

export interface Customer {
  id: string;
  name: string;
  pinyin: string;
  initials: string;
  aliases: readonly string[];
  code: string;
  region: string;
}

type Row = readonly [name: string, pinyin: string, initials: string, aliases: readonly string[], region: string];

const ROWS: readonly Row[] = [
  ["星河物流", "xinghewuliu", "xhwl", ["星河"], "华东"],
  ["远航贸易", "yuanhangmaoyi", "yhmy", ["远航"], "华南"],
  ["宏达机电", "hongdajidian", "hdjd", ["宏达"], "华北"],
  ["青松医疗", "qingsongyiliao", "qsyl", ["青松"], "西南"],
  ["蓝湾食品", "lanwanshipin", "lwsp", ["蓝湾"], "华南"],
  ["华东精密", "huadongjingmi", "hdjm", ["东密"], "华东"],
  ["北辰仪器", "beichenyiqi", "bcyq", ["北辰"], "华北"],
  ["南山建材", "nanshanjiancai", "nsjc", ["南山"], "华南"],
  ["云帆科技", "yunfankeji", "yfkj", ["云帆"], "华东"],
  ["金穗粮油", "jinsuiliangyou", "jsly", ["金穗"], "华中"],
  ["清源环保", "qingyuanhuanbao", "qyhb", ["清源"], "华东"],
  ["瑞丰纺织", "ruifengfangzhi", "rffz", ["瑞丰"], "华东"],
  ["启明电子", "qimingdianzi", "qmdz", ["启明"], "华南"],
  ["长风汽配", "changfengqipei", "cfqp", ["长风"], "华北"],
  ["恒信包装", "hengxinbaozhuang", "hxbz", ["恒信"], "华中"],
  ["鼎盛机电", "dingshengjidian", "dsjd", ["鼎盛"], "西北"],
  ["百川水务", "baichuanshuiwu", "bcsw", ["百川"], "西南"],
  ["华东精工", "huadongjinggong", "hdjg", ["东精"], "华东"],
  ["新禾农业", "xinhenongye", "xhny", ["新禾"], "华中"],
  ["博远教育", "boyuanjiaoyu", "byjy", ["博远"], "华北"],
  ["安澜保险经纪", "anlanbaoxianjingji", "albxjj", ["安澜"], "华东"],
  ["晨曦光电", "chenxiguangdian", "cxgd", ["晨曦"], "华南"],
  ["海川船务", "haichuanchuanwu", "hccw", ["海川"], "华东"],
  ["嘉禾家居", "jiahejiaju", "jhjj", ["嘉禾"], "华南"],
  ["锦程旅游", "jinchenglvyou", "jcly", ["锦程"], "西南"],
  ["润泽药业", "runzeyaoye", "rzyy", ["润泽"], "华中"],
  ["天衡检测", "tianhengjiance", "thjc", ["天衡"], "华北"],
  ["万象传媒", "wanxiangchuanmei", "wxcm", ["万象"], "华东"],
  ["星河物业", "xinghewuye", "xhwy", ["星河物业服务"], "华东"],
  ["中和工程咨询", "zhonghegongchengzixun", "zhgczx", ["中和咨询", "中和"], "西北"],
];

export const CUSTOMERS: readonly Customer[] = ROWS.map(([name, pinyin, initials, aliases, region], index) => ({
  id: `c-${String(index + 1).padStart(3, "0")}`,
  name,
  pinyin,
  initials,
  aliases,
  code: `KH${String(1001 + index)}`,
  region,
}));

export function customerSubject(item: Customer): ChineseQuerySubject {
  return { name: item.name, namePinyin: item.pinyin, namePinyinInitials: item.initials, aliases: item.aliases, codes: [item.code] };
}

const LATENCY_MS = 200;
const PAGE_SIZE = 20;

function abortError(): DOMException {
  return new DOMException("aborted", "AbortError");
}

/** 等待 `ms`;signal 中止时清掉计时器并以 AbortError 拒绝。 */
function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(abortError());
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * 内存加载:按关键字过滤一页。`shouldFail()` 为 true 时模拟接口失败。
 * 这里故意按编码顺序返回,由选择器的 `getSubject` 在客户端重排(简称命中排在前)。
 */
export function createCustomerLoad(shouldFail: () => boolean): EntityLoad<Customer> {
  return async (query, { signal }) => {
    await wait(LATENCY_MS, signal);
    if (shouldFail()) throw new Error("load failed");
    const keyword = query.trim();
    if (!keyword) return CUSTOMERS.slice(0, PAGE_SIZE);
    const hits = new Set(rankChineseHits(keyword, CUSTOMERS, customerSubject).map((item) => item.id));
    return CUSTOMERS.filter((item) => hits.has(item.id)).slice(0, PAGE_SIZE);
  };
}
