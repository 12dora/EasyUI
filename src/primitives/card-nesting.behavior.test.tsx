// @vitest-environment happy-dom
/** 卡套卡(双层圆角 + 双发丝线)在开发环境下报一次错;并列与 CardGrid 不报。 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card, CardBody } from "./card";
import { CardGrid } from "./card-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

describe("Card 嵌套", () => {
  it("开发环境:Card 套 Card 报一次错;并列与 CardGrid 不报", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    view = await mount(
      <CardGrid>
        <Card>a</Card>
        <Card>b</Card>
      </CardGrid>,
    );
    expect(error).not.toHaveBeenCalled();
    await view.unmount();
    view = await mount(
      <Card>
        <CardBody>
          <Card>内层</Card>
        </CardBody>
      </Card>,
    );
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]?.[0])).toContain("Card");
  });
});
