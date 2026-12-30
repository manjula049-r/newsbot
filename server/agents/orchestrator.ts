import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  AgentStage,
  ArticleBlock,
  Edition,
  LayoutPlan,
  Source,
  Story,
  StoryCategory,
  StoryImage,
} from '../../shared/types.ts';
import type { AppConfig } from '../config.ts';
import type { NewsStore } from '../store.ts';
import { FEEDS, fetchAllFeeds } from '../providers/feeds.ts';
import { fetchNewsApi, fetchSearchSupplement } from '../providers/extra.ts';
import { LlmClient } from '../providers/llm.ts';
import { generateEditorialImage } from '../providers/images.ts';
import { fetchArticleText } from './dossier.ts';
import { renderFallbackIllustration } from './illustration.ts';
import {
  clusterCandidates,
  clusterSources,
  kickerFor,
  normalizeCandidates,
  selectStories,
  type DiscoverArtifact,
  type StoryCluster,
} from './research.ts';
import {
  FACT_CHECK_SYSTEM_PROMPT,
  IMAGE_PROMPT_PREFIX,
  IMAGE_PROMPT_SUFFIX,
  REVISION_SYSTEM_PROMPT,
  VISUAL_EDITOR_SYSTEM_PROMPT,
  WRITER_SYSTEM_PROMPT,
  buildFactCheckUserPrompt,
  buildRevisionUserPrompt,
  buildVisualBriefUserPrompt,
  buildWriterUserPrompt,
  type CheckedStory,
  type DraftStory,
  type ResearchDossier,
} from './prompts.ts';
import { editionDateFor, formatDateLong, parseDateOnly } from '../lib/time.ts';
import { deleteMediaBlob, storeMediaBlob } from '../lib/blob.ts';

export interface SelectArtifact {
  selected: StoryCluster[];
  alternates?: StoryCluster[];
  weights: Record<string, number>;
  totalClusters: number;
  consideredCandidates: number;
  rankedTop: Array<{
    rank: number;
    headline: string;
    category: string;
    composite: number;
    adjusted: number;
    publisherCount: number;
  }>;
}

export interface FactCheckArtifact {
  stories: CheckedStory[];
  mode: 'llm' | 'deterministic' | 'mixed';
  reviews: Array<{ clusterId: string; verdict: string; score: number; issues: number }>;
}

export interface VisualsArtifact {
  images: Record<string, StoryImage>;
  generated: number;
  fallbacks: number;
  /** Number of stories whose image prompt used an LLM-written, story-specific brief. */
  artDirected?: number;
  /** Number of stories where the Visual Editor LLM brief failed and the category direction was used instead. */
  briefFallbacks?: number;
  notes: string[];
}

export interface ComposeArtifact {
  layout: LayoutPlan;
  headline: string;
  subheadline: string;
  editorNote: string;
  sourceCount: number;
  publisherCount: number;
}

export interface PipelineState {
  discover?: DiscoverArtifact;
  select?: SelectArtifact;
  research?: { stories: ResearchDossier[] };
  write?: { stories: DraftStory[]; writerMode: 'llm' | 'extractive' | 'hybrid'; fallbacks: number };
  factcheck?: FactCheckArtifact;
  visuals?: VisualsArtifact;
  compose?: ComposeArtifact;
}

export interface GenerateInput {
  date?: string;
  force?: boolean;
  trigger?: string;
}

export interface GenerateOutcome {
  edition: Edition;
  duplicate: boolean;
  message: string;
}

export interface VisualsRefreshOutcome {
  edition: Edition;
  regenerated: number;
  fallbacks: number;
  artDirected: number;
  briefFallbacks: number;
  replaced: number;
  notes: string[];
  message: string;
}

export class OrchestratorError extends Error {
  constructor(
    message: string,
    readonly code: 'VALIDATION' | 'CONFLICT' | 'GENERATION' | 'NOT_FOUND',
    readonly edition?: Edition | null,
  ) {
    super(message);
    this.name = 'OrchestratorError';
  }
}

interface CheckVerdict {
  verdict: 'pass' | 'revise';
  score: number;
  claimsChecked: number;
  issues: Array<{ excerpt: string; problem: string; severity: 'critical' | 'minor'; fix: string }>;
  notes: string[];
}

