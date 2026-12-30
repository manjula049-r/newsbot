import { createHash } from 'node:crypto';
import type { Source, StoryCategory } from '../../shared/types.ts';
import type { RawFeedItem } from '../providers/feeds.ts';

export const SELECTION_WEIGHTS = {
  importance: 0.3,
  impact: 0.25,
  recency: 0.2,
  credibility: 0.15,
  diversity: 0.1,
} as const;

export interface NewsCandidate extends RawFeedItem {
  id: string;
  category: StoryCategory;
  publishedAt: string;
  ageHours: number;
  score: number;
}

export interface ScoreBreakdown {
  importance: number;
  impact: number;
  recency: number;
  credibility: number;
  diversity: number;
}

export interface StoryCluster {
  id: string;
  lead: NewsCandidate;
  items: NewsCandidate[];
  category: StoryCategory;
  headline: string;
  summary: string;
  publishers: string[];
  publisherCount: number;
  scores: ScoreBreakdown;
  composite: number;
  adjustedScore?: number;
  reason?: string;
}

export interface SelectResult {
  selected: StoryCluster[];
  /** Next-ranked distinct clusters held in reserve in case a selected story's reporting file is too thin. */
  alternates: StoryCluster[];
  weights: typeof SELECTION_WEIGHTS;
  totalClusters: number;
  consideredCandidates: number;
  rejectedLowCredibility: number;
  rankedTop: Array<{
    rank: number;
    headline: string;
    category: string;
    composite: number;
    adjusted: number;
    publisherCount: number;
  }>;
}

export interface DiscoverArtifact {
  candidates: NewsCandidate[];
  feedsChecked: number;
  feedsFailed: number;
  failedFeeds: Array<{ id: string; publisher: string; error: string }>;
  publishers: number;
  collectedAt: string;
}

export type KickerMap = Record<StoryCategory, string>;

export const CATEGORY_KICKERS: KickerMap = {
  Politics: 'Politics & Government',
  World: 'World & National Security',
  Economy: 'Business & Economy',
  Technology: 'Technology & AI',
  'Health & Science': 'Health & Science',
  Environment: 'Climate & Environment',
  National: 'National Affairs',
  Justice: 'Crime & Justice',
  Culture: 'Arts & Culture',
};

export function kickerFor(category: StoryCategory, rank: number): string {
  const base = CATEGORY_KICKERS[category] ?? 'National Affairs';
  return rank === 1 ? `The Lead · ${base}` : base;
}

const STOP_WORDS = new Set(
  `a an the and or but if then than that this these those of to in on at by for with from as is are was were be been being have has had do does did will would could should may might can not no nor so too very just also into over after before under about against between during without within across is are it its his her their our your my we you they he she them us who whom whose what which when where why how all any both each few more most other some such only own same than too s t don d ll m o re ve y ain aren couldn didn doesn hadn hasn haven isn ma mightn mustn needn shan shouldn wasn weren won wouldn new news latest live update updates today now says said say report reports reporting amid via first last week year day days time`
    .split(/\s+/)
    .filter(Boolean),
);

// Frequent political actors connect unrelated stories ("Trump ..." / "Congress ..."),
// so they count for much less than distinctive entities and verbs in cluster similarity.
const WEAK_TOKENS = new Set(
  `trump donald president presidents white house congress senate house washington federal administration officials official government state states national american americans america u.s. us york california texas florida democratic democrat democrats republican republicans gop biden vance harris schumer jeffries supreme court courts justice department make makes made meet meets meeting new next could would may might over after before more most than about into from with without under between during against once take takes taking calls call called set sets plan plans planned least coast east west north south high wind winds bring brings year years day days bill bills law laws sign signs signed say says said claim claims know knows break breaking ask asks allow allows change changes rule rules ruling report reports according update updates live latest news`.split(
    /\s+/,
  ),
);

