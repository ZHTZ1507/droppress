import {
  Calendar,
  Check,
  CheckSquare,
  Copy,
  Download,
  FileText,
  Flame,
  FolderTree,
  KanbanSquare,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildIcsCalendarInvite,
  buildMeetingMarkdown,
  computeCurrentStreak,
  getLastNDaysKeys,
  toIsoDateKey,
  validateImportedKanban,
  type DailyTask,
  type HabitItem,
  type KanbanCard,
  type KanbanColumnId,
  type KanbanPriority,
  type MeetingSlot,
} from '../lib/productivityEngine';
import { TRANSLATIONS, fmt, type SupportedLocale } from '../lib/i18n';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import { triggerDownload } from '../lib/zipExporter';

interface WorkspaceViewProps {
  locale?: SupportedLocale;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
}

type HubTab = 'notes' | 'kanban' | 'habits' | 'scheduler';

interface WikiNotePage {
  id: string;
  parentId: string | null;
  title: string;
  tag: string;
  status: 'Draft' | 'In Review' | 'Published';
  content: string;
  updatedAt: string;
}

const NOTES_KEY = 'droppress.workspace.notes.v1';
const KANBAN_KEY = 'droppress.workspace.kanban.v1';
const HABITS_KEY = 'droppress.workspace.habits.v1';
const TASKS_KEY = 'droppress.workspace.tasks.v1';

const DEFAULT_NOTES: WikiNotePage[] = [
  {
    id: 'n-1',
    parentId: null,
    title: 'Product Launch Handbook',
    tag: 'Roadmap',
    status: 'Published',
    content: '# Launch Milestones\n- Finalize offline compression presets\n- [ ] Verify Web Crypto license key flow\n> Tip: Type / anywhere on a new line for quick blocks!',
    updatedAt: '2026-06-01',
  },
  {
    id: 'n-2',
    parentId: 'n-1',
    title: 'Q3 User Research Notes',
    tag: 'Research',
    status: 'In Review',
    content: '## Key Findings\n- Users strongly prefer zero-upload privacy.\n- [x] Ship 10MB Discord target calculator',
    updatedAt: '2026-06-02',
  },
  {
    id: 'n-3',
    parentId: null,
    title: 'Engineering Architecture',
    tag: 'Specs',
    status: 'Draft',
    content: '```\nClient Web APIs -> Canvas + WebCrypto + LocalStorage\n```',
    updatedAt: '2026-06-03',
  },
];

const DEFAULT_CARDS: KanbanCard[] = [
  {
    id: 'k-1',
    column: 'backlog',
    title: 'Test photo privacy cleaner',
    priority: 'medium',
    dueDate: '2026-06-15',
    checklist: [{ id: 'c1', text: 'Test JPEG & WebP', done: true }],
  },
  {
    id: 'k-2',
    column: 'in_progress',
    title: 'Add 60fps Canvas export',
    priority: 'high',
    dueDate: '2026-06-12',
    checklist: [{ id: 'c2', text: 'Wireframe SVG download', done: false }],
  },
  {
    id: 'k-3',
    column: 'review',
    title: 'Light theme contrast sweep',
    priority: 'low',
    dueDate: '2026-06-14',
    checklist: [],
  },
  {
    id: 'k-4',
    column: 'done',
    title: 'ECDSA P-256 verification core',
    priority: 'high',
    dueDate: '2026-06-05',
    checklist: [{ id: 'c3', text: 'Public JWK locked', done: true }],
  },
];

const DEFAULT_HABITS: HabitItem[] = [
  {
    id: 'h-1',
    name: 'Inbox Zero & Daily Plan',
    completedDates: getLastNDaysKeys(5).slice(0, 4),
  },
  {
    id: 'h-2',
    name: 'Deep Focus Block (90m)',
    completedDates: getLastNDaysKeys(8).slice(0, 6),
  },
];

const DEFAULT_TASKS: DailyTask[] = [
  { id: 't-1', title: 'Review weekly release checklist', done: true },
  { id: 't-2', title: 'Export Kanban JSON snapshot', done: false },
];

const KANBAN_COLS: { id: KanbanColumnId; label: string }[] = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'review', label: 'Review' },
  { id: 'done', label: 'Done' },
];

