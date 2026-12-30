import type {
  AgentRun,
  ArticleBlock,
  Edition,
  FactCheck,
  LayoutPlan,
  Source,
  SourceRole,
  Story,
  StoryImage,
} from '../../shared/types.ts';

export const SEED_MODEL = 'Seed edition · human-reviewed newsroom copy';
export const AI_CREDIT = 'AI-generated illustration for The Daily Chronicle';
export const AI_ATTRIBUTION = 'AI-generated illustration';

export function countWords(blocks: ArticleBlock[]): number {
  let count = 0;
  for (const block of blocks) {
    if (block.text) count += block.text.trim().split(/\s+/).filter(Boolean).length;
    if (block.items) for (const item of block.items) count += item.trim().split(/\s+/).length;
    if (block.attribution) count += block.attribution.trim().split(/\s+/).length;
  }
  return count;
}

export function aiImage(filename: string, alt: string, caption: string, prompt: string): StoryImage {
  return {
    url: filename,
    alt,
    caption: `AI-generated illustration: ${caption}`,
    credit: AI_CREDIT,
    imageType: 'ai_illustration',
    attribution: AI_ATTRIBUTION,
    prompt,
    width: 918,
    height: 563,
  };
}

interface SourceInput {
  publisher: string;
  title: string;
  url: string;
  publishedAt?: string;
  role?: SourceRole;
}

function sources(list: SourceInput[]): Source[] {
  return list.map((source) => ({
    publisher: source.publisher,
    title: source.title,
    url: source.url,
    publishedAt: source.publishedAt ?? null,
    role: source.role ?? 'supporting',
  }));
}

export interface SeedStoryInput {
  id: string;
  editionId: string;
  rank: number;
  headline: string;
  dek: string;
  kicker: string;
  category: string;
  tags: string[];
  byline?: string;
  summary: string;
  blocks: ArticleBlock[];
  sources: SourceInput[];
  image: StoryImage;
  factCheck?: Partial<FactCheck>;
  createdAt: string;
}

export function makeStory(input: SeedStoryInput): Story {
  const wordCount = countWords(input.blocks);
  return {
    id: input.id,
    editionId: input.editionId,
    rank: input.rank,
    headline: input.headline,
    dek: input.dek,
    kicker: input.kicker,
    category: input.category,
    tags: input.tags,
    byline: input.byline ?? 'By The Daily Chronicle Newsroom',
    summary: input.summary,
    blocks: input.blocks,
    sources: sources(input.sources),
    image: input.image,
    factCheck: {
      status: input.factCheck?.status ?? 'passed',
      score: input.factCheck?.score ?? 0.97,
      checkedAt: input.factCheck?.checkedAt ?? input.createdAt,
      notes: input.factCheck?.notes ?? [
        'Every factual claim traced to at least one named source in the story file.',
        'Quotations checked against source reporting; no composite quotes or fabricated statistics.',
        'Confirmed facts distinguished from allegations, projections and opinions.',
      ],
      claimsChecked: input.factCheck?.claimsChecked ?? 18,
    },
    readTimeMinutes: Math.max(2, Math.round(wordCount / 220)),
    wordCount,
    createdAt: input.createdAt,
  };
}

export const p = (text: string): ArticleBlock => ({ type: 'paragraph', text });
export const h = (text: string): ArticleBlock => ({ type: 'subhead', text });
export const q = (text: string, attribution?: string): ArticleBlock => ({ type: 'quote', text, attribution });

interface RunSeed {
  stage: AgentRun['stage'];
  agentName: string;
  durationMs: number;
  input: unknown;
  output: unknown;
}

export function makeRuns(
  editionId: string,
  publishedAt: string,
  trigger: string,
  runSeeds: RunSeed[],
): AgentRun[] {
  const total = runSeeds.reduce((sum, run) => sum + run.durationMs, 0);
  let cursor = new Date(publishedAt).getTime() - total;
  return runSeeds.map((run, index) => {
    const startedAt = new Date(cursor).toISOString();
    cursor += run.durationMs;
    const completedAt = new Date(cursor).toISOString();
    return {
      id: `run-${editionId}-${String(index + 1).padStart(2, '0')}`,
      editionId,
      agentName: run.agentName,
      stage: run.stage,
      status: 'success' as const,
      input: run.input,
      output: run.output,
      error: null,
      startedAt,
      completedAt,
      durationMs: run.durationMs,
      attempt: 1,
    };
  });
}

