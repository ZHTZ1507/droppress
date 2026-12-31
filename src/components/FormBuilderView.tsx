import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  Download,
  Eye,
  FileCode2,
  Plus,
  Send,
  Star,
  Table2,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CopyToolLinkButton } from './CopyToolLinkButton';
import { fmt, type SupportedLocale } from '../lib/i18n';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import { UX_LOCALES } from '../lib/uxLocales';
import { triggerDownload } from '../lib/zipExporter';

interface FormBuilderViewProps {
  locale?: SupportedLocale;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
}

type FieldType = 'text' | 'choice' | 'rating' | 'checkbox';
type FormTab = 'build' | 'preview' | 'responses';

interface FormField {
  id: string;
  type: FieldType;
  label: string;
  required: boolean;
  options: string[];
}

interface FormSubmission {
  id: string;
  submittedAt: string;
  answers: Record<string, string | number | boolean>;
}

const SCHEMA_KEY = 'droppress.forms.schema.v1';
const RESPONSES_KEY = 'droppress.forms.responses.v1';

const DEFAULT_FIELDS: FormField[] = [
  { id: 'f-1', type: 'text', label: 'Your Name or Team', required: true, options: [] },
  {
    id: 'f-2',
    type: 'choice',
    label: 'Favorite DropPress Tool',
    required: true,
    options: ['Media Studio', 'PDF Toolkit', 'Photo & Design', 'Workspace Hub'],
  },
  { id: 'f-3', type: 'rating', label: 'Speed & Offline Experience', required: true, options: [] },
  { id: 'f-4', type: 'checkbox', label: 'Want offline desktop updates?', required: false, options: [] },
];

