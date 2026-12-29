// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ExitCollapse } from "./exit-collapse";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("ExitCollapse", () => {
  it("testId 落在收起容器上", async () => {
    view = await mount(
      <ExitCollapse exiting={false} onExited={() => undefined} testId="row-collapse">
        <span>行</span>
      </ExitCollapse>,
    );
    expect(byTestId(view.host, "row-collapse").textContent).toBe("行");
  });
});
