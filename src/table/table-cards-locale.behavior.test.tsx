// @vitest-environment happy-dom
/**
 * User risk: 英文页面的手机卡片冒出「全选本页」「筛选」。卡片缺省文案必须跟 `locale` 走,
 * 宿主 `labels.cards` 给出的键照旧压过缺省;不给 `locale` 仍是中文(老宿主外观不变)。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { UiLocale } from "../label-locale";
import { TableCards } from "./table-cards";
import { DEFAULT_TABLE_CARDS_LABELS, TABLE_CARDS_LABELS_EN, TABLE_LABEL_CATALOG } from "./table-labels";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [{ id: "a", name: "Registry" }];
const COLUMNS: ColumnsType<Row> = [{ title: "Name", dataIndex: "name", key: "name" }];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function renderCards(props: { locale?: UiLocale; cards?: Record<string, string> }): Promise<string> {
  view = await mount(
    <TableCards<Row>
      testId="list"
      rowKey="id"
      labels={{ ...TABLE_LABEL_CATALOG.en, cards: props.cards }}
      columns={COLUMNS}
      rows={ROWS}
      rowSelection={{ selectedRowKeys: [], onChange: () => undefined }}
      locale={props.locale}
    />,
  );
  return view.host.textContent ?? "";
}

describe("TableCards 缺省文案语言", () => {
  it("locale=en:英文缺省,不落回中文", async () => {
    const text = await renderCards({ locale: "en" });
    expect(text).toContain(TABLE_CARDS_LABELS_EN.selectAll);
    expect(text).not.toContain(DEFAULT_TABLE_CARDS_LABELS.selectAll);
  });

  it("不给 locale:仍是中文缺省", async () => {
    const text = await renderCards({});
    expect(text).toContain(DEFAULT_TABLE_CARDS_LABELS.selectAll);
  });

  it("labels.cards 给出的键压过 locale 缺省", async () => {
    const text = await renderCards({ locale: "en", cards: { selectAll: "Select visible" } });
    expect(text).toContain("Select visible");
    expect(text).not.toContain(TABLE_CARDS_LABELS_EN.selectAll);
  });
});
