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
    <Demo title="单选 · 远程" description="400ms 加载;试试「qdz」「huadong」。打开「模拟加载失败」后重新挂载看错误与重试。">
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
        <p className="text-caption text-ink-faint">已选:{value ?? "未选择"}</p>
      </div>
    </Demo>
  );
}

function SingleRootDemo() {
  const [value, setValue] = useState<string | null>(null);
  return (
    <Demo title="单选 · 全部" description="root 放「全公司」:选中它回调 null = 全部,value 为 null 时显示「全公司」;清除也回到全部。根 id 不会回传。">
      <div className="ui-stack max-w-md">
        <Field label="统计范围">
          <TreePicker<Dept> root={ROOT} data={DEPTS} getLabel={getLabel} getSubject={getSubject} value={value} onChange={(next) => setValue(next)} testId="dept-single-root" />
        </Field>
        <p className="text-caption text-ink-faint">回调值:{value ?? "null(全部)"}</p>
      </div>
    </Demo>
  );
}

function CheckableDemo() {
  const [value, setValue] = useState<string[]>([]);
  return (
    <Demo title="勾选多选 · 全部" description="勾父节点即整组,值里只留父节点 id;[] = 全部(只有「全公司」打勾,部门都不勾),勾「全公司」回调 [],不会展开成全部子节点 id;全部时勾某个部门即只选它,取消最后一个回到全部。标签放不下时收成「+N」。">
      <div className="ui-stack max-w-md">
        <Field label="适用范围">
          <TreePicker<Dept> multiple checkable root={ROOT} data={DEPTS} getLabel={getLabel} getSubject={getSubject} value={value} onChange={(next) => setValue(next)} testId="dept-checkable" />
        </Field>
        <p className="text-caption text-ink-faint">回调值:{value.length ? value.join("、") : "[](全部)"}</p>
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
    <Demo title="宿主数据 · 受控展开" description="data 由宿主取回,期间传 loading;open / onOpenChange 受控(e2e 可直接打开),面板展开时 Esc 先收面板。">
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
        <p className="text-caption text-ink-faint">面板:{open ? "展开" : "收起"}</p>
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
