import { createDemoIdentity, createDemoServer, DemoHttpError, paginate, type DemoRoute } from "@easy-enterprise/ui/demo";

import { CUSTOMERS } from "./entity-picker-parts";

/*
 * 演示层陈列页的身份与接口:三个虚构角色,两条只读路由。
 * 销售只看到自己名下的客户,主管 / 财务看到全部 —— 切换身份后再请求一次即可看出差别。
 */

export type DemoRole = "sales" | "manager" | "finance";

export const IDENTITY = createDemoIdentity<DemoRole>({
  storageKey: "gallery.demo-role",
  defaultRole: "sales",
  roles: [
    { key: "sales", label: "销售", description: "华东一组 · 王小明" },
    { key: "manager", label: "主管", description: "销售部 · 张三" },
    { key: "finance", label: "财务", description: "财务部 · 李娜" },
  ],
});

const SALES_OWNER = "王小明";
const OWNERS = [SALES_OWNER, "赵磊", "陈静"] as const;

const ROWS = CUSTOMERS.map((item, index) => ({
  id: item.id,
  name: item.name,
  code: item.code,
  region: item.region,
  owner: OWNERS[index % OWNERS.length] ?? SALES_OWNER,
}));

function visibleTo(role: DemoRole) {
  return role === "sales" ? ROWS.filter((row) => row.owner === SALES_OWNER) : ROWS;
}

const ROUTES: readonly DemoRoute<DemoRole>[] = [
  ["GET", "/customers", (ctx) => paginate(visibleTo(ctx.role), ctx.query, { defaultSize: 5 })],
  [
    "GET",
    "/customers/:id",
    (ctx) => {
      const row = visibleTo(ctx.role).find((item) => item.id === ctx.params.id);
      if (!row) throw new DemoHttpError(404, "客户不存在或无权查看");
      return row;
    },
  ],
];

export const SERVER = createDemoServer<DemoRole>({
  routes: ROUTES,
  role: () => IDENTITY.current(),
  basePath: "/api",
  latency: { readMs: [200, 360] },
});

export const REQUESTS = [
  { key: "list", label: "客户列表", url: "/api/customers?page=1&pageSize=5" },
  { key: "page-2", label: "第 2 页", url: "/api/customers?page=2&pageSize=5" },
  { key: "detail", label: "客户详情", url: "/api/customers/c-002" },
  { key: "missing", label: "不存在的客户", url: "/api/customers/c-999" },
] as const;