const TOKEN_ALIASES: Record<string, string> = {
  cuban: 'cuba',
  ukrainian: 'ukraine',
  russian: 'russia',
  chinese: 'china',
  israeli: 'israel',
  iranian: 'iran',
  venezuelan: 'venezuela',
  taiwanese: 'taiwan',
  korean: 'korea',
  mexican: 'mexico',
  canadian: 'canada',
  european: 'europe',
  palestinian: 'palestine',
  american: 'america',
  americans: 'america',
  noreaster: 'noreaster',
  chips: 'chip',
  strikes: 'strike',
  drones: 'drone',
  weapons: 'weapon',
  servers: 'server',
  exports: 'export',
  imports: 'import',
  tariffs: 'tariff',
  sanctions: 'sanction',
  refugees: 'refugee',
  migrants: 'migrant',
  workers: 'worker',
  consumers: 'consumer',
  patients: 'patient',
  travelers: 'traveler',
  homeowners: 'homeowner',
  students: 'student',
  veterans: 'veteran',
  families: 'family',
  residents: 'resident',
  voters: 'voter',
  investors: 'investor',
  markets: 'market',
  prices: 'price',
  rates: 'rate',
  jobs: 'job',
  storms: 'storm',
  floods: 'flood',
  winds: 'wind',
  wildfires: 'wildfire',
  executions: 'execution',
  lawyers: 'lawyer',
  judges: 'judge',
};

function stemToken(token: string): string {
  let stem = token;
  if (stem.length > 4 && stem.endsWith('s') && !stem.endsWith('ss') && !stem.endsWith('us') && !stem.endsWith('is')) {
    stem = stem.slice(0, -1);
  }
  return TOKEN_ALIASES[stem] ?? stem;
}

