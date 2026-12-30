import { existsSync } from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { AppConfig } from './config.ts';
import type { ArticleBlock, Edition, Story } from '../shared/types.ts';
import { formatDateLong, formatTimeET } from './lib/time.ts';

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 36;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BODY_BOTTOM = PAGE_H - 48;

const INK = '#111214';
const MUTED = '#55585c';
const RULE = '#b8b4ac';
const ACCENT = '#8a1f1f';
const PAPER = '#fbfaf6';

type Doc = PDFKit.PDFDocument;

function resolveImage(url: string, config: AppConfig): string | null {
  if (!url) return null;
  let clean = url.split('?')[0];
  try {
    clean = decodeURIComponent(clean);
  } catch {
    // keep raw path
  }
  let candidate: string | null = null;
  if (clean.startsWith('/images/')) candidate = path.join(config.publicDir, clean.replace(/^\/+/, ''));
  else if (clean.startsWith('/media/')) candidate = path.join(config.mediaDir, clean.replace(/^\/media\//, ''));
  if (!candidate) return null;
  const resolved = path.resolve(candidate);
  const allowedRoots = [path.resolve(config.publicDir), path.resolve(config.mediaDir)];
  if (!allowedRoots.some((root) => resolved === root || resolved.startsWith(root + path.sep))) return null;
  if (!existsSync(resolved)) return null;
  if (/\.(svg|webp|avif|gif)$/i.test(resolved)) return null;
  return resolved;
}

function drawPlaceholder(doc: Doc, x: number, y: number, w: number, h: number, story: Story): void {
  doc.save();
  doc.rect(x, y, w, h).fill('#e7e3da');
  doc.rect(x, y, w, h).lineWidth(0.7).stroke('#c9c4b9');
  doc.fillColor('#6b665d').font('Times-BoldItalic').fontSize(Math.min(20, h / 7));
  doc.text('The Daily Chronicle', x + 14, y + h / 2 - Math.min(20, h / 7), { width: w - 28, align: 'center' });
  doc.font('Helvetica').fontSize(7).fillColor('#77726a').text('EDITORIAL ILLUSTRATION', x + 14, y + h / 2 + 8, {
    width: w - 28,
    align: 'center',
    characterSpacing: 1.5,
  });
  doc.restore();
  void story;
}

function drawImage(
  doc: Doc,
  config: AppConfig,
  story: Story,
  x: number,
  y: number,
  w: number,
  h: number,
  remoteImages?: Map<string, Buffer>,
): void {
  const remote = remoteImages?.get(story.image.url);
  const imagePath = remote ?? resolveImage(story.image.url, config);
  if (imagePath) {
    try {
      doc.save();
      doc.rect(x, y, w, h).clip();
      doc.image(imagePath, x, y, { cover: [w, h], align: 'center', valign: 'center' });
      doc.restore();
      return;
    } catch {
      // fall through to placeholder for unsupported/corrupt images
    }
  }
  drawPlaceholder(doc, x, y, w, h, story);
}

function drawImageCaption(doc: Doc, story: Story, x: number, y: number, w: number): number {
  const caption = `${story.image.caption.replace(/^AI-generated illustration:\s*/i, 'AI-generated illustration: ')} ${story.image.credit}.`;
  doc.font('Times-Italic').fontSize(7).fillColor(MUTED);
  const height = doc.heightOfString(caption, { width: w, lineGap: 0.5 });
  doc.text(caption, x, y, { width: w, lineGap: 0.5 });
  return y + height + 4;
}

function sectionLabel(doc: Doc, text: string, x: number, y: number, options: { color?: string; size?: number; width?: number; align?: 'left' | 'center' | 'right' } = {}): number {
  doc.font('Helvetica-Bold').fontSize(options.size ?? 7.5).fillColor(options.color ?? ACCENT);
  const width = options.width ?? CONTENT_W;
  doc.text(text.toUpperCase(), x, y, { width, align: options.align ?? 'left', characterSpacing: 1.1, lineBreak: true });
  return doc.y + 2;
}

function drawStoryHeadline(
  doc: Doc,
  story: Story,
  x: number,
  y: number,
  width: number,
  size: number,
  options: { showKicker?: boolean } = {},
): number {
  let cursor = y;
  if (options.showKicker !== false) {
    cursor = sectionLabel(doc, story.kicker, x, cursor, { size: 7.4, width });
  }
  doc.font('Times-Bold').fontSize(size).fillColor(INK);
  const headlineHeight = doc.heightOfString(story.headline, { width, lineGap: -size * 0.04 });
  doc.text(story.headline, x, cursor, { width, lineGap: -size * 0.04 });
  cursor += headlineHeight + 5;
  if (story.dek) {
    doc.font('Times-Italic').fontSize(Math.max(9.2, size * 0.4)).fillColor('#33363a');
    const dekHeight = doc.heightOfString(story.dek, { width: width * 0.94, lineGap: 1.2 });
    doc.text(story.dek, x, cursor, { width: width * 0.94, lineGap: 1.2 });
    cursor += dekHeight + 5;
  }
  doc.font('Helvetica').fontSize(7.4).fillColor(MUTED);
  doc.text(`${story.byline}  ·  ${formatTimeRead(story)}  ·  ${story.wordCount} words`, x, cursor, { width });
  return doc.y + 6;
}

function formatTimeRead(story: Story): string {
  return `${Math.max(1, story.readTimeMinutes)} min read`;
}

/**
 * Flow blocks through fixed newspaper columns. Whole blocks move to the next
 * column when they do not fit; the caller renders continuation pages for any
 * blocks that remain after the last column.
 */
function flowColumns(
  doc: Doc,
  blocks: ArticleBlock[],
  options: {
    x: number;
    y: number;
    width: number;
    bottom: number;
    columns: number;
    gap?: number;
    bodySize?: number;
    lineGap?: number;
    /** Spread the available blocks evenly across all columns (used for continuation pages). */
    balanced?: boolean;
  },
): { remaining: ArticleBlock[]; columnsUsed: number } {
  const gap = options.gap ?? 14;
  const colWidth = (options.width - gap * (options.columns - 1)) / options.columns;
  const bodySize = options.bodySize ?? 9.1;
  const lineGap = options.lineGap ?? 1.5;

  const measure = (block: ArticleBlock): { height: number; gapAfter: number } => {
    let height = 0;
    let gapAfter = 4.5;
    if (block.type === 'paragraph') {
      doc.font('Times-Roman').fontSize(bodySize);
      height = doc.heightOfString(block.text ?? '', { width: colWidth, lineGap, align: 'justify' });
    } else if (block.type === 'subhead') {
      doc.font('Helvetica-Bold').fontSize(7.6);
      height = 10 + doc.heightOfString(block.text ?? '', { width: colWidth, characterSpacing: 0.6 });
      gapAfter = 4;
    } else if (block.type === 'quote') {
      doc.font('Times-Italic').fontSize(bodySize + 1.2);
      height = 6 + doc.heightOfString(`“${block.text ?? ''}”`, { width: colWidth - 16, lineGap: 2 });
      if (block.attribution) {
        doc.font('Helvetica').fontSize(7);
        height += 4 + doc.heightOfString(block.attribution, { width: colWidth - 16 });
      }
      gapAfter = 7;
    } else if (block.type === 'list') {
      height = 4;
      doc.font('Times-Roman').fontSize(bodySize);
      for (const item of block.items ?? []) height += doc.heightOfString(`• ${item}`, { width: colWidth - 8, lineGap }) + 2;
    }
    return { height, gapAfter };
  };

  interface Placement {
    block: ArticleBlock;
    col: number;
    y: number;
    height: number;
  }

  interface Plan {
    placements: Placement[];
    remaining: ArticleBlock[];
    columnsUsed: number;
  }

  /** Assign blocks to columns without drawing. Subheads are kept with their following block. */
  const planColumns = (targetY: number): Plan => {
    const limit = Math.min(options.bottom, targetY);
    const placements: Placement[] = [];
    let col = 0;
    let cursorY = options.y;
    let index = 0;
    while (index < blocks.length) {
      const block = blocks[index];
      const measured = measure(block);
      const next = blocks[index + 1];
      // Keep a subhead with the first lines that follow it instead of stranding it at a column foot.
      const keepWithNext = block.type === 'subhead' && next ? measure(next).height + measure(next).gapAfter : 0;
      const required = measured.height + keepWithNext;
      if (cursorY > options.y && cursorY + required > limit) {
        col += 1;
        cursorY = options.y;
        if (col >= options.columns) {
          return { placements, remaining: blocks.slice(index), columnsUsed: col };
        }
      }
      placements.push({ block, col, y: cursorY, height: measured.height });
      cursorY += measured.height + measured.gapAfter;
      index += 1;
    }
    return { placements, remaining: [], columnsUsed: col + 1 };
  };

  let plan: Plan;
  if (options.balanced) {
    const heights = blocks.map((block) => {
      const m = measure(block);
      return m.height + m.gapAfter;
    });
    const total = heights.reduce((sum, value) => sum + value, 0);
    const available = options.bottom - options.y;
    let found: Plan | null = null;
    // Start near an even split, then relax the target in small steps until every block fits
    // without spilling onto an extra page. If even the full column height cannot hold it all,
    // fall back to normal flowing, which returns the leftover blocks to the caller.
    for (const cushion of [18, 34, 52, 74, 100, 134, 176, 230, 300, 400, 560, available]) {
      const target = options.y + Math.min(available, total / options.columns + cushion);
      const candidate = planColumns(target);
      if (candidate.remaining.length === 0) {
        found = candidate;
        break;
      }
    }
    plan = found ?? planColumns(options.bottom);
  } else {
    plan = planColumns(options.bottom);
  }

  for (const placement of plan.placements) {
    const { block, col, y: cursorY, height } = placement;
    const cx = options.x + col * (colWidth + gap);
    if (block.type === 'paragraph') {
      doc.font('Times-Roman').fontSize(bodySize).fillColor('#16181b');
      doc.text(block.text ?? '', cx, cursorY, { width: colWidth, lineGap, align: 'justify' });
    } else if (block.type === 'subhead') {
      doc.font('Helvetica-Bold').fontSize(7.6).fillColor(ACCENT);
      doc.text((block.text ?? '').toUpperCase(), cx, cursorY + 5, { width: colWidth, characterSpacing: 0.6 });
    } else if (block.type === 'quote') {
      doc.save();
      doc.moveTo(cx, cursorY + 4).lineTo(cx, cursorY + height - 2).lineWidth(2).stroke('#8a1f1f');
      doc.restore();
      doc.font('Times-Italic').fontSize(bodySize + 1.2).fillColor('#1d1f22');
      doc.text(`“${block.text ?? ''}”`, cx + 12, cursorY + 5, { width: colWidth - 16, lineGap: 2 });
      if (block.attribution) {
        doc.font('Helvetica').fontSize(7).fillColor(MUTED);
        doc.text(`— ${block.attribution}`, cx + 12, doc.y + 2, { width: colWidth - 16 });
      }
    } else if (block.type === 'list') {
      doc.font('Times-Roman').fontSize(bodySize).fillColor('#16181b');
      let liY = cursorY;
      for (const item of block.items ?? []) {
        doc.text(`• ${item}`, cx + 4, liY, { width: colWidth - 8, lineGap });
        liY = doc.y + 2;
      }
    }
  }
  return { remaining: plan.remaining, columnsUsed: plan.columnsUsed };
}

function drawFooter(doc: Doc, edition: Edition, pageNumber: number, totalPages: number): void {
  doc.save();
  doc.moveTo(MARGIN, PAGE_H - 34).lineTo(PAGE_W - MARGIN, PAGE_H - 34).lineWidth(0.5).stroke(RULE);
  doc.font('Helvetica').fontSize(6.8).fillColor(MUTED);
  const dateLabel = formatDateLong(edition.publicationDate);
  doc.text(`${dateLabel}  ·  US National Edition`, MARGIN, PAGE_H - 28, { width: 250, lineBreak: false });
  doc.text(`The Daily Chronicle  ·  Page ${pageNumber} of ${totalPages}`, PAGE_W - MARGIN - 260, PAGE_H - 28, {
    width: 260,
    align: 'right',
    lineBreak: false,
  });
  doc.restore();
}

function newContentPage(
  doc: Doc,
  edition: Edition,
  config: AppConfig,
  story: Story,
  continued: boolean,
  remoteImages?: Map<string, Buffer>,
): number {
  doc.addPage({ size: [PAGE_W, PAGE_H], margin: 0 });
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(PAPER);
  const dateLabel = formatDateLong(edition.publicationDate);
  doc.font('Helvetica-Bold').fontSize(7).fillColor(INK);
  doc.text('THE DAILY CHRONICLE', MARGIN, 28, { width: 150, characterSpacing: 0.8, lineBreak: false });
  doc.font('Helvetica').fontSize(7).fillColor(MUTED);
  doc.text(`${dateLabel}  ·  ${config.newspaperName === 'The Daily Chronicle' ? 'US National Edition' : config.newspaperName}`, MARGIN + 140, 28, {
    width: CONTENT_W - 140,
    align: 'right',
    lineBreak: false,
  });
  doc.moveTo(MARGIN, 41).lineTo(PAGE_W - MARGIN, 41).lineWidth(0.6).stroke(RULE);
  let cursor = 52;
  if (continued) {
    cursor = sectionLabel(doc, `Continued · ${story.kicker}`, MARGIN, cursor, { size: 7 });
    doc.font('Times-Bold').fontSize(17).fillColor(INK);
    doc.text(`${story.headline}`, MARGIN, cursor, { width: CONTENT_W });
    cursor = doc.y + 8;
  } else {
    cursor = sectionLabel(doc, `Story ${story.rank} of 6  ·  ${story.kicker}`, MARGIN, cursor, { size: 7 });
    doc.font('Times-Bold').fontSize(story.rank === 1 ? 27 : 22).fillColor(INK);
    doc.text(story.headline, MARGIN, cursor, { width: CONTENT_W, lineGap: -0.5 });
    cursor = doc.y + 5;
    if (story.dek) {
      doc.font('Times-Italic').fontSize(story.rank === 1 ? 11 : 10).fillColor('#34373b');
      doc.text(story.dek, MARGIN, cursor, { width: CONTENT_W * 0.92, lineGap: 1.4 });
      cursor = doc.y + 5;
    }
    doc.font('Helvetica').fontSize(7.4).fillColor(MUTED);
    doc.text(`${story.byline}  ·  ${formatTimeRead(story)}  ·  ${story.wordCount} words`, MARGIN, cursor, { width: CONTENT_W });
    cursor = doc.y + 8;

    const imageH = story.rank === 1 ? 188 : 196;
    drawImage(doc, config, story, MARGIN, cursor, CONTENT_W, imageH, remoteImages);
    cursor += imageH + 4;
    cursor = drawImageCaption(doc, story, MARGIN, cursor, CONTENT_W);
    cursor += 4;

    // Lead page also carries a compact "inside" strip when room permits at the very bottom.
    if (story.rank === 1) {
      cursor = drawInsideStrip(doc, edition, cursor);
    }
  }
  return cursor;
}

function drawInsideStrip(doc: Doc, edition: Edition, y: number): number {
  const items = edition.stories.slice(1, 6);
  if (items.length === 0) return y;
  doc.save();
  doc.moveTo(MARGIN, y).lineTo(PAGE_W - MARGIN, y).lineWidth(0.7).stroke(INK);
  doc.moveTo(MARGIN, y + 2.6).lineTo(PAGE_W - MARGIN, y + 2.6).lineWidth(0.3).stroke(INK);
  doc.font('Helvetica-Bold').fontSize(6.6).fillColor(ACCENT).text('INSIDE THIS EDITION', MARGIN, y + 7, {
    width: 110,
    characterSpacing: 0.7,
    lineBreak: false,
  });
  const colX = MARGIN + 112;
  const colW = (PAGE_W - MARGIN - colX) / 5;
  items.forEach((story, index) => {
    const x = colX + index * colW;
    doc.font('Helvetica-Bold').fontSize(5.8).fillColor(ACCENT).text(`${story.rank} · ${story.category.toUpperCase()}`, x, y + 7, {
      width: colW - 5,
      lineBreak: false,
      characterSpacing: 0.4,
    });
    doc.font('Times-Bold').fontSize(7.2).fillColor(INK).text(story.headline, x, y + 17, {
      width: colW - 6,
      height: 28,
      ellipsis: true,
      lineGap: 0.3,
    });
  });
  doc.restore();
  return y + 48;
}

/**
 * Build a complete, print-ready PDF edition: a broadsheet front page followed
 * by full pages for the remaining stories, each with its own labeled visual.
 */
function isAllowedRemoteImage(url: string): boolean {
  // Live-generated visuals on Vercel are stored in Vercel Blob; only fetch from
  // that public object host (never an arbitrary URL from user/story data).
  return /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(url) && !/\.svg(\?|$)/i.test(url);
}

export async function buildEditionPdf(edition: Edition, config: AppConfig): Promise<Buffer> {
  const remoteImages = new Map<string, Buffer>();
  await Promise.all(
    edition.stories.map(async (story) => {
      const url = story.image.url;
      if (!url || !isAllowedRemoteImage(url)) return;
      try {
        const response = await fetch(url, { cache: 'no-store' });
        if (response.ok) remoteImages.set(url, Buffer.from(await response.arrayBuffer()));
      } catch {
        // Missing remote image falls back to the placeholder box below.
      }
    }),
  );
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [PAGE_W, PAGE_H],
      margin: 0,
      bufferPages: true,
      autoFirstPage: false,
      info: {
        Title: `${config.newspaperName} — ${formatDateLong(edition.publicationDate)}`,
        Author: config.newspaperName,
        Subject: `US National Edition · Vol. ${edition.volume}, No. ${edition.issue}`,
        Keywords: 'newspaper, daily edition, news',
        CreationDate: new Date(),
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const stories = [...edition.stories].sort((a, b) => a.rank - b.rank);
    if (stories.length === 0) {
      reject(new Error('Edition has no stories to render'));
      return;
    }
    const [lead, ...rest] = stories;

    // ── Page 1: the front page ──────────────────────────────────────────────
    doc.addPage({ size: [PAGE_W, PAGE_H], margin: 0 });
    doc.rect(0, 0, PAGE_W, PAGE_H).fill(PAPER);
    doc.font('Helvetica-Bold').fontSize(6.8).fillColor(INK);
    doc.text(`VOL. ${edition.volume}  ·  NO. ${edition.issue}`, MARGIN, 28, { width: 150, lineBreak: false, characterSpacing: 0.5 });
    doc.font('Helvetica-Bold').fontSize(6.8).fillColor(INK);
    doc.text('US NATIONAL EDITION', MARGIN, 28, { width: CONTENT_W, align: 'center', lineBreak: false, characterSpacing: 1.2 });
    doc.font('Helvetica').fontSize(6.8).fillColor(MUTED);
    doc.text(`PUBLISHED ${formatTimeET(edition.publishedAt, edition.timezone)}`, MARGIN, 28, {
      width: CONTENT_W,
      align: 'right',
      lineBreak: false,
    });
    doc.moveTo(MARGIN, 38).lineTo(PAGE_W - MARGIN, 38).lineWidth(0.5).stroke(INK);

    // Masthead.
    doc.font('Times-Bold').fontSize(55).fillColor(INK);
    const masthead = config.newspaperName;
    const mastheadWidth = doc.widthOfString(masthead);
    const mastheadSize = mastheadWidth > CONTENT_W ? 55 * (CONTENT_W / mastheadWidth) : 55;
    doc.fontSize(mastheadSize);
    doc.text(masthead, MARGIN, 42, { width: CONTENT_W, align: 'center', lineBreak: false });
    doc.moveTo(MARGIN, 104).lineTo(PAGE_W - MARGIN, 104).lineWidth(1.6).stroke(INK);
    doc.moveTo(MARGIN, 108).lineTo(PAGE_W - MARGIN, 108).lineWidth(0.4).stroke(INK);
    doc.font('Helvetica').fontSize(6.9).fillColor(MUTED);
    const dateLabel = formatDateLong(edition.publicationDate).toUpperCase();
    doc.text(dateLabel, MARGIN, 114, { width: CONTENT_W, align: 'center', lineBreak: false, characterSpacing: 1.1 });
    doc.moveTo(MARGIN, 126).lineTo(PAGE_W - MARGIN, 126).lineWidth(0.4).stroke(RULE);

    let cursor = 136;
    cursor = sectionLabel(doc, lead.kicker, MARGIN, cursor, { size: 7.6, color: ACCENT });
    doc.font('Times-Bold').fontSize(29).fillColor(INK);
    doc.text(lead.headline, MARGIN, cursor, { width: CONTENT_W, lineGap: -1.2, align: 'center' });
    cursor = doc.y + 6;
    doc.font('Times-Italic').fontSize(11.2).fillColor('#2f3236');
    doc.text(lead.dek, MARGIN + 28, cursor, { width: CONTENT_W - 56, align: 'center', lineGap: 1.6 });
    cursor = doc.y + 6;
    doc.font('Helvetica').fontSize(7.3).fillColor(MUTED);
    doc.text(`${lead.byline}  ·  ${formatTimeRead(lead)}  ·  ${lead.wordCount} words`, MARGIN, cursor, { width: CONTENT_W, align: 'center' });
    cursor = doc.y + 8;

    const leadImageH = 188;
    drawImage(doc, config, lead, MARGIN, cursor, CONTENT_W, leadImageH, remoteImages);
    cursor += leadImageH + 4;
    cursor = drawImageCaption(doc, lead, MARGIN, cursor, CONTENT_W);
    cursor += 7;

    let first = flowColumns(doc, lead.blocks, {
      x: MARGIN,
      y: cursor,
      width: CONTENT_W,
      bottom: PAGE_H - 44,
      columns: 3,
      gap: 14,
      bodySize: 8.6,
      lineGap: 1.1,
    });
    let currentStory = lead;
    let isContinuation = true;

    const renderContinuation = (story: Story, remaining: ArticleBlock[]): ArticleBlock[] => {
      let blocksLeft = remaining;
      let guard = 0;
      while (blocksLeft.length > 0 && guard < 10) {
        guard += 1;
        const top = newContentPage(doc, edition, config, story, isContinuation, remoteImages);
        const result = flowColumns(doc, blocksLeft, {
          x: MARGIN,
          y: top,
          width: CONTENT_W,
          bottom: BODY_BOTTOM,
          columns: 3,
          gap: 16,
          bodySize: 9.1,
          lineGap: 1.5,
          balanced: true,
        });
        blocksLeft = result.remaining;
      }
      return blocksLeft;
    };

    // Finish the lead article (usually fits on page 1; overflow gets a continuation page).
    if (first.remaining.length > 0) {
      renderContinuation(currentStory, first.remaining);
    }

    // ── Remaining five stories, each beginning on its own full page ──────────
    for (const story of rest) {
      currentStory = story;
      isContinuation = false;
      const top = newContentPage(doc, edition, config, story, false, remoteImages);
      const result = flowColumns(doc, story.blocks, {
        x: MARGIN,
        y: top,
        width: CONTENT_W,
        bottom: BODY_BOTTOM,
        columns: 3,
        gap: 16,
        bodySize: 9.5,
        lineGap: 1.7,
      });
      if (result.remaining.length > 0) {
        isContinuation = true;
        renderContinuation(story, result.remaining);
      }
    }

    // Source credits page.
    doc.addPage({ size: [PAGE_W, PAGE_H], margin: 0 });
    doc.rect(0, 0, PAGE_W, PAGE_H).fill(PAPER);
    doc.font('Times-Bold').fontSize(26).fillColor(INK).text('Sources & Editorial Credits', MARGIN, 64, { width: CONTENT_W });
    doc.moveTo(MARGIN, 102).lineTo(PAGE_W - MARGIN, 102).lineWidth(1.2).stroke(INK);
    doc.font('Times-Roman').fontSize(10).fillColor('#2a2d31').text(
      `This edition of ${config.newspaperName} was researched, written, checked and composed by an automated newsroom under the direction of its chief editor. Every article is a rewrite of reporting by the named news organizations below. Quotations and statistics remain attributable to those sources.`,
      MARGIN,
      114,
      { width: CONTENT_W, lineGap: 2.4 },
    );
    const noteTop = doc.y + 12;
    doc.font('Helvetica-Bold').fontSize(7.2).fillColor(ACCENT).text('EDITOR’S NOTE', MARGIN, noteTop, { width: CONTENT_W, characterSpacing: 1 });
    doc.font('Times-Italic').fontSize(9.4).fillColor('#2a2d31').text(edition.editorNote, MARGIN, noteTop + 13, { width: CONTENT_W, lineGap: 1.8 });
    let sy = doc.y + 18;
    for (const story of stories) {
      if (sy > PAGE_H - 120) break;
      doc.font('Helvetica-Bold').fontSize(7.2).fillColor(ACCENT).text(`${story.rank}. ${story.category.toUpperCase()}`, MARGIN, sy, { width: CONTENT_W, characterSpacing: 0.6 });
      doc.font('Times-Bold').fontSize(10.5).fillColor(INK).text(story.headline, MARGIN, sy + 10, { width: CONTENT_W });
      sy = doc.y + 3;
      doc.font('Times-Roman').fontSize(8.2).fillColor(MUTED);
      const sourceList = story.sources.map((source) => source.publisher).filter((name, index, array) => array.indexOf(name) === index).join(' · ');
      doc.text(`Sources: ${sourceList}`, MARGIN, sy, { width: CONTENT_W });
      sy = doc.y + 8;
    }

    // Footers on every page.
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i += 1) {
      doc.switchToPage(range.start + i);
      if (i > 0) {
        // Credits page uses its own top margin, so only rule + footer are added.
      }
      drawFooter(doc, edition, i + 1, range.count);
    }
    doc.end();
  });
}
