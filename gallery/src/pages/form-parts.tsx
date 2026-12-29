import {
  Button,
  Field,
  Form,
  FormErrorSummary,
  FormFooter,
  FormLayout,
  FormSection,
  Input,
  Select,
  useFormGuard,
  focusFieldById,
  useLeaveConfirmation,
  type FormErrorSummaryItem,
} from "@easy-enterprise/ui";
import { useState } from "react";

/* 表单页的交互演示:校验汇总 + 离开确认。拆出来让 form.tsx 保持短小。 */

interface ContractDraft {
  code: string;
  customer: string;
  amount: string;
}

const EMPTY_DRAFT: ContractDraft = { code: "", customer: "", amount: "" };

/** 汇总条目 + 它对应的控件 id(行内错误按 id 找)。 */
type DraftError = FormErrorSummaryItem & { fieldId: string };

function draftError(fieldId: string, message: string): DraftError {
  return { fieldId, message, onSelect: (reduced) => focusFieldById(fieldId, reduced) };
}

function validate(draft: ContractDraft): DraftError[] {
  const errors: DraftError[] = [];
  if (!draft.code) errors.push(draftError("gallery-form-code", "请填写合同编号"));
  if (!draft.customer) errors.push(draftError("gallery-form-customer", "请填写客户名称"));
  if (draft.amount && Number.isNaN(Number(draft.amount))) errors.push(draftError("gallery-form-amount", "金额须为数字"));
  return errors;
}

function errorOf(errors: readonly DraftError[], fieldId: string): string | undefined {
  return errors.find((item) => item.fieldId === fieldId)?.message;
}

/** 提交后才显示错误;改动即视为脏,离开(「返回列表」)时弹确认。 */
export function ValidatedForm() {
  const [draft, setDraft] = useState<ContractDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<DraftError[]>([]);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const dirty = draft.code !== "" || draft.customer !== "" || draft.amount !== "";
  const guard = useFormGuard({ dirty });
  const { confirmLeave } = useLeaveConfirmation();
  const update = (key: keyof ContractDraft) => (value: string) => setDraft((prev) => ({ ...prev, [key]: value }));

  function submit() {
    const next = validate(draft);
    setErrors(next);
    if (next.length === 0) {
      setDraft(EMPTY_DRAFT);
      setSavedAt("已保存");
    }
  }

  async function leave() {
    if (await confirmLeave()) setSavedAt("已返回列表");
  }

  return (
    <Form onSubmit={submit} testId="gallery-form-validated">
      <FormSection title="合同信息" surface="card">
        <FormErrorSummary title="请修正以下问题" errors={errors} />
        <Field label="合同编号" required htmlFor="gallery-form-code" error={errorOf(errors, "gallery-form-code")}>
          <Input id="gallery-form-code" value={draft.code} onChange={(event) => update("code")(event.target.value)} />
        </Field>
        <Field label="客户名称" required htmlFor="gallery-form-customer" error={errorOf(errors, "gallery-form-customer")}>
          <Input id="gallery-form-customer" value={draft.customer} onChange={(event) => update("customer")(event.target.value)} />
        </Field>
        <Field label="金额" hint="元" htmlFor="gallery-form-amount" error={errorOf(errors, "gallery-form-amount")}>
          <Input id="gallery-form-amount" inputMode="decimal" value={draft.amount} onChange={(event) => update("amount")(event.target.value)} />
        </Field>
        <FormFooter placement="card" align="between">
          <span className="text-caption text-ink-faint">{savedAt ?? (dirty ? "有未保存的修改" : "")}</span>
          <div className="flex gap-2">
            <Button variant="ghost" type="button" onClick={() => void leave()}>
              返回列表
            </Button>
            <Button variant="primary" type="submit" disabled={!guard.canSubmit} blockedReason={guard.blockedReason}>
              保存
            </Button>
          </div>
        </FormFooter>
      </FormSection>
    </Form>
  );
}

/** 页面级页脚:贴在工作区底部,长表单滚动时始终可见。 */
export function PageFooterForm() {
  const [busy, setBusy] = useState(false);
  function submit() {
    setBusy(true);
    window.setTimeout(() => setBusy(false), 800);
  }
  return (
    <Form onSubmit={submit} busy={busy} testId="gallery-form-page-footer">
      <FormSection title="收款信息" description="页脚 placement=page。">
        <Field label="收款方式">
          <Select defaultValue="bank">
            <option value="bank">银行转账</option>
            <option value="bill">承兑汇票</option>
          </Select>
        </Field>
        <Field label="开户行">
          <Input defaultValue="华东分行营业部" />
        </Field>
      </FormSection>
      <FormFooter placement="page">
        <Button variant="ghost" type="button">
          取消
        </Button>
        <Button variant="primary" type="submit" busy={busy}>
          提交
        </Button>
      </FormFooter>
    </Form>
  );
}

/** FormLayout 自带操作条:`footer` 里只放按钮,吸底条由布局渲染;紧凑外壳里同样停在底栏上方。 */
export function LayoutFooterForm() {
  const [busy, setBusy] = useState(false);
  function submit() {
    setBusy(true);
    window.setTimeout(() => setBusy(false), 800);
  }
  return (
    <Form onSubmit={submit} busy={busy} testId="gallery-form-layout-footer">
      <FormLayout
        testId="gallery-form-layout-footer-layout"
        footer={
          <>
            <Button variant="ghost" type="button">
              取消
            </Button>
            <Button variant="primary" type="submit" busy={busy}>
              保存
            </Button>
          </>
        }
      >
        <Field label="联系人">
          <Input defaultValue="张三" />
        </Field>
        <Field label="电话">
          <Input defaultValue="010-0000-0000" />
        </Field>
      </FormLayout>
    </Form>
  );
}