/** Tokens for clustering: distinctive words weigh 1, frequent political actors weigh 0.35. */
function clusterTokenWeights(text: string): Map<string, number> {
  const map = new Map<string, number>();
  const normalized = text.replace(/nor['’]easter/gi, 'noreaster');
  for (const rawToken of titleKey(normalized).split(' ')) {
    if (rawToken.length < 3 || STOP_WORDS.has(rawToken) || /^\d+$/.test(rawToken)) continue;
    const token = stemToken(rawToken);
    if (STOP_WORDS.has(token)) continue;
    map.set(token, WEAK_TOKENS.has(token) ? 0.35 : 1);
  }
  return map;
}

const SPORTS_PATTERN =
  /\b(nfl|nba|mlb|nhl|wnba|college football|college basketball|march madness|super bowl|world series|touchdown|quarterback|home run|grand slam|nascar|formula 1|fifa|world cup|premier league|playoff|playoffs|box score|fantasy football|betting odds|point spread)\b/i;

const LOW_VALUE_PATTERN =
  /\b(horoscope|crossword|wordle|daily deals|best deals|gift guide|recipe|what to cook|streaming guide|what to watch|wedding announcements)\b/i;

// Multi-topic newsletters and live blogs bundle unrelated events into one headline, which makes
// them poor cluster anchors and poor single-story sources. They are skipped during discovery.
const ROUNDUP_PATTERN =
  /(\.\s+And,?\s+)|^(up first|morning news brief|news wrap|up first briefing|the morning|evening wrap|weekend rundown|live updates?:|live blog|what to know.*and other|here.s what to know.*and other)/i;

const IMPORTANCE_TERMS: Array<[RegExp, number]> = [
  [/\b(trump|white house|congress|senate|house of representatives|supreme court|federal judge|pentagon|state department|justice department)\b/gi, 1],
  [/\b(war|airstrike|airstrikes|missile|missiles|military strike|strikes on|invasion|nuclear|ceasefire|cease-fire|hostages?)\b/gi, 0.95],
  [/\b(election|impeachment|shutdown|federal reserve|rate hike|rate cut|recession|inflation)\b/gi, 0.85],
  [/\b(nvidia|openai|artificial intelligence|ai chips?|semiconductor|chip export|export controls?)\b/gi, 0.75],
  [/\b(recall|outbreak|pandemic|vaccine|measles|bird flu|h5n1|death penalty|execution)\b/gi, 0.7],
  [/\b(hurricane|tornado|wildfire|blizzard|nor'easter|nor’easter|bomb cyclone|flood emergency|heat wave)\b/gi, 0.8],
  [/\b(ukraine|russia|cuba|china|israel|gaza|iran|taiwan|venezuela|nato|immigration|border|tariffs?)\b/gi, 0.55],
  [/\b(governor|mayor|attorney general|agency|regulator|lawsuit|ruling|court|bill|legislation)\b/gi, 0.45],
];

const IMPACT_TERMS: Array<[RegExp, number]> = [
  [/\b(millions?|nationwide|across the country|all 50 states|coast to coast|hundreds of thousands|thousands of)\b/gi, 1],
  [/\b(federal|national|nationwide|all states|14 states|states|agencies|workers|consumers|patients|travelers|homeowners|students|veterans|farmers|families|residents|voters|investors)\b/gi, 0.55],
  [/\b(emergency|evacuat\w*|shelter in place|state of emergency|power outages?|canceled flights?|grounded|recall|shortage|shutdown|strike action|rate|prices|premiums|taxes|layoffs)\b/gi, 0.7],
  [/\b(executive order|takes effect|goes into effect|new law|rules?|ban|banned|restrictions?|sanctions?|tariff|export controls?|chip controls?)\b/gi, 0.6],
  [/\b(charged|convicted|sentenced|pleads?|indicted|arrested|killed|dead|death toll|injured)\b/gi, 0.45],
];

const US_RELEVANCE =
  /\b(u\.s\.|us|united states|america|american|americans|trump|white house|congress|senate|house|supreme court|washington|federal|pentagon|wall street|federal reserve|democrats?|republicans?|biden|vance|harris|new york|california|texas|florida|minnesota|havana|cuba)\b/i;

const RULES: Array<{ category: StoryCategory; pattern: RegExp }> = [
  {
    category: 'Health & Science',
    pattern:
      /\b(cdc|fda|nih|medicare|medicaid|health insurance|hospital|vaccine|vaccines|virus|outbreak|measles|flu|covid|cancer|alzheimer|dementia|obesity|glp-1|genetic|dna|medicine|medical|doctors?|nurses?|patients?|telehealth|drug|drugs|pharma|fda|recall)\b/i,
  },
  {
    category: 'Environment',
    pattern:
      /\b(storm|storms|nor'easter|nor’easter|hurricane|tornado|blizzard|bomb cyclone|flood|floods|flooding|wildfire|wildfires|drought|climate|heat wave|cold snap|weather service|national weather service|earthquake|volcano|oil spill|emissions|epa|endangered species)\b/i,
  },
  {
    category: 'Technology',
    pattern:
      /\b(ai|artificial intelligence|nvidia|openai|anthropic|chatbot|chip|chips|semiconductor|data center|cyber|cyberattack|hacker|hackers|data breach|software|smartphone|iphone|android|tesla|spacex|satellite|robot|robots|robotics|algorithm|social media|tiktok|broadband|google|apple|meta|microsoft|amazon)\b/i,
  },
  {
    category: 'Economy',
    pattern:
      /\b(stocks?|stock market|wall street|s&p 500|dow jones|nasdaq|inflation|federal reserve|fed|interest rates?|jobs report|unemployment|payrolls|economy|economic|gdp|recession|oil prices?|brent crude|tariffs?|trade deal|earnings|ipo|merger|acquisition|bank|banks|mortgage|housing market|retail sales|consumer prices|bitcoin|crypto)\b/i,
  },
  {
    category: 'Justice',
    pattern:
      /\b(death penalty|execution|executed|lethal injection|firing squad|police shooting|police|shooting|gunfire|murder|homicide|arrested|arrest|charged|indicted|convicted|sentenced|plea|prison|jail|crime|fbi|justice department|attorney general|death row|clemency|habeas)\b/i,
  },
  {
    category: 'World',
    pattern:
      /\b(cuba|cuba's|cuban|ukraine|ukrainian|russia|russian|putin|zelensky|israel|gaza|hamas|hezbollah|iran|iraq|syria|china|chinese|beijing|taiwan|venezuela|maduro|north korea|nato|united nations|foreign ministry|foreign minister|refugees?|migrants?|migration|ceasefire|cease-fire|drone strike|drone attacks?)\b/i,
  },
  {
    category: 'Politics',
    pattern:
      /\b(trump|congress|senate|house|white house|election|midterm|campaign|democrat|democrats|democratic|republican|republicans|gop|governor|legislature|bill|lawmakers|impeachment|cabinet|supreme court|vice president|speaker|whip|inauguration|executive order|campaign)\b/i,
  },
  {
    category: 'Culture',
    pattern:
      /\b(box office|movie|movies|film|films|hollywood|actor|actress|director|album|music|singer|rapper|broadway|theater|theatre|museum|art|artist|novel|author|book|books|emmy|oscars?|grammy|golden globe|festival|fashion|netflix|streaming|series|season finale|premiere|avengers|marvel|disney)\b/i,
  },
];

export function classifyCategory(item: Pick<RawFeedItem, 'title' | 'description' | 'categoryHint'>): StoryCategory {
  const text = `${item.title} ${item.description.slice(0, 500)}`;
  for (const rule of RULES) {
    if (rule.pattern.test(text)) return rule.category;
  }
  if (item.categoryHint !== 'Auto') return item.categoryHint;
  return 'National';
}

export function canonicalizeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_|cmpid|partner|ref|source|guccounter)/i.test(key)) url.searchParams.delete(key);
    }
    url.hostname = url.hostname.replace(/^www\./i, '').toLowerCase();
    let result = url.toString();
    result = result.replace(/\/$/, '');
    return result;
  } catch {
    return raw.trim();
  }
}

export function titleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Compare two headline token vectors. Only headline evidence merges coverage, never shared blurb boilerplate. */
function clusterSimilarity(
  a: Map<string, number>,
  b: Map<string, number>,
): { score: number; distinctiveShared: number; totalShared: number } {
  if (a.size === 0 || b.size === 0) return { score: 0, distinctiveShared: 0, totalShared: 0 };
  let shared = 0;
  let distinctiveShared = 0;
  let totalShared = 0;
  let totalA = 0;
  let totalB = 0;
  for (const value of a.values()) totalA += value;
  for (const value of b.values()) totalB += value;
  for (const [token, weightA] of a) {
    const weightB = b.get(token);
    if (weightB !== undefined) {
      shared += Math.min(weightA, weightB) + 0.5 * Math.max(weightA, weightB);
      totalShared += 1;
      if (weightA >= 1 && weightB >= 1) distinctiveShared += 1;
    }
  }
  return { score: shared / Math.max(1, Math.min(totalA, totalB)), distinctiveShared, totalShared };
}

function isUsRelevant(text: string): boolean {
  return US_RELEVANCE.test(text);
}

function recencyScore(ageHours: number): number {
  return Math.max(0, Math.min(1, Math.exp(-Math.max(0, ageHours) / 30)));
}

function keywordScore(text: string, terms: Array<[RegExp, number]>, cap: number): number {
  let total = 0;
  const counted = new Set<string>();
  for (const [pattern, weight] of terms) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const key = match[0].toLowerCase();
      if (!counted.has(key)) {
        counted.add(key);
        total += weight;
      }
      if (pattern.lastIndex === match.index) pattern.lastIndex += 1;
    }
  }
  return Math.min(1, total / cap);
}

