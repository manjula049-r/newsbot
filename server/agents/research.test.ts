import test from 'node:test';
import assert from 'node:assert/strict';
import type { RawFeedItem } from '../providers/feeds.ts';
import {
  SELECTION_WEIGHTS,
  classifyCategory,
  clusterCandidates,
  normalizeCandidates,
  selectStories,
} from './research.ts';

const NOW = new Date('2026-12-28T18:00:00Z');

function item(partial: Partial<RawFeedItem> & { title: string; publisher: string }): RawFeedItem {
  return {
    description: '',
    url: `https://example.com/${encodeURIComponent(partial.title)}/${partial.publisher}`,
    publishedAt: new Date(NOW.getTime() - 2 * 3_600_000).toISOString(),
    feedId: 'test',
    categoryHint: 'Auto',
    tier: 1,
    ...partial,
  };
}

test('selection weights match the product specification and sum to one', () => {
  assert.deepEqual(SELECTION_WEIGHTS, { importance: 0.3, impact: 0.25, recency: 0.2, credibility: 0.15, diversity: 0.1 });
  const sum = Object.values(SELECTION_WEIGHTS).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
});

test('categories follow the story subject rather than the feed section', () => {
  assert.equal(classifyCategory({ title: 'Nor’easter knocks out power across New England', description: '', categoryHint: 'Auto' }), 'Environment');
  assert.equal(classifyCategory({ title: 'Singapore charges Megaspeed over Nvidia chip transfers', description: '', categoryHint: 'Auto' }), 'Technology');
  assert.equal(classifyCategory({ title: 'S&P 500 slips as Big Tech falls', description: '', categoryHint: 'World' }), 'Economy');
  assert.equal(classifyCategory({ title: 'Judge blocks deportation of Somali refugees', description: '', categoryHint: 'Politics' }), 'World');
  assert.equal(classifyCategory({ title: 'California expands genetic privacy protections', description: '', categoryHint: 'Auto' }), 'Health & Science');
});

test('same-event headlines from different publishers merge; unrelated lookalikes do not', () => {
  const raw: RawFeedItem[] = [
    item({ publisher: 'Newsday A', title: 'Trump claims new and deadly threat led to U.S. strikes on Cuba', description: 'The president defended the military action.' }),
    item({ publisher: 'Newsday B', title: 'Trump defends Cuba strikes as critics question evidence of weapons threat', description: 'Lawmakers demanded proof.' }),
    item({ publisher: 'Newsday C', title: 'Democrats call Cuba strikes reckless as most Republicans approve', description: 'Congress was not consulted.' }),
    item({ publisher: 'Newsday D', title: 'Trump signs bipartisan veterans bill', description: 'The measure boosts benefits.' }),
    item({ publisher: 'Newsday E', title: 'Trump signs major veteran benefits bill into law', description: 'A second bill signing this week.' }),
    item({ publisher: 'Newsday F', title: 'Trump says he will not sign AI chip export bill', description: 'The bill becomes law without a signature.' }),
    item({ publisher: 'Newsday G', title: 'What to know about new U.S. chip export controls', description: 'How the curbs may affect China.' }),
    item({ publisher: 'Newsday H', title: 'Powerful nor’easter brings floods and high winds to the East Coast', description: 'At least three people are dead.' }),
    item({ publisher: 'Newsday I', title: 'Nor’easter batters the East Coast with rain, snow and high winds', description: 'Flights are canceled.' }),
    item({ publisher: 'Newsday J', title: 'Trump asks Supreme Court to allow homelessness program changes', description: 'The administration wants the block lifted.' }),
    item({ publisher: 'Newsday K', title: 'Georgia Supreme Court pauses ruling in state House race', description: 'A Democrat’s midterm win is in question.' }),
  ];
  const candidates = normalizeCandidates(raw, NOW);
  const clusters = clusterCandidates(candidates);
  const find = (fragment: string) => clusters.find((cluster) => cluster.items.some((entry) => entry.title.includes(fragment)));

  const cuba = find('deadly threat');
  assert.ok(cuba);
  assert.equal(cuba.items.filter((entry) => /Cuba strikes|Cuba strikes|strikes on Cuba|defends Cuba/.test(entry.title)).length, 3);

  const veterans = find('bipartisan veterans bill');
  assert.ok(veterans);
  assert.ok(veterans.items.some((entry) => entry.title.includes('major veteran benefits')));
  assert.ok(!veterans.items.some((entry) => entry.title.includes('chip export')), 'a different bill must not be pulled into the veterans cluster');

  const chips = find('chip export bill');
  assert.ok(chips);
  assert.ok(chips.items.some((entry) => entry.title.includes('chip export controls')));
  assert.ok(!chips.items.some((entry) => entry.title.includes('veterans')));

  const storm = find('nor’easter brings');
  assert.ok(storm);
  assert.ok(storm.items.some((entry) => entry.title.includes('Nor’easter batters')));
  assert.ok(!storm.items.some((entry) => entry.title.includes('veterans')));

  const homelessness = find('homelessness program');
  assert.ok(homelessness);
  assert.ok(!homelessness.items.some((entry) => entry.title.includes('Georgia Supreme Court')));

  // Two same-publisher copies of the same headline collapse before clustering.
  const duplicates = normalizeCandidates([raw[0], { ...raw[0], url: `${raw[0].url}?utm_source=x` }], NOW);
  assert.equal(duplicates.length, 1);
});

