import { Picker } from '@/components/ui/Picker'
import { useEffect, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { useSettings } from '@/hooks/useStudyData';
import { queryKeys, saveMockTest } from '@/lib/database';
import { getTodayKey } from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { computeAccuracy, round1 } from '@/lib/calculations';
import { cn } from '@/lib/utils';
import type { MockStage, MockTestInput, MockTestWithSections } from '@/types/database.types';

const EXAM_TYPES = [
  'SBI PO',
  'SBI Clerk',
  'IBPS PO',
  'IBPS Clerk',
  'RRB PO',
  'RRB Clerk',
  'SSC CGL',
  'SSC CHSL',
  'Custom',
];
const DEFAULT_SECTIONS = ['English Language', 'Quantitative Aptitude', 'Logical Reasoning'];

const optionalNonNegative = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || (Number.isFinite(Number(value)) && Number(value) >= 0),
    'Enter 0 or a positive number.',
  );
const optionalWholeNumber = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || (Number.isInteger(Number(value)) && Number(value) >= 0),
    'Enter a whole number (0 or more).',
  );

const sectionSchema = z
  .object({
    name: z.string().trim().min(2, 'Section name is required.').max(60),
    max_marks: optionalNonNegative,
    score: z
      .string()
      .trim()
      .refine((x) => Number.isFinite(Number(x)), 'Enter a valid score.'),
    total_questions: optionalWholeNumber,
    attempted_questions: optionalWholeNumber,
    correct_answers: optionalWholeNumber,
    incorrect_answers: optionalWholeNumber,
    time_minutes: optionalNonNegative,
    marks_per_correct: optionalNonNegative,
    negative_marking: optionalNonNegative,
  })
  .superRefine((section, ctx) => {
    const total = Number(section.total_questions || 0);
    const attempted = Number(
      section.attempted_questions || Number(section.correct_answers) + Number(section.incorrect_answers),
    );
    const correct = Number(section.correct_answers || 0);
    const incorrect = Number(section.incorrect_answers || 0);
    if (attempted > total) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['attempted_questions'],
        message: 'Attempted cannot be more than total questions.',
      });
    }
    if (total > 0 || attempted > 0 || correct > 0 || incorrect > 0) {
      if (correct + incorrect !== attempted) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['correct_answers'],
          message: 'Correct + incorrect must equal attempted.',
        });
      }
    }
  });

const mockSchema = z.object({
  test_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.'),
  name: z.string().trim().min(2, 'Mock name is required.').max(100, 'Keep the name under 100 characters.'),
  exam_type: z.string().min(1, 'Choose an exam.'),
  stage: z.enum(['prelims', 'mains', 'sectional', 'full_length']),
  platform: z.string().trim().min(2, 'Platform is required.').max(40),
  total_score: z
    .string()
    .trim()
    .min(1, 'Total score is required.')
    .refine((value) => Number.isFinite(Number(value)), 'Enter a valid score.'),
  max_marks: z
    .string()
    .trim()
    .min(1, 'Maximum marks are required.')
    .refine((value) => Number.isFinite(Number(value)) && Number(value) > 0, 'Must be greater than 0.'),
  duration_minutes: z
    .string()
    .trim()
    .min(1, 'Duration is required.')
    .refine(
      (value) => Number.isInteger(Number(value)) && Number(value) > 0 && Number(value) <= 600,
      'Enter minutes between 1 and 600.',
    ),
  percentile: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || (Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 100),
      'Percentile must be between 0 and 100.',
    ),
  rank: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || (Number.isInteger(Number(value)) && Number(value) > 0),
      'Rank must be a whole number above 0.',
    ),
  cutoff: z
    .string()
    .trim()
    .refine((value) => value === '' || Number.isFinite(Number(value)), 'Enter a valid cutoff.'),
  sections: z.array(sectionSchema),
});

type MockFormValues = z.infer<typeof mockSchema>;

