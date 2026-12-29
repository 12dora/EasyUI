import { Button, List, ListRow, MotionPolicy, SegmentedToggle, type MotionLevel } from "@easy-enterprise/ui";
import { EnterpriseNotificationList, type EnterpriseNotification } from "@easy-enterprise/ui/enterprise";
import { useRowMotion } from "@easy-enterprise/ui/table";
import { useCallback, useState, type RefObject } from "react";

import { Demo } from "../demo";

/*
 * 增删与位移:表格行 / 手机卡片退场(useRowMotion)、列表重排位移(List layout)、通知列表退场。
 * 卡片网格删除后的位移见「动效策略」页的卡片筛选(CardGrid 默认开启)。顶部档位切换验证 subtle / none。
 */

const LEVEL_OPTIONS: ReadonlyArray<{ value: MotionLevel; label: string }> = [
  { value: "default", label: "标准" },
  { value: "subtle", label: "轻量" },
  { value: "none", label: "关闭" },
];

interface Order {
  id: string;
  title: string;
  amount: string;
}

const ORDERS: readonly Order[] = [
  { id: "o1", title: "SO-2026-0912 上海分公司", amount: "¥ 128,600" },
  { id: "o2", title: "SO-2026-0913 北京分公司", amount: "¥ 94,200" },
  { id: "o3", title: "SO-2026-0914 杭州办事处", amount: "¥ 51,800" },
  { id: "o4", title: "SO-2026-0915 广州分公司", amount: "¥ 73,600" },
];

const orderKey = (order: Order) => order.id;

/** 手机卡片形态:li[data-row-key] 与 TableCards 同构;删除一行后先退场,下面的卡片平移上来。 */
function RowPresenceDemo() {
  const [rows, setRows] = useState<readonly Order[]>(ORDERS);
  const presence = useRowMotion(rows, orderKey, {});
  const remove = useCallback((id: string) => setRows((prev) => prev.filter((row) => row.id !== id)), []);
  return (
    <Demo title="表格行 / 卡片退场" description="删除的行原地淡出(不可点),结束后移除;其余行从旧位置平移到新位置。">
      <div className="flex flex-col gap-3">
        <div>
          <Button size="sm" variant="outline" onClick={() => setRows(ORDERS)} testId="presence-reset">
            恢复
          </Button>
        </div>
        <ul ref={presence.containerRef as RefObject<HTMLUListElement>} className="m-0 flex list-none flex-col gap-2 p-0" data-test-id="presence-cards">
          {presence.rows.map((row) => {
            const props = presence.rowProps(row);
            return (
              <li key={row.id} data-row-key={row.id} {...props} className={`paper-card flex items-center justify-between p-3 ${props.className ?? ""}`}>
                <span className="text-body text-ink">{row.title}</span>
                <span className="flex items-center gap-3">
                  <span className="text-body tabular-nums text-ink-soft">{row.amount}</span>
                  <Button size="sm" variant="ghost" onClick={() => remove(row.id)} testId={`presence-remove-${row.id}`}>
                    删除
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Demo>
  );
}

/** 排序切换:List layout 打开后行平移到新位置。 */
function ListLayoutDemo() {
  const [ascending, setAscending] = useState(true);
  const rows = ascending ? ORDERS : [...ORDERS].reverse();
  return (
    <Demo title="列表重排" description="List layout:排序切换时各行从旧位置平移到新位置(只动 transform)。">
      <div className="flex flex-col gap-3">
        <div>
          <Button size="sm" variant="outline" onClick={() => setAscending((value) => !value)} testId="presence-sort">
            {ascending ? "按单号倒序" : "按单号正序"}
          </Button>
        </div>
        <List layout divided testId="presence-list">
          {rows.map((row) => (
            <ListRow key={row.id} title={row.title} trailing={row.amount} testId={`presence-row-${row.id}`} />
          ))}
        </List>
      </div>
    </Demo>
  );
}

const NOTIFICATIONS: readonly EnterpriseNotification[] = [
  { id: "n1", title: "合同 C-1024 待审批", detail: "华东区 · 王小明提交", unread: true },
  { id: "n2", title: "发货单 SO-88 已签收", detail: "北京分公司", unread: true },
  { id: "n3", title: "回款 ¥ 51,800 已到账", detail: "杭州办事处", unread: true },
];

const NOTIFICATION_LABELS = { title: "未读通知", empty: "没有未读通知", loadFailed: "加载失败", retry: "重试", refresh: "刷新", readAll: "全部已读", markRead: "标记已读" };

/** 只看未读:标记已读的通知收起后移出列表。 */
function NotificationPresenceDemo() {
  const [items, setItems] = useState<readonly EnterpriseNotification[]>(NOTIFICATIONS);
  const read = useCallback((id: string) => setItems((prev) => prev.filter((item) => item.id !== id)), []);
  return (
    <Demo title="通知退场" description="标记已读后,该行先收起再移除,下面的行随之上移。">
      <EnterpriseNotificationList
        labels={NOTIFICATION_LABELS}
        items={items}
        loading={false}
        error={false}
        onRefresh={() => setItems(NOTIFICATIONS)}
        onRead={read}
        onReadAll={() => setItems([])}
        testId="presence-notifications"
      />
    </Demo>
  );
}

export default function MotionPresencePage() {
  const [level, setLevel] = useState<MotionLevel>("default");
  return (
    <div data-gallery-page="motion-presence" className="flex flex-col gap-8">
      <Demo title="动效档位">
        <SegmentedToggle value={level} options={LEVEL_OPTIONS} onChange={setLevel} aria-label="动效档位" testId="presence-level" dataOptionAttribute="data-level" />
      </Demo>
      <MotionPolicy level={level}>
        <div className="flex flex-col gap-8" data-test-id="presence-demos" data-level={level}>
          <RowPresenceDemo />
          <ListLayoutDemo />
          <NotificationPresenceDemo />
        </div>
      </MotionPolicy>
    </div>
  );
}
