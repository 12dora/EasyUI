"use client";

import { Button, Card, CardBody } from "@easy-enterprise/ui";
import { DemoRoleSwitch, useDemoRole } from "@easy-enterprise/ui/demo";
import { useRef, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { IDENTITY, REQUESTS, SERVER } from "./demo-parts";

/*
 * 演示层陈列页:演示身份(本机存储 + 跨标签页同步)、DemoRoleSwitch、内存接口服务。
 * 宿主在 API 客户端里分流到 server.fetch,页面代码与真实接口一致。
 */

/** 陈列页不能离开页面:关掉切换后重置跳转与跨标签页重载。 */
const GALLERY_SWITCH = { identity: IDENTITY, labels: { label: "演示身份" }, resetOnSwitch: false, crossTab: false } as const;

function RoleDemo() {
  const role = useDemoRole(IDENTITY);
  const info = IDENTITY.info(role);
  return (
    <Demo
      title="演示身份"
      description="身份存在本机(gallery.demo-role)。宿主默认切换后清缓存并回首页、其他标签页切换后重载;陈列页关掉了重置与跨标签页重载,只同步显示。"
    >
      <StateGrid columns={3}>
        <Variant label="DemoRoleSwitch">
          <DemoRoleSwitch {...GALLERY_SWITCH} testId="gallery-demo-role" />
        </Variant>
        <Variant label="compact(手机顶栏)">
          <DemoRoleSwitch {...GALLERY_SWITCH} compact testId="gallery-demo-role-compact" />
        </Variant>
        <Variant label="当前身份">
          <p className="text-body text-ink">
            {info.label}
            {info.description ? <span className="ml-2 text-caption text-ink-faint">{info.description}</span> : null}
          </p>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

interface CallResult {
  url: string;
  status: number;
  body: string;
}

function useServerCall() {
  const [result, setResult] = useState<CallResult | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const latest = useRef(0);
  const call = async (url: string) => {
    const token = ++latest.current;
    setPending(url);
    const response = await SERVER.fetch(url);
    const text = response.status === 204 ? "" : JSON.stringify(await response.json(), null, 2);
    // 连点时只保留最后一次请求的结果。
    if (token !== latest.current) return;
    setResult({ url, status: response.status, body: text });
    setPending(null);
  };
  return { result, pending, call };
}

function ServerDemo() {
  const { result, pending, call } = useServerCall();
  return (
    <Demo
      title="演示接口"
      description="createDemoServer:GET /customers 分页、GET /customers/:id 详情;销售只能查看本人名下客户,切换身份后结果不同。"
    >
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {REQUESTS.map((request) => (
            <Button key={request.key} size="sm" variant="outline" busy={pending === request.url} onClick={() => void call(request.url)}>
              {request.label}
            </Button>
          ))}
        </div>
        <Card>
          <CardBody>
            {result ? (
              <div className="flex min-w-0 flex-col gap-2" data-part="demo-server-result">
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-caption text-ink-soft">
                  <code className="min-w-0 break-all">GET {result.url}</code>
                  <span className={result.status < 400 ? "text-ink-faint" : "text-[rgb(var(--signal-ink))]"}>{result.status}</span>
                </div>
                <pre className="max-h-80 overflow-auto whitespace-pre text-caption text-ink">{result.body}</pre>
              </div>
            ) : (
              <p className="text-caption text-ink-faint">点击上方按钮发起请求</p>
            )}
          </CardBody>
        </Card>
      </div>
    </Demo>
  );
}

export default function DemoPage() {
  return (
    <div data-gallery-page="demo" className="flex flex-col gap-8">
      <RoleDemo />
      <ServerDemo />
    </div>
  );
}
