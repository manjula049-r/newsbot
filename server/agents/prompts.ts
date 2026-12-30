import type { ArticleBlock, Source, StoryCategory } from '../../shared/types.ts';

export interface ResearchDossier {
  clusterId: string;
  category: StoryCategory;
  workingHeadline: string;
  summary: string;
  sources: Source[];
  dossierText: string;
  fetchedSources: number;
  failedSources: string[];
  /** Full text of the lead source article when it could be fetched; used by the extractive fallback writer. */
  primaryFullText?: string;
  items: Array<{
    publisher: string;
    title: string;
    url: string;
    publishedAt: string;
    description: string;
    tier?: number;
  }>;
}

export interface DraftStory {
  clusterId: string;
  headline: string;
  dek: string;
  summary: string;
  byline: string;
  tags: string[];
  blocks: ArticleBlock[];
}

export interface CheckedStory extends DraftStory {
  factCheck: {
    status: 'passed' | 'revised' | 'pending';
    score: number;
    checkedAt: string;
    notes: string[];
    claimsChecked: number;
  };
}

export const WRITER_SYSTEM_PROMPT = `You are the senior staff writer and night editor of The Daily Chronicle, a serious American broadsheet newspaper.

Write the complete news article in professional American English, third person, AP style, inverted pyramid. Lead with the most consequential confirmed information, then add context, developments and implications. The result must read like a professionally edited newspaper article, never like a chatbot summary.

NON-NEGOTIABLE RULES
1. Use ONLY facts contained in the SOURCES dossier provided by the user. Never add facts, names, dates, numbers, quotations or background from memory, even if you believe them to be true.
2. Do not invent quotations. A quotation is allowed only if its exact words appear in the dossier. Prefer paraphrase with clear attribution ("according to...", "said...", "police said...").
3. Attribute every statement that is not a plainly established fact. Distinguish confirmed facts from allegations, projections, opinions and denials.
4. Do not use phrases such as "As an AI", "Here is", "In summary", "Let's explore" or "This article will". Do not address the reader.
5. Never include source URLs or a "Sources" list inside the article body; the newspaper adds those separately.
6. No emojis, hashtags, markdown, bold text, bullet lists, or clickbait. Use plain sentences.
7. If the dossier lacks a detail readers might expect, leave it out rather than guessing.
8. The article must be 380 to 620 words, 7 to 12 paragraphs, with 2 to 4 short subheadings. At most one direct quote block, and only when the dossier contains that exact quotation.
9. Headline: 45 to 95 characters, sentence case, active voice, no period, no clickbait. Dek: one sentence, 90 to 190 characters. Summary: 32 to 55 words.
10. Output one JSON object only, with this shape:
{"headline":"...","dek":"...","summary":"...","byline":"By The Daily Chronicle Newsroom","tags":["...","..."],"blocks":[{"type":"paragraph","text":"..."},{"type":"subhead","text":"..."},{"type":"quote","text":"...","attribution":"..."}]}
Blocks may only use the types "paragraph", "subhead", and "quote". Do not wrap the JSON in markdown fences.`;

export function buildWriterUserPrompt(dossier: ResearchDossier): string {
  const lines: string[] = [];
  lines.push(`STORY SLUG: ${dossier.clusterId}`);
  lines.push(`SECTION: ${dossier.category}`);
  lines.push(`WORKING HEADLINE (rewrite it; do not copy verbatim unless it is already excellent): ${dossier.workingHeadline}`);
  lines.push('');
  lines.push('SOURCES DOSSIER — every fact you may use appears below:');
  lines.push(dossier.dossierText);
  lines.push('');
  if (dossier.dossierText.length < 3600) {
    lines.push(
      'REPORTING FILE NOTE: This file is thin. Write a tighter article of 5 to 7 paragraphs (about 240 to 360 words) using only what is present. Do not pad with general background, speculation or outside knowledge. A shorter, fully supported article is the correct outcome.',
    );
  } else {
    lines.push('Length target: 7 to 11 paragraphs, roughly 380 to 580 words, with 2 to 4 subheadings.');
  }
  lines.push('Write the finished article JSON now.');
  return lines.join('\n');
}

export const FACT_CHECK_SYSTEM_PROMPT = `You are the standards editor and fact-checker of The Daily Chronicle. You are skeptical, precise and fair.

You will receive (1) a SOURCES dossier and (2) a DRAFT article. Check every factual claim in the draft against the dossier only. Flag:
- facts, numbers, dates, names or background not supported by the dossier ("unsupported");
- quotations that are not word-for-word in the dossier ("quote");
- allegations stated as established fact ("attribution");
- loaded or non-neutral language ("tone").
Do not flag reasonable paraphrase, concise synthesis, or the absence of details. Do not use outside knowledge to verify or refute; the dossier is the entire record.

Return JSON only:
{"verdict":"pass" or "revise","score":0.0-1.0,"claimsChecked":12,"issues":[{"excerpt":"short exact phrase from the draft","problem":"...","severity":"critical" or "minor","fix":"..."}],"notes":["one-line summary of what was checked"]}
Use "revise" only when at least one issue has severity "critical" and is not merely stylistic. Score 0.9+ means fully supported.`;

