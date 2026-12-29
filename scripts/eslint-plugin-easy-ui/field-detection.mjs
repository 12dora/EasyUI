// 自动识别「字段组件」:宿主自封装的 Field 包装,不用再在 smells 配置里手工登记。
//
// 一个组件是字段组件,当且仅当满足其一:
//   1. 它 return 出来的根 JSX 元素全是 `Field`(或已识别的字段组件 —— 包装的包装一路追下去);
//   2. 声明前有 JSDoc `@easyui-field`(根元素不是 Field 的 HOC / styled 包装,或解析不到源码的外部包):
//        /** @easyui-field */
//        export const MoneyField = withUnit(Field);
//      整条 import 语句前写同样的标记,则该语句导入的全部名字都算字段组件(来自 node_modules 的宿主共享包):
//        /** @easyui-field */
//        import { MoneyField } from "@acme/form-fields";
// 组件可以定义在本文件,也可以从项目内别的文件导入(相对路径,或 tsconfig / jsconfig `paths` 里的别名);
// 跨文件时读被导入文件的源码(用宿主自己配置的 parser 解析,按文件修改时间缓存),`export { A } from` / `export *` 的转发最多追 4 层。
// 命名空间写法 `<Ns.Item>`(`import * as Ns from …`)按那个模块的 `Item` 导出判定。解析不到的导入(没有声明的别名、node_modules)当「不是字段组件」;
// 导出名本身就是 `base` 基础名的除外(改名导入也算:`import { FormField as X }` 仍按字段处理)。
//
// 用法:`const detector = createFieldDetector(context, { base: ["Field"] }); detector.isField("MoneyField")`。
import fs from "node:fs";

import { NAMESPACE, collectModuleInfo } from "./field-module-info.mjs";
import { resolveModuleFile } from "./field-module-resolve.mjs";

/** 转发(re-export)最多追几层,防环。 */
const MAX_FORWARD_DEPTH = 4;
/** 解析别的文件时不能带类型信息:那会让 typescript-eslint 去建 program,又慢又会因文件不在 project 里报错。 */
const TYPE_AWARE_OPTIONS = ["project", "projectService", "programs", "EXPERIMENTAL_useProjectService", "EXPERIMENTAL_useSourceOfProjectReferenceRedirect"];

const moduleCache = new Map();

/** 用宿主当前 parser 解析任意文件的函数;拿不到 parser 返回 null。 */
function parserFromContext(context) {
  const languageOptions = context.languageOptions ?? {};
  const parser = languageOptions.parser;
  if (!parser || (!parser.parseForESLint && !parser.parse)) return null;
  const parserOptions = { ...(languageOptions.parserOptions ?? {}) };
  for (const key of TYPE_AWARE_OPTIONS) delete parserOptions[key];
  return (text, file) => {
    const options = {
      ...parserOptions,
      ecmaVersion: languageOptions.ecmaVersion ?? "latest",
      sourceType: languageOptions.sourceType ?? "module",
      ecmaFeatures: { ...(parserOptions.ecmaFeatures ?? {}), jsx: true },
      filePath: file,
      range: true,
    };
    return parser.parseForESLint ? parser.parseForESLint(text, options).ast : parser.parse(text, options);
  };
}

/** 磁盘上某个文件的模块信息(按 mtime 缓存);读不到 / 解析失败返回 null。 */
function loadModuleInfo(file, parse) {
  let mtimeMs;
  try {
    mtimeMs = fs.statSync(file).mtimeMs;
  } catch {
    return null;
  }
  const cached = moduleCache.get(file);
  if (cached && cached.mtimeMs === mtimeMs) return cached.info;
  let info = null;
  try {
    const text = fs.readFileSync(file, "utf8");
    info = collectModuleInfo(parse(text, file), text);
  } catch {
    info = null;
  }
  moduleCache.set(file, { mtimeMs, info });
  return info;
}

/** 元素名是否就是基础字段名:单段基础名按任一段匹配(`Ui.Field`、`Field.Group`),多段(`Form.Item`)按整体 / 后缀匹配。 */
function matchesBase(name, base) {
  const parts = name.split(".");
  return base.some((item) => (item.includes(".") ? name === item || name.endsWith(`.${item}`) : parts.includes(item)));
}

