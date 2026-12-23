import ShinyText from '@/components/ui/ShinyText';
import { MockInsights } from '@/components/mocks/MockInsights';
import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ClipboardCheck,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { MockFormDialog } from '@/components/mocks/MockFormDialog';
import { MockAnalysisChecklist } from '@/components/mocks/MockAnalysisChecklist';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AnimatedNumber, ProgressBar } from '@/components/ui/progress';
import { EmptyState, Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { useMocks } from '@/hooks/useStudyData';
import {
  buildMockInsights,
  getMockComparison,
  getMockMetrics,
  round1,
  type SectionMetrics,
} from '@/lib/calculations';
import { queryKeys, deleteMockTest } from '@/lib/database';
import { formatDayAndDate, formatShortDate } from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { cn, formatNumber } from '@/lib/utils';
import type { MockTestWithSections } from '@/types/database.types';

function fmtScore(value: number): string {
  return Number.isInteger(value) ? String(value) : formatNumber(value, 2);
}

function pct(value: number | null): string {
  return value == null ? '—' : `${formatNumber(value, 1)}%`;
}

function SectionRow({
  metrics,
  maxIncorrect,
  maxUnattempted,
}: {
  metrics: SectionMetrics;
  maxIncorrect: number;
  maxUnattempted: number;
}) {
  const s = metrics.section;
  return (
    <div className="rounded-xl border border-line/75 bg-surface-2/35 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-ink">{s.name}</p>
          <p className="mt-0.5 text-[11px] text-faint">
            {s.max_marks != null && s.score != null
              ? `${fmtScore(Number(s.score))} / ${fmtScore(Number(s.max_marks))} marks`
              : s.score != null
                ? `${fmtScore(Number(s.score))} marks`
                : 'Score not recorded'}
          </p>
        </div>
        <Badge
          variant={
            metrics.accuracyPct == null
              ? 'default'
              : metrics.accuracyPct >= 80
                ? 'success'
                : metrics.accuracyPct >= 60
                  ? 'warning'
                  : 'danger'
          }
        >
          Accuracy {pct(metrics.accuracyPct)}
        </Badge>
      </div>

      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex justify-between text-[10.5px] text-faint">
            <span>Accuracy</span>
            <span className="font-mono tabular-nums">
              {s.correct_answers}/{s.attempted_questions} correct
            </span>
          </div>
          <ProgressBar
            value={metrics.accuracyPct ?? 0}
            height="h-1"
            indicatorClassName={
              metrics.accuracyPct != null && metrics.accuracyPct >= 80 ? 'bg-success' : 'bg-warning'
            }
          />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-[10.5px] text-faint">
            <span>Attempt rate</span>
            <span className="font-mono tabular-nums">
              {s.attempted_questions}/{s.total_questions} attempted
            </span>
          </div>
          <ProgressBar value={metrics.attemptRatePct ?? 0} height="h-1" indicatorClassName="bg-info" />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
        {[
          { label: 'Correct', value: s.correct_answers, className: 'text-success' },
          { label: 'Incorrect', value: s.incorrect_answers, className: 'text-danger' },
          { label: 'Skipped', value: metrics.unattempted, className: 'text-faint' },
          {
            label: 'Time',
            value: s.time_minutes != null ? `${fmtScore(Number(s.time_minutes))}m` : '—',
            className: 'text-muted',
          },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-line/70 bg-surface/60 px-1.5 py-1.5">
            <p className={cn('font-mono text-[13px] font-semibold tabular-nums', item.className)}>
              {item.value}
            </p>
            <p className="mt-0.5 text-[10px] text-faint">{item.label}</p>
          </div>
        ))}
      </div>

      <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
        Incorrect share: {pct(metrics.incorrectSharePct)} of attempts
        {metrics.secondsPerQuestion != null
          ? ` · ${Math.round(metrics.secondsPerQuestion)}s per attempted question`
          : ''}
        {maxIncorrect > 0 && s.incorrect_answers > 0
          ? ` · ${Math.round((s.incorrect_answers / maxIncorrect) * 100)}% of peak incorrects`
          : ''}
        {maxUnattempted > 0 && metrics.unattempted > 0
          ? ` · ${Math.round((metrics.unattempted / maxUnattempted) * 100)}% of peak skipped`
          : ''}
      </p>
    </div>
  );
}

