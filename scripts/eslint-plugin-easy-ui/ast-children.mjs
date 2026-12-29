// 语法树通用小工具:一个节点的所有子节点(跳过 `parent` 回指)。字段识别与刷新遮罩两处的子树扫描共用。

function isNode(value) {
  return value !== null && typeof value === "object" && typeof value.type === "string";
}

/** 节点的全部直接子节点(数组属性展开,非节点的值忽略)。 */
export function childNodes(node) {
  const out = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === "parent" || !value || typeof value !== "object") continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      if (isNode(item)) out.push(item);
    }
  }
  return out;
}