/**
 * 字段判定器(一个文件一个):`base` 是视为 Field 的基础名;跨文件的模块信息走全局缓存,判定结果只在本次 lint 内记忆。
 * loadModule(fromModule, source) -> { file, info } | null。
 */
function createResolver(base, loadModule) {
  const memo = new Map();

  function rootIsField(module, name, trail) {
    if (matchesBase(name, base)) return true;
    return !name.includes(".") && isLocalField(module, name, trail);
  }

  function isLocalField(module, name, trail) {
    if (matchesBase(name, base)) return true;
    const key = `${module.file}\0${name}`;
    if (memo.has(key)) return memo.get(key);
    if (trail.has(key)) return false;
    trail.add(key);
    const result = computeLocal(module, name, trail);
    trail.delete(key);
    memo.set(key, result);
    return result;
  }

  function computeLocal(module, name, trail) {
    const component = module.info.components.get(name);
    if (component) return componentIsField(module, component, trail);
    return importIsField(module, name, trail);
  }

  function componentIsField(module, component, trail) {
    if (component.tagged) return true;
    if (component.alias) return isLocalField(module, component.alias, trail);
    return component.roots !== undefined && component.roots.length > 0 && component.roots.every((root) => root !== null && rootIsField(module, root, trail));
  }

  function importIsField(module, name, trail) {
    const imported = module.info.imports.get(name);
    if (!imported) return false;
    if (module.info.taggedImports.has(name)) return true;
    if (imported.imported === NAMESPACE) return false;
    if (matchesBase(imported.imported, base)) return true;
    const target = loadModule(module, imported.source);
    return target !== null && isExportedField(target, imported.imported, trail, 0);
  }

  function isExportedField(module, exported, trail, depth) {
    if (depth > MAX_FORWARD_DEPTH) return false;
    const local = module.info.exports.get(exported);
    if (local !== undefined) return isLocalField(module, local, trail);
    for (const forward of module.info.reexports) {
      if (forward.exported !== exported) continue;
      const target = loadModule(module, forward.source);
      if (target && isExportedField(target, forward.imported, trail, depth + 1)) return true;
    }
    if (exported === "default") return false;
    return module.info.stars.some((source) => {
      const target = loadModule(module, source);
      return target !== null && isExportedField(target, exported, trail, depth + 1);
    });
  }

  /** `<Ns.Item>`:`Ns` 是 `import * as Ns from …` 时,看那个模块的 `Item` 导出;整条 import 前有标记则全算。 */
  function isMemberField(module, namespace, member) {
    const imported = module.info.imports.get(namespace);
    if (imported?.imported !== NAMESPACE) return false;
    if (module.info.taggedImports.has(namespace)) return true;
    const target = loadModule(module, imported.source);
    return target !== null && isExportedField(target, member, new Set(), 0);
  }

  return { isLocalField: (module, name) => isLocalField(module, name, new Set()), isMemberField };
}

/**
 * 当前文件的字段判定器。`isField(name)` 的 name 是 JSX 元素名原文(`Field`、`Ui.Field`、`MoneyField`);
 * 当前文件的组件信息在第一次需要时才从 `sourceCode.ast` 采集。
 */
export function createFieldDetector(context, { base }) {
  const sourceCode = context.sourceCode ?? context.getSourceCode();
  const file = context.filename ?? context.getFilename();
  const parse = parserFromContext(context);
  let current;
  const currentModule = () => {
    current ??= { file, info: collectModuleInfo(sourceCode.ast, sourceCode.text) };
    return current;
  };
  const loadModule = (from, source) => {
    const target = parse ? resolveModuleFile(from.file, source) : null;
    const info = target ? loadModuleInfo(target, parse) : null;
    return info ? { file: target, info } : null;
  };
  const resolver = createResolver(base, loadModule);
  return {
    isField(name) {
      if (!name) return false;
      if (matchesBase(name, base)) return true;
      const dot = name.indexOf(".");
      if (dot < 0) return resolver.isLocalField(currentModule(), name);
      return resolver.isMemberField(currentModule(), name.slice(0, dot), name.slice(name.lastIndexOf(".") + 1));
    },
  };
}
