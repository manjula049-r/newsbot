/** Types shared by the newsroom server and the reader-facing web app. */

export type EditionStatus = 'queued' | 'generating' | 'draft' | 'published' | 'failed';

export type ImageType = 'ai_illustration' | 'editorial_photo' | 'file_photo' | 'illustration';

export type SourceRole = 'primary' | 'supporting' | 'reference';

export type BlockType = 'paragraph' | 'subhead' | 'quote' | 'list';

export interface ArticleBlock {
  type: BlockType;
  /** Paragraph text, subhead text, or quote text. */
  text?: string;
  /** Attribution line for a pull quote. */
  attribution?: string;
  /** Bulleted items when type === 'list'. */
  items?: string[];
}

export interface Source {
  id?: string;
  publisher: string;
  title: string;
  url: string;
  publishedAt?: string | null;
  role: SourceRole;
}

export interface StoryImage {
  id?: string;
  url: string;
  alt: string;
  caption: string;
  credit: string;
  imageType: ImageType;
  attribution: string;
  prompt?: string;
  width?: number;
  height?: number;
}

export interface FactCheck {
  status: 'passed' | 'revised' | 'pending';
  score: number;
  checkedAt: string;
  notes: string[];
  claimsChecked: number;
}

export interface Story {
  id: string;
  editionId: string;
  rank: number;
  headline: string;
  dek: string;
  kicker: string;
  category: string;
  tags: string[];
  byline: string;
  summary: string;
  blocks: ArticleBlock[];
  sources: Source[];
  image: StoryImage;
  factCheck: FactCheck;
  readTimeMinutes: number;
  wordCount: number;
  createdAt?: string;
}

export type AgentStage =
  | 'trigger'
  | 'discover'
  | 'select'
  | 'research'
  | 'write'
  | 'factcheck'
  | 'visuals'
  | 'compose'
  | 'publish';

export type AgentRunStatus = 'running' | 'success' | 'failed' | 'skipped';

export interface AgentRun {
  id: string;
  editionId: string | null;
  agentName: string;
  stage: AgentStage;
  status: AgentRunStatus;
  input: unknown;
  output: unknown;
  error?: string | null;
  startedAt: string;
  completedAt?: string | null;
  durationMs?: number | null;
  attempt: number;
}

export interface LayoutPlan {
  leadStoryId: string;
  secondaryStoryId: string;
  columnStoryIds: string[];
  pageCount: number;
  columns: number;
}

export interface Edition {
  id: string;
  publicationDate: string;
  timezone: string;
  status: EditionStatus;
  volume: number;
  issue: number;
  headline: string;
  subheadline: string;
  editorNote: string;
  trigger: string;
  model: string | null;
  generationMs: number | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  error: string | null;
  stories: Story[];
  layout?: LayoutPlan | null;
  runs?: AgentRun[];
  publication?: Publication | null;
  sourceCount?: number;
  publisherCount?: number;
}

export interface EditionSummary {
  id: string;
  publicationDate: string;
  timezone: string;
  status: EditionStatus;
  volume: number;
  issue: number;
  headline: string;
  subheadline: string;
  publishedAt: string | null;
  updatedAt: string;
  storyCount: number;
  leadImage: string | null;
  leadCategory: string | null;
  leadSummary: string | null;
  storyHeadlines: string[];
}

export interface Publication {
  id: string;
  editionId: string;
  publishedAt: string;
  pageUrl: string;
  pdfUrl: string;
}

export interface ScheduleState {
  timezone: string;
  publishAt: string;
  schedulerEnabled: boolean;
  editionDate: string;
  localTime: string;
  nextRunAt: string;
  nextEditionDate: string;
  nextRunLabel: string;
  lastCheck: string | null;
  lastTriggeredAt: string | null;
  lastTriggeredDate: string | null;
  lastResult: string | null;
  serverTime: string;
}

export interface NewsroomConfig {
  newspaperName: string;
  timezone: string;
  publishAt: string;
  llm: { provider: string; configured: boolean; model: string | null };
  images: { provider: string; configured: boolean; model: string | null };
  discovery: { rssFeeds: number; extraProviders: string[] };
  adminProtected: boolean;
  cronProtected: boolean;
}

export interface NewsroomResponse {
  schedule: ScheduleState;
  config: NewsroomConfig;
  editions: EditionSummary[];
  latestRuns: AgentRun[];
  stats: {
    editions: number;
    stories: number;
    sources: number;
    images: number;
    failedRuns: number;
  };
}

export interface GenerateRequest {
  date?: string;
  force?: boolean;
  trigger?: string;
}

export interface GenerateResponse {
  edition: Edition;
  duplicate: boolean;
  message: string;
}

export interface StoryResponse {
  story: Story;
  edition: Pick<
    Edition,
    'id' | 'publicationDate' | 'volume' | 'issue' | 'timezone' | 'publishedAt' | 'status'
  >;
  prev: { id: string; headline: string; rank: number } | null;
  next: { id: string; headline: string; rank: number } | null;
  more: Array<{ id: string; rank: number; headline: string; category: string }>;
}

export interface ApiError {
  error: string;
  code?: string;
  edition?: Edition;
}

export const STORY_CATEGORIES = [
  'Politics',
  'World',
  'Economy',
  'Technology',
  'Health & Science',
  'Environment',
  'National',
  'Justice',
  'Culture',
] as const;

export type StoryCategory = (typeof STORY_CATEGORIES)[number];