function emptySection(name = ''): MockFormValues['sections'][number] {
  return {
    name,
    max_marks: '',
    score: '',
    total_questions: '',
    attempted_questions: '',
    correct_answers: '',
    incorrect_answers: '',
    time_minutes: '',
    marks_per_correct: '1',
    negative_marking: '0.25',
  };
}

function defaultsFor(date: string, mockDuration: number): MockFormValues {
  return {
    test_date: date,
    name: '',
    exam_type: 'SBI PO',
    stage: 'prelims',
    platform: 'Guidely',
    total_score: '',
    max_marks: '100',
    duration_minutes: String(mockDuration),
    percentile: '',
    rank: '',
    cutoff: '',
    sections: DEFAULT_SECTIONS.map((name) => emptySection(name)),
  };
}

function fromMock(mock: MockTestWithSections): MockFormValues {
  return {
    test_date: mock.test_date,
    name: mock.name,
    exam_type: mock.exam_type,
    stage: mock.stage as MockStage,
    platform: mock.platform,
    total_score: String(mock.total_score),
    max_marks: String(mock.max_marks),
    duration_minutes: String(mock.duration_minutes),
    percentile: mock.percentile == null ? '' : String(mock.percentile),
    rank: mock.rank == null ? '' : String(mock.rank),
    cutoff: mock.cutoff == null ? '' : String(mock.cutoff),
    sections: mock.sections.map((s) => ({
      name: s.name,
      max_marks: s.max_marks == null ? '' : String(s.max_marks),
      score: s.score == null ? '' : String(s.score),
      total_questions: s.total_questions ? String(s.total_questions) : '',
      attempted_questions: s.attempted_questions ? String(s.attempted_questions) : '',
      correct_answers: s.correct_answers ? String(s.correct_answers) : '',
      incorrect_answers: s.incorrect_answers ? String(s.incorrect_answers) : '',
      time_minutes: s.time_minutes == null ? '' : String(s.time_minutes),
      marks_per_correct: String(s.marks_per_correct),
      negative_marking: String(s.negative_marking),
    })),
  };
}