export function normalizeCandidates(items: RawFeedItem[], now: Date): NewsCandidate[] {
  const seenUrls = new Set<string>();
  const seenTitlePublisher = new Set<string>();
  const output: NewsCandidate[] = [];
  const nowMs = now.getTime();

  for (const item of items) {
    const title = item.title.replace(/\s+/g, ' ').trim();
    if (title.length < 22) continue;
    if (SPORTS_PATTERN.test(title) || LOW_VALUE_PATTERN.test(title) || ROUNDUP_PATTERN.test(title)) continue;
    // Wire copy and syndicated duplicates often start with a publisher prefix.
    const cleanTitle = title.replace(/^(live updates?|breaking|update|watch|opinion|analysis|explainer)\s*[:|-]\s*/i, '').trim();
    if (cleanTitle.length < 20) continue;

    const url = canonicalizeUrl(item.url);
    const tk = titleKey(cleanTitle);
    if (seenUrls.has(url) || seenTitlePublisher.has(`${item.publisher}|${tk}`)) continue;
    seenUrls.add(url);
    seenTitlePublisher.add(`${item.publisher}|${tk}`);

    let publishedMs: number;
    if (item.publishedAt) {
      const parsed = new Date(item.publishedAt).getTime();
      publishedMs = Number.isNaN(parsed) ? nowMs - 18 * 3600_000 : Math.min(parsed, nowMs + 3600_000);
    } else {
      publishedMs = nowMs - 18 * 3600_000;
    }
    const ageHours = Math.max(0, (nowMs - publishedMs) / 3600_000);
    if (ageHours > 96) continue;

    const category = classifyCategory({ ...item, title: cleanTitle });
    // Opinion pieces, live blogs, and newsletters are weaker raw material for a front-page article.
    const titlePenalty = /^(opinion|column|letters?|editorial|cartoon|newsletter|podcast|audio|video)\b/i.test(cleanTitle) ? 0.2 : 0;

    const text = `${cleanTitle} ${item.description}`;
    const importanceRaw = keywordScore(text, IMPORTANCE_TERMS, 4.2);
    const impactRaw = keywordScore(text, IMPACT_TERMS, 3.4);
    const relevance = isUsRelevant(text) ? 1 : 0.62;
    const importance = Math.max(0, Math.min(1, importanceRaw * (0.55 + 0.45 * relevance) - titlePenalty));
    const impact = Math.max(0, Math.min(1, impactRaw * (0.65 + 0.35 * relevance) - titlePenalty));
    const credibility = item.tier === 1 ? 0.9 : 0.72;
    const recency = recencyScore(ageHours);
    const diversity = 0.45;
    const score =
      importance * SELECTION_WEIGHTS.importance +
      impact * SELECTION_WEIGHTS.impact +
      recency * SELECTION_WEIGHTS.recency +
      credibility * SELECTION_WEIGHTS.credibility +
      diversity * SELECTION_WEIGHTS.diversity;

    output.push({
      ...item,
      title: cleanTitle,
      url,
      category,
      publishedAt: new Date(publishedMs).toISOString(),
      ageHours: Number(ageHours.toFixed(2)),
      score: Number(score.toFixed(4)),
      id: `cand-${createHash('sha1').update(`${url}|${cleanTitle}`).digest('hex').slice(0, 10)}`,
    });
  }
  return output.sort((a, b) => b.score - a.score);
}