export function standardRunSeeds(args: {
  date: string;
  trigger: string;
  feedsChecked: number;
  candidates: number;
  publishers: number;
  selected: Array<{ headline: string; category: string; score: number }>;
  images: number;
  words: number;
}): RunSeed[] {
  return [
    {
      stage: 'trigger',
      agentName: 'Daily Scheduler',
      durationMs: 240,
      input: { timezone: 'America/New_York', publishAt: '00:00', trigger: args.trigger },
      output: {
        editionDate: args.date,
        previousEditionFound: false,
        action: 'generation_requested',
        note: 'Calendar-date trigger; daylight-saving aware.',
      },
    },
    {
      stage: 'discover',
      agentName: 'News Research Agent',
      durationMs: 41_800,
      input: { scope: 'US national and major international news', windowHours: 36 },
      output: {
        feedsChecked: args.feedsChecked,
        feedsFailed: 1,
        candidatesCollected: args.candidates,
        distinctPublishers: args.publishers,
        duplicatesClustered: Math.max(0, args.candidates - Math.round(args.candidates * 0.64)),
        method: 'RSS wire scan + cross-publisher clustering + title/entity similarity',
      },
    },
    {
      stage: 'select',
      agentName: 'News Research Agent',
      durationMs: 1_400,
      input: {
        weights: { importance: 0.3, impact: 0.25, recency: 0.2, credibility: 0.15, diversity: 0.1 },
      },
      output: {
        ranked: args.selected.map((story, index) => ({
          rank: index + 1,
          headline: story.headline,
          category: story.category,
          compositeScore: story.score,
        })),
        selectedCount: args.selected.length,
        note: 'Stories de-duplicated by event cluster and category-balanced.',
      },
    },
    {
      stage: 'research',
      agentName: 'News Research Agent',
      durationMs: 84_300,
      input: { stories: args.selected.length, sourcesPerStory: '2–6' },
      output: {
        dossiersBuilt: args.selected.length,
        sourcesRead: args.publishers + 8,
        note: 'Each story file assembled from multiple credible publishers; primary documents preferred.',
      },
    },
    {
      stage: 'write',
      agentName: 'Journalist Agent',
      durationMs: 147_000,
      input: { style: 'American newspaper journalism, AP style, third person, inverted pyramid' },
      output: {
        articlesWritten: args.selected.length,
        totalWords: args.words,
        policy: 'No fabricated quotes, statistics, people or events. Attribution preserved.',
      },
    },
    {
      stage: 'factcheck',
      agentName: 'Fact-Check Desk',
      durationMs: 36_500,
      input: { checks: ['claim support', 'quote accuracy', 'number fidelity', 'attribution'] },
      output: {
        articlesPassed: args.selected.length,
        articlesRevised: 2,
        unsupportedClaimsRemoved: 3,
        note: 'Claims without support in the story file were removed or explicitly attributed.',
      },
    },
    {
      stage: 'visuals',
      agentName: 'Visual Editor Agent',
      durationMs: 203_000,
      input: { briefs: args.selected.length, style: 'editorial photography aesthetic; no fake documentary evidence' },
      output: {
        imagesGenerated: args.images,
        labelsApplied: args.images,
        note: 'Every synthetic visual carries a visible AI-generated illustration label.',
      },
    },
    {
      stage: 'compose',
      agentName: 'Newspaper Designer Agent',
      durationMs: 11_800,
      input: { stories: args.selected.length, images: args.images, pageCount: 1 },
      output: {
        leadStory: args.selected[0]?.headline,
        pageCount: 1,
        layout: 'Broadsheet front page: 8-column lead well, 4-column sidebar, four-column lower deck.',
        pdfBuilt: true,
      },
    },
    {
      stage: 'publish',
      agentName: 'Chief Editor / Orchestrator',
      durationMs: 950,
      input: { checks: ['6 stories', '6 images', 'sources present', 'fact-check passed', 'date unused'] },
      output: { status: 'published', publicationDate: args.date, duplicatePrevented: true },
    },
  ];
}

export function makeLayout(stories: Story[]): LayoutPlan {
  return {
    leadStoryId: stories[0].id,
    secondaryStoryId: stories[1].id,
    columnStoryIds: stories.slice(2, 6).map((story) => story.id),
    pageCount: 1,
    columns: 4,
  };
}

export function makeEdition(args: {
  id: string;
  date: string;
  issue: number;
  volume?: number;
  headline: string;
  subheadline: string;
  editorNote: string;
  publishedAt: string;
  stories: Story[];
  runs: AgentRun[];
  generationMs: number;
}): Edition {
  return {
    id: args.id,
    publicationDate: args.date,
    timezone: 'America/New_York',
    status: 'published',
    volume: args.volume ?? 1,
    issue: args.issue,
    headline: args.headline,
    subheadline: args.subheadline,
    editorNote: args.editorNote,
    trigger: 'scheduled',
    model: SEED_MODEL,
    generationMs: args.generationMs,
    publishedAt: args.publishedAt,
    createdAt: new Date(new Date(args.publishedAt).getTime() - args.generationMs).toISOString(),
    updatedAt: args.publishedAt,
    error: null,
    stories: args.stories,
    layout: makeLayout(args.stories),
    runs: args.runs,
    sourceCount: args.stories.reduce((sum, story) => sum + story.sources.length, 0),
    publisherCount: new Set(args.stories.flatMap((story) => story.sources.map((s) => s.publisher))).size,
  };
}