function num(value: string | undefined, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function optNum(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toInput(values: MockFormValues, existing?: MockTestWithSections | null): MockTestInput {
  return {
    test_date: values.test_date,
    name: values.name.trim(),
    exam_type: values.exam_type.trim(),
    stage: values.stage,
    platform: values.platform.trim(),
    total_score: num(values.total_score),
    max_marks: num(values.max_marks),
    duration_minutes: num(values.duration_minutes),
    percentile: optNum(values.percentile),
    rank: values.rank.trim() === '' ? null : num(values.rank),
    cutoff: optNum(values.cutoff),
    analysis_checklist: existing?.analysis_checklist ?? {},
    mistake_notes: existing?.mistake_notes ?? null,
    sections: values.sections.map((s, index) => ({
      id: existing?.sections[index]?.id,
      name: s.name.trim(),
      max_marks: optNum(s.max_marks),
      score: optNum(s.score),
      total_questions: num(s.total_questions),
      attempted_questions: s.attempted_questions.trim()
        ? num(s.attempted_questions)
        : num(s.correct_answers) + num(s.incorrect_answers),
      correct_answers: num(s.correct_answers),
      incorrect_answers: num(s.incorrect_answers),
      time_minutes: optNum(s.time_minutes),
      marks_per_correct: s.marks_per_correct.trim() === '' ? 1 : num(s.marks_per_correct, 1),
      negative_marking: s.negative_marking.trim() === '' ? 0.25 : num(s.negative_marking, 0.25),
    })),
  };
}

interface MockFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mock?: MockTestWithSections | null;
}

export function MockFormDialog({ open, onOpenChange, mock = null }: MockFormDialogProps) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: settings } = useSettings();
  const mockDuration = settings?.default_mock_duration_minutes ?? 60;

  const {
    register,
    setValue,
    handleSubmit,
    reset,
    control,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<MockFormValues>({
    resolver: zodResolver(mockSchema),
    defaultValues: defaultsFor(getTodayKey(), mockDuration),
  });

  const [detailed, setDetailed] = useState(false);
  const { fields, append, remove } = useFieldArray({ control, name: 'sections' });

  useEffect(() => {
    if (!open) return;
    setDetailed(!!mock?.sections.length);
    const v = mock ? fromMock(mock) : defaultsFor(getTodayKey(), mockDuration);
    if (!v.sections.length) v.sections = DEFAULT_SECTIONS.map((name) => emptySection(name));
    reset(v);
  }, [open, mock, mockDuration, reset]);

  const sectionValues = watch('sections');

  const onSubmit = async (values: MockFormValues) => {
    try {
      if (Number(values.total_score) > Number(values.max_marks))
        throw new Error('Total score exceeds maximum marks.');
      await saveMockTest(
        toInput({ ...values, sections: detailed ? values.sections : [] }, mock),
        mock?.id ?? null,
      );
      await queryClient.invalidateQueries({ queryKey: queryKeys.mocks(userId) });
      onOpenChange(false);
      toast({
        variant: 'success',
        title: mock ? 'Mock test updated' : 'Mock test saved',
        description: 'Section accuracy, attempt rate and comparison are calculated automatically.',
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not save the mock test',
        description: toAppError(error).userMessage,
      });
    }
  };

  const sectionsError = errors.sections?.message ?? errors.sections?.root?.message;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{mock ? 'Edit mock test' : 'Add mock test result'}</DialogTitle>
          <DialogDescription>Enter your reported score or calculate it from your sections.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="flex gap-2">
            {['Quick entry', 'Detailed entry'].map((label, i) => (
              <button
                type="button"
                key={label}
                aria-pressed={detailed === !!i}
                className="lab-control aria-pressed:!border-accent aria-pressed:!text-accent"
                onClick={() => {
                  if (
                    !i &&
                    mock?.sections.length &&
                    !confirm('Quick entry will remove the section details when saved. Continue?')
                  )
                    return;
                  setDetailed(!!i);
                  if (!i)
                    setValue(
                      'sections',
                      DEFAULT_SECTIONS.map((name) => emptySection(name)),
                    );
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="label">Mock name</span>
              <input
                {...register('name')}
                placeholder="e.g. SBI PO Prelims Mock 01"
                className="field"
                autoComplete="off"
              />
              {errors.name ? <p className="mt-1 text-[11px] text-danger">{errors.name.message}</p> : null}
            </label>

            <label className="block">
              <span className="label">Exam</span>
              <input {...register('exam_type')} list="exam-list" className="field" />
              <datalist id="exam-list">
                {EXAM_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </datalist>
              {errors.exam_type && <small className="text-danger">{errors.exam_type.message}</small>}
            </label>
            <label className="block">
              <span className="label">Stage</span>
              <select {...register('stage')} className="field">
                <option value="prelims">Prelims</option>
                <option value="mains">Mains</option>
                <option value="sectional">Sectional</option>
                <option value="full_length">Full Length</option>
              </select>
            </label>

            <label className="block">
              <span className="label">Date</span>
              <Picker type="date" {...register('test_date')} className="field font-mono" />
              {errors.test_date ? (
                <p className="mt-1 text-[11px] text-danger">{errors.test_date.message}</p>
              ) : null}
            </label>
            <label className="block">
              <span className="label">Platform</span>
              <input {...register('platform')} placeholder="Guidely" className="field" />
              {errors.platform ? <p className="mt-1 text-[11px] text-danger">{errors.platform.message}</p> : null}
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="label">Total score</span>
              <input
                {...register('total_score')}
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="e.g. 58.5"
                className="field font-mono tabular-nums"
              />
              {errors.total_score ? (
                <p className="mt-1 text-[11px] text-danger">{errors.total_score.message}</p>
              ) : null}
            </label>
            <label className="block">
              <span className="label">Maximum marks</span>
              <input
                {...register('max_marks')}
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="100"
                className="field font-mono tabular-nums"
              />
              {errors.max_marks ? (
                <p className="mt-1 text-[11px] text-danger">{errors.max_marks.message}</p>
              ) : null}
            </label>
            <label className="block">
              <span className="label">Duration (minutes)</span>
              <input
                {...register('duration_minutes')}
                type="number"
                inputMode="numeric"
                className="field font-mono tabular-nums"
              />
              {errors.duration_minutes ? (
                <p className="mt-1 text-[11px] text-danger">{errors.duration_minutes.message}</p>
              ) : null}
            </label>
            <label className="block">
              <span className="label">Percentile (optional)</span>
              <input
                {...register('percentile')}
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="—"
                className="field font-mono tabular-nums"
              />
              {errors.percentile ? (
                <p className="mt-1 text-[11px] text-danger">{errors.percentile.message}</p>
              ) : null}
            </label>
            <label className="block">
              <span className="label">Rank (optional)</span>
              <input
                {...register('rank')}
                type="number"
                inputMode="numeric"
                placeholder="—"
                className="field font-mono tabular-nums"
              />
              {errors.rank ? <p className="mt-1 text-[11px] text-danger">{errors.rank.message}</p> : null}
            </label>
            <label className="block">
              <span className="label">Cutoff (optional)</span>
              <input
                {...register('cutoff')}
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="—"
                className="field font-mono tabular-nums"
              />
              {errors.cutoff ? <p className="mt-1 text-[11px] text-danger">{errors.cutoff.message}</p> : null}
            </label>
          </div>

          {detailed && (
            <div className="rounded-2xl border border-line bg-surface-2/30 p-3">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                <div>
                  <p className="text-[13px] font-semibold text-ink">Section-wise performance</p>
                  <p className="mt-0.5 text-[11px] text-faint">
                    Leave anything unknown blank. The score is calculated only when you leave section score empty.
                  </p>
                </div>
                <Button type="button" size="sm" variant="secondary" onClick={() => append(emptySection())}>
                  <Plus className="h-3.5 w-3.5" /> Add section
                </Button>
              </div>

              {sectionsError ? <p className="mb-2 px-1 text-[11px] text-danger">{sectionsError}</p> : null}

              <div className="space-y-2.5">
                {fields.map((field, index) => {
                  const current = sectionValues?.[index];
                  const total = num(current?.total_questions);
                  const attempted =
                    optNum(current?.attempted_questions) ??
                    num(current?.correct_answers) + num(current?.incorrect_answers);
                  const correct = num(current?.correct_answers);
                  const incorrect = num(current?.incorrect_answers);
                  const accuracy = computeAccuracy(correct, incorrect);
                  const computedScore =
                    correct * (current?.marks_per_correct?.trim() ? num(current.marks_per_correct, 1) : 1) -
                    incorrect * (current?.negative_marking?.trim() ? num(current.negative_marking, 0.25) : 0.25);
                  const sectionErrors = errors.sections?.[index];
                  return (
                    <div key={field.id} className="rounded-xl border border-line bg-surface p-3">
                      <div className="flex items-end gap-2">
                        <label className="min-w-0 flex-1">
                          <span className="label">Section {index + 1}</span>
                          <input
                            {...register(`sections.${index}.name`)}
                            placeholder="e.g. English Language"
                            className="field field-sm h-9"
                          />
                          {sectionErrors?.name ? (
                            <p className="mt-1 text-[11px] text-danger">{sectionErrors.name.message}</p>
                          ) : null}
                        </label>
                        <button
                          type="button"
                          aria-label={`Remove section ${index + 1}`}
                          title="Remove section"
                          disabled={fields.length === 1}
                          onClick={() => remove(index)}
                          className="focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-lg text-faint transition-colors hover:bg-danger/10 hover:text-danger disabled:pointer-events-none disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-5">
                        <label className="block">
                          <span className="label">Max marks</span>
                          <input
                            {...register(`sections.${index}.max_marks`)}
                            type="number"
                            step="0.01"
                            placeholder="—"
                            className="field field-sm h-9 font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="label">Score</span>
                          <input
                            {...register(`sections.${index}.score`)}
                            type="number"
                            step="0.01"
                            placeholder="auto"
                            className="field field-sm h-9 font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="label">Total Qs</span>
                          <input
                            {...register(`sections.${index}.total_questions`)}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder="0"
                            className="field field-sm h-9 font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="label">Attempted</span>
                          <input
                            {...register(`sections.${index}.attempted_questions`)}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder="0"
                            className="field field-sm h-9 font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="label">Unattempted</span>
                          <input
                            value={total > attempted ? String(total - attempted) : '0'}
                            readOnly
                            tabIndex={-1}
                            aria-label="Unattempted questions (calculated)"
                            className="field field-sm h-9 cursor-default bg-surface-3/50 font-mono text-faint"
                          />
                        </label>
                        <label className="block">
                          <span className="label">Correct</span>
                          <input
                            {...register(`sections.${index}.correct_answers`)}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder="0"
                            className="field field-sm h-9 font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="label">Incorrect</span>
                          <input
                            {...register(`sections.${index}.incorrect_answers`)}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder="0"
                            className="field field-sm h-9 font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="label">Time (min)</span>
                          <input
                            {...register(`sections.${index}.time_minutes`)}
                            type="number"
                            step="0.1"
                            min={0}
                            placeholder="—"
                            className="field field-sm h-9 font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="label">Marks / correct</span>
                          <input
                            {...register(`sections.${index}.marks_per_correct`)}
                            type="number"
                            step="0.01"
                            min={0}
                            className="field field-sm h-9 font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="label">Negative</span>
                          <input
                            {...register(`sections.${index}.negative_marking`)}
                            type="number"
                            step="0.01"
                            min={0}
                            className="field field-sm h-9 font-mono"
                          />
                        </label>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
                        <span>
                          Accuracy:{' '}
                          <span className="font-medium text-ink">
                            {accuracy === null ? '—' : `${round1(accuracy)}%`}
                          </span>
                        </span>
                        <span>
                          Calculated score: <span className="font-medium text-ink">{round1(computedScore)}</span>
                          <span> (used only if Score is blank)</span>
                        </span>
                      </div>
                      {sectionErrors?.attempted_questions ? (
                        <p className="mt-1 text-[11px] text-danger">{sectionErrors.attempted_questions.message}</p>
                      ) : null}
                      {sectionErrors?.correct_answers ? (
                        <p className="mt-1 text-[11px] text-danger">{sectionErrors.correct_answers.message}</p>
                      ) : null}
                      {sectionErrors?.max_marks ? (
                        <p className="mt-1 text-[11px] text-danger">{sectionErrors.max_marks.message}</p>
                      ) : null}
                      {sectionErrors?.score ? (
                        <p className="mt-1 text-[11px] text-danger">{sectionErrors.score.message}</p>
                      ) : null}
                      {sectionErrors?.time_minutes ? (
                        <p className="mt-1 text-[11px] text-danger">{sectionErrors.time_minutes.message}</p>
                      ) : null}
                      {sectionErrors?.marks_per_correct ? (
                        <p className="mt-1 text-[11px] text-danger">{sectionErrors.marks_per_correct.message}</p>
                      ) : null}
                      {sectionErrors?.negative_marking ? (
                        <p className="mt-1 text-[11px] text-danger">{sectionErrors.negative_marking.message}</p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <button
                className="lab-control mt-3"
                type="button"
                onClick={() => {
                  const result = sectionValues.reduce(
                    (n, s) =>
                      n +
                      (optNum(s.score) ??
                        num(s.correct_answers) * (optNum(s.marks_per_correct) ?? 1) -
                          num(s.incorrect_answers) * (optNum(s.negative_marking) ?? 0.25)),
                    0,
                  );
                  setValue('total_score', String(Math.round(result * 100) / 100), { shouldValidate: true });
                }}
              >
                Use section scores as total
              </button>
            </div>
          )}
          <DialogFooter
            className={cn(
              'sticky bottom-0 -mx-1 border-t border-line/70 bg-surface/95 px-1 pb-1 pt-3 backdrop-blur',
            )}
          >
            <span className="mr-auto text-xs text-muted">
              Score · {watch('total_score') || '—'} / {watch('max_marks')}
            </span>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {mock ? 'Save changes' : 'Save mock test'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