export function clusterCandidates(candidates: NewsCandidate[]): StoryCluster[] {
  interface WorkingCluster {
    items: NewsCandidate[];
    /** Anchor vector of the cluster's lead (highest-scoring) item. Candidates are only compared to
     *  the anchor, never to every member, so unrelated stories cannot drift together in a chain. */
    anchor: Map<string, number>;
  }
  const working: WorkingCluster[] = [];
  const ordered = [...candidates].sort((a, b) => b.score - a.score);

  for (const candidate of ordered) {
    const vector = clusterTokenWeights(candidate.title);
    let bestIndex = -1;
    let bestSimilarity = 0;
    for (let i = 0; i < working.length; i += 1) {
      const cluster = working[i];
      // Two outlets in the same cluster should be distinct publishers; same-publisher
      // items only merge when their headlines are nearly identical.
      const samePublisher = cluster.items.some((item) => item.publisher === candidate.publisher);
      const similarity = clusterSimilarity(cluster.anchor, vector);
      const threshold = samePublisher ? 0.64 : 0.3;
      // Either two distinctive shared terms, or one distinctive term backed by a long tail of
      // shared context words (e.g. "Trump signs veterans bill" / "Trump signs major veterans
      // benefits bill into law"). Generic actor + "bill" alone never qualifies.
      const enoughEvidence =
        similarity.distinctiveShared >= 2 || (similarity.distinctiveShared >= 1 && similarity.totalShared >= 4);
      if (enoughEvidence && similarity.score >= threshold && similarity.score > bestSimilarity) {
        bestSimilarity = similarity.score;
        bestIndex = i;
      }
    }
    if (bestIndex >= 0 && working[bestIndex].items.length < 8) {
      working[bestIndex].items.push(candidate);
    } else {
      working.push({ items: [candidate], anchor: vector });
    }
  }

  const clusters: StoryCluster[] = working.map((cluster, index) => buildCluster(cluster.items, index));

  // Merge clusters whose lead headlines still overlap strongly (a single event can land in
  // different buckets when sources lead with different vocabulary). Category is ignored here
  // because one event is often filed under both World and Politics; it is re-voted after merging.
  clusters.sort((a, b) => b.composite - a.composite);
  const merged: StoryCluster[] = [];
  for (const cluster of clusters) {
    const cv = clusterTokenWeights(cluster.headline);
    let target: StoryCluster | undefined;
    for (const existing of merged) {
      if (existing.items.length + cluster.items.length > 10) continue;
      const ev = clusterTokenWeights(existing.headline);
      const similarity = clusterSimilarity(ev, cv);
      const mergeEvidence =
        (similarity.distinctiveShared >= 2 && similarity.score >= 0.55) ||
        (similarity.distinctiveShared >= 1 && similarity.totalShared >= 5 && similarity.score >= 0.6);
      if (mergeEvidence) {
        target = existing;
        break;
      }
    }
    if (target) {
      target.items.push(...cluster.items);
      const rebuilt = buildCluster(target.items, merged.length);
      Object.assign(target, rebuilt);
    } else {
      merged.push(cluster);
    }
  }
  return merged.sort((a, b) => b.composite - a.composite);
}

