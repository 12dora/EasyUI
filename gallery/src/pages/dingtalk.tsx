import { Card, CardBody, SegmentedToggle, type SegmentedToggleOption } from "@easy-enterprise/ui";
import {
  DingTalkAuthError,
  DingTalkH5AuthGate,
  DingTalkH5LoginFailure,
  DingTalkH5LoginLanding,
  DingTalkSessionError,
  dingTalkExternalBrowserHref,
  resetDingTalkH5Session,
  type DingTalkH5AuthAdapter,
  type EnsureDingTalkH5SessionOptions,
} from "@easy-enterprise/ui/dingtalk";
import { useState, type ReactNode } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * 钉钉 H5 免登:假适配器演示各状态,不加载真实 JSAPI(「成功」场景用已有令牌跳过免登)。
 * 会话在途结果是模块级共享的,所以同一时刻只挂一个活的门 / 落地页,切换场景先 resetDingTalkH5Session。
 */

type Scenario = "pending" | "failed" | "outside" | "ready";

const SCENARIOS: readonly SegmentedToggleOption<Scenario>[] = [
  { value: "pending", label: "免登中" },
  { value: "failed", label: "失败" },
  { value: "outside", label: "钉钉外" },
  { value: "ready", label: "已登录" },
];

class DemoHttpError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

const HOST_COPY: Record<string, string> = { not_in_directory: "你不在企业通讯录中，请联系管理员。" };

function messageOf(error: unknown): string | undefined {
  return error instanceof DemoHttpError ? HOST_COPY[error.code] : undefined;
}

function demoAdapter(scenario: Scenario): DingTalkH5AuthAdapter {
  return {
    loadConfig: () => {
      if (scenario === "pending") return new Promise(() => undefined);
      return Promise.reject(new DemoHttpError("not_in_directory"));
    },
    exchangeCode: () => Promise.reject(new DemoHttpError("invalid_code")),
    persistToken: () => undefined,
    currentToken: () => (scenario === "ready" ? "demo-token" : null),
    clearToken: () => undefined,
  };
}

function ensureOptionsOf(scenario: Scenario): EnsureDingTalkH5SessionOptions {
  return { isInDingTalk: () => scenario !== "outside" };
}

function useScenario() {
  const [scenario, setScenario] = useState<Scenario>("pending");
  const [round, setRound] = useState(0);
  const pick = (next: Scenario) => {
    resetDingTalkH5Session();
    setScenario(next);
    setRound((value) => value + 1);
  };
  return { scenario, key: `${scenario}-${round}`, pick };
}

/** 手机宽度的演示框;页面已有 h1(陈列站页头),组件标题降到 h3。 */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-sm">
      <Card testId="dingtalk-demo-frame">
        <CardBody className="pb-6">{children}</CardBody>
      </Card>
    </div>
  );
}

interface LandingDemoProps {
  adapter: DingTalkH5AuthAdapter;
  ensureOptions: EnsureDingTalkH5SessionOptions;
  landed: string | null;
  onLanded: (href: string) => void;
}

/** 落地页成功后宿主会 `router.replace(next)`;这里只把去向显示出来。 */
function LandingDemo({ adapter, ensureOptions, landed, onLanded }: LandingDemoProps) {
  if (landed) return <p className="pt-10 text-body text-ink" data-test-id="dingtalk-demo-landed">已跳转到 {landed}</p>;
  return <DingTalkH5LoginLanding adapter={adapter} ensureOptions={ensureOptions} messageOf={messageOf} next="/h5/inbox" replace={onLanded} accountLoginHref="#/dingtalk" headingLevel={3} testId="dingtalk-demo-landing" />;
}