const SLASH_COMMANDS = [
  { cmd: '/heading', label: 'Section Heading', insert: '\n## New Heading\n' },
  { cmd: '/todo', label: 'To-Do Checkbox', insert: '\n- [ ] Action item\n' },
  { cmd: '/callout', label: 'Callout Quote', insert: '\n> Key highlight note\n' },
  { cmd: '/code', label: 'Code Block', insert: '\n```\n// snippet\n```\n' },
  { cmd: '/divider', label: 'Horizontal Divider', insert: '\n---\n' },
] as const;

export function WorkspaceView({ locale = 'en', onNotify }: WorkspaceViewProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const t = TRANSLATIONS[locale];
  const [tab, setTab] = useState<HubTab>('notes');

  const kanbanCols: { id: KanbanColumnId; label: string }[] = [
    { id: 'backlog', label: s.wsKanbanBacklog },
    { id: 'in_progress', label: s.wsKanbanProgress },
    { id: 'review', label: s.wsKanbanReview },
    { id: 'done', label: s.wsKanbanDone },
  ];

  const slashCommands = [
    { cmd: '/heading', label: s.wsSlashHeading, insert: '\n## New Heading\n' },
    { cmd: '/todo', label: s.wsSlashTodo, insert: '\n- [ ] Action item\n' },
    { cmd: '/callout', label: s.wsSlashCallout, insert: '\n> Key highlight note\n' },
    { cmd: '/code', label: s.wsSlashCode, insert: '\n```\n// snippet\n```\n' },
    { cmd: '/divider', label: s.wsSlashDivider, insert: '\n---\n' },
  ] as const;

  const statusLabel = (st: WikiNotePage['status']) =>
    st === 'Published' ? s.wsStatusPublished : st === 'In Review' ? s.wsStatusReview : s.wsStatusDraft;

  const priorityLabel = (prio: KanbanPriority) =>
    prio === 'high' ? s.wsPrioHigh : prio === 'medium' ? s.wsPrioMed : s.wsPrioLow;

  // Notes state
  const [notes, setNotes] = useState<WikiNotePage[]>(() => {
    try {
      const raw = window.localStorage.getItem(NOTES_KEY);
      if (raw) return JSON.parse(raw) as WikiNotePage[];
    } catch {
      // ignore
    }
    return DEFAULT_NOTES;
  });
  const [activeNoteId, setActiveNoteId] = useState<string>(notes[0]?.id || 'n-1');
  const [noteViewMode, setNoteViewMode] = useState<'editor' | 'database'>('editor');
  const [noteSearch, setNoteSearch] = useState('');
  const [slashOpen, setSlashOpen] = useState(false);

  // Kanban state
  const [cards, setCards] = useState<KanbanCard[]>(() => {
    try {
      const raw = window.localStorage.getItem(KANBAN_KEY);
      if (raw) return JSON.parse(raw) as KanbanCard[];
    } catch {
      // ignore
    }
    return DEFAULT_CARDS;
  });
  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardCol, setNewCardCol] = useState<KanbanColumnId>('backlog');
  const [newCardPriority, setNewCardPriority] = useState<KanbanPriority>('medium');
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const kanbanFileRef = useRef<HTMLInputElement | null>(null);

  // Tasks & Habits state
  const [habits, setHabits] = useState<HabitItem[]>(() => {
    try {
      const raw = window.localStorage.getItem(HABITS_KEY);
      if (raw) return JSON.parse(raw) as HabitItem[];
    } catch {
      // ignore
    }
    return DEFAULT_HABITS;
  });
  const [tasks, setTasks] = useState<DailyTask[]>(() => {
    try {
      const raw = window.localStorage.getItem(TASKS_KEY);
      if (raw) return JSON.parse(raw) as DailyTask[];
    } catch {
      // ignore
    }
    return DEFAULT_TASKS;
  });
  const [newHabitName, setNewHabitName] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');

  // Meeting Scheduler state
  const todayKey = toIsoDateKey(new Date());
  const [meetingTitle, setMeetingTitle] = useState('Product Sync & Review');
  const [meetingTz, setMeetingTz] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time'
  );
  const [slots, setSlots] = useState<MeetingSlot[]>([
    { date: todayKey, startTime: '10:00', endTime: '10:45' },
    { date: todayKey, startTime: '14:30', endTime: '15:15' },
  ]);
  const [slotDate, setSlotDate] = useState(todayKey);
  const [slotStart, setSlotStart] = useState('16:00');
  const [slotEnd, setSlotEnd] = useState('16:45');
  const [copiedMeet, setCopiedMeet] = useState(false);

  // Persist changes locally
  useEffect(() => {
    try {
      window.localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
    } catch {
      // ignore
    }
  }, [notes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(KANBAN_KEY, JSON.stringify(cards));
    } catch {
      // ignore
    }
  }, [cards]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HABITS_KEY, JSON.stringify(habits));
      window.localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [habits, tasks]);

  const activeNote = notes.find((n) => n.id === activeNoteId) || notes[0] || null;
  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.tag.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q)
    );
  }, [noteSearch, notes]);

  const last30Days = useMemo(() => getLastNDaysKeys(30), []);
  const doneTasksCount = tasks.filter((x) => x.done).length;
  const taskProgressPct = tasks.length ? Math.round((doneTasksCount / tasks.length) * 100) : 0;

  const meetingMarkdown = useMemo(
    () => buildMeetingMarkdown(meetingTitle, meetingTz, slots),
    [meetingTitle, meetingTz, slots]
  );

  const handleExportKanbanJson = () => {
    const blob = new Blob([JSON.stringify(cards, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'droppress-kanban.json');
    window.setTimeout(() => URL.revokeObjectURL(url), 6000);
    onNotify('success', s.wsToastExportKanban);
  };

  const handleImportKanbanJson = async (file: File) => {
    try {
      const text = await file.text();
      const imported = validateImportedKanban(JSON.parse(text));
      setCards(imported);
      onNotify('success', fmt(s.wsToastImportKanban, { n: imported.length }));
    } catch {
      onNotify('error', s.wsToastInvalidKanban);
    }
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-transparent p-4 pb-20 sm:p-7 lg:pb-8">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#EEF0F4]">
              {s.wsTitle}
            </h1>
            <p className="mt-1 text-[13px] text-[#98A2B3]">{s.wsSub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#12151A] p-1">
            {(
              [
                ['notes', s.wsTabNotes, FolderTree],
                ['kanban', s.wsTabKanban, KanbanSquare],
                ['habits', s.wsTabHabits, CheckSquare],
                ['scheduler', s.wsTabScheduler, Calendar],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-[12px] font-medium transition-colors sm:min-h-[32px] ${
                  tab === id ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: NOTES, WIKI & MINI-DATABASE */}
        {tab === 'notes' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_1fr]">
            <aside className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-3.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#7D8798]" />
                  <input
                    type="text"
                    placeholder={s.wsFilterPages}
                    value={noteSearch}
                    onChange={(e) => setNoteSearch(e.target.value)}
                    className="h-8 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] pr-2 pl-8 text-[12px] text-[#EEF0F4]"
                  />
                </div>
                <button
                  type="button"
                  title={s.wsNewPage}
                  onClick={() => {
                    const id = `n-${Date.now().toString(36)}`;
                    const page: WikiNotePage = {
                      id,
                      parentId: null,
                      title: s.wsNewPage,
                      tag: s.wsTabNotes,
                      status: 'Draft',
                      content: '## Overview\nWrite notes locally or press / for commands…',
                      updatedAt: toIsoDateKey(new Date()),
                    };
                    setNotes((p) => [page, ...p]);
                    setActiveNoteId(id);
                    setNoteViewMode('editor');
                  }}
                  className="dp-accent-btn inline-flex h-8 w-8 items-center justify-center rounded-md"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-[#0B0D10] p-1">
                <button
                  type="button"
                  onClick={() => setNoteViewMode('editor')}
                  className={`flex-1 rounded py-1 text-[11px] font-medium ${
                    noteViewMode === 'editor' ? 'bg-[#1D2430] text-[#EEF0F4]' : 'text-[#8B95A7]'
                  }`}
                >
                  <FileText className="mr-1 inline h-3 w-3" /> {s.wsPagesTab}
                </button>
                <button
                  type="button"
                  onClick={() => setNoteViewMode('database')}
                  className={`flex-1 rounded py-1 text-[11px] font-medium ${
                    noteViewMode === 'database' ? 'bg-[#1D2430] text-[#EEF0F4]' : 'text-[#8B95A7]'
                  }`}
                >
                  <Table2 className="mr-1 inline h-3 w-3" /> {s.wsDbTab}
                </button>
              </div>

              <div className="space-y-1">
                {filteredNotes.map((page) => (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => {
                      setActiveNoteId(page.id);
                      setNoteViewMode('editor');
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[12px] ${
                      page.parentId ? 'pl-6' : ''
                    } ${
                      activeNote?.id === page.id && noteViewMode === 'editor'
                        ? 'dp-accent-soft-row font-medium'
                        : 'dp-hover-row'
                    }`}
                  >
                    <span className="truncate">{page.title || s.wsUntitled}</span>
                    <span className="ml-2 shrink-0 text-[10px] text-[#7D8798]">{page.tag}</span>
                  </button>
                ))}
              </div>
            </aside>

            {noteViewMode === 'database' ? (
              <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
                <h2 className="mb-3 text-[14px] font-semibold text-[#EEF0F4]">
                  {fmt(s.wsDbHeading, { n: filteredNotes.length })}
                </h2>
                <table className="w-full border-collapse text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[11px] uppercase text-[#8B95A7]">
                      <th className="py-2 pr-3">{s.wsColTitle}</th>
                      <th className="py-2 pr-3">{s.wsColTag}</th>
                      <th className="py-2 pr-3">{s.wsColStatus}</th>
                      <th className="py-2 pr-3">{s.wsColUpdated}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredNotes.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() => {
                          setActiveNoteId(row.id);
                          setNoteViewMode('editor');
                        }}
                        className="cursor-pointer border-b border-white/[0.05] hover:bg-white/[0.03]"
                      >
                        <td className="py-2.5 pr-3 font-medium text-[#EEF0F4]">{row.title}</td>
                        <td className="py-2.5 pr-3 text-[#98A2B3]">{row.tag}</td>
                        <td className="py-2.5 pr-3 text-[#93C5FD]">{statusLabel(row.status)}</td>
                        <td className="py-2.5 pr-3 font-mono-num text-[#8B95A7]">{row.updatedAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              activeNote && (
                <div className="relative flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
                  <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.08] pb-3">
                    <input
                      type="text"
                      value={activeNote.title}
                      onChange={(e) => {
                        const title = e.target.value;
                        setNotes((p) =>
                          p.map((x) =>
                            x.id === activeNote.id ? { ...x, title, updatedAt: todayKey } : x
                          )
                        );
                      }}
                      className="min-w-[200px] flex-1 bg-transparent font-display text-[19px] font-semibold text-[#EEF0F4] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={activeNote.tag}
                      aria-label={s.wsColTag}
                      onChange={(e) => {
                        const tag = e.target.value;
                        setNotes((p) => p.map((x) => (x.id === activeNote.id ? { ...x, tag } : x)));
                      }}
                      className="h-7 w-24 rounded border border-white/[0.1] bg-[#0B0D10] px-2 text-[11px] text-[#CBD2DC]"
                    />
                    <select
                      value={activeNote.status}
                      onChange={(e) => {
                        const status = e.target.value as WikiNotePage['status'];
                        setNotes((p) => p.map((x) => (x.id === activeNote.id ? { ...x, status } : x)));
                      }}
                      className="h-7 rounded border border-white/[0.1] bg-[#0B0D10] px-2 text-[11px] text-[#CBD2DC]"
                    >
                      <option value="Draft">{s.wsStatusDraft}</option>
                      <option value="In Review">{s.wsStatusReview}</option>
                      <option value="Published">{s.wsStatusPublished}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setSlashOpen((o) => !o)}
                      className="dp-surface-btn h-7 rounded border px-2 text-[11px] font-medium"
                    >
                      {s.wsSlashBtn}
                    </button>
                    {notes.length > 1 && (
                      <button
                        type="button"
                        aria-label={s.designRemoveEl}
                        onClick={() => {
                          setNotes((p) => p.filter((x) => x.id !== activeNote.id));
                        }}
                        className="p-1.5 text-[#8B95A7] hover:text-[#F87171]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {slashOpen && (
                    <div className="flex flex-wrap gap-1.5 rounded-lg border border-[var(--accent)] bg-[#0B0D10] p-2">
                      {slashCommands.map((sc) => (
                        <button
                          key={sc.cmd}
                          type="button"
                          onClick={() => {
                            setNotes((p) =>
                              p.map((x) =>
                                x.id === activeNote.id
                                  ? { ...x, content: `${x.content}${sc.insert}`, updatedAt: todayKey }
                                  : x
                              )
                            );
                            setSlashOpen(false);
                          }}
                          className="rounded border border-white/[0.09] bg-[#12151A] px-2.5 py-1 text-[11.5px] text-[#EEF0F4] hover:border-[var(--accent)]"
                        >
                          <span className="font-mono-num text-[#60A5FA]">{sc.cmd}</span> · {sc.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <textarea
                    rows={12}
                    value={activeNote.content}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.endsWith('\n/') || val === '/') setSlashOpen(true);
                      setNotes((p) =>
                        p.map((x) =>
                          x.id === activeNote.id ? { ...x, content: val, updatedAt: todayKey } : x
                        )
                      );
                    }}
                    className="w-full resize-y rounded-lg border border-white/[0.08] bg-[#0B0D10] p-4 font-mono-num text-[13px] leading-relaxed text-[#EEF0F4] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              )
            )}
          </div>
        )}

        {/* TAB 2: VISUAL KANBAN BOARD */}
        {tab === 'kanban' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-3.5">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder={s.wsAddCardPh}
                  value={newCardTitle}
                  onChange={(e) => setNewCardTitle(e.target.value)}
                  className="h-9 min-w-[180px] flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12.5px] text-[#EEF0F4]"
                />
                <select
                  value={newCardCol}
                  onChange={(e) => setNewCardCol(e.target.value as KanbanColumnId)}
                  className="h-9 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[12px] text-[#CBD2DC]"
                >
                  {kanbanCols.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  value={newCardPriority}
                  onChange={(e) => setNewCardPriority(e.target.value as KanbanPriority)}
                  className="h-9 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[12px] text-[#CBD2DC]"
                >
                  <option value="low">{s.wsPrioLow}</option>
                  <option value="medium">{s.wsPrioMed}</option>
                  <option value="high">{s.wsPrioHigh}</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!newCardTitle.trim()) return;
                    setCards((p) => [
                      ...p,
                      {
                        id: `k-${Date.now().toString(36)}`,
                        column: newCardCol,
                        title: newCardTitle.trim(),
                        priority: newCardPriority,
                        dueDate: todayKey,
                        checklist: [],
                      },
                    ]);
                    setNewCardTitle('');
                  }}
                  className="dp-accent-btn inline-flex h-9 items-center gap-1 rounded-md px-3.5 text-[12.5px] font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" /> {s.wsAddCardBtn}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={kanbanFileRef}
                  type="file"
                  accept="application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportKanbanJson(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => kanbanFileRef.current?.click()}
                  className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px]"
                >
                  <Upload className="h-3.5 w-3.5" /> {s.wsImportJson}
                </button>
                <button
                  type="button"
                  onClick={handleExportKanbanJson}
                  className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px]"
                >
                  <Download className="h-3.5 w-3.5" /> {s.wsExportJson}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {kanbanCols.map((col) => {
                const colCards = cards.filter((c) => c.column === col.id);
                return (
                  <div
                    key={col.id}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!draggedCardId) return;
                      setCards((p) =>
                        p.map((c) => (c.id === draggedCardId ? { ...c, column: col.id } : c))
                      );
                      setDraggedCardId(null);
                    }}
                    className="flex min-h-[280px] flex-col gap-2.5 rounded-xl border border-white/[0.08] bg-[#12151A] p-3"
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[12.5px] font-semibold text-[#EEF0F4]">{col.label}</span>
                      <span className="font-mono-num text-[11px] text-[#8B95A7]">{colCards.length}</span>
                    </div>

                    {colCards.map((card) => (
                      <div
                        key={card.id}
                        draggable
                        onDragStart={() => setDraggedCardId(card.id)}
                        className="cursor-grab space-y-2 rounded-lg border border-white/[0.09] bg-[#0B0D10] p-3 active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[12.5px] font-medium text-[#EEF0F4]">{card.title}</p>
                          <button
                            type="button"
                            aria-label={s.designRemoveEl}
                            onClick={() => setCards((p) => p.filter((x) => x.id !== card.id))}
                            className="text-[#7D8798] hover:text-[#F87171]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span
                            className={`font-semibold uppercase ${
                              card.priority === 'high'
                                ? 'text-[#F87171]'
                                : card.priority === 'medium'
                                  ? 'text-[#FBBF24]'
                                  : 'text-[#4ADE80]'
                            }`}
                          >
                            {priorityLabel(card.priority)}
                          </span>
                          <span className="font-mono-num text-[#8B95A7]">{card.dueDate}</span>
                        </div>
                        {card.checklist.length > 0 && (
                          <div className="space-y-1 border-t border-white/[0.06] pt-1.5">
                            {card.checklist.map((chk) => (
                              <label
                                key={chk.id}
                                className="flex items-center gap-1.5 text-[11px] text-[#CBD2DC]"
                              >
                                <input
                                  type="checkbox"
                                  checked={chk.done}
                                  onChange={() =>
                                    setCards((p) =>
                                      p.map((c) =>
                                        c.id === card.id
                                          ? {
                                              ...c,
                                              checklist: c.checklist.map((item) =>
                                                item.id === chk.id ? { ...item, done: !item.done } : item
                                              ),
                                            }
                                          : c
                                      )
                                    )
                                  }
                                />
                                <span className={chk.done ? 'line-through opacity-55' : ''}>{chk.text}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: DAILY TO-DO & HABIT STREAK TRACKER */}
        {tab === 'habits' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Daily Tasks */}
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[#EEF0F4]">{s.wsDailyChecklist}</h2>
                <span className="font-mono-num text-[12px] text-[#93C5FD]">
                  {doneTasksCount}/{tasks.length} ({taskProgressPct}%)
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[#0B0D10]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${taskProgressPct}%`, backgroundColor: 'var(--accent)' }}
                />
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={s.wsAddTaskPh}
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  className="h-9 flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12.5px] text-[#EEF0F4]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newTaskTitle.trim()) return;
                    setTasks((p) => [
                      ...p,
                      { id: `t-${Date.now().toString(36)}`, title: newTaskTitle.trim(), done: false },
                    ]);
                    setNewTaskTitle('');
                  }}
                  className="dp-accent-btn h-9 rounded-md px-3.5 text-[12.5px] font-semibold"
                >
                  {s.wsAddTaskBtn}
                </button>
              </div>

              <div className="space-y-2">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0B0D10] px-3 py-2"
                  >
                    <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[#EEF0F4]">
                      <input
                        type="checkbox"
                        checked={task.done}
                        onChange={() =>
                          setTasks((p) =>
                            p.map((x) => (x.id === task.id ? { ...x, done: !x.done } : x))
                          )
                        }
                      />
                      <span className={task.done ? 'line-through opacity-55' : ''}>{task.title}</span>
                    </label>
                    <button
                      type="button"
                      aria-label={s.designRemoveEl}
                      onClick={() => setTasks((p) => p.filter((x) => x.id !== task.id))}
                      className="text-[#7D8798] hover:text-[#F87171]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Recurring Habits + 30-Day Streak Heatmap */}
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-[14px] font-semibold text-[#EEF0F4]">
                  <Flame className="h-4 w-4 text-[#F59E0B]" /> {s.wsHabitsHeading}
                </h2>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={s.wsAddHabitPh}
                  value={newHabitName}
                  onChange={(e) => setNewHabitName(e.target.value)}
                  className="h-9 flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12.5px] text-[#EEF0F4]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newHabitName.trim()) return;
                    setHabits((p) => [
                      ...p,
                      { id: `h-${Date.now().toString(36)}`, name: newHabitName.trim(), completedDates: [] },
                    ]);
                    setNewHabitName('');
                  }}
                  className="dp-accent-btn h-9 rounded-md px-3.5 text-[12.5px] font-semibold"
                >
                  {s.wsTrackBtn}
                </button>
              </div>

              <div className="space-y-3">
                {habits.map((h) => {
                  const doneToday = h.completedDates.includes(todayKey);
                  const streak = computeCurrentStreak(h.completedDates);
                  return (
                    <div
                      key={h.id}
                      className="space-y-2.5 rounded-lg border border-white/[0.08] bg-[#0B0D10] p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[#EEF0F4]">
                          <input
                            type="checkbox"
                            checked={doneToday}
                            onChange={() =>
                              setHabits((p) =>
                                p.map((x) => {
                                  if (x.id !== h.id) return x;
                                  const exists = x.completedDates.includes(todayKey);
                                  return {
                                    ...x,
                                    completedDates: exists
                                      ? x.completedDates.filter((d) => d !== todayKey)
                                      : [...x.completedDates, todayKey],
                                  };
                                })
                              )
                            }
                          />
                          {h.name}
                        </label>
                        <span className="font-mono-num text-[11.5px] font-semibold text-[#FBBF24]">
                          {streak}{s.wsStreakSuffix}
                        </span>
                      </div>
                      <div className="grid grid-cols-15 gap-1">
                        {last30Days.map((day) => {
                          const active = h.completedDates.includes(day);
                          return (
                            <span
                              key={day}
                              title={day}
                              style={active ? { backgroundColor: 'var(--accent)' } : undefined}
                              className={`h-3 rounded-xs ${active ? '' : 'bg-white/[0.08]'}`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: OFFLINE MEETING SLOT & .ICS GENERATOR */}
        {tab === 'scheduler' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <h2 className="text-[14px] font-semibold text-[#EEF0F4]">{s.wsSchedHeading}</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-[12px] text-[#98A2B3]">
                  <span>{s.wsEventTitle}</span>
                  <input
                    type="text"
                    value={meetingTitle}
                    onChange={(e) => setMeetingTitle(e.target.value)}
                    className="h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[#EEF0F4]"
                  />
                </label>
                <label className="space-y-1 text-[12px] text-[#98A2B3]">
                  <span>{s.wsTzLabel}</span>
                  <input
                    type="text"
                    value={meetingTz}
                    onChange={(e) => setMeetingTz(e.target.value)}
                    className="h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[#EEF0F4]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-end gap-2 border-t border-white/[0.07] pt-3">
                <label className="space-y-1 text-[11px] text-[#98A2B3]">
                  <span>{s.wsDateLabel}</span>
                  <input
                    type="date"
                    value={slotDate}
                    onChange={(e) => setSlotDate(e.target.value)}
                    className="font-mono-num h-9 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[#EEF0F4]"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-[#98A2B3]">
                  <span>{s.wsStartLabel}</span>
                  <input
                    type="time"
                    value={slotStart}
                    onChange={(e) => setSlotStart(e.target.value)}
                    className="font-mono-num h-9 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[#EEF0F4]"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-[#98A2B3]">
                  <span>{s.wsEndLabel}</span>
                  <input
                    type="time"
                    value={slotEnd}
                    onChange={(e) => setSlotEnd(e.target.value)}
                    className="font-mono-num h-9 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[#EEF0F4]"
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setSlots((p) => [...p, { date: slotDate, startTime: slotStart, endTime: slotEnd }])
                  }
                  className="dp-accent-btn h-9 rounded-md px-3.5 text-[12px] font-semibold"
                >
                  {s.wsAddSlotBtn}
                </button>
              </div>

              <div className="space-y-2">
                {slots.map((slot, idx) => (
                  <div
                    key={`${slot.date}-${slot.startTime}-${idx}`}
                    className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0B0D10] px-3 py-2 font-mono-num text-[12px] text-[#EEF0F4]"
                  >
                    <span>
                      {slot.date} · {slot.startTime} – {slot.endTime}
                    </span>
                    <button
                      type="button"
                      aria-label={s.designRemoveEl}
                      onClick={() => setSlots((p) => p.filter((_, i) => i !== idx))}
                      className="text-[#8B95A7] hover:text-[#F87171]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[#EEF0F4]">{s.wsAvailHeading}</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(meetingMarkdown);
                    setCopiedMeet(true);
                    window.setTimeout(() => setCopiedMeet(false), 1500);
                  }}
                  className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px]"
                >
                  {copiedMeet ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedMeet ? t.copied : s.wsCopyText}
                </button>
              </div>

              <pre className="flex-1 overflow-auto rounded-lg border border-white/[0.08] bg-[#0B0D10] p-4 font-mono-num text-[12px] leading-relaxed text-[#CBD2DC]">
                {meetingMarkdown}
              </pre>

              <button
                type="button"
                onClick={() => {
                  const ics = buildIcsCalendarInvite({ title: meetingTitle, slots });
                  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  triggerDownload(url, 'droppress-meeting-slots.ics');
                  window.setTimeout(() => URL.revokeObjectURL(url), 6000);
                  onNotify('success', s.wsToastIcs);
                }}
                className="dp-accent-btn inline-flex h-10 items-center justify-center gap-2 rounded-lg text-[13px] font-semibold"
              >
                <Download className="h-4 w-4" /> {s.wsDownloadIcs}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