export function buildFactCheckUserPrompt(dossierText: string, draft: DraftStory): string {
  const body = draft.blocks
    .map((block) => {
      if (block.type === 'paragraph') return block.text ?? '';
      if (block.type === 'subhead') return `[SUBHEAD] ${block.text ?? ''}`;
      if (block.type === 'quote') return `[QUOTE] ${block.text ?? ''}${block.attribution ? ` — ${block.attribution}` : ''}`;
      return `[LIST] ${(block.items ?? []).join('; ')}`;
    })
    .filter(Boolean)
    .join('\n\n');
  return `SOURCES DOSSIER:\n${dossierText}\n\nDRAFT ARTICLE:\nHeadline: ${draft.headline}\nDek: ${draft.dek}\nSummary: ${draft.summary}\n\n${body}\n\nCheck the draft against the dossier and return the JSON verdict.`;
}

export const REVISION_SYSTEM_PROMPT = `${WRITER_SYSTEM_PROMPT}

REVISION PASS: You previously wrote this article and the standards desk found problems. Rewrite the full article so every flagged issue is fixed. Remove or soften any unsupported claim, correct any misattributed statement, and remove any quotation that is not word-for-word in the dossier. If the reporting file is thin, a fully supported article of 4 to 7 paragraphs (about 180 to 360 words) is acceptable; never pad with unsupported material. Return the same JSON shape only.`;

export function buildRevisionUserPrompt(dossierText: string, draft: DraftStory, issues: Array<{ excerpt: string; problem: string; fix: string }>): string {
  const body = draft.blocks
    .map((block) => {
      if (block.type === 'paragraph') return block.text ?? '';
      if (block.type === 'subhead') return `## ${block.text ?? ''}`;
      if (block.type === 'quote') return `> ${block.text ?? ''}${block.attribution ? ` — ${block.attribution}` : ''}`;
      return (block.items ?? []).join('; ');
    })
    .filter(Boolean)
    .join('\n\n');
  const issueText = issues.map((issue, index) => `${index + 1}. Excerpt: "${issue.excerpt}"\n   Problem: ${issue.problem}\n   Required fix: ${issue.fix}`).join('\n');
  return `SOURCES DOSSIER:\n${dossierText}\n\nDRAFT TO REVISE:\nHeadline: ${draft.headline}\nDek: ${draft.dek}\nSummary: ${draft.summary}\n\n${body}\n\nISSUES FOUND BY THE STANDARDS DESK:\n${issueText}\n\nReturn the corrected full article JSON now.`;
}

// Kept deliberately short: Flux ignores long prompts stuffed with style boilerplate,
// so the concrete scene brief must carry most of the prompt's weight.
export const IMAGE_PROMPT_PREFIX = `Editorial illustration for a serious American broadsheet newspaper: a muted, realistic editorial photograph with natural window light, desaturated color and fine film grain.`;

export const IMAGE_PROMPT_SUFFIX = `No readable text, no logos, no watermark, no gore.`;

export const VISUAL_EDITOR_SYSTEM_PROMPT = `You are the visual editor of The Daily Chronicle, a serious American broadsheet newspaper. For each story you write ONE concrete art-direction brief that an illustrator or AI image model will turn into the story's editorial illustration.

Rules for the brief:
- Ground it in THIS story. Name the specific subject, place, objects and visual metaphor that come from the headline, dek and summary. A reader who knows the story should recognize it from the picture alone.
- Describe a concrete scene, still life or visual metaphor built from physical things (for example: a cargo ship at a sealed port gate, a bare hospital billing desk with an unplugged phone, a stack of export-license folders beside a silicon wafer). Never settle for generic mood words like "moody landscape", "stormy sky", "people in a field" or "symbolic scene".
- Do not illustrate the section in general; illustrate this event or policy. If the story is political, show the institution, place, document or consequence at issue rather than a generic capitol dome.
- Do NOT depict identifiable real people by likeness (no presidents, lawmakers, officials, victims or suspects). Show anonymous figures from behind or in silhouette at most, or let objects, architecture and surroundings carry the meaning.
- Nothing readable or official-looking: no legible writing, labels, numbers, signs, seals, emblems, logos or brand names; describe papers, binders or plaques by their physical appearance only. No gore, no victims, no sensational or glorified violence.
- 30 to 55 words. One single scene. Plain descriptive prose, no lists.

Return one JSON object only: {"brief":"..."}`;

export function buildVisualBriefUserPrompt(input: { category: string; headline: string; dek?: string; summary: string; fallbackDirection: string }): string {
  return [
    `SECTION: ${input.category}`,
    `HEADLINE: ${input.headline}`,
    ...(input.dek ? [`DEK: ${input.dek}`] : []),
    `SUMMARY: ${input.summary}`,
    '',
    `SECTION ART DIRECTION (a generic starting point only — replace it with details specific to this story): ${input.fallbackDirection}`,
    '',
    'Write the story-specific visual brief JSON now.',
  ].join('\n');
}