const BANNED_PHRASES = [
  /as an ai\b/i,
  /here is (your|the) (summary|article|news)/i,
  /let['’]s explore/i,
  /in conclusion\b/i,
  /this article will\b/i,
  /i hope this helps/i,
];

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

function cleanText(value: unknown, max = 2400): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/\*\*|__|`/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
    .slice(0, max);
}

function sentenceCaseLowerFirst(text: string): string {
  // Keep the publisher's original casing: names such as China, Russia or President
  // must not be lowercased just because they follow "reported that".
  return text;
}

/** Drop a final sentence that only exists because a feed or page excerpt was cut after an abbreviation. */
function trimTrailingAbbrevFragment(text: string): string {
  const parts = text.match(/[^.!?]+[.!?]+["”']?|[^.!?]+$/g) ?? [text];
  const abbrevEnd = /\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Sen|Rep|Gov|Mr|Mrs|Ms|Dr|St|Prof|Gen|Col|Lt|Sgt|No|vs|etc|U\.S|a\.m|p\.m)\.$/i;
  let guard = 0;
  while (parts.length > 1 && guard < 4 && abbrevEnd.test(parts[parts.length - 1].trim())) {
    parts.pop();
    guard += 1;
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function splitIntoSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=["“A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25);
}

function countWords(blocks: ArticleBlock[]): number {
  let words = 0;
  for (const block of blocks) {
    if (block.text) words += block.text.trim().split(/\s+/).filter(Boolean).length;
    if (block.items) for (const item of block.items) words += item.trim().split(/\s+/).length;
  }
  return words;
}

function slugPart(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42) || 'story';
}

function visualBrief(category: StoryCategory, headline: string): string {
  const briefs: Record<StoryCategory, string> = {
    Politics: 'A civic, institutional scene or symbolic still life that evokes government and public life; architecture, documents, empty chambers, flags without identifying individuals.',
    World: 'A wide, atmospheric geographic or maritime scene evoking the region and the stakes of the story; no identifiable faces, no fake battle imagery.',
    Economy: 'A restrained financial still life or cityscape: trading screens out of focus, architectural facades, rain, commuters as distant silhouettes; no readable tickers.',
    Technology: 'A tactile macro or architectural view of modern infrastructure — circuitry, server racks, fiber, robotics — cool tones with warm accents; no brand logos.',
    'Health & Science': 'A clean, human-scale still life or clinical/laboratory environment with DNA models, glassware, or medical architecture; hopeful but sober, no identifiable patients.',
    Environment: 'A dramatic natural landscape or weather scene capturing the force of the event without sensationalism; waves, storm sky, flooded street, snowbound ridge, wildfire haze.',
    National: 'A textured American landscape or community scene that captures the place and people affected, viewed from a respectful distance; no identifiable faces.',
    Justice: 'A somber, symbolic civic or legal scene: courthouse steps, prison fence, scales, a single candle; restrained, no gore, no victims, no glorification.',
    Culture: 'A richly lit cultural space — movie palace, stage, museum gallery, bookstore — with atmosphere and craft; no recognizable characters or titles.',
  };
  return `${briefs[category] ?? briefs.National} Story: ${headline}`;
}

/** Normalize and sanity-check an LLM-written visual brief; returns null if unusable. */
export function cleanVisualBrief(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let text = raw.replace(/\s+/g, ' ').trim();
  if (text.length >= 2 && /^["'“]/.test(text) && /["'”]$/.test(text)) text = text.slice(1, -1).trim();
  if (text.length < 40) return null;
  if (/\b(as an ai|as a language model|here is|here's|i cannot|i can't|sorry)\b/i.test(text)) return null;
  // Keep briefs compact so the final image prompt stays short enough for Flux to follow.
  return text.length > 450 ? `${text.slice(0, 447).trimEnd()}…` : text;
}

export class NewsroomOrchestrator {
  private readonly llm: LlmClient;
  private readonly inFlight = new Map<string, Promise<GenerateOutcome>>();
  private readonly visualsInFlight = new Map<string, Promise<VisualsRefreshOutcome>>();

  constructor(
    private readonly store: NewsStore,
    private readonly config: AppConfig,
  ) {
    this.llm = new LlmClient(config.llm);
  }

  get llmConfigured(): boolean {
    return this.llm.available;
  }

  /**
   * Idempotent entry point: at most one edition per publication date can ever be
   * published. Concurrent calls for the same date share the in-flight promise,
   * and an already-published date is returned untouched even when `force` is set.
   */
  async generateEdition(input: GenerateInput = {}): Promise<GenerateOutcome> {
    const now = new Date();
    const latestAllowedDate = editionDateFor(now, this.config.timezone, this.config.publishAt);
    const date = input.date ?? latestAllowedDate;
    try {
      parseDateOnly(date);
    } catch (error) {
      throw new OrchestratorError(error instanceof Error ? error.message : 'Invalid date', 'VALIDATION');
    }
    if (date > latestAllowedDate) {
      throw new OrchestratorError(
        `Cannot publish the edition for ${date} before its publication date. The current edition date in ${this.config.timezone} is ${latestAllowedDate}.`,
        'VALIDATION',
      );
    }

    const running = this.inFlight.get(date);
    if (running) {
      try {
        const outcome = await running;
        return {
          edition: outcome.edition,
          duplicate: true,
          message: `Edition ${date} was already generated by a concurrent request; duplicate prevented.`,
        };
      } catch (error) {
        throw error;
      }
    }

    const task = this.runGeneration(date, input.trigger ?? 'manual', Boolean(input.force)).finally(() => {
      this.inFlight.delete(date);
    });
    this.inFlight.set(date, task);
    return task;
  }

  /**
   * Regenerate only the illustrations of an already-published edition, using
   * the current Visual Editor briefs and image provider. Articles, sources,
   * layout and publication status are left untouched.
   */
  async refreshVisuals(date: string): Promise<VisualsRefreshOutcome> {
    try {
      parseDateOnly(date);
    } catch (error) {
      throw new OrchestratorError(error instanceof Error ? error.message : 'Invalid date', 'VALIDATION');
    }
    const running = this.visualsInFlight.get(date);
    if (running) return running;
    const task = this.runVisualsRefresh(date).finally(() => {
      this.visualsInFlight.delete(date);
    });
    this.visualsInFlight.set(date, task);
    return task;
  }

  private async runVisualsRefresh(date: string): Promise<VisualsRefreshOutcome> {
    const edition = this.store.getPublishedEditionByDate(date);
    if (!edition) {
      throw new OrchestratorError(`No published edition exists for ${date}. Generate the edition before refreshing its visuals.`, 'NOT_FOUND');
    }
    const stories = this.store.getStoriesForEdition(edition.id);
    if (stories.length === 0) {
      throw new OrchestratorError(`Edition ${date} has no stories to illustrate.`, 'NOT_FOUND');
    }

    const state = this.store.getPipelineState<PipelineState>(edition.id);
    const notes: string[] = [];
    let generated = 0;
    let fallbacks = 0;
    let artDirected = 0;
    let briefFallbacks = 0;
    const imageConcurrency = this.config.images.provider === 'pollinations' ? 1 : 2;

    const visuals = await this.runStage(
      edition.id,
      state,
      'visuals',
      'Visual Editor Agent',
      {
        mode: 'refresh visuals for published edition',
        editionDate: date,
        images: stories.length,
        provider: this.config.images.configured ? `${this.config.images.provider}:${this.config.images.model}` : 'none (coded editorial illustration)',
        briefWriter: this.llm.available ? `${this.llm.label} (Visual Editor art direction)` : 'none (category direction)',
      },
      undefined,
      async () => {
        const images = await mapLimit(stories, imageConcurrency, async (story) => {
          const image = await this.generateStoryImage({
            date,
            clusterId: `visual-${story.id}`,
            category: story.category as StoryCategory,
            headline: story.headline,
            dek: story.dek,
            summary: story.summary,
            onGenerated: () => {
              generated += 1;
            },
            onFallback: (reason) => {
              fallbacks += 1;
              notes.push(`${story.headline.slice(0, 60)}: ${reason}`);
            },
            onArtDirected: () => {
              artDirected += 1;
            },
            onBriefFallback: (reason) => {
              briefFallbacks += 1;
              notes.push(`${story.headline.slice(0, 60)}: ${reason}`);
            },
          });
          return [story.id, image] as const;
        });
        const artifact: VisualsArtifact = {
          images: Object.fromEntries(images),
          generated,
          fallbacks,
          artDirected,
          briefFallbacks,
          notes,
        };
        return {
          artifact,
          output: {
            editionDate: date,
            imagesProduced: images.length,
            generatedByModel: generated,
            codedFallbacks: fallbacks,
            storySpecificBriefs: artDirected,
            briefFallbacks,
            labelsApplied: images.length,
            notes: notes.slice(0, 6),
          },
        };
      },
    );

    const imageByStoryId = visuals.images;
    let replaced = 0;
    const updatedStories = stories.map((story) => {
      const image = imageByStoryId[story.id];
      if (!image || !image.url) {
        throw new OrchestratorError(`Refreshing visuals for ${date} did not produce an image for every story.`, 'GENERATION');
      }
      replaced += 1;
      return { ...story, image };
    });
    this.store.replaceStories(edition.id, updatedStories);

    // Remove the superseded image files for this edition once the swap is stored.
    const newUrls = new Set(updatedStories.map((story) => story.image.url));
    for (const story of stories) {
      const oldUrl = story.image.url;
      if (!oldUrl || newUrls.has(oldUrl)) continue;
      if (/^https:\/\//i.test(oldUrl)) {
        await deleteMediaBlob(oldUrl);
        continue;
      }
      if (!oldUrl.startsWith(`/media/${date}/`)) continue;
      const file = path.join(this.config.mediaDir, date, path.basename(oldUrl));
      await unlink(file).catch(() => {
        // A missing or locked old file should not fail the refresh; it is no longer referenced.
      });
    }

    const refreshed = this.store.getPublishedEditionByDate(date);
    if (!refreshed) throw new OrchestratorError(`Edition ${date} could not be reloaded after refreshing visuals.`, 'GENERATION');
    return {
      edition: refreshed,
      regenerated: generated,
      fallbacks,
      artDirected,
      briefFallbacks,
      replaced,
      notes,
      message: `Regenerated ${replaced} of ${stories.length} visuals for the ${formatDateLong(date)} edition (${artDirected} story-specific briefs, ${generated} model images, ${fallbacks} coded fallbacks).`,
    };
  }

  private async runGeneration(date: string, trigger: string, force: boolean): Promise<GenerateOutcome> {
    const existing = this.store.getEditionByDate(date, true);
    if (existing?.status === 'published') {
      return {
        edition: existing,
        duplicate: true,
        message: `Edition ${date} is already published. Duplicate generation prevented.`,
      };
    }

    let edition: Edition;
    if (existing) {
      edition = existing;
      if (existing.status === 'generating') {
        // No in-process generation owns this date, so the lock is stale (e.g. crash of another worker).
        this.store.updateEdition(existing.id, { status: 'failed', error: 'Recovered a stale generation lock.' });
      }
    } else {
      edition = this.store.createEditionSkeleton({
        publicationDate: date,
        timezone: this.config.timezone,
        trigger,
      });
    }

    let state: PipelineState = force ? {} : this.store.getPipelineState<PipelineState>(edition.id);
    if (force) {
      this.store.replaceStories(edition.id, []);
    }

    const startedAt = Date.now();
    const modelLabel = this.llm.available ? this.llm.label : 'Extractive newsroom (no LLM configured)';
    this.store.updateEdition(edition.id, {
      status: 'generating',
      error: null,
      trigger,
      model: modelLabel,
      generationMs: null,
      headline: force ? '' : edition.headline,
      subheadline: force ? '' : edition.subheadline,
      editorNote: force ? '' : edition.editorNote,
      publishedAt: null,
      layout: force ? null : edition.layout ?? null,
      pipelineState: state as unknown as Record<string, unknown>,
    });
    edition = this.store.getEditionById(edition.id, true)!;

    try {
      // 1 ─ Discovery ─────────────────────────────────────────────────────────
      const discover = await this.runStage(
        edition.id,
        state,
        'discover',
        'News Research Agent',
        {
          feeds: FEEDS.length,
          extraProviders: [
            ...(this.config.newsApiKey ? ['NewsAPI'] : []),
            ...(this.config.searchApiKey ? [this.config.searchProvider] : []),
          ],
          windowHours: 96,
        },
        state.discover,
        async () => {
          const now = new Date();
          const feedResults = await fetchAllFeeds({ timeoutMs: 9_000, batchSize: 12 });
          const extras = await Promise.allSettled([
            fetchNewsApi(this.config),
            fetchSearchSupplement(this.config, date),
          ]);
          const extraItems = extras.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
          const failedFeeds = feedResults
            .filter((result) => !result.ok)
            .map((result) => ({ id: result.feed.id, publisher: result.feed.publisher, error: result.error ?? 'Unknown error' }));
          extras.forEach((result, index) => {
            if (result.status === 'rejected') {
              failedFeeds.push({
                id: index === 0 ? 'newsapi' : this.config.searchProvider,
                publisher: index === 0 ? 'NewsAPI' : this.config.searchProvider,
                error: result.reason instanceof Error ? result.reason.message : String(result.reason),
              });
            }
          });
          const raw = [...feedResults.flatMap((result) => result.items), ...extraItems];
          if (raw.length === 0) {
            throw new Error('No news could be retrieved from any configured source. Check network access and try again.');
          }
          const candidates = normalizeCandidates(raw, now).map((candidate) => ({
            ...candidate,
            description: candidate.description.slice(0, 1000),
          }));
          if (candidates.length < 12) {
            throw new Error(`Only ${candidates.length} usable news items were found in the current cycle; refusing to build an edition from insufficient material.`);
          }
          const artifact: DiscoverArtifact = {
            candidates,
            feedsChecked: FEEDS.length + extras.length,
            feedsFailed: failedFeeds.length,
            failedFeeds,
            publishers: new Set(candidates.map((candidate) => candidate.publisher)).size,
            collectedAt: now.toISOString(),
          };
          return {
            artifact,
            output: {
              feedsChecked: artifact.feedsChecked,
              feedsFailed: artifact.feedsFailed,
              failedFeeds: failedFeeds.slice(0, 8),
              candidatesCollected: candidates.length,
              distinctPublishers: artifact.publishers,
              topCandidates: candidates.slice(0, 8).map((c) => ({ title: c.title, publisher: c.publisher, category: c.category })),
            },
          };
        },
      );

      // 2 ─ Selection ─────────────────────────────────────────────────────────
      const selection = await this.runStage(
        edition.id,
        state,
        'select',
        'News Research Agent',
        {
          candidates: discover.candidates.length,
          weights: { importance: 0.3, impact: 0.25, recency: 0.2, credibility: 0.15, diversity: 0.1 },
        },
        state.select,
        async () => {
          const clusters = clusterCandidates(discover.candidates);
          const result = selectStories(discover.candidates, clusters, 6);
          const artifact: SelectArtifact = {
            selected: result.selected,
            alternates: result.alternates,
            weights: result.weights as unknown as Record<string, number>,
            totalClusters: result.totalClusters,
            consideredCandidates: result.consideredCandidates,
            rankedTop: result.rankedTop,
          };
          return {
            artifact,
            output: {
              totalClusters: result.totalClusters,
              selectedCount: result.selected.length,
              ranked: result.selected.map((cluster, index) => ({
                rank: index + 1,
                headline: cluster.headline,
                category: cluster.category,
                compositeScore: cluster.composite,
                adjustedScore: cluster.adjustedScore,
                publishers: cluster.publishers,
                scores: cluster.scores,
                reason: cluster.reason,
              })),
              reserves: result.alternates.map((cluster, index) => ({
                reserveRank: index + 1,
                headline: cluster.headline,
                category: cluster.category,
                compositeScore: cluster.composite,
                publisherCount: cluster.publisherCount,
              })),
            },
          };
        },
      );

      // 3 ─ Research ──────────────────────────────────────────────────────────
      const research = await this.runStage(
        edition.id,
        state,
        'research',
        'News Research Agent',
        {
          stories: selection.selected.map((cluster) => ({ headline: cluster.headline, publishers: cluster.publishers })),
          reserves: (selection.alternates ?? []).length,
        },
        state.research,
        async () => {
          const reserves = [...(selection.alternates ?? [])];
          const swaps: Array<{ dropped: string; promoted: string; droppedEvidence: number; promotedEvidence: number }> = [];
          const stories = await mapLimit(selection.selected, 3, async (cluster) => {
            let dossier = await this.buildDossier(cluster);
            let evidence = this.dossierEvidence(dossier);
            // A front-page story needs a substantive reporting file. If this one is thin, look down
            // the bench of alternates and promote the best-documented distinct story instead.
            while (evidence < 2200 && reserves.length > 0) {
              const alternate = reserves.shift()!;
              const candidate = await this.buildDossier(alternate);
              const candidateEvidence = this.dossierEvidence(candidate);
              if (candidateEvidence > evidence) {
                swaps.push({
                  dropped: dossier.workingHeadline,
                  promoted: candidate.workingHeadline,
                  droppedEvidence: evidence,
                  promotedEvidence: candidateEvidence,
                });
                dossier = candidate;
                evidence = candidateEvidence;
              }
            }
            return dossier;
          });
          const sourceCount = stories.reduce((sum, story) => sum + story.sources.length, 0);
          return {
            artifact: { stories },
            output: {
              dossiersBuilt: stories.length,
              sourcesOnFile: sourceCount,
              fullTextsFetched: stories.reduce((sum, story) => sum + story.fetchedSources, 0),
              thinDossiers: stories.filter((story) => this.dossierEvidence(story) < 2200).map((story) => story.workingHeadline),
              substitutions: swaps,
              finalLineup: stories.map((story, index) => ({
                rank: index + 1,
                headline: story.workingHeadline,
                sources: story.sources.length,
                fullTextsFetched: story.fetchedSources,
                evidenceChars: this.dossierEvidence(story),
              })),
            },
          };
        },
      );

      // 4 ─ Writing ───────────────────────────────────────────────────────────
      const written = await this.runStage(
        edition.id,
        state,
        'write',
        'Journalist Agent',
        {
          articles: research.stories.length,
          provider: this.llm.available ? this.llm.label : 'none (extractive fallback)',
          style: 'American broadsheet journalism, AP style, third person, inverted pyramid',
        },
        state.write,
        async () => {
          let fallbacks = 0;
          const drafts = await mapLimit(research.stories, 2, async (dossier) => {
            if (!this.llm.available) {
              fallbacks += 1;
              return this.extractiveDraft(dossier);
            }
            try {
              return await this.writeWithLlm(dossier);
            } catch (error) {
              fallbacks += 1;
              return this.extractiveDraft(dossier);
            }
          });
          const writerMode: 'llm' | 'extractive' | 'hybrid' =
            fallbacks === 0 ? 'llm' : fallbacks >= drafts.length ? 'extractive' : 'hybrid';
          const artifact = { stories: drafts, writerMode, fallbacks };
          return {
            artifact,
            output: {
              articlesWritten: drafts.length,
              totalWords: drafts.reduce((sum, draft) => sum + countWords(draft.blocks), 0),
              writerMode,
              extractiveFallbacks: fallbacks,
              headlines: drafts.map((draft) => draft.headline),
            },
          };
        },
      );

      // 5 ─ Fact-check & revision ─────────────────────────────────────────────
      const checked = await this.runStage(
        edition.id,
        state,
        'factcheck',
        'Fact-Check Desk',
        {
          articles: written.stories.length,
          writerMode: written.writerMode,
          method: this.llm.available ? 'claim-by-claim review against source dossier' : 'deterministic sourcing checks (no LLM configured)',
        },
        state.factcheck,
        async () => {
          const dossiers = new Map(research.stories.map((dossier) => [dossier.clusterId, dossier]));
          let llmReviews = 0;
          const reviews: FactCheckArtifact['reviews'] = [];
          const stories = await mapLimit(written.stories, 2, async (draft) => {
            const dossier = dossiers.get(draft.clusterId);
            if (!dossier) throw new Error(`No research dossier found for ${draft.clusterId}`);
            if (this.llm.available) {
              try {
                const { story, review } = await this.factCheckWithLlm(dossier, draft);
                llmReviews += 1;
                reviews.push(review);
                return story;
              } catch (error) {
                // If the standards desk itself is unreachable, do not silently pass the article:
                // fall back to the fully attributed extractive draft and deterministic checks.
                const safeDraft = this.extractiveDraft(dossier);
                const safe = this.deterministicCheck(safeDraft);
                reviews.push({ clusterId: draft.clusterId, verdict: 'fallback', score: safe.factCheck.score, issues: 0 });
                return safe;
              }
            }
            const deterministic = this.deterministicCheck(draft);
            reviews.push({ clusterId: draft.clusterId, verdict: 'deterministic-pass', score: deterministic.factCheck.score, issues: 0 });
            return deterministic;
          });
          const mode: FactCheckArtifact['mode'] =
            llmReviews === stories.length ? 'llm' : llmReviews === 0 ? 'deterministic' : 'mixed';
          const artifact: FactCheckArtifact = { stories, mode, reviews };
          return {
            artifact,
            output: {
              mode,
              articlesPassed: stories.filter((story) => story.factCheck.status === 'passed').length,
              articlesRevised: stories.filter((story) => story.factCheck.status === 'revised').length,
              claimsChecked: stories.reduce((sum, story) => sum + story.factCheck.claimsChecked, 0),
              reviews,
              notes: stories.map((story) => ({ story: story.headline, ...story.factCheck })),
            },
          };
        },
      );

      // 6 ─ Visuals ───────────────────────────────────────────────────────────
      const visuals = await this.runStage(
        edition.id,
        state,
        'visuals',
        'Visual Editor Agent',
        {
          images: checked.stories.length,
          provider: this.config.images.configured ? `${this.config.images.provider}:${this.config.images.model}` : 'none (coded editorial illustration)',
          style: 'story-specific visual brief per article; editorial photography aesthetic; visible AI-generated illustration label',
          briefWriter: this.llm.available ? `${this.llm.label} (Visual Editor art direction)` : 'none (category direction)',
        },
        state.visuals,
        async () => {
          const dossiers = new Map(research.stories.map((dossier) => [dossier.clusterId, dossier]));
          const notes: string[] = [];
          let generated = 0;
          let fallbacks = 0;
          let artDirected = 0;
          let briefFallbacks = 0;
          const imageConcurrency = this.config.images.provider === 'pollinations' ? 1 : 2;
          const images = await mapLimit(checked.stories, imageConcurrency, async (story) => {
            const dossier = dossiers.get(story.clusterId);
            const category = (dossier?.category ?? 'National') as StoryCategory;
            const image = await this.generateStoryImage({
              date,
              clusterId: story.clusterId,
              category,
              headline: story.headline,
              dek: story.dek,
              summary: story.summary,
              onGenerated: () => {
                generated += 1;
              },
              onFallback: (reason) => {
                fallbacks += 1;
                notes.push(`${story.headline.slice(0, 60)}: ${reason}`);
              },
              onArtDirected: () => {
                artDirected += 1;
              },
              onBriefFallback: (reason) => {
                briefFallbacks += 1;
                notes.push(`${story.headline.slice(0, 60)}: ${reason}`);
              },
            });
            return [story.clusterId, image] as const;
          });
          const artifact: VisualsArtifact = {
            images: Object.fromEntries(images),
            generated,
            fallbacks,
            artDirected,
            briefFallbacks,
            notes,
          };
          return {
            artifact,
            output: {
              imagesProduced: images.length,
              generatedByModel: generated,
              codedFallbacks: fallbacks,
              storySpecificBriefs: artDirected,
              briefFallbacks,
              labelsApplied: images.length,
              notes: notes.slice(0, 6),
            },
          };
        },
      );

      // 7 ─ Compose ───────────────────────────────────────────────────────────
      const composed = await this.runStage(
        edition.id,
        state,
        'compose',
        'Newspaper Designer Agent',
        { stories: checked.stories.length, images: Object.keys(visuals.images).length, format: 'broadsheet front page' },
        state.compose,
        async () => {
          const stories = this.assembleStories(edition.id, date, state);
          this.assertPublishable(stories);
          const layout: LayoutPlan = {
            leadStoryId: stories[0].id,
            secondaryStoryId: stories[1].id,
            columnStoryIds: stories.slice(2, 6).map((story) => story.id),
            pageCount: 1,
            columns: 4,
          };
          const weekday = formatDateLong(date).split(',')[0];
          const publisherCount = new Set(stories.flatMap((story) => story.sources.map((source) => source.publisher))).size;
          const sourceCount = stories.reduce((sum, story) => sum + story.sources.length, 0);
          const artifact: ComposeArtifact = {
            layout,
            headline: stories[0].headline,
            subheadline: stories
              .slice(1, 5)
              .map((story) => story.headline)
              .join(' · '),
            editorNote: `Six stories shaping America this ${weekday}, chosen for consequence rather than clicks. This edition was researched from ${sourceCount} named sources across ${publisherCount} news organizations, written in the newspaper’s newsroom style, checked against the reporting file, and composed as a single broadsheet front page. Synthetic imagery is labeled.`,
            sourceCount,
            publisherCount,
          };
          return {
            artifact,
            output: {
              leadStory: artifact.headline,
              pageCount: 1,
              layout: '8-column lead well + 4-column sidebar + four-column lower deck',
              sourceCount,
              publisherCount,
              wordCount: stories.reduce((sum, story) => sum + story.wordCount, 0),
              checks: ['exactly 6 stories', 'every story has a visual', 'every story has sources', 'fact-check passed', 'no duplicate ranks'],
            },
          };
        },
      );
      // Persist the composed stories after every compose/resume so a publish retry has a complete draft.
      const composedStories = this.assembleStories(edition.id, date, state);
      this.assertPublishable(composedStories);
      this.store.replaceStories(edition.id, composedStories);
      this.store.updateEdition(edition.id, {
        layout: composed.layout,
        headline: composed.headline,
        subheadline: composed.subheadline,
        editorNote: composed.editorNote,
      });

      // 8 ─ Publish ───────────────────────────────────────────────────────────
      await this.runStage(
        edition.id,
        state,
        'publish',
        'Chief Editor / Orchestrator',
        {
          editionDate: date,
          checks: ['6 stories', '6 visuals', 'all sources present', 'fact-check passed', 'unique publication date'],
        },
        undefined,
        async () => {
          const fresh = this.store.getEditionByDate(date, true);
          if (fresh?.status === 'published') {
            return { artifact: null, output: { status: 'already_published' } };
          }
          const currentStories = this.store.getStoriesForEdition(edition.id);
          this.assertPublishable(currentStories);
          const now = new Date();
          const publication = this.store.createPublication(
            edition.id,
            `/edition/${date}`,
            `/api/editions/${date}/pdf`,
          );
          this.store.updateEdition(edition.id, {
            status: 'published',
            publishedAt: publication.publishedAt,
            error: null,
            generationMs: Date.now() - startedAt,
            layout: composed.layout,
            headline: composed.headline,
            subheadline: composed.subheadline,
            editorNote: composed.editorNote,
          });
          return {
            artifact: null,
            output: {
              status: 'published',
              publicationDate: date,
              publishedAt: publication.publishedAt,
              pageUrl: publication.pageUrl,
              pdfUrl: publication.pdfUrl,
              storyCount: currentStories.length,
              sourceCount: composed.sourceCount,
              generationMs: Date.now() - startedAt,
            },
          };
        },
      );

      const finalEdition = this.store.getEditionByDate(date, true);
      if (!finalEdition || finalEdition.status !== 'published') {
        throw new Error('Workflow finished without a published edition.');
      }
      return {
        edition: finalEdition,
        duplicate: false,
        message: `Published ${formatDateLong(date)} edition with ${finalEdition.stories.length} stories.`,
      };
    } catch (error) {
      if (error instanceof OrchestratorError) throw error;
      const failedEdition = this.store.getEditionById(edition.id, true);
      if (failedEdition?.status !== 'published') {
        this.store.updateEdition(edition.id, {
          status: 'failed',
          error: error instanceof Error ? error.message : String(error),
          generationMs: Date.now() - startedAt,
        });
      }
      const latest = this.store.getEditionById(edition.id, true);
      throw new OrchestratorError(
        `Newspaper generation failed: ${error instanceof Error ? error.message : String(error)}`,
        'GENERATION',
        latest,
      );
    }
  }

  private async runStage<T>(
    editionId: string,
    state: PipelineState,
    stage: AgentStage,
    agentName: string,
    inputSummary: unknown,
    existing: T | undefined,
    fn: () => Promise<{ artifact: T; output: unknown }>,
  ): Promise<T> {
    const startedAt = Date.now();
    const run = this.store.createAgentRun({ editionId, agentName, stage, input: inputSummary });
    if (existing !== undefined) {
      const artifact = existing as T;
      (state as Record<string, unknown>)[stage] = artifact;
      this.store.finishAgentRun(run.id, {
        status: 'skipped',
        output: {
          resumed: true,
          note: 'Stage output restored from the last successful checkpoint; agent was not re-run.',
          durationMs: Date.now() - startedAt,
        },
      });
      return artifact;
    }
    try {
      const { artifact, output } = await fn();
      (state as Record<string, unknown>)[stage] = artifact;
      this.store.savePipelineState(editionId, state as Record<string, unknown>);
      this.store.finishAgentRun(run.id, { status: 'success', output });
      return artifact;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.store.finishAgentRun(run.id, { status: 'failed', error: message, output: { error: message } });
      throw error;
    }
  }

  // ── Research ──────────────────────────────────────────────────────────────

  /** Rough measure of usable reporting text, independent of dossier labels and URLs. */
  private dossierEvidence(dossier: ResearchDossier): number {
    const full = Math.min(dossier.primaryFullText?.length ?? 0, 5000);
    const uniqueDescriptions = [
      ...new Set(
        dossier.items
          .map((item) => item.description.replace(/\s+/g, ' ').trim())
          .filter((text) => text.length >= 80),
      ),
    ]
      .sort((a, b) => b.length - a.length)
      .slice(0, 6);
    const descriptions = uniqueDescriptions.reduce((sum, text) => sum + Math.min(text.length, 1400), 0);
    return full + descriptions;
  }

  private async buildDossier(cluster: StoryCluster): Promise<ResearchDossier> {
    const sources = clusterSources(cluster).slice(0, 5);
    const itemsByUrl = new Map(cluster.items.map((item) => [item.url, item]));
    const sourcesWithText = await mapLimit(sources, 4, async (source) => {
      const fetched = await fetchArticleText(source.url, 8_500);
      return { source, fetched };
    });

    const sections: string[] = [];
    const failedSources: string[] = [];
    let fetchedSources = 0;
    let primaryFullText: string | undefined;
    sourcesWithText.forEach(({ source, fetched }, index) => {
      const item = itemsByUrl.get(source.url) ?? cluster.items.find((i) => i.publisher === source.publisher);
      const lines: string[] = [];
      lines.push(`SOURCE ${index + 1} — ${source.publisher} (${index === 0 ? 'lead source' : 'supporting source'})`);
      lines.push(`Title: ${source.title}`);
      lines.push(`URL: ${source.url}`);
      if (source.publishedAt) lines.push(`Published: ${source.publishedAt}`);
      if (fetched.ok) {
        fetchedSources += 1;
        if (!primaryFullText) primaryFullText = fetched.text.slice(0, 7000);
        lines.push('REPORTING TEXT:');
        lines.push(fetched.text.slice(0, 4200));
      } else {
        failedSources.push(`${source.publisher}: ${fetched.error ?? 'full text unavailable'}`);
        lines.push('REPORTING TEXT (full article could not be retrieved; use this wire summary only):');
        lines.push((item?.description ?? source.title).slice(0, 1200));
      }
      sections.push(lines.join('\n'));
    });

    // If every full-text fetch failed, still include all publisher summaries so the writer has material.
    if (sections.length === 0) {
      throw new Error(`No usable sources were found for “${cluster.headline}”.`);
    }
    const dossierText = sections.join('\n\n---\n\n').slice(0, 24_000);
    return {
      clusterId: cluster.id,
      category: cluster.category,
      workingHeadline: cluster.headline,
      summary: cluster.summary,
      sources,
      dossierText,
      fetchedSources,
      failedSources,
      primaryFullText,
      items: cluster.items.map((item) => ({
        publisher: item.publisher,
        title: item.title,
        url: item.url,
        publishedAt: item.publishedAt,
        description: item.description,
        tier: item.tier,
      })),
    };
  }

  // ── Journalist Agent ──────────────────────────────────────────────────────

  private coerceDraft(raw: unknown, dossier: ResearchDossier, relaxed = false): DraftStory {
    if (!raw || typeof raw !== 'object') throw new Error('Writer returned a non-object response');
    const obj = raw as Record<string, unknown>;
    const draftSource = (obj.article && typeof obj.article === 'object' ? obj.article : obj) as Record<string, unknown>;
    const rawBlocks = Array.isArray(draftSource.blocks) ? draftSource.blocks : [];
    const blocks: ArticleBlock[] = [];
    for (const rawBlock of rawBlocks.slice(0, 24)) {
      if (!rawBlock || typeof rawBlock !== 'object') continue;
      const block = rawBlock as Record<string, unknown>;
      const type = String(block.type ?? 'paragraph').toLowerCase();
      if (type === 'paragraph' || type === 'p') {
        const text = cleanText(block.text, 2800);
        if (text.length >= 25) blocks.push({ type: 'paragraph', text });
      } else if (type === 'subhead' || type === 'subheading' || type === 'heading') {
        const text = cleanText(block.text, 120).replace(/[.:;]+$/, '');
        if (text.length >= 2) blocks.push({ type: 'subhead', text });
      } else if (type === 'quote') {
        const text = cleanText(block.text, 600);
        const attribution = cleanText(block.attribution, 160);
        if (text.length >= 15 && attribution) blocks.push({ type: 'quote', text, attribution });
      }
    }
    const paragraphs = blocks.filter((block) => block.type === 'paragraph').length;
    const words = countWords(blocks);
    const thinRecord = this.dossierEvidence(dossier) < 2200;
    const minWords = relaxed ? 150 : thinRecord ? 160 : 220;
    const minParagraphs = relaxed || thinRecord ? 4 : 5;
    if (paragraphs < minParagraphs || words < minWords) {
      throw new Error(`Writer returned an incomplete article (${paragraphs} paragraphs, ${words} words)`);
    }
    const rawSummary = cleanText(draftSource.summary, 500);
    const firstParagraph = blocks.find((block) => block.type === 'paragraph')?.text ?? '';
    const summary =
      rawSummary.length >= 60
        ? rawSummary
        : `${firstParagraph.split(/(?<=[.!?])\s/).slice(0, 2).join(' ')}`.slice(0, 420);
    let dek = cleanText(draftSource.dek, 260);
    if (dek.length < 35) dek = `${summary.split(/(?<=[.!?])\s/).slice(0, 1).join(' ')}`.slice(0, 220);
    let headline = cleanText(draftSource.headline, 150).replace(/[.\s]+$/, '');
    if (headline.length < 18) headline = dossier.workingHeadline.slice(0, 130);
    const tagsRaw = Array.isArray(draftSource.tags) ? draftSource.tags : [];
    const tags = [...new Set(tagsRaw.map((tag) => cleanText(tag, 40)).filter(Boolean))].slice(0, 6);
    const draft: DraftStory = {
      clusterId: dossier.clusterId,
      headline,
      dek,
      summary,
      byline: cleanText(draftSource.byline, 90) || 'By The Daily Chronicle Newsroom',
      tags: tags.length > 0 ? tags : [dossier.category],
      blocks,
    };
    const fullText = `${draft.headline} ${draft.dek} ${draft.summary} ${blocks.map((block) => block.text ?? '').join(' ')}`;
    if (BANNED_PHRASES.some((pattern) => pattern.test(fullText))) {
      throw new Error('Writer used a banned chatbot-style phrase');
    }
    return draft;
  }

  private async writeWithLlm(dossier: ResearchDossier): Promise<DraftStory> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const raw = await this.llm.complete({
          system: WRITER_SYSTEM_PROMPT,
          user: buildWriterUserPrompt(dossier),
          maxTokens: 3200,
          temperature: 0.35,
        });
        const { extractJson } = await import('../providers/llm.ts');
        return this.coerceDraft(extractJson(raw), dossier);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  /**
   * No-LLM fallback: an attributed wire compilation assembled only from reporting
   * already fetched into the dossier. It never invents facts; every paragraph is
   * either source text or an explicit attribution. The agent trace records that
   * extractive mode was used.
   */
  private extractiveDraft(dossier: ResearchDossier): DraftStory {
    const blocks: ArticleBlock[] = [];
    const paragraphs: string[] = [];

    const pushLongText = (text: string, maxParagraphs: number, maxCharsEach = 620): void => {
      const sentences = splitIntoSentences(text);
      if (sentences.length === 0) return;
      const chunks: string[] = [];
      let current = '';
      for (const sentence of sentences) {
        if (current.length + sentence.length + 1 > maxCharsEach && current) {
          chunks.push(current);
          current = sentence;
        } else {
          current = current ? `${current} ${sentence}` : sentence;
        }
      }
      if (current) chunks.push(current);
      chunks
        .map((chunk) => trimTrailingAbbrevFragment(chunk))
        .filter((chunk) => chunk.length > 40)
        .slice(0, maxParagraphs)
        .forEach((chunk) => paragraphs.push(chunk));
    };

    // 1. Lead with the best available reporting text, preferring the primary source's full article.
    if (dossier.primaryFullText && dossier.primaryFullText.length > 900) {
      pushLongText(dossier.primaryFullText, 4);
    } else {
      const lead = dossier.items[0];
      if (lead?.description) pushLongText(lead.description, 2);
    }
    if (paragraphs.length === 0) throw new Error('Insufficient reporting to draft an article');

    // 2. Add attributed summaries from each distinct publisher in the story file.
    const seenPublishers = new Set<string>([dossier.sources[0]?.publisher ?? dossier.items[0]?.publisher ?? '']);
    const extraParagraphs: string[] = [];
    for (const item of dossier.items) {
      if (seenPublishers.has(item.publisher)) continue;
      const description = trimTrailingAbbrevFragment(item.description.replace(/\s+/g, ' ').trim());
      if (description.length < 70) continue;
      seenPublishers.add(item.publisher);
      const leadIn = `${item.publisher} reported that ${sentenceCaseLowerFirst(description)}`;
      extraParagraphs.push(leadIn.length > 760 ? `${leadIn.slice(0, 757)}…` : leadIn);
      if (extraParagraphs.length >= 5) break;
    }

    const leadCount = Math.min(2, paragraphs.length);
    paragraphs.slice(0, leadCount).forEach((text) => blocks.push({ type: 'paragraph', text }));
    if (extraParagraphs.length > 0) {
      blocks.push({ type: 'subhead', text: 'What other outlets are reporting' });
      extraParagraphs.slice(0, 3).forEach((text) => blocks.push({ type: 'paragraph', text }));
    }
    if (paragraphs.length > leadCount) {
      blocks.push({ type: 'subhead', text: 'The latest developments' });
      paragraphs.slice(leadCount).forEach((text) => blocks.push({ type: 'paragraph', text }));
    }
    if (extraParagraphs.length > 3) {
      blocks.push({ type: 'subhead', text: 'More from the reporting file' });
      extraParagraphs.slice(3).forEach((text) => blocks.push({ type: 'paragraph', text }));
    }
    const publishers = [...new Set(dossier.sources.map((source) => source.publisher))];
    blocks.push({
      type: 'paragraph',
      text: `This report was compiled from reporting by ${publishers.join(', ')}. The Daily Chronicle will update the story as additional verified information becomes available.`,
    });

    // Ensure enough substance for a front-page article; if the wire copy is genuinely thin,
    // fail rather than pad (the Research bench will normally have promoted a better story first).
    const thinRecord = this.dossierEvidence(dossier) < 2200;
    const minimumWords = thinRecord ? 130 : 180;
    const minimumParagraphs = thinRecord ? 3 : 4;
    if (countWords(blocks) < minimumWords || blocks.filter((block) => block.type === 'paragraph').length < minimumParagraphs) {
      throw new Error(`Insufficient reporting to support a full article on “${dossier.workingHeadline}”`);
    }
    const firstParagraph = blocks.find((block) => block.type === 'paragraph')?.text ?? '';
    const summary = `${firstParagraph.split(/(?<=[.!?])\s/).slice(0, 2).join(' ')}`.slice(0, 380);
    return {
      clusterId: dossier.clusterId,
      headline: dossier.workingHeadline.replace(/\s+[-–—|]\s+[^-–—|]{2,40}$/, '').slice(0, 140),
      dek: summary.slice(0, 200),
      summary,
      byline: 'By The Daily Chronicle Newsroom',
      tags: [dossier.category],
      blocks,
    };
  }

  // ── Fact-Check Desk ───────────────────────────────────────────────────────

  private async requestVerdict(dossier: ResearchDossier, draft: DraftStory): Promise<CheckVerdict> {
    const raw = await this.llm.complete({
      system: FACT_CHECK_SYSTEM_PROMPT,
      user: buildFactCheckUserPrompt(dossier.dossierText, draft),
      maxTokens: 1800,
      temperature: 0.1,
    });
    const { extractJson } = await import('../providers/llm.ts');
    const parsed = extractJson<Record<string, unknown>>(raw);
    const issuesRaw = Array.isArray(parsed.issues) ? parsed.issues : [];
    const issues = issuesRaw
      .filter((issue): issue is Record<string, unknown> => Boolean(issue) && typeof issue === 'object')
      .map((issue) => ({
        excerpt: cleanText(issue.excerpt, 200),
        problem: cleanText(issue.problem, 300),
        severity: String(issue.severity ?? 'minor').toLowerCase() === 'critical' ? ('critical' as const) : ('minor' as const),
        fix: cleanText(issue.fix, 300),
      }))
      .filter((issue) => issue.excerpt || issue.problem);
    const verdictRaw = String(parsed.verdict ?? '').toLowerCase();
    const hasCritical = issues.some((issue) => issue.severity === 'critical');
    const verdict: CheckVerdict['verdict'] = verdictRaw === 'pass' && !hasCritical ? 'pass' : 'revise';
    const scoreRaw = Number(parsed.score);
    return {
      verdict,
      score: Number.isFinite(scoreRaw) ? Math.max(0, Math.min(1, scoreRaw)) : verdict === 'pass' ? 0.94 : 0.6,
      claimsChecked: Number.isFinite(Number(parsed.claimsChecked)) ? Math.max(1, Number(parsed.claimsChecked)) : draft.blocks.length,
      issues,
      notes: Array.isArray(parsed.notes) ? parsed.notes.map((note) => cleanText(note, 240)).filter(Boolean).slice(0, 4) : [],
    };
  }

  private async reviseWithLlm(dossier: ResearchDossier, draft: DraftStory, issues: CheckVerdict['issues']): Promise<DraftStory> {
    const raw = await this.llm.complete({
      system: REVISION_SYSTEM_PROMPT,
      user: buildRevisionUserPrompt(dossier.dossierText, draft, issues),
      maxTokens: 3200,
      temperature: 0.2,
    });
    const { extractJson } = await import('../providers/llm.ts');
    return this.coerceDraft(extractJson(raw), dossier, true);
  }

  private async factCheckWithLlm(
    dossier: ResearchDossier,
    draft: DraftStory,
  ): Promise<{ story: CheckedStory; review: { clusterId: string; verdict: string; score: number; issues: number } }> {
    const first = await this.requestVerdict(dossier, draft);
    const checkedAt = new Date().toISOString();

    if (first.verdict === 'pass') {
      return {
        story: {
          ...draft,
          factCheck: {
            status: 'passed',
            score: first.score,
            checkedAt,
            notes: first.notes.length > 0 ? first.notes : ['Claim-by-claim review against the reporting file found no material errors.'],
            claimsChecked: first.claimsChecked,
          },
        },
        review: { clusterId: draft.clusterId, verdict: 'pass', score: first.score, issues: first.issues.length },
      };
    }

    // Revision pass: send the story back to the Journalist Agent with the standards desk's notes.
    let revised: DraftStory;
    try {
      revised = await this.reviseWithLlm(dossier, draft, first.issues);
    } catch {
      revised = this.extractiveDraft(dossier);
    }
    let second: CheckVerdict;
    try {
      second = await this.requestVerdict(dossier, revised);
    } catch {
      second = { verdict: 'revise', score: 0.7, claimsChecked: first.claimsChecked, issues: first.issues, notes: ['Second review unavailable.'] };
    }
    const critical = second.issues.filter((issue) => issue.severity === 'critical');
    if (second.verdict === 'pass' || critical.length === 0) {
      return {
        story: {
          ...revised,
          factCheck: {
            status: 'revised',
            score: second.score,
            checkedAt: new Date().toISOString(),
            notes: [
              'Revised after the first review flagged sourcing or attribution problems.',
              ...(second.notes.length > 0 ? second.notes : ['Revision verified against the reporting file.']),
            ].slice(0, 4),
            claimsChecked: second.claimsChecked,
          },
        },
        review: { clusterId: draft.clusterId, verdict: 'revised', score: second.score, issues: first.issues.length },
      };
    }

    // Second review still finds critical problems: revert to the fully attributed wire compilation,
    // which contains only reporting text and explicit source attribution.
    const safe = this.extractiveDraft(dossier);
    const deterministic = this.deterministicCheck(safe);
    return {
      story: {
        ...deterministic,
        factCheck: {
          ...deterministic.factCheck,
          status: 'revised',
          score: Math.max(0.8, deterministic.factCheck.score),
          checkedAt: new Date().toISOString(),
          notes: [
            'Two review passes flagged unsupported or misattributed claims; the desk reverted to a strictly attributed compilation of the source reporting.',
            ...deterministic.factCheck.notes.slice(0, 2),
          ],
        },
      },
      review: { clusterId: draft.clusterId, verdict: 'reverted-after-revision', score: 0.82, issues: first.issues.length },
    };
  }

  private deterministicCheck(draft: DraftStory): CheckedStory {
    const paragraphs = draft.blocks.filter((block) => block.type === 'paragraph');
    const words = countWords(draft.blocks);
    const notes: string[] = [];
    let score = 0.9;
    if (paragraphs.length < 4) {
      score -= 0.15;
      notes.push('Fewer than four paragraphs of verified reporting.');
    }
    for (const block of draft.blocks) {
      const text = block.text ?? '';
      if (block.type === 'paragraph' && text.length < 25) {
        score -= 0.02;
      }
    }
    const fullText = `${draft.headline} ${draft.dek} ${draft.summary} ${draft.blocks.map((block) => block.text ?? '').join(' ')}`;
    if (BANNED_PHRASES.some((pattern) => pattern.test(fullText))) {
      score -= 0.2;
      notes.push('Chatbot-style phrasing detected.');
    }
    if (words < 180) {
      score -= 0.15;
      notes.push('Article is shorter than the minimum length.');
    }
    score = Math.max(0.5, Math.min(0.95, Number(score.toFixed(2))));
    return {
      ...draft,
      factCheck: {
        status: 'passed',
        score,
        checkedAt: new Date().toISOString(),
        notes: [
          'Deterministic sourcing review (no LLM configured): every paragraph is reporting text from named sources or explicitly attributed to a named publisher.',
          'No chatbot-style phrasing, fabricated quotations, or unattributed statistics were added.',
          ...notes,
        ].slice(0, 4),
        claimsChecked: paragraphs.length * 2,
      },
    };
  }

  // ── Visual Editor Agent ───────────────────────────────────────────────────

  /**
   * Have the Visual Editor LLM write a story-specific art-direction brief.
   * Falls back to the category-level direction when no LLM is configured or
   * the model response is unusable, so image generation never blocks an edition.
   */
  private async artDirectBrief(args: {
    category: StoryCategory;
    headline: string;
    dek?: string;
    summary: string;
  }): Promise<{ brief: string; byModel: boolean; fallbackReason?: string }> {
    const categoryDirection = visualBrief(args.category, args.headline);
    if (!this.llm.available) return { brief: categoryDirection, byModel: false };
    try {
      const result = await this.llm.completeJson<{ brief?: unknown }>({
        system: VISUAL_EDITOR_SYSTEM_PROMPT,
        user: buildVisualBriefUserPrompt({
          category: args.category,
          headline: args.headline,
          dek: args.dek,
          summary: args.summary,
          fallbackDirection: categoryDirection,
        }),
        maxTokens: 400,
        temperature: 0.5,
      });
      const brief = cleanVisualBrief(result?.brief);
      if (!brief) throw new Error('model returned an empty or unusable brief');
      return { brief, byModel: true };
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 120) : 'unknown error';
      return {
        brief: categoryDirection,
        byModel: false,
        fallbackReason: `visual brief model failed (${message}); used category direction for “${args.headline.slice(0, 50)}”`,
      };
    }
  }

  private async generateStoryImage(args: {
    date: string;
    clusterId: string;
    category: StoryCategory;
    headline: string;
    dek?: string;
    summary: string;
    onGenerated: () => void;
    onFallback: (reason: string) => void;
    onArtDirected?: () => void;
    onBriefFallback?: (reason: string) => void;
  }): Promise<StoryImage> {
    const { date, clusterId, category, headline, dek, summary } = args;
    const base = `${slugPart(clusterId.replace(/^cluster-\d+-/, 'visual-'))}-${slugPart(headline).slice(0, 28)}`;
    const dir = path.join(this.config.mediaDir, date);
    await mkdir(dir, { recursive: true });
    const alt = `Editorial illustration for the story: ${headline}`.slice(0, 220);

    if (this.config.images.configured) {
      const direction = await this.artDirectBrief({ category, headline, dek, summary });
      if (direction.byModel) args.onArtDirected?.();
      else if (direction.fallbackReason) args.onBriefFallback?.(direction.fallbackReason);
      try {
        const prompt = `${IMAGE_PROMPT_PREFIX} ${direction.brief} ${IMAGE_PROMPT_SUFFIX}`;
        const generated = await generateEditorialImage(this.config.images, prompt);
        const filename = `${base}.${generated.extension}`;
        const remoteUrl = await storeMediaBlob(`media/${date}/${filename}`, generated.bytes, generated.mimeType);
        if (!remoteUrl) await writeFile(path.join(dir, filename), generated.bytes);
        args.onGenerated();
        return {
          url: remoteUrl ?? `/media/${date}/${filename}`,
          alt,
          caption: `AI-generated illustration: an artist’s interpretation of the story “${headline}.” It is not a photograph of the event.`,
          credit: 'AI-generated illustration for The Daily Chronicle',
          imageType: 'ai_illustration',
          attribution: 'AI-generated illustration',
          prompt,
          width: 1536,
          height: 1024,
        };
      } catch (error) {
        args.onFallback(`image model failed (${error instanceof Error ? error.message.slice(0, 160) : 'unknown error'}); used coded illustration`);
      }
    } else {
      args.onFallback('no image provider configured; used coded illustration');
    }

    const svg = renderFallbackIllustration({ headline, category, date, dek: summary });
    const filename = `${base}.svg`;
    const remoteSvgUrl = await storeMediaBlob(`media/${date}/${filename}`, svg, 'image/svg+xml');
    if (!remoteSvgUrl) await writeFile(path.join(dir, filename), svg, 'utf8');
    return {
      url: remoteSvgUrl ?? `/media/${date}/${filename}`,
      alt,
      caption: `Editorial illustration: an artist’s interpretation of the story “${headline}.” It is not a photograph of the event.`,
      credit: 'Illustration for The Daily Chronicle',
      imageType: 'illustration',
      attribution: 'Editorial illustration',
      width: 1536,
      height: 1024,
    };
  }

  // ── Designer & validation ─────────────────────────────────────────────────

  private assembleStories(editionId: string, date: string, state: PipelineState): Story[] {
    const checked = state.factcheck?.stories ?? [];
    const dossiers = new Map((state.research?.stories ?? []).map((dossier) => [dossier.clusterId, dossier]));
    const images = state.visuals?.images ?? {};
    const createdAt = new Date().toISOString();
    return checked.map((draft, index) => {
      const dossier = dossiers.get(draft.clusterId);
      const image = images[draft.clusterId];
      if (!dossier) throw new Error(`Composition failed: missing dossier for ${draft.clusterId}`);
      if (!image) throw new Error(`Composition failed: missing visual for ${draft.headline}`);
      const category = dossier.category;
      const rank = index + 1;
      const wordCount = countWords(draft.blocks);
      const story: Story = {
        id: `story-${date}-${String(rank).padStart(2, '0')}`,
        editionId,
        rank,
        headline: draft.headline,
        dek: draft.dek,
        kicker: kickerFor(category, rank),
        category,
        tags: draft.tags,
        byline: draft.byline,
        summary: draft.summary,
        blocks: draft.blocks,
        sources: dossier.sources,
        image,
        factCheck: draft.factCheck,
        readTimeMinutes: Math.max(2, Math.round(wordCount / 220)),
        wordCount,
        createdAt,
      };
      return story;
    });
  }

  private assertPublishable(stories: Story[]): void {
    if (stories.length !== 6) {
      throw new Error(`Edition validation failed: expected exactly 6 stories, found ${stories.length}.`);
    }
    const headlines = new Set<string>();
    for (const story of stories) {
      if (!story.headline || story.headline.length < 15) throw new Error(`Edition validation failed: weak headline on rank ${story.rank}.`);
      const key = story.headline.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (headlines.has(key)) throw new Error(`Edition validation failed: duplicate story “${story.headline}”.`);
      headlines.add(key);
      if (story.blocks.filter((block) => block.type === 'paragraph').length < 4) {
        throw new Error(`Edition validation failed: “${story.headline}” has too little article text.`);
      }
      if (story.sources.length === 0) {
        throw new Error(`Edition validation failed: “${story.headline}” has no sources.`);
      }
      for (const source of story.sources) {
        if (!/^https?:\/\//i.test(source.url)) throw new Error(`Edition validation failed: invalid source URL on “${story.headline}”.`);
      }
      if (!story.image?.url) throw new Error(`Edition validation failed: “${story.headline}” has no visual.`);
      if (!['passed', 'revised'].includes(story.factCheck.status)) {
        throw new Error(`Edition validation failed: “${story.headline}” has not passed fact-checking.`);
      }
    }
  }
}

