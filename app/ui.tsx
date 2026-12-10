"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { perform, setLocale, type Result } from "./actions";
import { feedback, translator, type Locale } from "@/lib/locale-client";

export function Language({ language }: { language: Locale }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <button type="button" className="language" disabled={pending} onClick={() => start(async () => {
    await setLocale(language === "en" ? "zh-CN" : "en");
    router.refresh();
  })} aria-label={language === "en" ? "切换至中文" : "Switch to English"}>
    <span className={language === "zh-CN" ? "chosen" : ""}>中文</span> / <span className={language === "en" ? "chosen" : ""}>EN</span>
  </button>;
}

export function ActionForm({ command, language, children, label, inline, confirm, disabled, terms, resetOnSuccess }: {
  command: string; language: Locale; children?: ReactNode; label: string; inline?: boolean; confirm?: string; disabled?: boolean;
  terms?: { version: string; content: ReactNode };
  resetOnSuccess?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<Result>();
  const [pending, start] = useTransition();
  const t = translator(language);
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const proposed = useRef<FormData | null>(null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    if (confirm && !window.confirm(confirm)) return;
    const data = new FormData(element, (event.nativeEvent as SubmitEvent).submitter);
    if (terms) {
      proposed.current = data;
      dialog.current?.showModal();
      return;
    }
    send(data);
  }
  function send(data: FormData) {
    start(async () => {
      try {
        const next = await perform(command, data);
        setState(next);
        if (resetOnSuccess && next.code === "ok") form.current?.reset();
        if (next.url) router.push(next.url);
        else if (!next.suggestion) router.refresh();
      } catch {
        setState({ code: "server" });
      }
    });
  }
  const message = state?.code ? feedback[state.code as keyof typeof feedback] ?? feedback.invalid : undefined;
  return <form ref={form} className={inline ? "inline-form" : "action-form"} onSubmit={submit}>
    {children}
    {terms && <dialog ref={dialog} className="terms-dialog" aria-label={t("寄卖条款", "Consignment terms")}>
      {terms.content}
      <div className="actions">
        <button type="button" className="button secondary" onClick={() => dialog.current?.close()}>{t("返回修改", "Go back")}</button>
        <button type="button" className="button" onClick={() => {
          const data = proposed.current;
          if (!data) return;
          proposed.current = null;
          data.set("termsVersion", terms.version);
          dialog.current?.close();
          send(data);
        }}>{t("同意条款并提交", "Agree and submit")}</button>
      </div>
    </dialog>}
    <button className={inline ? "button small secondary" : "button"} type="submit" disabled={pending || disabled}>{pending ? t("处理中…", "Working…") : label}</button>
    {message && <span role={state?.code === "ok" ? "status" : "alert"} className={state?.code === "ok" ? "success" : "error"}>{t(...message)}</span>}
    {state?.suggestion && <Suggestion value={state} language={language} />}
  </form>;
}
function Suggestion({ value, language }: { value: Result; language: Locale }) {
  const t = translator(language);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  return <section className="inset">
    <strong>{t("AI 建议 · 请人工核对", "AI suggestion · review required")}</strong>
    <dl>{Object.entries(value.suggestion ?? {}).map(([key, data]) => <div key={key}>
      <dt>{suggestionLabels[key] ? t(...suggestionLabels[key]) : key}</dt>
      <dd>{Array.isArray(data) ? data.join(" · ") || "—" : key === "paidFen" && typeof data === "number" ? "¥" + (data / 100).toFixed(2) : String(data ?? t("未知", "Unknown"))}</dd>
    </div>)}</dl>
    <label>{t("人工更正", "Human correction")}<textarea name="aiCorrection" maxLength={3000} /></label>
    <button type="button" className="button small secondary" disabled={pending} onClick={event => {
      const note = event.currentTarget.form?.elements.namedItem("aiCorrection") as HTMLTextAreaElement | null;
      const fd = new FormData();
      fd.set("target", value.recordId ?? "");
      fd.set("note", note?.value ?? "");
      start(async () => {
        try {
          const result = await perform("correction", fd);
          setSaved(result.code === "ok");
          setFailed(result.code !== "ok");
        } catch { setFailed(true); }
      });
    }}>{t("保存更正记录", "Save correction")}</button>
    {saved && <p role="status">{t("已保存。请将核对后的信息填写到正式表单。", "Saved. Enter the verified details in the submission form.")}</p>}
    {failed && <p role="alert">{t("无法保存更正。", "The correction could not be saved.")}</p>}
  </section>;
}
const suggestionLabels: Record<string, [string, string]> = {
  titleZh: ["中文名称", "Chinese title"], titleEn: ["英文名称", "English title"], descriptionZh: ["中文描述", "Chinese description"],
  descriptionEn: ["英文描述", "English description"], categoryName: ["品类", "Category"], typeName: ["商品类型", "Product type"], brand: ["品牌", "Brand"],
  model: ["型号", "Model"], attributes: ["可见属性", "Visible attributes"], defects: ["可见瑕疵", "Visible defects"],
  missing: ["缺失信息", "Missing information"], confirm: ["待核对", "To confirm"], product: ["商品", "Product"],
  specifications: ["规格", "Specifications"], platform: ["平台", "Platform"], purchaseDate: ["购买日期", "Purchase date"],
  paidFen: ["实付金额", "Paid amount"]
};

export function SellingFields({ language, categories }: { language: Locale; categories: { id: string; zh: string; en: string }[] }) {
  const [count, setCount] = useState(1);
  const t = translator(language);
  return <>
    <input type="hidden" name="count" value={count} />
    {Array.from({ length: count }, (_, i) => <fieldset key={i}>
      <legend>{t("商品", "Item")} {i + 1}</legend>
      <div className="fields">
        <label>{t("中文商品名称", "Chinese item title")}<input name={i + ".titleZh"} required maxLength={160} /></label>
        <label>{t("英文商品名称（可选）", "English item title (optional)")}<input name={i + ".titleEn"} maxLength={160} /></label>
        <label>{t("品类", "Category")}<select aria-label={t("品类", "Category")} name={i + ".categoryId"} required defaultValue="">
          <option value="" disabled>{t("请选择", "Select")}</option>
          {categories.map(category => <option key={category.id} value={category.id}>{t(category.zh, category.en)}</option>)}
        </select></label>
        <label>{t("商品类型", "Product type")}<input name={i + ".typeName"} required maxLength={160}
          placeholder={t("例如：显示器", "e.g. Monitor")} /></label>
        <label>{t("自评成色", "Reported condition")}<select name={i + ".condition"}><option value="GOOD">{t("良好", "Good")}</option><option value="LIKE_NEW">{t("近全新", "Like new")}</option><option value="FAIR">{t("尚可", "Fair")}</option></select></label>
        <label>{t("商品照片（最多 4 张）", "Item photos (up to 4)")}<input type="file" accept="image/png,image/jpeg,image/webp" name={i + ".photos"} multiple required /></label>
        <label>{t("品牌", "Brand")}<input name={i + ".brand"} maxLength={160} /></label>
        <label>{t("型号", "Model")}<input name={i + ".model"} maxLength={160} /></label>
        <label>{t("规格", "Specifications")}<input name={i + ".specifications"} maxLength={500} /></label>
        <label>{t("购入价格（元）", "Purchase price (¥)")}<input type="number" min="0" step=".01" inputMode="decimal" name={i + ".originalPrice"} /></label>
        <label>{t("购买日期", "Purchase date")}<input type="date" name={i + ".purchaseDate"} /></label>
        <label>{t("使用时长（月）", "Months of use")}<input type="number" min="0" name={i + ".usageMonths"} /></label>
        <label>{t("期望售价（元）", "Expected price (¥)")}<input type="number" min="0" step=".01" inputMode="decimal" name={i + ".expectedPrice"} /></label>
        <label>{t("购入凭证（私密，可选）", "Purchase evidence (private, optional)")}<input type="file" accept="image/png,image/jpeg,image/webp" name={i + ".receipt"} /></label>
        <label>{t("已知瑕疵", "Known defects")}<textarea name={i + ".defects"} /></label>
        <label>{t("描述", "Description")}<textarea name={i + ".descriptionZh"} /></label>
      </div>
    </fieldset>)}
    <div className="actions">
      <button type="button" className="button small secondary" disabled={count >= 5} onClick={() => setCount(count + 1)}>{t("添加一件商品", "Add another item")}</button>
      {count > 1 && <button type="button" className="button small secondary" onClick={() => setCount(count - 1)}>{t("移除最后一件", "Remove last item")}</button>}
    </div>
  </>;
}
