// easy-ui/require-loader-signal:加载函数没有把 AbortSignal 透传给请求。
//
// `useAsyncData(load)` 每次都以 `load(signal)` 调用,`useLongTask().start(task)` 以 `task({ signal, setProgress })` 调用;
// 加载函数若根本没用到 signal,换键 / 卸载 / 取消就中止不了请求,宿主请求层还会把「不带 signal 的纯 GET」
// 合并成一条 —— 写操作之后的重取并入写之前仍在途的那次 GET,拿到旧回包。
//
// 盯的加载函数(只看同文件里能看见函数体的写法):
//   · `useAsyncData(fn, …)` / `Ui.useAsyncData(fn, …)` 的第 1 个实参;
//   · `useLongTask()` 返回值上的 `start(fn)`:`const task = useLongTask(); task.start(fn)`、
//     `const { start } = useLongTask(); start(fn)`、`useLongTask().start(fn)`。
// `fn` 可以是内联箭头 / 函数表达式,可以被 `useCallback(fn, deps)` 包着,也可以是同文件声明的标识符(最多跟三跳)。
// 导入的、形参传进来的、`makeLoader(x)` 这类看不到函数体的一律放行 —— 不猜;包装调用里内联的首个函数实参照常检查。
//
// 通过:首个形参被用到(`(signal) => api({ signal })`、`(signal) => api(id, signal)`、
// `({ signal }) => …`、`(ctx) => api({ signal: ctx.signal })`);`useAsyncData` 的 signal 形参只要被引用就算;
// `start` 的 ctx 形参只调 `ctx.setProgress()` 不算,要有 `ctx.signal` 或把 ctx 整个传出去。
// 报错:没有形参、形参声明了没用到(`(signal) => api(params)`)。
//
// 选项:
//   allow       —— 整文件放行的 glob;
//   ignoreTests —— 默认 true,测试文件(`**/*.test.*` `**/*.spec.*` `**/tests/**`)里常桩出加载函数,不查;
//   helpers     —— 整体替换「视为已透传 signal」的包装函数名,默认 withSignal / withSignalArgs
//                 (`@easy-enterprise/ui/data`)。名单里的包装不展开检查;宿主自家会注入 signal 的适配器写进来即可。
// 单点例外写 `// eslint-disable-next-line easy-ui/require-loader-signal -- <理由>`,理由必填。
import { ALLOW_PROPERTY, globToRegExp, isAllowedFile, relativeFilename } from "./allow-globs.mjs";

export const DEFAULT_HELPERS = ["withSignal", "withSignalArgs"];
/** ignoreTests 为 true 时放行的文件。 */
export const TEST_FILE_GLOBS = ["**/*.test.*", "**/*.spec.*", "**/tests/**"];

const TEST_FILE_PATTERNS = TEST_FILE_GLOBS.map(globToRegExp);
const MAX_HOPS = 3;
const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration"]);
const TRANSPARENT = new Set(["TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression"]);

/** 被调名:`foo(…)` 取 foo,`Ns.foo(…)` 取 foo,其余 undefined。 */
function calleeName(callee) {
  if (callee.type === "Identifier") return callee.name;
  return callee.type === "MemberExpression" && !callee.computed && callee.property.type === "Identifier" ? callee.property.name : undefined;
}

function findVariable(scope, name) {
  for (let current = scope; current; current = current.upper) {
    const variable = current.set.get(name);
    if (variable) return variable;
  }
  return null;
}

function isUseLongTaskCall(node) {
  return node?.type === "CallExpression" && calleeName(node.callee) === "useLongTask";
}

/** 标识符绑定的唯一声明(`const x = init` / 函数声明),拿不到(形参、导入、多处声明)返回 null。 */
function singleDefinition(identifier, sourceCode) {
  const variable = findVariable(sourceCode.getScope(identifier), identifier.name);
  return variable?.defs.length === 1 ? variable.defs[0] : null;
}

/** `{ start }` / `{ start: run }` 里绑定了 `name` 的那一项是不是 start。 */
function bindsStart(pattern, name) {
  return pattern.properties.some((property) => {
    if (property.type !== "Property" || property.computed || property.key.name !== "start") return false;
    const target = property.value.type === "AssignmentPattern" ? property.value.left : property.value;
    return target.type === "Identifier" && target.name === name;
  });
}

/** 标识符是不是 `useLongTask()` 的返回值,或从其中解构出的 `start`。 */
function isTaskBinding(identifier, sourceCode, { destructured }) {
  const def = singleDefinition(identifier, sourceCode);
  if (def?.type !== "Variable" || !isUseLongTaskCall(def.node.init)) return false;
  const id = def.node.id;
  return destructured ? id.type === "ObjectPattern" && bindsStart(id, identifier.name) : id.type === "Identifier";
}

/** 这次调用是不是 LongTask 的 `start(...)`。 */
function isTaskStart(call, sourceCode) {
  const { callee } = call;
  if (callee.type === "Identifier") return isTaskBinding(callee, sourceCode, { destructured: true });
  if (callee.type !== "MemberExpression" || callee.computed || callee.property.name !== "start") return false;
  if (isUseLongTaskCall(callee.object)) return true;
  return callee.object.type === "Identifier" && isTaskBinding(callee.object, sourceCode, { destructured: false });
}

/** 调用 -> 它的加载函数实参与种类;不是被盯的调用返回 null。 */
function loaderTarget(call, sourceCode) {
  const [loader] = call.arguments;
  if (!loader) return null;
  if (calleeName(call.callee) === "useAsyncData") return { loader, kind: "async" };
  return isTaskStart(call, sourceCode) ? { loader, kind: "task" } : null;
}