function buildCluster(items: NewsCandidate[], index: number): StoryCluster {
  // Lead: most recent, credible, high-scoring item with a substantive description.
  const ranked = [...items].sort((a, b) => {
    const scoreA = a.score + (a.description.length > 80 ? 0.04 : 0) - (a.ageHours > 48 ? 0.05 : 0);
    const scoreB = b.score + (b.description.length > 80 ? 0.04 : 0) - (b.ageHours > 48 ? 0.05 : 0);
    return scoreB - scoreA;
  });
  // One item per publisher in the cluster, so a single wire's syndication cannot inflate coverage.
  const uniqueByPublisher: NewsCandidate[] = [];
  const seenPublishers = new Set<string>();
  for (const item of ranked) {
    if (seenPublishers.has(item.publisher)) continue;
    seenPublishers.add(item.publisher);
    uniqueByPublisher.push(item);
  }
  const lead = uniqueByPublisher[0] ?? ranked[0];
  const publishers = [...new Set(items.map((item) => item.publisher))];

  // Category voting weighted by source tier and score; important for cross-topic stories.
  const votes = new Map<StoryCategory, number>();
  for (const item of items) {
    votes.set(item.category, (votes.get(item.category) ?? 0) + 1 + (item.tier === 1 ? 0.35 : 0));
  }
  let category = lead.category;
  let bestVote = votes.get(category) ?? 0;
  for (const [cat, vote] of votes) {
    if (vote > bestVote) {
      category = cat;
      bestVote = vote;
    }
  }

  const summary = items
    .map((item) => item.description)
    .filter((d) => d.length > 60)
    .sort((a, b) => b.length - a.length)[0] ?? lead.description;

  const text = `${lead.title} ${items.map((item) => item.description).join(' ').slice(0, 2400)}`;
  const importanceRaw = keywordScore(text, IMPORTANCE_TERMS, 4.8);
  const impactRaw = keywordScore(text, IMPACT_TERMS, 3.8);
  const relevance = isUsRelevant(text) ? 1 : 0.68;
  const analysis = /^(opinion|column|letters?|editorial|analysis|explainer|podcast|newsletter|\d+\s+takeaways?|takeaways?|what to know|photos?:|watch:|live)/i;
  const novelty = items.some((item) => analysis.test(item.title)) ? 0.09 : 0;
  const coverage = Math.min(1, 0.5 + Math.max(0, publishers.length - 1) * 0.13);
  const importance = Math.max(0, Math.min(1, importanceRaw * (0.6 + 0.4 * relevance) - novelty));
  const impact = Math.max(0, Math.min(1, impactRaw * (0.68 + 0.32 * relevance) - novelty));
  const recency = recencyScore(Math.min(...items.map((item) => item.ageHours)));
  const bestTier = Math.max(...items.map((item) => (item.tier === 1 ? 0.9 : 0.72)));
  const credibility = Math.min(1, bestTier + Math.min(0.1, (publishers.length - 1) * 0.035));
  const diversity = coverage;
  const composite =
    importance * SELECTION_WEIGHTS.importance +
    impact * SELECTION_WEIGHTS.impact +
    recency * SELECTION_WEIGHTS.recency +
    credibility * SELECTION_WEIGHTS.credibility +
    diversity * SELECTION_WEIGHTS.diversity;

  const splitHeadline = lead.title.split(/\s[-–—|]\s/)[0]?.trim() || lead.title;

  return {
    id: `cluster-${String(index + 1).padStart(3, '0')}-${createHash('sha1').update(lead.title).digest('hex').slice(0, 6)}`,
    lead,
    items,
    category,
    headline: splitHeadline,
    summary,
    publishers,
    publisherCount: publishers.length,
    scores: {
      importance: Number(importance.toFixed(4)),
      impact: Number(impact.toFixed(4)),
      recency: Number(recency.toFixed(4)),
      credibility: Number(credibility.toFixed(4)),
      diversity: Number(diversity.toFixed(4)),
    },
    composite: Number(composite.toFixed(4)),
  };
}

/**
 * Greedy diversity-aware selection. The weighted score ranks candidates; a small
 * penalty for repeating a category or publisher favours a front page that reflects
 * different corners of American life instead of six versions of one story.
 */
