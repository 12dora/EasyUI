import { CodeBlock } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* CodeBlock 陈列页:curl 示例(横向滚动)/ 一次性密钥(换行 + 复制)/ 限高滚动。 */

const CURL = [
  "curl -X POST https://example.com/api/v1/apps/app-a/token \\",
  '  -H "Content-Type: application/json" \\',
  '  -d \'{"client_id":"app-demo","client_secret":"<secret>"}\'',
].join("\n");

const SECRET = "ea_demo_XXXXXXXXXXXXXXXXXXXXXXXX";

const LOG = Array.from({ length: 40 }, (_, index) => `2026-11-24 09:${String(index).padStart(2, "0")}:00  sync  ok  user=alice  batch=${1000 + index}`).join("\n");

export default function CodeBlockPage() {
  return (
    <div data-gallery-page="code-block" className="flex flex-col gap-8">
      <Demo title="代码块">
        <StateGrid columns={2}>
          <Variant label="横向滚动与复制">
            <CodeBlock code={CURL} overflow="scroll" copy label="请求示例" language="bash" testId="gallery-code-block-curl" />
          </Variant>
          <Variant label="自动换行与复制">
            <CodeBlock code={SECRET} copy={{ variant: "outline" }} label="客户端密钥" testId="gallery-code-block-secret" />
          </Variant>
          <Variant label="限高滚动">
            <CodeBlock code={LOG} overflow="scroll" maxHeight={160} label="同步日志" testId="gallery-code-block-log" />
          </Variant>
          <Variant label="无复制">
            <CodeBlock code="EASYAUTH_ISSUER=https://example.com/application/o/app-a/" testId="gallery-code-block-plain" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