export function FormBuilderView({ locale = 'en', onNotify }: FormBuilderViewProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const u = UX_LOCALES[locale];
  const [tab, setTab] = useState<FormTab>('build');
  const [formTitle, setFormTitle] = useState('Beta Product Feedback Survey');
  const [fields, setFields] = useState<FormField[]>(() => {
    try {
      const raw = window.localStorage.getItem(SCHEMA_KEY);
      if (raw) return (JSON.parse(raw) as { fields?: FormField[] }).fields || DEFAULT_FIELDS;
    } catch {
      // ignore
    }
    return DEFAULT_FIELDS;
  });

  const [responses, setResponses] = useState<FormSubmission[]>(() => {
    try {
      const raw = window.localStorage.getItem(RESPONSES_KEY);
      if (raw) return JSON.parse(raw) as FormSubmission[];
    } catch {
      // ignore
    }
    return [];
  });

  const [draftAnswers, setDraftAnswers] = useState<Record<string, string | number | boolean>>({});

  useEffect(() => {
    try {
      window.localStorage.setItem(SCHEMA_KEY, JSON.stringify({ title: formTitle, fields }));
    } catch {
      // ignore
    }
  }, [fields, formTitle]);

  useEffect(() => {
    try {
      window.localStorage.setItem(RESPONSES_KEY, JSON.stringify(responses));
    } catch {
      // ignore
    }
  }, [responses]);

  const moveField = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= fields.length) return;
    setFields((p) => {
      const copy = [...p];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const addField = (type: FieldType) => {
    setFields((p) => [
      ...p,
      {
        id: `f-${Date.now().toString(36)}`,
        type,
        label:
          type === 'text'
            ? s.formBlockText
            : type === 'choice'
              ? s.formBlockChoice
              : type === 'rating'
                ? s.formBlockRating
                : s.formBlockCheckbox,
        required: false,
        options: type === 'choice' ? ['A', 'B', 'C'] : [],
      },
    ]);
  };

  const handleSubmitPreview = (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of fields) {
      if (f.required && (draftAnswers[f.id] === undefined || draftAnswers[f.id] === '')) {
        onNotify('error', fmt(s.formFillRequiredToast, { label: f.label }));
        return;
      }
    }
    const sub: FormSubmission = {
      id: `sub-${Date.now().toString(36)}`,
      submittedAt: new Date().toLocaleString(),
      answers: { ...draftAnswers },
    };
    setResponses((p) => [sub, ...p]);
    setDraftAnswers({});
    onNotify('success', s.formSubmittedToast);
    setTab('responses');
  };

  const handleExportCsv = () => {
    if (responses.length === 0) {
      onNotify('info', s.formNoResponses);
      return;
    }
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [s.formColSubmitted, ...fields.map((f) => f.label)];
    const rows = responses.map((r) => [
      esc(r.submittedAt),
      ...fields.map((f) => esc(r.answers[f.id] ?? '')),
    ]);
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'droppress-survey-responses.csv');
    window.setTimeout(() => URL.revokeObjectURL(url), 6000);
    onNotify('success', fmt(s.formExportCsvToast, { n: responses.length }));
  };

  const handleExportHtmlForm = () => {
    const safeTitle = formTitle.replace(/</g, '&lt;');
    const fieldHtml = fields
      .map((f) => {
        const lbl = f.label.replace(/</g, '&lt;');
        if (f.type === 'text') {
          return `<label style="display:block;margin-bottom:14px"><div>${lbl}</div><input name="${f.id}" ${f.required ? 'required' : ''} style="width:100%;padding:8px;margin-top:6px;border-radius:6px;border:1px solid #334155;background:#0f172a;color:#fff" /></label>`;
        }
        if (f.type === 'choice') {
          const opts = f.options
            .map((o) => `<option value="${o.replace(/"/g, '&quot;')}">${o.replace(/</g, '&lt;')}</option>`)
            .join('');
          return `<label style="display:block;margin-bottom:14px"><div>${lbl}</div><select name="${f.id}" style="width:100%;padding:8px;margin-top:6px;border-radius:6px;border:1px solid #334155;background:#0f172a;color:#fff">${opts}</select></label>`;
        }
        if (f.type === 'rating') {
          return `<label style="display:block;margin-bottom:14px"><div>${lbl} (1-5)</div><input type="number" min="1" max="5" value="5" name="${f.id}" style="width:80px;padding:8px;margin-top:6px;border-radius:6px;border:1px solid #334155;background:#0f172a;color:#fff" /></label>`;
        }
        return `<label style="display:flex;gap:8px;align-items:center;margin-bottom:14px"><input type="checkbox" name="${f.id}" /><span>${lbl}</span></label>`;
      })
      .join('');

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title></head><body style="margin:0;padding:40px 16px;font-family:system-ui,sans-serif;background:#090d16;color:#f8fafc"><form onsubmit="event.preventDefault();" style="max-width:560px;margin:0 auto;background:#111827;padding:24px;border-radius:14px;border:1px solid #1e293b"><h2>${safeTitle}</h2>${fieldHtml}<button type="submit" style="padding:10px 18px;border:none;border-radius:8px;background:#06b6d4;color:#082f49;font-weight:700;cursor:pointer">${s.formSubmitBtn}</button></form></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'droppress-form.html');
    window.setTimeout(() => URL.revokeObjectURL(url), 6000);
    onNotify('success', s.formExportHtmlToast);
  };

  const fieldTypeLabel = (ft: FieldType) =>
    ft === 'text'
      ? s.formBlockText
      : ft === 'choice'
        ? s.formBlockChoice
        : ft === 'rating'
          ? s.formBlockRating
          : s.formBlockCheckbox;

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-transparent p-4 pb-20 sm:p-7 lg:pb-8">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#EEF0F4]">
              {s.formTitle}
            </h1>
            <p className="mt-1 text-[13px] text-[#98A2B3]">{u.formSimpleHint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CopyToolLinkButton tool="forms" compact onNotify={onNotify} />
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#12151A] p-1">
            <button
              type="button"
              onClick={() => setTab('build')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-[12px] font-medium sm:min-h-[32px] ${
                tab === 'build' ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" /> {s.formTabBuild}
            </button>
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-[12px] font-medium sm:min-h-[32px] ${
                tab === 'preview' ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" /> {s.formTabPreview}
            </button>
            <button
              type="button"
              onClick={() => setTab('responses')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-[12px] font-medium sm:min-h-[32px] ${
                tab === 'responses' ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" /> {fmt(s.formTabResponses, { n: responses.length })}
            </button>
            </div>
          </div>
        </div>

        {tab === 'build' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_280px]">
            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                aria-label={s.formTitle}
                className="w-full border-b border-white/[0.08] bg-transparent pb-2 font-display text-[18px] font-semibold text-[#EEF0F4] focus:outline-none"
              />
              {fields.map((field, idx) => (
                <div
                  key={field.id}
                  className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0B0D10] p-3.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num rounded bg-white/[0.06] px-2 py-0.5 text-[10.5px] uppercase text-[#93C5FD]">
                      {fieldTypeLabel(field.type)}
                    </span>
                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) => {
                        const lbl = e.target.value;
                        setFields((p) => p.map((x) => (x.id === field.id ? { ...x, label: lbl } : x)));
                      }}
                      className="h-8 min-w-[180px] flex-1 rounded border border-white/[0.1] bg-[#12151A] px-2.5 text-[12.5px] text-[#EEF0F4]"
                    />
                    <label className="flex items-center gap-1 text-[11.5px] text-[#98A2B3]">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={() =>
                          setFields((p) =>
                            p.map((x) => (x.id === field.id ? { ...x, required: !x.required } : x))
                          )
                        }
                      />
                      {s.formRequired}
                    </label>
                    <button
                      type="button"
                      onClick={() => moveField(idx, -1)}
                      aria-label="↑"
                      className="p-1 text-[#8B95A7] hover:text-[#EEF0F4]"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveField(idx, 1)}
                      aria-label="↓"
                      className="p-1 text-[#8B95A7] hover:text-[#EEF0F4]"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFields((p) => p.filter((x) => x.id !== field.id))}
                      aria-label={s.designRemoveEl}
                      className="p-1 text-[#8B95A7] hover:text-[#F87171]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {field.type === 'choice' && (
                    <input
                      type="text"
                      value={field.options.join(', ')}
                      onChange={(e) => {
                        const opts = e.target.value
                          .split(',')
                          .map((val) => val.trim())
                          .filter(Boolean);
                        setFields((p) => p.map((x) => (x.id === field.id ? { ...x, options: opts } : x)));
                      }}
                      placeholder={s.formOptionsPh}
                      className="h-8 w-full rounded border border-white/[0.08] bg-[#12151A] px-2.5 text-[11.5px] text-[#CBD2DC]"
                    />
                  )}
                </div>
              ))}
            </div>

            <aside className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
              <span className="text-[12.5px] font-semibold text-[#EEF0F4]">{s.formAddBlock}</span>
              {(
                [
                  ['text', s.formBlockText],
                  ['choice', s.formBlockChoice],
                  ['rating', s.formBlockRating],
                  ['checkbox', s.formBlockCheckbox],
                ] as const
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => addField(type)}
                  className="dp-surface-btn inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[12.5px] font-medium"
                >
                  <Plus className="h-3.5 w-3.5 text-[#60A5FA]" /> {label}
                </button>
              ))}

              <hr className="my-1 border-white/[0.07]" />
              <button
                type="button"
                onClick={handleExportHtmlForm}
                className="dp-accent-btn inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-semibold"
              >
                <FileCode2 className="h-4 w-4" /> {s.formExportHtml}
              </button>
            </aside>
          </div>
        )}

        {tab === 'preview' && (
          <form
            onSubmit={handleSubmitPreview}
            className="mx-auto w-full max-w-2xl space-y-5 rounded-xl border border-white/[0.08] bg-[#12151A] p-6"
          >
            <h2 className="font-display text-[20px] font-semibold text-[#EEF0F4]">{formTitle}</h2>
            {fields.map((f) => (
              <div key={f.id} className="space-y-2">
                <label className="block text-[13px] font-medium text-[#EEF0F4]">
                  {f.label} {f.required && <span className="text-[#F87171]">*</span>}
                </label>
                {f.type === 'text' && (
                  <input
                    type="text"
                    value={String(draftAnswers[f.id] || '')}
                    onChange={(e) => setDraftAnswers((p) => ({ ...p, [f.id]: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4]"
                  />
                )}
                {f.type === 'choice' && (
                  <div className="flex flex-wrap gap-2">
                    {f.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDraftAnswers((p) => ({ ...p, [f.id]: opt }))}
                        className={`rounded-lg border px-3 py-1.5 text-[12.5px] ${
                          draftAnswers[f.id] === opt
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[#EEF0F4]'
                            : 'border-white/[0.1] bg-[#0B0D10] text-[#CBD2DC]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
                {f.type === 'rating' && (
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setDraftAnswers((p) => ({ ...p, [f.id]: n }))}
                        aria-label={`${n} / 5`}
                        className="p-1"
                      >
                        <Star
                          className={`h-6 w-6 ${
                            Number(draftAnswers[f.id] || 0) >= n
                              ? 'fill-[#FBBF24] text-[#FBBF24]'
                              : 'text-[#667085]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                )}
                {f.type === 'checkbox' && (
                  <label className="flex items-center gap-2 text-[12.5px] text-[#CBD2DC]">
                    <input
                      type="checkbox"
                      checked={Boolean(draftAnswers[f.id])}
                      onChange={(e) => setDraftAnswers((p) => ({ ...p, [f.id]: e.target.checked }))}
                    />
                    {s.formConfirmYes}
                  </label>
                )}
              </div>
            ))}
            <button
              type="submit"
              className="dp-accent-btn inline-flex h-10 items-center gap-2 rounded-lg px-5 text-[13px] font-semibold"
            >
              <Send className="h-4 w-4" /> {s.formSubmitBtn}
            </button>
          </form>
        )}

        {tab === 'responses' && (
          <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#EEF0F4]">
                {fmt(s.formCollectedHeading, { n: responses.length })}
              </h2>
              <div className="flex items-center gap-2">
                {responses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setResponses([])}
                    className="text-[12px] text-[#8B95A7] hover:text-[#F87171]"
                  >
                    {s.formClearAll}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="dp-accent-btn inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12px] font-semibold"
                >
                  <Download className="h-3.5 w-3.5" /> {s.formExportCsv}
                </button>
              </div>
            </div>

            {responses.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#8B95A7]">{s.formNoResponses}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[11px] uppercase text-[#8B95A7]">
                      <th className="py-2 pr-3">{s.formColSubmitted}</th>
                      {fields.map((f) => (
                        <th key={f.id} className="py-2 pr-3">
                          {f.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {responses.map((r) => (
                      <tr key={r.id} className="border-b border-white/[0.05] text-[#EEF0F4]">
                        <td className="font-mono-num py-2 pr-3 text-[#8B95A7]">{r.submittedAt}</td>
                        {fields.map((f) => (
                          <td key={f.id} className="py-2 pr-3">
                            {String(r.answers[f.id] ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
