import { BarChart3, BookOpenText, Brain, Calculator, Globe2, type LucideIcon } from 'lucide-react';

export type SubjectSectionSlug =
  | 'maths-calculation'
  | 'data-interpretation'
  | 'reasoning'
  | 'english'
  | 'general-awareness';

export interface SubjectSectionConfig {
  slug: SubjectSectionSlug;
  navLabel: string;
  shortLabel: string;
  pageTitle: string;
  eyebrow: string;
  description: string;
  focusLine: string;
  icon: LucideIcon;
  color: string;
  /** Subject rows in the database that belong to this section, in display order. */
  dbSlugs: string[];
  /** Default Monday-to-Sunday topics. Overrides are saved in study preferences. */
  rotation: string[];
  notes: { title: string; items: string[] };
  hasCalculationSheet?: boolean;
}

export const SUBJECT_SECTIONS: SubjectSectionConfig[] = [
  {
    slug: 'maths-calculation',
    navLabel: 'Maths + Calculation',
    shortLabel: 'Maths',
    pageTitle: 'Maths, calculation and simplification',
    eyebrow: 'Concept first, then practice',
    description:
      'Learn one concept, then practise the same topic straight away. Short daily calculation drills keep your speed warm.',
    focusLine: 'Concept first, then practice on the same topic. Tick sessions as you finish.',
    icon: Calculator,
    color: '#609cff',
    dbSlugs: ['maths', 'calculation'],
    hasCalculationSheet: true,
    rotation: [
      'Percentage',
      'Ratio and Proportion',
      'Average',
      'Profit and Loss',
      'Simple Interest + Compound Interest',
      'Time and Work / Weak Topics',
      'Speed, Time and Distance / Weak Topics',
    ],
    notes: {
      title: 'How to study this section',
      items: [
        'Read or watch one concept, then solve the same topic in the next session.',
        'Start with 20–25 simplification questions before the main concept block.',
        'Write down the formula you missed. Add it to the calculation sheet notes.',
        'If a session is only partly done, mark it partial so the credit is kept.',
      ],
    },
  },
  {
    slug: 'data-interpretation',
    navLabel: 'Data Interpretation',
    shortLabel: 'DI',
    pageTitle: 'Data Interpretation',
    eyebrow: 'Read, estimate, solve',
    description:
      'Read the chart, find the right numbers and practise timed sets. Estimation with fractions saves more time than long division.',
    focusLine: 'One set at a time. Read the question before you read the chart.',
    icon: BarChart3,
    color: '#2DD4BF',
    dbSlugs: ['data_interpretation'],
    rotation: [
      'Table DI',
      'Bar Graph DI',
      'Line Graph DI',
      'Pie Chart DI',
      'Caselet DI',
      'Mixed DI',
      'Weak-topic revision',
    ],
    notes: {
      title: 'DI method',
      items: [
        'Read the question first, then look at the chart.',
        'Note the units and the year before you calculate.',
        'Use fractions and percentages to estimate. Avoid long division.',
        'If one set takes more than about six minutes, skip it and come back.',
      ],
    },
  },
  {
    slug: 'reasoning',
    navLabel: 'Reasoning',
    shortLabel: 'Reasoning',
    pageTitle: 'Reasoning',
    eyebrow: 'Practice mode',
    description:
      'Puzzles, seating arrangement and logic. Speed comes from solving full sets in a fixed order, not from reading notes.',
    focusLine: 'Solve one full set at a time. Review wrong puzzles the same day.',
    icon: Brain,
    color: '#a58aff',
    dbSlugs: ['reasoning'],
    rotation: [
      'Inequality + Syllogism',
      'Blood Relations + Direction + Ranking',
      'Linear + Circular Seating',
      'Floor + Flat + Box Puzzles',
      'Month / Day Scheduling Puzzles',
      'Mixed Reasoning / Weak Areas',
      'Mixed Reasoning / Weak Areas',
    ],
    notes: {
      title: 'Practice rules',
      items: [
        'Start with puzzles and seating arrangement while your mind is fresh.',
        'Read all clues once, draw the base diagram, then place the definite clues.',
        'Do not jump between sets. Finish or leave a set with a clear reason.',
        'Mark any topic you got wrong as Needs revision in the topic tracker.',
      ],
    },
  },
  {
    slug: 'english',
    navLabel: 'English',
    shortLabel: 'English',
    pageTitle: 'English',
    eyebrow: 'A little every day',
    description:
      'Grammar, vocabulary and reading. Add new words and rules as notes on each topic so revision stays quick.',
    focusLine: 'Read, note, revise. Small daily batches beat one long weekly session.',
    icon: BookOpenText,
    color: '#ffad55',
    dbSlugs: ['english'],
    rotation: [
      'Grammar',
      'Vocabulary',
      'Reading Comprehension Concepts',
      'Error Detection Concepts',
      'Sentence Improvement',
      'Editorial Reading',
      'Weekly revision',
    ],
    notes: {
      title: 'Daily routine',
      items: [
        'Read one editorial or short passage and note five useful words.',
        'Revise the previous day’s words before you add new ones.',
        'For error detection, check subject–verb agreement, tense and prepositions first.',
        'Use the pencil button on a topic to save a word list or a grammar rule.',
      ],
    },
  },
  {
    slug: 'general-awareness',
    navLabel: 'General Awareness',
    shortLabel: 'GA',
    pageTitle: 'General Awareness',
    eyebrow: 'Short daily revision',
    description:
      'Banking, financial and current affairs. Revise a small set every day instead of cramming at the end of the week.',
    focusLine: 'One daily revision block. Banking and financial awareness first.',
    icon: Globe2,
    color: '#fa7c9c',
    dbSlugs: ['general_awareness'],
    rotation: [
      'Banking Awareness',
      'RBI and Banking Updates',
      'Financial Awareness',
      'Economic Awareness',
      'Government Schemes',
      'Static GK',
      'Weekly current affairs revision',
    ],
    notes: {
      title: 'Daily routine',
      items: [
        'Revise banking terms and RBI updates first. They repeat often in exams.',
        'Group current affairs by theme: appointments, schemes, reports and awards.',
        'Add a short note to a topic for facts you forget often.',
        'On weekends, revise the full week instead of reading new material.',
      ],
    },
  },
];

export function getSubjectSection(slug: string | undefined): SubjectSectionConfig | undefined {
  return SUBJECT_SECTIONS.find((section) => section.slug === slug);
}