export function selectStories(candidates: NewsCandidate[], clusters: StoryCluster[], count = 6): SelectResult {
  if (clusters.length < count) {
    throw new Error(
      `Only ${clusters.length} credible, distinct stories were found in the current news cycle; ${count} are required. Refusing to invent or pad the edition.`,
    );
  }
  const remaining = [...clusters];
  const selected: StoryCluster[] = [];
  const categoryCounts = new Map<string, number>();
  const publisherCounts = new Map<string, number>();
  const selectedVectors: Array<Map<string, number>> = [];

  // Pick the front-page six, then continue the same diversity-aware draft for a bench of
  // alternates. Research can swap in a better-documented alternate if a story file is too thin.
  const wanted = count + 6;
  while (selected.length < wanted && remaining.length > 0) {
    let bestIndex = 0;
    let bestAdjusted = -Infinity;
    let bestEventPenalty = 0;
    for (let i = 0; i < remaining.length; i += 1) {
      const cluster = remaining[i];
      const sameCategory = categoryCounts.get(cluster.category) ?? 0;
      const leadPublisher = cluster.lead.publisher;
      const samePublisher = publisherCounts.get(leadPublisher) ?? 0;
      // A second angle on an event already on the front page is heavily penalised, even if a
      // different publisher or section would otherwise rank it highly.
      const vector = clusterTokenWeights(cluster.headline);
      let eventPenalty = 0;
      for (const chosenVector of selectedVectors) {
        const similarity = clusterSimilarity(chosenVector, vector);
        if (similarity.distinctiveShared >= 1) {
          eventPenalty = Math.max(eventPenalty, Math.min(0.38, 0.24 + 0.05 * (similarity.distinctiveShared - 1)));
        }
      }
      // A story carried by only one outlet is weaker evidence for a front-page slot.
      const singleSourcePenalty = cluster.publisherCount === 1 ? 0.07 : 0;
      const adjusted =
        cluster.composite - sameCategory * 0.1 - samePublisher * 0.04 - singleSourcePenalty - eventPenalty;
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIndex = i;
        bestEventPenalty = eventPenalty;
      }
    }
    const [chosen] = remaining.splice(bestIndex, 1);
    chosen.adjustedScore = Number(bestAdjusted.toFixed(4));
    chosen.reason = `Weighted score ${chosen.composite.toFixed(2)}; category repeat penalty ${
      (categoryCounts.get(chosen.category) ?? 0) * 0.1
    }; publisher repeat penalty ${(publisherCounts.get(chosen.lead.publisher) ?? 0) * 0.04}; single-source penalty ${
      chosen.publisherCount === 1 ? 0.07 : 0
    }; shared-topic penalty ${bestEventPenalty.toFixed(2)}.`;
    selected.push(chosen);
    selectedVectors.push(clusterTokenWeights(chosen.headline));
    categoryCounts.set(chosen.category, (categoryCounts.get(chosen.category) ?? 0) + 1);
    publisherCounts.set(chosen.lead.publisher, (publisherCounts.get(chosen.lead.publisher) ?? 0) + 1);
  }

  const rankedTop = [...clusters]
    .sort((a, b) => b.composite - a.composite)
    .slice(0, 12)
    .map((cluster, index) => ({
      rank: index + 1,
      headline: cluster.headline,
      category: cluster.category,
      composite: cluster.composite,
      adjusted: cluster.adjustedScore ?? cluster.composite,
      publisherCount: cluster.publisherCount,
    }));

  return {
    selected: selected.slice(0, count),
    alternates: selected.slice(count),
    weights: SELECTION_WEIGHTS,
    totalClusters: clusters.length,
    consideredCandidates: candidates.length,
    rejectedLowCredibility: 0,
    rankedTop,
  };
}

/** Convert a selected cluster to the story-file sources the research stage will read. */
export function clusterSources(cluster: StoryCluster): Source[] {
  const seen = new Set<string>();
  const seenPublishers = new Set<string>();
  const out: Source[] = [];
  for (const item of cluster.items) {
    const url = canonicalizeUrl(item.url);
    if (seen.has(url) || seenPublishers.has(item.publisher)) continue;
    seen.add(url);
    seenPublishers.add(item.publisher);
    out.push({
      publisher: item.publisher,
      title: item.title,
      url,
      publishedAt: item.publishedAt,
      role: out.length === 0 ? 'primary' : 'supporting',
    });
    if (out.length >= 6) break;
  }
  return out;
}
