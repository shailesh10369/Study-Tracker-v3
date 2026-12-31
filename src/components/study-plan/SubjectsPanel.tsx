import { touchLayout } from '@/components/ui/touchFocus';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { lazy, Suspense, useState, type FormEvent } from 'react';
import { addCustomSubject } from '@/lib/database';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  BookOpenText,
  Brain,
  Calculator,
  Check,
  ChevronDown,
  Globe2,
  Pencil,
  Plus,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { useSubjectData } from '@/hooks/useStudyData';
import { createTopic, queryKeys, updateTopic } from '@/lib/database';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { TOPIC_STATUS_META } from '@/features/tasks/statusMeta';
import { SUBJECT_SECTIONS } from '@/features/subjects/subjectSections';
import { TOPIC_STATUSES, type Subject, type Topic, type TopicStatus } from '@/types/database.types';

const FormulaBook = lazy(() =>
  import('@/components/subjects/FormulaBook').then(({ FormulaBook }) => ({ default: FormulaBook })),
);

const SUBJECT_ICONS: Record<string, LucideIcon> = {
  maths: Calculator,
  calculation: Zap,
  data_interpretation: BarChart3,
  reasoning: Brain,
  english: BookOpenText,
  general_awareness: Globe2,
};

interface SubjectCardProps {
  subject: Subject;
  topics: Topic[];
  expanded: boolean;
  onToggle: () => void;
  userId: string;
}

