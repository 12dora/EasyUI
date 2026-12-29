"use client";

import { Field, Switch } from "@easy-enterprise/ui";
import { TreePicker, type TreePickerLoad } from "@easy-enterprise/ui/antd";
import { useEffect, useMemo, useRef, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * TreePicker 陈列页:远程加载与失败重试、拼音过滤、第一层展开、根插槽(单选 null = 全部 / 多选 [] = 全部)、勾选整组、
 * 多选标签响应式收起、宿主自取数据的 loading、受控 open。
 */

interface Dept {
  id: string;
  name: string;
  pinyin: string;
  initials: string;
  children?: Dept[];
}

const DEPTS: Dept[] = [
  {
    id: "sales", name: "销售部", pinyin: "xiaoshoubu", initials: "xsb",
    children: [
      { id: "sales-east", name: "华东区", pinyin: "huadongqu", initials: "hdq" },
      { id: "sales-south", name: "华南区", pinyin: "huananqu", initials: "hnq" },
    ],
  },
  {
    id: "rd", name: "研发部", pinyin: "yanfabu", initials: "yfb",
    children: [
      { id: "rd-fe", name: "前端组", pinyin: "qianduanzu", initials: "qdz" },
      { id: "rd-be", name: "后端组", pinyin: "houduanzu", initials: "hdz" },
    ],
  },
  { id: "hr", name: "人力资源部", pinyin: "renliziyuanbu", initials: "rlzyb" },
];

const getLabel = (d: Dept) => d.name;
const getSubject = (d: Dept) => ({ name: d.name, namePinyin: d.pinyin, namePinyinInitials: d.initials });
const ROOT = { id: "all", label: "全公司" } as const;

function useDeptLoad() {
  const failing = useRef(false);
  const [failed, setFailed] = useState(false);
  const load = useMemo<TreePickerLoad<Dept>>(
    () => () => new Promise((resolve, reject) => setTimeout(() => (failing.current ? reject(new Error("failed")) : resolve(DEPTS)), 400)),
    [],
  );
  const toggle = (next: boolean) => {
    failing.current = next;
    setFailed(next);
  };
  return { load, failed, toggle };
}

function SingleDemo() {
  const { load, failed, toggle } = useDeptLoad();
  const [value, setValue] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  return (
    <Demo title="远程单选" description="支持拼音与首字母检索，加载失败可重试。">
      <div className="ui-stack max-w-md">
        <Switch
          label="模拟加载失败"
          checked={failed}
          onChange={(next: boolean) => {
            toggle(next);
            setKey((k) => k + 1);
          }}
        />
        <Field label="所属部门">
          <TreePicker<Dept> key={key} load={load} getLabel={getLabel} getSubject={getSubject} value={value} onChange={(next) => setValue(next)} testId="dept-single" />
        </Field>
      </div>
    </Demo>
  );
}

function SingleRootDemo() {
  const [value, setValue] = useState<string | null>(null);
  return (
    <Demo title="含全部项单选">
      <div className="ui-stack max-w-md">
        <Field label="统计范围">
          <TreePicker<Dept> root={ROOT} data={DEPTS} getLabel={getLabel} getSubject={getSubject} value={value} onChange={(next) => setValue(next)} testId="dept-single-root" />
        </Field>
      </div>
    </Demo>
  );
}

function CheckableDemo() {
  const [value, setValue] = useState<string[]>([]);
  return (
    <Demo title="多选与整组勾选" description="勾选父节点即选中整组，超出标签自动收起。">
      <div className="ui-stack max-w-md">
        <Field label="适用范围">
          <TreePicker<Dept> multiple checkable root={ROOT} data={DEPTS} getLabel={getLabel} getSubject={getSubject} value={value} onChange={(next) => setValue(next)} testId="dept-checkable" />
        </Field>
      </div>
    </Demo>
  );
}

/** 宿主自己取数(如共享缓存)时传 loading;open / onOpenChange 受控,打开时可重试取数。 */
function HostDataDemo() {
  const [data, setData] = useState<Dept[] | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<string[]>([]);
  useEffect(() => {
    const timer = setTimeout(() => setData(DEPTS), 1200);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Demo title="外部数据">
      <div className="ui-stack max-w-md">
        <Field label="地区">
          <TreePicker<Dept>
            multiple
            root={ROOT}
            data={data ?? []}
            loading={data === undefined}
            open={open}
            onOpenChange={setOpen}
            getLabel={getLabel}
            getSubject={getSubject}
            value={value}
            onChange={(next) => setValue(next)}
            testId="dept-host-data"
          />
        </Field>
      </div>
    </Demo>
  );
}

function StatesDemo() {
  return (
    <Demo title="状态">
      <StateGrid>
        <Variant label="禁用">
          <TreePicker<Dept> data={DEPTS} getLabel={getLabel} value="rd-fe" disabled onChange={() => {}} />
        </Variant>
        <Variant label="出错">
          <Field label="所属部门" error="请选择部门">
            <TreePicker<Dept> data={DEPTS} getLabel={getLabel} onChange={() => {}} />
          </Field>
        </Variant>
        <Variant label="English">
          <TreePicker<Dept> data={DEPTS} locale="en" getLabel={getLabel} onChange={() => {}} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function TreePickerPage() {
  return (
    <div data-gallery-page="tree-picker" className="flex flex-col gap-8">
      <SingleDemo />
      <SingleRootDemo />
      <CheckableDemo />
      <HostDataDemo />
      <StatesDemo />
    </div>
  );
}