test('selection returns six distinct stories and penalises repeated topics', () => {
  const raw: RawFeedItem[] = [
    item({ publisher: 'A', title: 'Trump claims new and deadly threat led to U.S. strikes on Cuba', description: 'The president defended the military action.' }),
    item({ publisher: 'B', title: 'Democrats call Cuba strikes reckless as most Republicans approve', description: 'Congress was not consulted.' }),
    item({ publisher: 'C', title: 'McEntee says Cuba attack makes more sense than Iran', description: 'An ally defends the strike.' }),
    item({ publisher: 'D', title: 'Trump says he will not sign AI chip export bill', description: 'The measure becomes law without a signature.' }),
    item({ publisher: 'E', title: 'What to know about new U.S. chip export controls', description: 'How the curbs may affect China.' }),
    item({ publisher: 'F', title: 'Powerful nor’easter brings floods and high winds to the East Coast', description: 'Hundreds of thousands lost power.' }),
    item({ publisher: 'G', title: 'Nor’easter batters the East Coast with rain, snow and high winds', description: 'Flights are canceled.' }),
    item({ publisher: 'H', title: 'Trump asks Supreme Court to allow homelessness program changes', description: 'The administration wants the block lifted.' }),
    item({ publisher: 'I', title: 'Federal judge blocks deportation of Somali refugees', description: 'The stay runs through January.' }),
    item({ publisher: 'J', title: 'Wall Street slips as Big Tech stocks fall', description: 'The S&P 500 lost 0.2 percent.' }),
    item({ publisher: 'K', title: 'California expands genetic privacy protections for insurance', description: 'The law takes effect January 1.' }),
  ];
  const candidates = normalizeCandidates(raw, NOW);
  const clusters = clusterCandidates(candidates);
  assert.ok(clusters.length >= 6, `expected at least six clusters, got ${clusters.length}`);
  const result = selectStories(candidates, clusters, 6);
  assert.equal(result.selected.length, 6);
  const families = result.selected.map((cluster) => {
    const text = cluster.items.map((entry) => entry.title).join(' ');
    if (/Cuba/.test(text)) return 'cuba';
    if (/chip/.test(text)) return 'chips';
    if (/nor’easter/.test(text)) return 'storm';
    if (/homelessness/.test(text)) return 'homelessness';
    if (/Somali/.test(text)) return 'refugees';
    if (/Wall Street/.test(text)) return 'markets';
    if (/genetic/.test(text)) return 'genetics';
    return 'other';
  });
  const cubaCount = families.filter((family) => family === 'cuba').length;
  const chipCount = families.filter((family) => family === 'chips').length;
  assert.ok(cubaCount <= 1, `expected at most one Cuba story, got ${cubaCount}`);
  assert.ok(chipCount <= 1, `expected at most one chip story, got ${chipCount}`);
  assert.ok(new Set(families).size >= 5, `expected topical range, got ${families.join(', ')}`);
  assert.ok(result.selected.every((cluster) => cluster.adjustedScore != null));
});

test('fewer than six credible stories fails instead of padding the edition', () => {
  const raw = [
    item({ publisher: 'A', title: 'Powerful nor’easter brings floods and high winds to the East Coast', description: 'Hundreds of thousands lost power.' }),
    item({ publisher: 'B', title: 'Wall Street slips as Big Tech stocks fall', description: 'The S&P 500 lost 0.2 percent.' }),
  ];
  const candidates = normalizeCandidates(raw, NOW);
  const clusters = clusterCandidates(candidates);
  assert.throws(() => selectStories(candidates, clusters, 6), /Refusing to invent or pad/);
});