export default function MockTests() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: mocks = [], isLoading } = useMocks();

  const [formOpen, setFormOpen] = useState(false);
  const [editingMock, setEditingMock] = useState<MockTestWithSections | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [examFilter, setExamFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');

  const sortedMocks = useMemo(
    () =>
      [...mocks].sort(
        (a, b) => b.test_date.localeCompare(a.test_date) || b.created_at.localeCompare(a.created_at),
      ),
    [mocks],
  );

  useEffect(() => {
    if (sortedMocks.length === 0) {
      if (selectedId) setSelectedId(null);
      return;
    }
    if (!selectedId || !sortedMocks.some((m) => m.id === selectedId)) {
      setSelectedId(sortedMocks[0].id);
    }
  }, [sortedMocks, selectedId]);

  const examOptions = useMemo(() => Array.from(new Set(mocks.map((m) => m.exam_type))).sort(), [mocks]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortedMocks.filter((mock) => {
      if (examFilter !== 'all' && mock.exam_type !== examFilter) return false;
      if (stageFilter !== 'all' && mock.stage !== stageFilter) return false;
      if (!query) return true;
      return `${mock.name} ${mock.exam_type} ${mock.platform} ${mock.stage}`.toLowerCase().includes(query);
    });
  }, [sortedMocks, search, examFilter, stageFilter]);

  const selected = filtered.find((m) => m.id === selectedId) ?? filtered[0] ?? null;
  const metrics = selected ? getMockMetrics(selected) : null;
  const comparison = useMemo(() => {
    if (!selected) return null;
    const chronological = [...mocks].sort(
      (a, b) => a.test_date.localeCompare(b.test_date) || a.created_at.localeCompare(b.created_at),
    );
    const index = chronological.findIndex((m) => m.id === selected.id);
    return getMockComparison(index >= 0 ? chronological.slice(0, index + 1) : [selected]);
  }, [mocks, selected]);
  const insights = useMemo(() => buildMockInsights(comparison), [comparison]);
  const maxIncorrect = metrics ? Math.max(0, ...metrics.sections.map((s) => s.section.incorrect_answers)) : 0;
  const maxUnattempted = metrics ? Math.max(0, ...metrics.sections.map((s) => s.unattempted)) : 0;

  const averageNormalized = mocks.length
    ? mocks.reduce((sum, m) => sum + (Number(m.total_score) / Number(m.max_marks)) * 100, 0) / mocks.length
    : 0;
  const bestNormalized = mocks.length
    ? Math.max(...mocks.map((m) => (Number(m.total_score) / Number(m.max_marks)) * 100))
    : 0;

  // Explicit comparison pair. Defaults to the two most recent mocks.
  const compareAId = mocks.some((m) => m.id === compareA) ? compareA : (sortedMocks[0]?.id ?? '');
  const compareBId =
    mocks.some((m) => m.id === compareB) && compareB !== compareAId
      ? compareB
      : (sortedMocks.find((m) => m.id !== compareAId)?.id ?? '');
  const mockA = mocks.find((m) => m.id === compareAId) ?? null;
  const mockB = mocks.find((m) => m.id === compareBId) ?? null;
  const compareMetricsA = mockA ? getMockMetrics(mockA) : null;
  const compareMetricsB = mockB ? getMockMetrics(mockB) : null;
  const sameMax = mockA && mockB ? Number(mockA.max_marks) === Number(mockB.max_marks) : false;
  const deltaNormalized =
    compareMetricsA && compareMetricsB ? compareMetricsA.scorePct - compareMetricsB.scorePct : null;
  const deltaRaw = sameMax && mockA && mockB ? Number(mockA.total_score) - Number(mockB.total_score) : null;

  const openAdd = () => {
    setEditingMock(null);
    setFormOpen(true);
  };
  const openEdit = (mock: MockTestWithSections) => {
    setEditingMock(mock);
    setFormOpen(true);
  };

  const handleDelete = async (mockId: string) => {
    setDeletingId(mockId);
    try {
      await deleteMockTest(userId, mockId);
      await queryClient.invalidateQueries({ queryKey: queryKeys.mocks(userId) });
      if (selectedId === mockId) setSelectedId(null);
      setConfirmDeleteId(null);
      toast({ variant: 'info', title: 'Mock test deleted' });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not delete the mock test',
        description: toAppError(error).userMessage,
      });
    } finally {
      setDeletingId(null);
    }
  };

  const summaryCards = [
    {
      label: 'Total mocks',
      value: mocks.length,
      decimals: 0,
      suffix: '',
      icon: ClipboardCheck,
      className: 'text-accent',
    },
    {
      label: 'Average score',
      value: averageNormalized,
      decimals: 1,
      suffix: '%',
      icon: TrendingUp,
      className: 'text-info',
    },
    {
      label: 'Best score',
      value: bestNormalized,
      decimals: 1,
      suffix: '%',
      icon: Trophy,
      className: 'text-success',
    },
    {
      label: 'Latest mock',
      value: sortedMocks[0]
        ? (Number(sortedMocks[0].total_score) / Number(sortedMocks[0].max_marks)) * 100
        : 0,
      decimals: 1,
      suffix: '%',
      icon: Target,
      className: 'text-orange',
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">Guidely & more</p>
          <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.03em] text-ink sm:text-[26px]">
            <ShinyText text="Mock Tests" />
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
            Record your external full-length mocks. Accuracy, attempt rate, weak sections and comparable score
            change are calculated from your real entries. Missing percentiles, ranks or cutoffs stay empty.
          </p>
        </div>
        <Button onClick={openAdd} className="self-start sm:self-auto">
          <Plus className="h-4 w-4" /> Add mock result
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summaryCards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-line bg-surface px-4 py-3.5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-muted">{card.label}</p>
              <card.icon className={cn('h-4 w-4', card.className)} />
            </div>
            <div className="mt-2 flex items-baseline gap-0.5">
              <AnimatedNumber
                value={card.value}
                decimals={card.decimals}
                className="text-[23px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink"
              />
              {card.suffix ? <span className="text-sm font-medium text-muted">{card.suffix}</span> : null}
            </div>
            {card.label === 'Latest mock' && sortedMocks[0] ? (
              <p className="mt-1.5 truncate text-[10.5px] text-faint">
                {fmtScore(Number(sortedMocks[0].total_score))}/{fmtScore(Number(sortedMocks[0].max_marks))} ·{' '}
                {sortedMocks[0].exam_type} {sortedMocks[0].stage}
              </p>
            ) : card.label === 'Average score' || card.label === 'Best score' ? (
              <p className="mt-1.5 text-[10.5px] text-faint">Normalized to maximum marks</p>
            ) : (
              <p className="mt-1.5 text-[10.5px] text-faint">All stages</p>
            )}
          </div>
        ))}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* History ------------------------------------------------------- */}
        <section className="surface-card min-w-0 overflow-hidden xl:col-span-5" aria-label="Mock history">
          <div className="border-b border-line/70 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Mock history</h2>
              <Badge variant="default">
                {filtered.length} of {mocks.length}
              </Badge>
            </div>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name, exam or platform…"
                className="field pl-9"
                aria-label="Search mock tests"
              />
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <label>
                <span className="sr-only">Filter by exam</span>
                <select
                  value={examFilter}
                  onChange={(event) => setExamFilter(event.target.value)}
                  className="field h-9 text-[12.5px]"
                >
                  <option value="all">All exams</option>
                  {examOptions.map((exam) => (
                    <option key={exam} value={exam}>
                      {exam}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">Filter by stage</span>
                <select
                  value={stageFilter}
                  onChange={(event) => setStageFilter(event.target.value)}
                  className="field h-9 text-[12.5px]"
                >
                  <option value="all">All stages</option>
                  <option value="prelims">Prelims</option>
                  <option value="mains">Mains</option>
                  <option value="sectional">Sectional</option>
                  <option value="full_length">Full Length</option>
                </select>
              </label>
            </div>
          </div>

          <div className="max-h-[640px] overflow-y-auto p-3 sm:p-4">
            {isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-[86px] rounded-xl" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                compact
                icon={ClipboardCheck}
                title={mocks.length === 0 ? 'No mock tests yet' : 'No mocks match these filters'}
                description={
                  mocks.length === 0
                    ? 'Add your first Guidely mock result. Only the name, score and maximum marks are required.'
                    : 'Try a different search word or clear the exam and stage filters.'
                }
                action={
                  mocks.length === 0 ? (
                    <Button size="sm" variant="secondary" onClick={openAdd}>
                      <Plus className="h-3.5 w-3.5" /> Add mock result
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="space-y-2">
                {filtered.map((mock) => {
                  const active = selectedId === mock.id;
                  const normalized = (Number(mock.total_score) / Number(mock.max_marks)) * 100;
                  const confirming = confirmDeleteId === mock.id;
                  return (
                    <li key={mock.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        aria-pressed={active}
                        onClick={() => setSelectedId(mock.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setSelectedId(mock.id);
                          }
                        }}
                        className={cn(
                          'focus-ring cursor-pointer rounded-xl border px-3 py-2.5 transition-colors',
                          active
                            ? 'border-accent/35 bg-accent/[0.07]'
                            : 'border-line/70 bg-surface-2/30 hover:border-line hover:bg-surface-2/60',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-ink">{mock.name}</p>
                            <p className="mt-0.5 text-[10.5px] text-faint">
                              {formatDayAndDate(mock.test_date)} · {mock.platform}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-mono text-[13px] font-semibold tabular-nums text-ink">
                              {fmtScore(Number(mock.total_score))}
                              <span className="font-normal text-faint">
                                {' '}
                                / {fmtScore(Number(mock.max_marks))}
                              </span>
                            </p>
                            <p className="font-mono text-[10.5px] tabular-nums text-accent">
                              {formatNumber(normalized, 1)}%
                            </p>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="default">{mock.exam_type}</Badge>
                            <Badge variant={mock.stage === 'mains' ? 'accent' : 'info'}>
                              {mock.stage.replace('_', ' ')}
                            </Badge>
                            {mock.percentile != null ? (
                              <span className="text-[10.5px] text-faint">
                                %ile {formatNumber(Number(mock.percentile), 1)}
                              </span>
                            ) : null}
                          </div>
                          <div
                            className="flex items-center gap-0.5"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {confirming ? (
                              <>
                                <button
                                  type="button"
                                  aria-label="Confirm delete mock"
                                  title="Confirm delete"
                                  disabled={deletingId === mock.id}
                                  onClick={() => void handleDelete(mock.id)}
                                  className="focus-ring grid h-7 w-7 place-items-center rounded-md bg-danger/12 text-danger hover:bg-danger/20"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Cancel delete"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="focus-ring grid h-7 w-7 place-items-center rounded-md text-faint hover:bg-surface-3 hover:text-ink"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Edit ${mock.name}`}
                                  title="Edit mock"
                                  onClick={() => openEdit(mock)}
                                  className="focus-ring grid h-7 w-7 place-items-center rounded-md text-faint hover:bg-surface-3 hover:text-ink"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${mock.name}`}
                                  title="Delete mock"
                                  onClick={() => setConfirmDeleteId(mock.id)}
                                  className="focus-ring grid h-7 w-7 place-items-center rounded-md text-faint hover:bg-danger/10 hover:text-danger"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Analysis ------------------------------------------------------ */}
        <section className="surface-card min-w-0 overflow-hidden xl:col-span-7" aria-label="Mock analysis">
          {isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-24" />
              <Skeleton className="h-40" />
            </div>
          ) : !selected || !metrics ? (
            <div className="p-5">
              <EmptyState
                icon={Sparkles}
                title="Your mock analysis will appear here"
                description="Add a mock result to see strongest and weakest sections, accuracy, attempt rate, skipped questions, time per question and comparison with the previous comparable mock."
                action={
                  <Button size="sm" variant="secondary" onClick={openAdd}>
                    <Plus className="h-3.5 w-3.5" /> Add mock result
                  </Button>
                }
              />
            </div>
          ) : (
            <div>
              <div className="border-b border-line/70 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
                      Analysis
                    </p>
                    <h2 className="mt-1 text-[18px] font-semibold leading-snug tracking-[-0.02em] text-ink">
                      {selected.name}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge variant="default">{formatDayAndDate(selected.test_date)}</Badge>
                      <Badge variant="default">{selected.exam_type}</Badge>
                      <Badge variant={selected.stage === 'mains' ? 'accent' : 'info'}>
                        {selected.stage.replace('_', ' ')}
                      </Badge>
                      <span className="text-[11px] text-faint">
                        {selected.platform} · {selected.duration_minutes} min
                      </span>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => openEdit(selected)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-line bg-surface-2/45 px-3 py-2.5">
                    <p className="text-[10.5px] text-faint">Score</p>
                    <p className="mt-1 font-mono text-[20px] font-semibold leading-none tabular-nums text-ink">
                      {fmtScore(Number(selected.total_score))}
                      <span className="text-[12px] font-normal text-faint">
                        {' '}
                        / {fmtScore(Number(selected.max_marks))}
                      </span>
                    </p>
                    <p className="mt-1.5 text-[10.5px] text-accent">
                      {formatNumber(metrics.scorePct, 1)}% of maximum
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-2/45 px-3 py-2.5">
                    <p className="text-[10.5px] text-faint">Overall accuracy</p>
                    <p className="mt-1 font-mono text-[20px] font-semibold leading-none tabular-nums text-ink">
                      {pct(metrics.accuracyPct)}
                    </p>
                    <p className="mt-1.5 text-[10.5px] text-faint">
                      {metrics.attempted} attempted · {metrics.correct} correct
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-2/45 px-3 py-2.5">
                    <p className="text-[10.5px] text-faint">Attempt rate</p>
                    <p className="mt-1 font-mono text-[20px] font-semibold leading-none tabular-nums text-ink">
                      {pct(metrics.attemptRatePct)}
                    </p>
                    <p className="mt-1.5 text-[10.5px] text-faint">
                      {metrics.attempted} of {metrics.totalQuestions} questions
                    </p>
                  </div>
                </div>

                {selected.percentile != null || selected.rank != null || selected.cutoff != null ? (
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                    {selected.percentile != null ? (
                      <span>
                        Percentile:{' '}
                        <span className="font-medium text-ink">
                          {formatNumber(Number(selected.percentile), 2)}
                        </span>
                      </span>
                    ) : null}
                    {selected.rank != null ? (
                      <span>
                        Rank:{' '}
                        <span className="font-medium text-ink">{formatNumber(Number(selected.rank))}</span>
                      </span>
                    ) : null}
                    {selected.cutoff != null ? (
                      <span>
                        Cutoff:{' '}
                        <span className="font-medium text-ink">{fmtScore(Number(selected.cutoff))}</span>
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                {insights.length > 0 ? (
                  <div className="rounded-xl border border-accent/20 bg-accent/[0.045] p-3.5">
                    <p className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                      <Sparkles className="h-3.5 w-3.5 text-accent" /> What your data says
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {insights.map((insight) => (
                        <li
                          key={insight}
                          className="flex items-start gap-2 text-[12px] leading-relaxed text-muted"
                        >
                          <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" />
                          {insight}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-success/20 bg-success/[0.05] p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-success">
                      <Trophy className="h-3.5 w-3.5" /> Strongest section
                    </p>
                    <p className="mt-1 text-[14px] font-semibold text-ink">
                      {metrics.strongest ? metrics.strongest.section.name : 'Not enough data'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {metrics.strongest
                        ? `Accuracy ${pct(metrics.strongest.accuracyPct)} · by accuracy`
                        : 'Add attempted questions with correct and incorrect counts.'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-warning/20 bg-warning/[0.05] p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-warning">
                      <ArrowDownRight className="h-3.5 w-3.5" /> Weakest section
                    </p>
                    <p className="mt-1 text-[14px] font-semibold text-ink">
                      {metrics.weakest ? metrics.weakest.section.name : 'Not enough data'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {metrics.weakest
                        ? `Accuracy ${pct(metrics.weakest.accuracyPct)} · needs the next revision block`
                        : 'At least two sections with attempts are needed to compare.'}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-[13px] font-semibold text-ink">Section performance</h3>
                    <span className="text-[10.5px] text-faint">
                      Incorrect and skipped shares are calculated only from recorded sections
                    </span>
                  </div>
                  {metrics.sections.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line px-3 py-5 text-center text-xs text-faint">
                      No sections were recorded for this mock. Use Edit to add section details.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {metrics.sections.map((section) => (
                        <SectionRow
                          key={section.section.id}
                          metrics={section}
                          maxIncorrect={maxIncorrect}
                          maxUnattempted={maxUnattempted}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <MockAnalysisChecklist key={selected.id} mock={selected} />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Explicit comparison --------------------------------------------- */}
      {selected && <MockInsights selected={selected} mocks={filtered} />}
      <section className="surface-card p-4 sm:p-5" aria-label="Compare mock tests">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Compare two mocks</h2>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
              Normalized percentages are always comparable. Raw marks are compared only when both papers have
              the same maximum marks.
            </p>
          </div>
          {mocks.length >= 2 ? (
            <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 xl:w-[440px]">
              <label>
                <span className="label">First mock</span>
                <select
                  value={compareAId}
                  onChange={(event) => setCompareA(event.target.value)}
                  className="field h-9 text-[12px]"
                >
                  {sortedMocks.map((m) => (
                    <option key={m.id} value={m.id}>
                      {formatShortDate(m.test_date)} · {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">Second mock</span>
                <select
                  value={compareBId}
                  onChange={(event) => setCompareB(event.target.value)}
                  className="field h-9 text-[12px]"
                >
                  {sortedMocks
                    .filter((m) => m.id !== compareAId)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatShortDate(m.test_date)} · {m.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          ) : null}
        </div>

        {mocks.length < 2 || !mockA || !mockB || !compareMetricsA || !compareMetricsB ? (
          <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-5 text-center text-xs text-faint">
            Add at least two mock results to compare them side by side.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 xl:grid-cols-[minmax(0,1fr)_190px_minmax(0,1fr)]">
            {[mockA, mockB].map((mock, index) => {
              const m = index === 0 ? compareMetricsA : compareMetricsB;
              return (
                <div
                  key={`${mock.id}-${index}`}
                  className={cn(
                    'rounded-xl border p-3.5',
                    index === 0 ? 'border-accent/25 bg-accent/[0.045]' : 'border-line bg-surface-2/35',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">
                        {index === 0 ? 'First · A' : 'Second · B'}
                      </p>
                      <p className="mt-0.5 truncate text-[13px] font-semibold text-ink">{mock.name}</p>
                      <p className="text-[10.5px] text-faint">
                        {formatShortDate(mock.test_date)} · {mock.exam_type} {mock.stage.replace('_', ' ')}
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-[14px] font-semibold tabular-nums text-ink">
                      {formatNumber(m.scorePct, 1)}%
                    </p>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-surface/60 px-2 py-1.5">
                      <p className="font-mono text-[13px] font-semibold tabular-nums text-ink">
                        {fmtScore(Number(mock.total_score))}/{fmtScore(Number(mock.max_marks))}
                      </p>
                      <p className="text-[10px] text-faint">Score</p>
                    </div>
                    <div className="rounded-lg bg-surface/60 px-2 py-1.5">
                      <p className="font-mono text-[13px] font-semibold tabular-nums text-ink">
                        {pct(m.accuracyPct)}
                      </p>
                      <p className="text-[10px] text-faint">Accuracy</p>
                    </div>
                    <div className="rounded-lg bg-surface/60 px-2 py-1.5">
                      <p className="font-mono text-[13px] font-semibold tabular-nums text-ink">
                        {pct(m.attemptRatePct)}
                      </p>
                      <p className="text-[10px] text-faint">Attempt rate</p>
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex flex-col justify-center gap-2 rounded-xl border border-line bg-surface-2/35 p-3.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">
                A compared with B
              </p>
              {deltaNormalized != null ? (
                <p
                  className={cn(
                    'flex items-center gap-1.5 text-[13px] font-semibold',
                    deltaNormalized >= 0 ? 'text-success' : 'text-danger',
                  )}
                >
                  {deltaNormalized >= 0 ? (
                    <ArrowUpRight className="h-4 w-4" />
                  ) : (
                    <ArrowDownRight className="h-4 w-4" />
                  )}
                  {deltaNormalized >= 0 ? '+' : ''}
                  {round1(deltaNormalized)} percentage points
                </p>
              ) : null}
              {sameMax && deltaRaw != null ? (
                <p className="text-[11px] leading-relaxed text-muted">
                  Same maximum marks:{' '}
                  <span className="font-medium text-ink">
                    {deltaRaw >= 0 ? '+' : ''}
                    {fmtScore(deltaRaw)} marks
                  </span>
                  .
                </p>
              ) : (
                <p className="text-[11px] leading-relaxed text-muted">
                  Maximum marks differ, so raw marks are not compared. Only normalized percentages are shown.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      <MockFormDialog open={formOpen} onOpenChange={setFormOpen} mock={editingMock} />
    </div>
  );
}
