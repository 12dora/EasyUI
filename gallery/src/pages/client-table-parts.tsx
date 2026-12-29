import { Badge } from "@easy-enterprise/ui";
import { actionsColumn, clientSearchColumn, filterColumn, withClientSort, type MobileColumn, type TableQueryState } from "@easy-enterprise/ui/table";
import { useMemo } from "react";

import { TABLE_LABELS } from "./data-table-parts";

/*
 * ClientTable 页的演示数据:内存里的成员名录。姓名列走 clientSearchColumn + subject,
 * 「wxm」「wangxiaoming」「小明」都能搜到王小明。
 */

export interface Member {
  id: string;
  name: string;
  namePinyin: string;
  namePinyinInitials: string;
  department: string;
  title: string;
  joinedAt: string;
  active: boolean;
}

const PEOPLE: ReadonlyArray<readonly [string, string, string]> = [
  ["王小明", "wangxiaoming", "wxm"],
  ["张三", "zhangsan", "zs"],
  ["李娜", "lina", "ln"],
  ["赵磊", "zhaolei", "zl"],
  ["陈静", "chenjing", "cj"],
  ["刘洋", "liuyang", "ly"],
  ["周敏", "zhoumin", "zm"],
  ["孙浩", "sunhao", "sh"],
  ["吴倩", "wuqian", "wq"],
  ["郑凯", "zhengkai", "zk"],
  ["冯雪", "fengxue", "fx"],
  ["何军", "hejun", "hj"],
];

export const DEPARTMENTS = ["销售部", "财务部", "研发部", "客服部"] as const;
const TITLES = ["经理", "专员", "主管", "工程师"];

function memberAt(index: number): Member {
  const [name, namePinyin, namePinyinInitials] = PEOPLE[index % PEOPLE.length] ?? ["", "", ""];
  const suffix = index < PEOPLE.length ? "" : String(Math.floor(index / PEOPLE.length) + 1);
  return {
    id: `m-${index + 1}`,
    name: `${name}${suffix}`,
    namePinyin,
    namePinyinInitials,
    department: DEPARTMENTS[index % DEPARTMENTS.length] ?? "",
    title: TITLES[(index * 3) % TITLES.length] ?? "",
    joinedAt: `20${18 + (index % 8)}-${String((index % 12) + 1).padStart(2, "0")}-15`,
    active: index % 7 !== 3,
  };
}

export const MEMBERS: readonly Member[] = Array.from({ length: 28 }, (_, index) => memberAt(index));

export interface MemberFilters {
  keyword: string;
  departments: readonly string[];
}

export const NO_MEMBER_FILTERS: MemberFilters = { keyword: "", departments: [] };

const DEPARTMENT_OPTIONS = DEPARTMENTS.map((value) => ({ text: value, value }));

/** 部门筛选的受控状态:卡片工具条也从列上的 filteredValue 读当前值。 */
function departmentState(departments: readonly string[]): TableQueryState {
  return { filters: { department: [...departments] }, q: "", sort: null, page: 1, pageSize: 0 };
}

/** 头部检索与部门筛选都由 antd 在本地完成(onFilter);条件本身是调用方持有的状态。 */
export function useMemberColumns({ keyword, departments }: MemberFilters): MobileColumn<Member>[] {
  return useMemo<MobileColumn<Member>[]>(
    () => [
      clientSearchColumn<Member>(
        { title: "姓名", dataIndex: "name", mobile: "title", width: 120 },
        { param: "q", value: keyword, labels: TABLE_LABELS, placeholder: "姓名或拼音", subject: (row) => row },
      ),
      {
        ...filterColumn<Member>(
          { title: "部门", dataIndex: "department", width: 104 },
          { param: "department", query: departmentState(departments), options: DEPARTMENT_OPTIONS, multiple: true, labels: TABLE_LABELS },
        ),
        onFilter: (value, row) => row.department === value,
      },
      { title: "职务", dataIndex: "title", width: 96 },
      withClientSort<Member>({ title: "入职日期", dataIndex: "joinedAt", width: 120 }, (a, b) => a.joinedAt.localeCompare(b.joinedAt)),
      {
        title: "状态",
        dataIndex: "active",
        width: 88,
        render: (active: boolean) => (active ? <Badge tone="success">在职</Badge> : <Badge tone="muted">已停用</Badge>),
      },
      actionsColumn<Member>({ title: "操作" }, { width: 88, items: () => [{ key: "edit", label: "编辑" }] }),
    ],
    [departments, keyword],
  );
}

/** onFilters 的结果(没选的列给空数组)→ 调用方的筛选状态。 */
export function memberFiltersOf(filters: Record<string, string[]>): MemberFilters {
  return { keyword: filters.q?.[0] ?? "", departments: filters.department ?? [] };
}