function SubjectCard({ subject, topics, expanded, onToggle, userId }: SubjectCardProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.subjects(userId) });
  const Icon = SUBJECT_ICONS[subject.slug] ?? BookOpenText;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNote, setEditNote] = useState('');
  const [newName, setNewName] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const completed = topics.filter((t) => t.status === 'completed').length;
  const active = topics.filter((t) => t.status === 'learning' || t.status === 'practicing').length;
  const revision = topics.filter((t) => t.status === 'needs_revision').length;
  const total = topics.length;
  const color = subject.color ?? 'rgb(var(--accent))';

  const changeStatus = async (topic: Topic, status: TopicStatus) => {
    if (status === topic.status) return;
    setBusyId(topic.id);
    try {
      await updateTopic(userId, topic.id, { status });
      await refresh();
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not update the topic',
        description: toAppError(error).userMessage,
      });
    } finally {
      setBusyId(null);
    }
  };

  const startEdit = (topic: Topic) => {
    setEditingId(topic.id);
    setEditName(topic.name);
    setEditNote(topic.description ?? '');
  };

  const saveEdit = async (topic: Topic) => {
    if (editName.trim().length < 2) {
      toast({ variant: 'warning', title: 'Topic name is too short.' });
      return;
    }
    setBusyId(topic.id);
    try {
      await updateTopic(userId, topic.id, {
        name: editName.trim(),
        description: editNote.trim() || null,
      });
      await refresh();
      setEditingId(null);
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not save the topic',
        description: toAppError(error).userMessage,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();
    if (newName.trim().length < 2) {
      toast({ variant: 'warning', title: 'Enter a topic name first.' });
      return;
    }
    if (topics.some((t) => t.name.toLowerCase() === newName.trim().toLowerCase())) {
      toast({
        variant: 'warning',
        title: 'That topic already exists in this subject.',
      });
      return;
    }
    setAdding(true);
    try {
      await createTopic(userId, subject.id, newName);
      await refresh();
      setNewName('');
      toast({ variant: 'success', title: 'Topic added' });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not add the topic',
        description: toAppError(error).userMessage,
      });
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="overflow-clip rounded-2xl border border-line bg-surface shadow-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="focus-ring flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-2/45 sm:px-5"
      >
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border"
          style={{
            borderColor: `${color}40`,
            backgroundColor: `${color}18`,
            color,
          }}
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-semibold tracking-[-0.01em] text-ink">{subject.name}</span>
            {subject.slug === 'maths' ? <Badge variant="accent">Highest priority</Badge> : null}
            {subject.slug === 'reasoning' ? <Badge variant="success">Practice mode</Badge> : null}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-faint">
            <span>
              {completed} of {total} completed
            </span>
            {active > 0 ? <span className="text-info">{active} in progress</span> : null}
            {revision > 0 ? <span className="text-warning">{revision} to revise</span> : null}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-faint transition-transform duration-200',
            expanded && 'rotate-180',
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-clip"
          >
            <div className="task-scroll topic-scroll border-t border-line/70 px-4 sm:px-5">
              <div className="space-y-1.5">
                {topics.map((topic) => {
                  const editing = editingId === topic.id;
                  const meta = TOPIC_STATUS_META[topic.status];
                  return (
                    <div
                      key={topic.id}
                      className="rounded-xl border border-line/65 bg-surface-2/35 px-3 py-2"
                    >
                      {editing ? (
                        <div className="space-y-2">
                          <input
                            value={editName}
                            onChange={(event) => setEditName(event.target.value)}
                            className="field field-sm"
                            placeholder="Topic name"
                            autoFocus={!touchLayout()}
                          />
                          <input
                            value={editNote}
                            onChange={(event) => setEditNote(event.target.value)}
                            className="field field-sm"
                            placeholder="Note or study link (optional)"
                          />
                          <div className="flex justify-end gap-1.5">
                            <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={busyId === topic.id}
                              onClick={() => void saveEdit(topic)}
                            >
                              <Check className="h-3.5 w-3.5" /> Save
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <div className="min-w-0 flex-1 basis-[180px]">
                            <p className="text-[13px] font-medium leading-snug text-ink">{topic.name}</p>
                            {topic.description ? (
                              <p className="mt-0.5 break-words text-[11px] leading-relaxed text-faint">
                                {topic.description}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <label className="sr-only" htmlFor={`status-${topic.id}`}>
                              Status for {topic.name}
                            </label>
                            <select
                              id={`status-${topic.id}`}
                              value={topic.status}
                              disabled={busyId === topic.id}
                              onChange={(event) =>
                                void changeStatus(topic, event.target.value as TopicStatus)
                              }
                              className={cn(
                                'h-7 max-w-[136px] cursor-pointer rounded-full border px-2.5 text-[11px] font-medium outline-none transition-colors focus:ring-2 focus:ring-accent/25 disabled:opacity-60',
                                meta.className,
                              )}
                            >
                              {TOPIC_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                  {TOPIC_STATUS_META[status].label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => startEdit(topic)}
                              title="Edit name or add a note"
                              aria-label={`Edit ${topic.name}`}
                              className="focus-ring grid h-7 w-7 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-ink"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {subject.slug === 'calculation' ? (
                <Suspense fallback={<p className="py-2 text-sm text-muted">Loading formulas…</p>}>
                  <FormulaBook id={userId} />
                </Suspense>
              ) : null}

              <form onSubmit={handleAdd} className="mt-3 flex items-center gap-2">
                <input
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder={`Add a custom ${subject.short_name || subject.name} topic…`}
                  className="field field-sm min-w-0 flex-1"
                  maxLength={80}
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  loading={adding}
                  disabled={!newName.trim()}
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </form>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/**
 * Subject topics in compact expandable cards. Every list is editable and
 * supports custom topics plus one optional note or study link per topic.
 */
export function SubjectsPanel() {
  const wide = useMediaQuery('(min-width: 1280px)');
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { data, isLoading } = useSubjectData();
  const [params] = useSearchParams();
  const [expanded, setExpanded] = useState<string | null>(params.get('subject') || 'maths');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !title.trim()) return;
    setBusy(true);
    try {
      const subject =
        subjects.find((s) => s.name.toLowerCase() === title.trim().toLowerCase()) ??
        (await addCustomSubject(userId, title.trim()));
      await queryClient.invalidateQueries({
        queryKey: queryKeys.subjects(userId),
      });
      setExpanded(subject.slug);
      setTitle('');
    } catch {
      toast({ variant: 'error', title: 'Could not save subject' });
    } finally {
      setBusy(false);
    }
  };

  const subjects = [...(data?.subjects ?? [])].sort(
    (a, b) => Number(b.slug.startsWith('custom-')) - Number(a.slug.startsWith('custom-')),
  );
  const topics = data?.topics ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Subjects & topics</h2>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
            Tap a subject to open its list. Set status as you learn, practice or revise. Add an optional note
            or link with the pencil button for English vocabulary, grammar or GA updates.
          </p>
        </div>
        <div className="hidden gap-1.5 sm:flex">
          {(['not_started', 'learning', 'practicing', 'completed', 'needs_revision'] as TopicStatus[]).map(
            (status) => (
              <span
                key={status}
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[10.5px] font-medium',
                  TOPIC_STATUS_META[status].className,
                )}
              >
                {TOPIC_STATUS_META[status].label}
              </span>
            ),
          )}
        </div>
      </div>

      <form className="flex gap-2 max-w-md" onSubmit={create}>
        <input
          required
          maxLength={60}
          aria-label="New subject name"
          className="field min-w-0"
          placeholder="Add your subject, e.g. Biology"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Button type="submit" loading={busy} disabled={!title.trim()}>
          <Plus size={15} />
          Add subject
        </Button>
      </form>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-0.5 text-[11px] text-faint">Open a full section:</span>
        {SUBJECT_SECTIONS.map((section) => (
          <Link
            key={section.slug}
            to={`/subjects/${section.slug}`}
            className="chip transition-colors hover:border-accent/40 hover:text-ink"
          >
            <section.icon className="h-3 w-3" style={{ color: section.color }} />
            {section.navLabel}
          </Link>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[70px] animate-pulse-soft rounded-2xl border border-line bg-surface" />
          ))}
        </div>
      ) : (
        <div className="grid items-start gap-2.5 xl:grid-cols-2">
          {Array.from({ length: wide ? 2 : 1 }, (_, col) => (
            <div key={col} className="min-w-0 space-y-2.5">
              {subjects
                .filter((_, index) => !wide || index % 2 === col)
                .map((subject) => (
                  <SubjectCard
                    key={subject.id}
                    subject={subject}
                    topics={topics.filter((t) => t.subject_id === subject.id)}
                    expanded={expanded === subject.slug}
                    onToggle={() =>
                      setExpanded((current) => (current === subject.slug ? null : subject.slug))
                    }
                    userId={userId}
                  />
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