/** `useMemo(() => fn)`:只认表达式体直接返回加载函数的写法。 */
function memoizedFunction(call) {
  const [factory] = call.arguments;
  return factory?.type === "ArrowFunctionExpression" && factory.body.type !== "BlockStatement" ? factory.body : null;
}

/** 包装调用里的函数:`useCallback` / `useMemo` 取其函数;helpers 里的包装视为已透传,不展开;其它包装取内联的首个函数实参。 */
function wrappedFunction(call, helpers) {
  const name = calleeName(call.callee);
  if (name === "useCallback") return call.arguments[0] ?? null;
  if (name === "useMemo") return memoizedFunction(call);
  const [first] = call.arguments;
  return !helpers.has(name) && FUNCTIONS.has(first?.type) ? first : null;
}

/** 标识符 -> 同文件声明的函数(函数声明,或 `const x = <可继续解析的表达式>`)。 */
function resolveIdentifier(node, env, hops) {
  const def = singleDefinition(node, env.sourceCode);
  if (def?.type === "FunctionName") return def.node;
  if (def?.type !== "Variable" || def.node.id.type !== "Identifier") return null;
  return resolveLoader(def.node.init, env, hops + 1);
}

/** 加载函数实参 -> 同文件里看得见的函数节点,看不见返回 null。 */
function resolveLoader(node, env, hops = 0) {
  if (!node || hops > MAX_HOPS) return null;
  if (FUNCTIONS.has(node.type)) return node;
  if (TRANSPARENT.has(node.type)) return resolveLoader(node.expression, env, hops);
  if (node.type === "CallExpression") return resolveLoader(wrappedFunction(node, env.helpers), env, hops + 1);
  return node.type === "Identifier" ? resolveIdentifier(node, env, hops) : null;
}

/** 绑定标识符在函数里有没有被读用到(排除声明处本身与默认值初始化)。 */
function isReferenced(fn, identifier, sourceCode) {
  const variable = sourceCode.getDeclaredVariables(fn).find((candidate) => candidate.identifiers.includes(identifier));
  return !variable || variable.references.some((ref) => ref.identifier !== identifier && !ref.init);
}

/** ctx 的引用里是否有「不是读别的成员」的:`ctx.signal`、`run(ctx)` 算,`ctx.setProgress(1)` 不算。 */
function isContextForwarded(fn, identifier, sourceCode) {
  const variable = sourceCode.getDeclaredVariables(fn).find((candidate) => candidate.identifiers.includes(identifier));
  if (!variable) return true;
  return variable.references.some((ref) => {
    if (ref.identifier === identifier || ref.init) return false;
    const { parent } = ref.identifier;
    const isMember = parent.type === "MemberExpression" && parent.object === ref.identifier;
    return !isMember || parent.computed || parent.property.name === "signal";
  });
}

/** `{ signal }` / `{ signal: s }` 解构:signal 那一项的绑定被用到;带 `...rest` 时放行(rest.signal 追不过去)。 */
function isSignalDestructured(fn, pattern, sourceCode) {
  if (pattern.properties.some((property) => property.type === "RestElement")) return true;
  const entry = pattern.properties.find((property) => !property.computed && (property.key.name === "signal" || property.key.value === "signal"));
  const target = entry?.value.type === "AssignmentPattern" ? entry.value.left : entry?.value;
  if (!target) return false;
  return target.type !== "Identifier" || isReferenced(fn, target, sourceCode);
}

/** 首个形参是不是被用来取消请求。无法判断的形态(数组解构等)按通过处理。 */
function forwardsSignal(fn, kind, sourceCode) {
  const first = fn.params[0];
  if (!first) return false;
  const param = first.type === "AssignmentPattern" ? first.left : first;
  if (param.type === "RestElement") return true;
  if (param.type === "ObjectPattern") return isSignalDestructured(fn, param, sourceCode);
  if (param.type !== "Identifier") return true;
  return kind === "task" ? isContextForwarded(fn, param, sourceCode) : isReferenced(fn, param, sourceCode);
}

function isTestFile(context) {
  const file = relativeFilename(context);
  return TEST_FILE_PATTERNS.some((pattern) => pattern.test(file));
}

export const requireLoaderSignal = {
  meta: {
    type: "problem",
    docs: { description: "useAsyncData / useLongTask 的加载函数必须把 signal 透传给请求,否则取消失效且写后重取可能并入旧 GET。" },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          ignoreTests: { type: "boolean", description: "测试文件不检查,默认 true。" },
          helpers: { type: "array", items: { type: "string" }, uniqueItems: true },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      unusedSignal:
        "`useAsyncData` 的加载函数没有把 `signal` 传给请求(`fetch(url, { signal })` / `api(params, { signal })`):换键、卸载时取消不了,写后重取还可能并入写前的在途 GET。导入的请求函数用 `withSignal(fn)` 包一层。",
      unusedTaskSignal:
        "`start` 的任务没有用 `ctx.signal`:取消、重置、卸载时中止不了请求。把 `ctx.signal` 传给 `fetch` / 请求函数。",
    },
  },
  create(context) {
    const options = context.options[0] ?? {};
    if (isAllowedFile(context, options) || (options.ignoreTests !== false && isTestFile(context))) return {};
    const helpers = new Set(options.helpers ?? DEFAULT_HELPERS);
    const reported = new WeakSet();
    const { sourceCode } = context;
    const env = { sourceCode, helpers };
    return {
      CallExpression(call) {
        const target = loaderTarget(call, sourceCode);
        if (!target) return;
        const loader = resolveLoader(target.loader, env);
        if (!loader || reported.has(loader) || forwardsSignal(loader, target.kind, sourceCode)) return;
        reported.add(loader);
        context.report({ node: loader, messageId: target.kind === "task" ? "unusedTaskSignal" : "unusedSignal" });
      },
    };
  },
};
