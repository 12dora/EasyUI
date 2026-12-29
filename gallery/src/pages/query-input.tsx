import { Button } from "@easy-enterprise/ui";
import { QueryInput, type QueryError } from "@easy-enterprise/ui/search-ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { demoTokenize, QUERY_FIELDS } from "./search-parts";

/*
 * QueryInput 陈列页:字段前缀 / 运算符 / 引号短语 / 日期区间着色(切分由宿主 `tokenize` 给出)、输入「标」「ti」「申」
 * 出字段建议(↑ / ↓ 选择,Enter / Tab 回填)、ⓘ 语法说明、回车检索、重置、`trailing` 附加按钮、错误提示(原因 + 出错位置)、单行 / 多行。
 */

const SYNTAX: readonly (readonly [string, string])[] = [
  ["热管 散热器", "所有文本字段,词之间为 AND"],
  ["标题:… / TTL:…", "字段前缀;另有 摘要 ABST、权利要求 CLMS、说明书 DESC、TAC、申请人 AN、发明人 IN、IPC、公开号 PN"],
  ["AND OR NOT ( )", "布尔运算与分组"],
  ['"热管散热器"', "短语,按原文连续匹配"],
  ["radiat*", "前缀匹配"],
  ["公开日:[2020-01-01 TO 2024-12-31]", "日期区间"],
];

function SyntaxHelp() {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-caption">
      {SYNTAX.map(([example, meaning]) => (
        <div key={example} className="contents">
          <dt className="font-medium text-ink">{example}</dt>
          <dd className="text-ink-soft">{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 演示用的校验:括号、引号是否配对(真实宿主由服务端解析器给出错误与位置)。 */
function checkQuery(text: string): QueryError | null {
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "(") depth += 1;
    if (text[index] === ")") depth -= 1;
    if (depth < 0) return { message: "多了一个「)」：删除它或在前面补上「(」。", range: { start: index, end: index + 1 } };
  }
  if (depth > 0) {
    const at = text.lastIndexOf("(");
    return { message: "括号未闭合：在条件末尾补上「)」。", range: { start: at, end: at + 1 } };
  }
  const quotes = (text.match(/"/g) ?? []).length;
  if (quotes % 2 === 1) return { message: "引号未闭合：在短语末尾补上「\"」。", range: { start: text.lastIndexOf('"'), end: text.length } };
  return null;
}

const BROKEN = "AN:示例科技有限公司 AND (IPC:F28D";

function WorkbenchDemo() {
  const [value, setValue] = useState('TAC:"热管散热器" AND (均热板 OR 散热片) NOT 风冷');
  const [error, setError] = useState<QueryError | null>(null);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const submit = (text: string) => {
    const problem = checkQuery(text);
    setError(problem);
    if (!problem) setSubmitted(text.trim() || "（空）");
  };
  return (
    <Demo title="检索栏" description="提交时校验括号与引号;出错时框下给出原因与改法,框内标出位置。" testId="query-input-workbench">
      <div className="flex flex-col gap-2">
        <QueryInput
          value={value}
          onChange={(next) => {
            setValue(next);
            setError(null);
          }}
          onSubmit={submit}
          onReset={() => setSubmitted(null)}
          tokenize={demoTokenize}
          fields={QUERY_FIELDS}
          helpContent={<SyntaxHelp />}
          trailing={<Button variant="outline">更多条件</Button>}
          error={error}
          testId="query-input-demo"
        />
        <p className="text-caption text-ink-faint" data-test-id="query-input-submitted">
          已提交：<span className="text-ink">{submitted ?? "（未检索）"}</span>
        </p>
      </div>
    </Demo>
  );
}

export default function QueryInputPage() {
  return (
    <div data-gallery-page="query-input" className="flex flex-col gap-8">
      <WorkbenchDemo />
      <Demo title="变体">
        <StateGrid columns={2}>
          <Variant label="错误位置">
            <QueryInput
              defaultValue={BROKEN}
              tokenize={demoTokenize}
              error={checkQuery(BROKEN)}
              onSubmit={() => undefined}
            />
          </Variant>
          <Variant label="多行">
            <QueryInput
              defaultExpanded
              rows={3}
              defaultValue={'CLMS:(热管 AND 散热片)\nAND 公开日:[2020-01-01 TO 2024-12-31]\nNOT 风冷'}
              tokenize={demoTokenize}
              fields={QUERY_FIELDS}
              trailing={<Button variant="outline">更多条件</Button>}
              onSubmit={() => undefined}
            />
          </Variant>
          <Variant label="检索中">
            <QueryInput defaultValue='radiat* AND "heat pipe"' tokenize={demoTokenize} busy onSubmit={() => undefined} />
          </Variant>
          <Variant label="English · 不可展开">
            <QueryInput locale="en" expandable={false} onSubmit={() => undefined} />
          </Variant>
          <Variant label="尾部操作">
            <QueryInput
              defaultValue="TAC:热管散热器"
              tokenize={demoTokenize}
              trailing={<Button variant="outline">更多条件</Button>}
              onSubmit={() => undefined}
            />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
