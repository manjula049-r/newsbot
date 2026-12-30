import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type {
  AgentRun,
  AgentRunStatus,
  AgentStage,
  ArticleBlock,
  Edition,
  EditionStatus,
  EditionSummary,
  FactCheck,
  LayoutPlan,
  Publication,
  Source,
  Story,
  StoryImage,
} from '../shared/types.ts';

type Row = Record<string, unknown>;

export interface NewAgentRun {
  editionId: string | null;
  agentName: string;
  stage: AgentStage;
  status?: AgentRunStatus;
  input?: unknown;
  output?: unknown;
  attempt?: number;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS editions (
  id TEXT PRIMARY KEY,
  publication_date TEXT NOT NULL UNIQUE,
  timezone TEXT NOT NULL,
  status TEXT NOT NULL,
  volume INTEGER NOT NULL DEFAULT 1,
  issue INTEGER NOT NULL DEFAULT 1,
  headline TEXT NOT NULL DEFAULT '',
  subheadline TEXT NOT NULL DEFAULT '',
  editor_note TEXT NOT NULL DEFAULT '',
  trigger TEXT NOT NULL DEFAULT 'manual',
  model TEXT,
  generation_ms INTEGER,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  error TEXT,
  layout TEXT,
  pipeline_state TEXT
);

CREATE TABLE IF NOT EXISTS stories (
  id TEXT PRIMARY KEY,
  edition_id TEXT NOT NULL REFERENCES editions(id) ON DELETE CASCADE,
  rank INTEGER NOT NULL,
  headline TEXT NOT NULL,
  dek TEXT NOT NULL DEFAULT '',
  kicker TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'National',
  tags TEXT NOT NULL DEFAULT '[]',
  byline TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  blocks TEXT NOT NULL DEFAULT '[]',
  fact_check TEXT NOT NULL DEFAULT '{}',
  read_time_minutes INTEGER NOT NULL DEFAULT 1,
  word_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(edition_id, rank)
);

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  story_id TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  publisher TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  published_at TEXT,
  role TEXT NOT NULL DEFAULT 'supporting',
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY,
  story_id TEXT NOT NULL UNIQUE REFERENCES stories(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  alt TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  credit TEXT NOT NULL DEFAULT '',
  image_type TEXT NOT NULL DEFAULT 'ai_illustration',
  attribution TEXT NOT NULL DEFAULT '',
  prompt TEXT,
  width INTEGER,
  height INTEGER
);

CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  edition_id TEXT,
  agent_name TEXT NOT NULL,
  stage TEXT NOT NULL,
  status TEXT NOT NULL,
  input TEXT,
  output TEXT,
  error TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  duration_ms INTEGER,
  attempt INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS publications (
  id TEXT PRIMARY KEY,
  edition_id TEXT NOT NULL UNIQUE REFERENCES editions(id) ON DELETE CASCADE,
  published_at TEXT NOT NULL,
  page_url TEXT NOT NULL,
  pdf_url TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stories_edition ON stories(edition_id, rank);
CREATE INDEX IF NOT EXISTS idx_sources_story ON sources(story_id, position);
CREATE INDEX IF NOT EXISTS idx_runs_edition ON agent_runs(edition_id, started_at);
CREATE INDEX IF NOT EXISTS idx_editions_status ON editions(status, publication_date);
`;

function nowIso(): string {
  return new Date().toISOString();
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || value.length === 0) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function truncateJson(value: unknown, max = 3500): unknown {
  if (value === undefined || value === null) return null;
  try {
    const text = JSON.stringify(value);
    if (text.length <= max) return value;
    return { truncated: true, preview: text.slice(0, max) };
  } catch {
    return { truncated: true, preview: String(value).slice(0, max) };
  }
}

export class NewsStore {
  db!: DatabaseSync;
  private inTransaction = false;
  private readonly databasePath: string;

  constructor(databasePath: string) {
    this.databasePath = databasePath;
    this.open();
  }

  private open(): void {
    if (this.databasePath !== ':memory:') {
      mkdirSync(path.dirname(this.databasePath), { recursive: true });
    }
    this.db = new DatabaseSync(this.databasePath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    // Serverless filesystems are ephemeral and only the main database file is
    // snapshotted, so skip WAL there and keep every commit in the main file.
    if (this.databasePath !== ':memory:' && !process.env.VERCEL) {
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA synchronous = NORMAL;');
    }
    this.db.exec(SCHEMA);
  }

  close(): void {
    this.db.close();
  }

  /** Close and reopen the database file (used after syncing a newer snapshot). */
  reopen(): void {
    try {
      this.db.close();
    } catch {
      // Already closed.
    }
    this.open();
  }

  transaction<T>(fn: () => T): T {
    if (this.inTransaction) return fn();
    this.inTransaction = true;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    } finally {
      this.inTransaction = false;
    }
  }

  // ── Editions ──────────────────────────────────────────────────────────────

  private mapEditionRow(row: Row, withRuns = false): Edition {
    const id = String(row.id);
    const stories = this.getStoriesForEdition(id);
    const layout = parseJson<LayoutPlan | null>(row.layout, null);
    const edition: Edition = {
      id,
      publicationDate: String(row.publication_date),
      timezone: String(row.timezone),
      status: String(row.status) as EditionStatus,
      volume: Number(row.volume),
      issue: Number(row.issue),
      headline: String(row.headline ?? ''),
      subheadline: String(row.subheadline ?? ''),
      editorNote: String(row.editor_note ?? ''),
      trigger: String(row.trigger ?? 'manual'),
      model: (row.model as string | null) ?? null,
      generationMs: row.generation_ms == null ? null : Number(row.generation_ms),
      publishedAt: (row.published_at as string | null) ?? null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      error: (row.error as string | null) ?? null,
      stories,
      layout,
      publication: this.getPublicationByEditionId(id),
      sourceCount: stories.reduce((sum, story) => sum + story.sources.length, 0),
      publisherCount: new Set(stories.flatMap((story) => story.sources.map((s) => s.publisher))).size,
    };
    if (withRuns) edition.runs = this.listRuns(id);
    return edition;
  }

  getStoriesForEdition(editionId: string): Story[] {
    const storyRows = this.db
      .prepare('SELECT * FROM stories WHERE edition_id = ? ORDER BY rank ASC')
      .all(editionId) as Row[];
    return storyRows.map((row) => this.mapStoryRow(row));
  }

  private mapStoryRow(row: Row): Story {
    const id = String(row.id);
    const sourceRows = this.db
      .prepare('SELECT * FROM sources WHERE story_id = ? ORDER BY position ASC')
      .all(id) as Row[];
    const imageRow = this.db.prepare('SELECT * FROM images WHERE story_id = ?').get(id) as Row | undefined;
    const sources: Source[] = sourceRows.map((s) => ({
      id: String(s.id),
      publisher: String(s.publisher),
      title: String(s.title ?? ''),
      url: String(s.url),
      publishedAt: (s.published_at as string | null) ?? null,
      role: String(s.role) as Source['role'],
    }));
    const fallbackImage: StoryImage = {
      url: '',
      alt: String(row.headline ?? ''),
      caption: 'Editorial illustration.',
      credit: 'The Daily Chronicle',
      imageType: 'illustration',
      attribution: 'Illustration for The Daily Chronicle',
    };
    const image: StoryImage = imageRow
      ? {
          id: String(imageRow.id),
          url: String(imageRow.url),
          alt: String(imageRow.alt ?? ''),
          caption: String(imageRow.caption ?? ''),
          credit: String(imageRow.credit ?? ''),
          imageType: String(imageRow.image_type) as StoryImage['imageType'],
          attribution: String(imageRow.attribution ?? ''),
          prompt: (imageRow.prompt as string | null) ?? undefined,
          width: imageRow.width == null ? undefined : Number(imageRow.width),
          height: imageRow.height == null ? undefined : Number(imageRow.height),
        }
      : fallbackImage;
    return {
      id,
      editionId: String(row.edition_id),
      rank: Number(row.rank),
      headline: String(row.headline),
      dek: String(row.dek ?? ''),
      kicker: String(row.kicker ?? ''),
      category: String(row.category ?? 'National'),
      tags: parseJson<string[]>(row.tags, []),
      byline: String(row.byline ?? ''),
      summary: String(row.summary ?? ''),
      blocks: parseJson<ArticleBlock[]>(row.blocks, []),
      sources,
      image,
      factCheck: parseJson<FactCheck>(row.fact_check, {
        status: 'pending',
        score: 0,
        checkedAt: nowIso(),
        notes: [],
        claimsChecked: 0,
      }),
      readTimeMinutes: Number(row.read_time_minutes ?? 1),
      wordCount: Number(row.word_count ?? 0),
      createdAt: String(row.created_at ?? nowIso()),
    };
  }

  nextIssueNumber(): number {
    const row = this.db.prepare('SELECT COALESCE(MAX(issue), 0) AS max_issue FROM editions').get() as Row;
    return Number(row.max_issue) + 1;
  }

  createEditionSkeleton(input: {
    publicationDate: string;
    timezone: string;
    trigger: string;
    issue?: number;
    volume?: number;
  }): Edition {
    const now = nowIso();
    const id = `ed-${input.publicationDate}`;
    const issue = input.issue ?? this.nextIssueNumber();
    this.db
      .prepare(
        `INSERT INTO editions (id, publication_date, timezone, status, volume, issue, trigger, created_at, updated_at)
         VALUES (?, ?, ?, 'generating', ?, ?, ?, ?, ?)`,
      )
      .run(id, input.publicationDate, input.timezone, input.volume ?? 1, issue, input.trigger, now, now);
    return this.getEditionById(id, true)!;
  }

  updateEdition(
    id: string,
    fields: Partial<{
      status: EditionStatus;
      headline: string;
      subheadline: string;
      editorNote: string;
      generationMs: number | null;
      publishedAt: string | null;
      error: string | null;
      layout: LayoutPlan | null;
      model: string | null;
      trigger: string;
      pipelineState: Record<string, unknown> | null;
    }>,
  ): void {
    const mapping: Record<string, string> = {
      status: 'status',
      headline: 'headline',
      subheadline: 'subheadline',
      editorNote: 'editor_note',
      generationMs: 'generation_ms',
      publishedAt: 'published_at',
      error: 'error',
      layout: 'layout',
      model: 'model',
      trigger: 'trigger',
      pipelineState: 'pipeline_state',
    };
    const sets: string[] = [];
    const values: Array<string | number | null> = [];
    for (const [key, column] of Object.entries(mapping)) {
      if (!(key in fields)) continue;
      const value = (fields as Record<string, unknown>)[key];
      sets.push(`${column} = ?`);
      if (key === 'layout' || key === 'pipelineState') {
        values.push(value == null ? null : JSON.stringify(value));
      } else if (typeof value === 'boolean') {
        values.push(value ? 1 : 0);
      } else {
        values.push((value as string | number | null) ?? null);
      }
    }
    sets.push('updated_at = ?');
    values.push(nowIso());
    values.push(id);
    this.db.prepare(`UPDATE editions SET ${sets.join(', ')} WHERE id = ?`).run(...values);
  }

  getPipelineState<T = Record<string, unknown>>(editionId: string): T {
    const row = this.db.prepare('SELECT pipeline_state FROM editions WHERE id = ?').get(editionId) as Row | undefined;
    return parseJson<T>(row?.pipeline_state, {} as T);
  }

  savePipelineState(editionId: string, state: Record<string, unknown>): void {
    this.db
      .prepare('UPDATE editions SET pipeline_state = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(state), nowIso(), editionId);
  }

  getEditionById(id: string, withRuns = false): Edition | null {
    const row = this.db.prepare('SELECT * FROM editions WHERE id = ?').get(id) as Row | undefined;
    return row ? this.mapEditionRow(row, withRuns) : null;
  }

  getEditionByDate(publicationDate: string, withRuns = false): Edition | null {
    const row = this.db
      .prepare('SELECT * FROM editions WHERE publication_date = ?')
      .get(publicationDate) as Row | undefined;
    return row ? this.mapEditionRow(row, withRuns) : null;
  }

  getPublishedEditionByDate(publicationDate: string): Edition | null {
    const row = this.db
      .prepare("SELECT * FROM editions WHERE publication_date = ? AND status = 'published'")
      .get(publicationDate) as Row | undefined;
    return row ? this.mapEditionRow(row) : null;
  }

  getLatestPublished(): Edition | null {
    const row = this.db
      .prepare("SELECT * FROM editions WHERE status = 'published' ORDER BY publication_date DESC LIMIT 1")
      .get() as Row | undefined;
    return row ? this.mapEditionRow(row) : null;
  }

  listEditions(status: EditionStatus | 'all' = 'published', limit = 60, offset = 0): Edition[] {
    const rows =
      status === 'all'
        ? (this.db
            .prepare('SELECT * FROM editions ORDER BY publication_date DESC LIMIT ? OFFSET ?')
            .all(limit, offset) as Row[])
        : (this.db
            .prepare('SELECT * FROM editions WHERE status = ? ORDER BY publication_date DESC LIMIT ? OFFSET ?')
            .all(status, limit, offset) as Row[]);
    return rows.map((row) => this.mapEditionRow(row));
  }

  listEditionSummaries(limit = 30, offset = 0): EditionSummary[] {
    return this.listEditions('published', limit, offset).map((edition) => {
      const lead = edition.stories[0];
      return {
        id: edition.id,
        publicationDate: edition.publicationDate,
        timezone: edition.timezone,
        status: edition.status,
        volume: edition.volume,
        issue: edition.issue,
        headline: edition.headline,
        subheadline: edition.subheadline,
        publishedAt: edition.publishedAt,
        updatedAt: edition.updatedAt,
        storyCount: edition.stories.length,
        leadImage: lead?.image.url ?? null,
        leadCategory: lead?.category ?? null,
        leadSummary: lead?.summary ?? null,
        storyHeadlines: edition.stories.map((story) => story.headline),
      };
    });
  }

  getAdjacentEditions(publicationDate: string): { previous: EditionSummary | null; next: EditionSummary | null } {
    const prevRow = this.db
      .prepare(
        "SELECT id FROM editions WHERE status = 'published' AND publication_date < ? ORDER BY publication_date DESC LIMIT 1",
      )
      .get(publicationDate) as Row | undefined;
    const nextRow = this.db
      .prepare(
        "SELECT id FROM editions WHERE status = 'published' AND publication_date > ? ORDER BY publication_date ASC LIMIT 1",
      )
      .get(publicationDate) as Row | undefined;
    const toSummary = (id: unknown): EditionSummary | null => {
      if (!id) return null;
      const ed = this.getEditionById(String(id));
      if (!ed) return null;
      const lead = ed.stories[0];
      return {
        id: ed.id,
        publicationDate: ed.publicationDate,
        timezone: ed.timezone,
        status: ed.status,
        volume: ed.volume,
        issue: ed.issue,
        headline: ed.headline,
        subheadline: ed.subheadline,
        publishedAt: ed.publishedAt,
        updatedAt: ed.updatedAt,
        storyCount: ed.stories.length,
        leadImage: lead?.image.url ?? null,
        leadCategory: lead?.category ?? null,
        leadSummary: lead?.summary ?? null,
        storyHeadlines: ed.stories.map((story) => story.headline),
      };
    };
    return { previous: toSummary(prevRow?.id), next: toSummary(nextRow?.id) };
  }

  listAllStoryCategories(): Array<{ category: string; count: number }> {
    const rows = this.db
      .prepare(
        `SELECT s.category AS category, COUNT(*) AS count FROM stories s
         JOIN editions e ON e.id = s.edition_id WHERE e.status = 'published'
         GROUP BY s.category ORDER BY count DESC`,
      )
      .all() as Row[];
    return rows.map((r) => ({ category: String(r.category), count: Number(r.count) }));
  }

  // ── Stories & images ──────────────────────────────────────────────────────

  replaceStories(editionId: string, stories: Story[]): void {
    this.transaction(() => {
      this.db.prepare('DELETE FROM stories WHERE edition_id = ?').run(editionId);
      const insertStory = this.db.prepare(
        `INSERT INTO stories (id, edition_id, rank, headline, dek, kicker, category, tags, byline, summary, blocks, fact_check, read_time_minutes, word_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const insertSource = this.db.prepare(
        `INSERT INTO sources (id, story_id, publisher, title, url, published_at, role, position)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const insertImage = this.db.prepare(
        `INSERT INTO images (id, story_id, url, alt, caption, credit, image_type, attribution, prompt, width, height)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const story of stories) {
        insertStory.run(
          story.id,
          editionId,
          story.rank,
          story.headline,
          story.dek,
          story.kicker,
          story.category,
          JSON.stringify(story.tags ?? []),
          story.byline,
          story.summary,
          JSON.stringify(story.blocks),
          JSON.stringify(story.factCheck),
          story.readTimeMinutes,
          story.wordCount,
          story.createdAt ?? nowIso(),
        );
        story.sources.forEach((source, index) => {
          insertSource.run(
            source.id ?? randomUUID(),
            story.id,
            source.publisher,
            source.title,
            source.url,
            source.publishedAt ?? null,
            source.role,
            index,
          );
        });
        insertImage.run(
          story.image.id ?? randomUUID(),
          story.id,
          story.image.url,
          story.image.alt,
          story.image.caption,
          story.image.credit,
          story.image.imageType,
          story.image.attribution,
          story.image.prompt ?? null,
          story.image.width ?? null,
          story.image.height ?? null,
        );
      }
    });
  }

  getStoryById(storyId: string): { story: Story; edition: Edition } | null {
    const row = this.db.prepare('SELECT * FROM stories WHERE id = ?').get(storyId) as Row | undefined;
    if (!row) return null;
    const edition = this.getEditionById(String(row.edition_id));
    if (!edition) return null;
    const story = edition.stories.find((s) => s.id === storyId) ?? null;
    if (!story) return null;
    return { story, edition };
  }

  // ── Publications ──────────────────────────────────────────────────────────

  getPublicationByEditionId(editionId: string): Publication | null {
    const row = this.db.prepare('SELECT * FROM publications WHERE edition_id = ?').get(editionId) as Row | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      editionId: String(row.edition_id),
      publishedAt: String(row.published_at),
      pageUrl: String(row.page_url),
      pdfUrl: String(row.pdf_url),
    };
  }

  createPublication(editionId: string, pageUrl: string, pdfUrl: string): Publication {
    const existing = this.getPublicationByEditionId(editionId);
    if (existing) return existing;
    const publication: Publication = {
      id: randomUUID(),
      editionId,
      publishedAt: nowIso(),
      pageUrl,
      pdfUrl,
    };
    this.db
      .prepare('INSERT INTO publications (id, edition_id, published_at, page_url, pdf_url) VALUES (?, ?, ?, ?, ?)')
      .run(publication.id, publication.editionId, publication.publishedAt, publication.pageUrl, publication.pdfUrl);
    return publication;
  }

  // ── Agent runs ────────────────────────────────────────────────────────────

  createAgentRun(input: NewAgentRun): AgentRun {
    const now = nowIso();
    const attempt =
      input.attempt ??
      Number(
        (
          this.db
            .prepare('SELECT COALESCE(MAX(attempt), 0) AS max_attempt FROM agent_runs WHERE edition_id IS ? AND stage = ?')
            .get(input.editionId, input.stage) as Row
        ).max_attempt,
      ) + 1;
    const run: AgentRun = {
      id: randomUUID(),
      editionId: input.editionId,
      agentName: input.agentName,
      stage: input.stage,
      status: input.status ?? 'running',
      input: truncateJson(input.input),
      output: truncateJson(input.output),
      error: null,
      startedAt: now,
      completedAt: null,
      durationMs: null,
      attempt,
    };
    this.db
      .prepare(
        `INSERT INTO agent_runs (id, edition_id, agent_name, stage, status, input, output, error, started_at, attempt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        run.id,
        run.editionId,
        run.agentName,
        run.stage,
        run.status,
        JSON.stringify(run.input),
        JSON.stringify(run.output),
        null,
        run.startedAt,
        run.attempt,
      );
    return run;
  }

  finishAgentRun(
    id: string,
    update: {
      status: Exclude<AgentRunStatus, 'running'>;
      output?: unknown;
      error?: string | null;
      durationMs?: number;
    },
  ): void {
    const completedAt = nowIso();
    const row = this.db.prepare('SELECT started_at FROM agent_runs WHERE id = ?').get(id) as Row | undefined;
    const durationMs =
      update.durationMs ??
      (row ? Math.max(0, new Date(completedAt).getTime() - new Date(String(row.started_at)).getTime()) : null);
    this.db
      .prepare(
        `UPDATE agent_runs SET status = ?, output = COALESCE(?, output), error = ?, completed_at = ?, duration_ms = ? WHERE id = ?`,
      )
      .run(
        update.status,
        update.output === undefined ? null : JSON.stringify(truncateJson(update.output)),
        update.error ?? null,
        completedAt,
        durationMs,
        id,
      );
  }

  retryAgentRun(id: string): void {
    const now = nowIso();
    this.db
      .prepare("UPDATE agent_runs SET status = 'running', error = NULL, started_at = ?, completed_at = NULL, duration_ms = NULL WHERE id = ?")
      .run(now, id);
  }

  listRuns(editionId: string | null, limit = 60): AgentRun[] {
    const rows = editionId
      ? (this.db
          .prepare('SELECT * FROM agent_runs WHERE edition_id = ? ORDER BY started_at DESC, rowid DESC LIMIT ?')
          .all(editionId, limit) as Row[])
      : (this.db
          .prepare('SELECT * FROM agent_runs ORDER BY started_at DESC, rowid DESC LIMIT ?')
          .all(limit) as Row[]);
    return rows.map((row) => ({
      id: String(row.id),
      editionId: (row.edition_id as string | null) ?? null,
      agentName: String(row.agent_name),
      stage: String(row.stage) as AgentStage,
      status: String(row.status) as AgentRunStatus,
      input: parseJson<unknown>(row.input, null),
      output: parseJson<unknown>(row.output, null),
      error: (row.error as string | null) ?? null,
      startedAt: String(row.started_at),
      completedAt: (row.completed_at as string | null) ?? null,
      durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
      attempt: Number(row.attempt ?? 1),
    }));
  }

  /** Mark anything left in-flight by a crash/restart as failed so the workflow can resume cleanly. */
  recoverInterrupted(): { editions: number; runs: number } {
    const now = nowIso();
    const runs = this.db
      .prepare(
        "UPDATE agent_runs SET status = 'failed', error = COALESCE(error, 'Interrupted by server restart'), completed_at = ?, duration_ms = COALESCE(duration_ms, 0) WHERE status = 'running'",
      )
      .run(now);
    const editions = this.db
      .prepare(
        "UPDATE editions SET status = 'failed', error = COALESCE(error, 'Interrupted by server restart'), updated_at = ? WHERE status IN ('queued', 'generating')",
      )
      .run(now);
    return { editions: Number(editions.changes), runs: Number(runs.changes) };
  }

  // ── Seed & stats ──────────────────────────────────────────────────────────

  /** Used by the seed loader only. Replaces an edition idempotently. */
  importEdition(edition: Edition): void {
    this.transaction(() => {
      const existing = this.db
        .prepare('SELECT id FROM editions WHERE id = ? OR publication_date = ?')
        .all(edition.id, edition.publicationDate) as Row[];
      for (const row of existing) {
        this.db.prepare('DELETE FROM editions WHERE id = ?').run(String(row.id));
      }
      this.db
        .prepare(
          `INSERT INTO editions (id, publication_date, timezone, status, volume, issue, headline, subheadline, editor_note, trigger, model, generation_ms, published_at, created_at, updated_at, error, layout, pipeline_state)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          edition.id,
          edition.publicationDate,
          edition.timezone,
          edition.status,
          edition.volume,
          edition.issue,
          edition.headline,
          edition.subheadline,
          edition.editorNote,
          edition.trigger,
          edition.model,
          edition.generationMs,
          edition.publishedAt,
          edition.createdAt,
          edition.updatedAt,
          edition.error,
          edition.layout ? JSON.stringify(edition.layout) : null,
          JSON.stringify({ seeded: true }),
        );
      const insertRun = this.db.prepare(
        `INSERT INTO agent_runs (id, edition_id, agent_name, stage, status, input, output, error, started_at, completed_at, duration_ms, attempt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const run of edition.runs ?? []) {
        insertRun.run(
          run.id,
          edition.id,
          run.agentName,
          run.stage,
          run.status,
          JSON.stringify(run.input ?? null),
          JSON.stringify(run.output ?? null),
          run.error ?? null,
          run.startedAt,
          run.completedAt ?? null,
          run.durationMs ?? null,
          run.attempt,
        );
      }
    });
    this.replaceStories(edition.id, edition.stories);
    if (!this.getPublicationByEditionId(edition.id)) {
      this.createPublication(
        edition.id,
        `/edition/${edition.publicationDate}`,
        `/api/editions/${edition.publicationDate}/pdf`,
      );
    }
  }

  countEditions(): number {
    return Number((this.db.prepare('SELECT COUNT(*) AS c FROM editions').get() as Row).c);
  }

  stats(): { editions: number; stories: number; sources: number; images: number; failedRuns: number } {
    const editions = Number((this.db.prepare('SELECT COUNT(*) AS c FROM editions').get() as Row).c);
    const stories = Number((this.db.prepare('SELECT COUNT(*) AS c FROM stories').get() as Row).c);
    const sources = Number((this.db.prepare('SELECT COUNT(*) AS c FROM sources').get() as Row).c);
    const images = Number((this.db.prepare('SELECT COUNT(*) AS c FROM images').get() as Row).c);
    const failedRuns = Number(
      (this.db.prepare("SELECT COUNT(*) AS c FROM agent_runs WHERE status = 'failed'").get() as Row).c,
    );
    return { editions, stories, sources, images, failedRuns };
  }
}