function LiveDemo() {
  const { scenario, key, pick } = useScenario();
  const [mode, setMode] = useState<"gate" | "landing">("gate");
  const [landed, setLanded] = useState<string | null>(null);
  const adapter = demoAdapter(scenario);
  const ensureOptions = ensureOptionsOf(scenario);
  return (
    <Demo
      title="身份门与落地页"
      description="业务页外层套 DingTalkH5AuthGate;工作台入口(/h5/login?next=)用 DingTalkH5LoginLanding,不再套门。失败原因里的后端错误码由宿主 messageOf 映射。"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <SegmentedToggle value={mode} options={[{ value: "gate", label: "身份门" }, { value: "landing", label: "落地页" }]} onChange={(next) => { setLanded(null); setMode(next); pick(scenario); }} aria-label="组件" testId="dingtalk-mode" />
          <SegmentedToggle value={scenario} options={SCENARIOS} onChange={(next) => { setLanded(null); pick(next); }} aria-label="场景" testId="dingtalk-scenario" />
        </div>
        <Frame key={`${mode}-${key}`}>
          {mode === "gate" ? (
            <DingTalkH5AuthGate adapter={adapter} ensureOptions={ensureOptions} messageOf={messageOf} accountLoginHref="#/dingtalk" headingLevel={3} testId="dingtalk-demo-gate">
              <p className="pt-10 text-body text-ink" data-test-id="dingtalk-demo-business">业务页内容(会话就绪或钉钉外)</p>
            </DingTalkH5AuthGate>
          ) : (
            <LandingDemo adapter={adapter} ensureOptions={ensureOptions} landed={landed} onLanded={setLanded} />
          )}
        </Frame>
      </div>
    </Demo>
  );
}

function FailureDemo() {
  return (
    <Demo title="失败面板" description="DingTalkH5LoginFailure 单独可用:库只认 JSAPI 阶段与会话防循环,其余走宿主 messageOf,再兜底。">
      <StateGrid columns={3}>
        <Variant label="组件加载失败">
          <DingTalkH5LoginFailure error={new DingTalkAuthError("script_load_failed")} onRetry={() => undefined} accountLoginHref="#/dingtalk" headingLevel={3} testId="dingtalk-failure-script" />
        </Variant>
        <Variant label="令牌仍被拒(防循环,不给重试)">
          <DingTalkH5LoginFailure error={new DingTalkSessionError("relogin_guard")} onRetry={() => undefined} accountLoginHref="#/dingtalk" headingLevel={3} testId="dingtalk-failure-guard" />
        </Variant>
        <Variant label="宿主错误码 · English">
          <DingTalkH5LoginFailure locale="en" error={new DemoHttpError("inactive")} messageOf={(error) => (error instanceof DemoHttpError && error.code === "inactive" ? "Your account is inactive." : undefined)} onRetry={() => undefined} accountLoginHref="#/dingtalk" headingLevel={3} testId="dingtalk-failure-host" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/** 宿主 CSP 要求哈希校验时的写法(哈希为示意值,须与所用版本的文件一致)。 */
const SCRIPT_OPTIONS_SNIPPET = `ensureDingTalkH5Session(adapter, {
  authCode: {
    script: {
      src: DINGTALK_JSAPI_SRC,
      integrity: "sha384-…",
      // crossOrigin 缺省 "anonymous"
    },
  },
});`;

function ScriptOptionsDemo() {
  return (
    <Demo title="脚本完整性" description="CSP 要求子资源哈希时,经 script.integrity / crossOrigin 注入脚本;哈希不符按「组件加载失败」处理,宿主不必先手插标签。">
      <pre className="overflow-x-auto rounded-[var(--radius-control)] bg-paper-deep p-3 text-caption text-ink-soft" data-test-id="dingtalk-script-options">
        {SCRIPT_OPTIONS_SNIPPET}
      </pre>
    </Demo>
  );
}

const SIGNED_PDF = "https://files.example.com/contract-1024.pdf?sig=demo";

function ExternalDemo() {
  return (
    <Demo title="在浏览器打开" description="钉钉 WebView 里打印、Blob 下载不可靠;openExternalBrowser(url) 在钉钉内跳系统浏览器,钉钉外新开标签页。">
      <code className="block break-all rounded-[var(--radius-control)] bg-paper-deep p-3 text-caption text-ink-soft" data-test-id="dingtalk-external-href">
        {dingTalkExternalBrowserHref(SIGNED_PDF)}
      </code>
    </Demo>
  );
}

export default function DingTalkPage() {
  return (
    <div data-gallery-page="dingtalk" className="flex flex-col gap-8">
      <LiveDemo />
      <FailureDemo />
      <ScriptOptionsDemo />
      <ExternalDemo />
    </div>
  );
}
