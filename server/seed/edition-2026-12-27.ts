import type { Edition, Story } from '../../shared/types.ts';
import { aiImage, h, makeEdition, makeRuns, makeStory, p, standardRunSeeds } from './helpers.ts';

const EDITION_ID = 'ed-2026-12-27';
const DATE = '2026-12-27';
const CREATED = '2026-12-27T22:58:00-05:00';
const PUBLISHED = '2026-12-27T23:55:00-05:00';
const IMG = '/images/editions/2026-12-27';

const stories: Story[] = [
  makeStory({
    id: 'story-2026-12-27-01',
    editionId: EDITION_ID,
    rank: 1,
    headline: 'Trump Lets Chip Export Bill Become Law, Rebuking Congress and Beijing',
    dek: 'The Export Controls Modernization Act takes effect Jan. 1 without the president’s signature, tightening rules on advanced chips shipped abroad.',
    kicker: 'Politics & Technology',
    category: 'Politics',
    tags: ['Export controls', 'China', 'Nvidia', 'Congress'],
    summary:
      'President Trump said he would neither sign nor veto the Export Controls Modernization Act, allowing the chip-export measure to become law Jan. 1. He called it “ridiculous” while blaming it for China ending an agricultural purchasing pledge.',
    blocks: [
      p('New export controls on advanced computer chips will become law on Jan. 1 after President Donald Trump said Sunday he would neither sign nor veto the Export Controls Modernization Act of 2026.'),
      p('The bill passed Congress unanimously, driven by bipartisan anger over the Nvidia scandal and the flow of advanced American chips into China. It imposes tougher requirements on highly advanced chips and chipmaking equipment leaving the United States.'),
      p('Trump called the measure “ridiculous” and said it would do “serious damage” to relations with China. “I am not going to sign the Export Controls Modernization Act of 2026 because it is not necessary,” he wrote on social media, adding that he would allow it to move forward anyway. He also blamed the legislation for China’s decision to end a pledge to buy American agricultural goods, including wheat and soybeans.'),
      h('A rebuke from both parties'),
      p('It is the third bill to become law without Trump’s signature across his two terms. The White House has defended Commerce Secretary Howard Lutnick amid criticism that his department was too lax as Nvidia technology reached China. Beijing has warned of retaliation. In a post that again referred to Taiwan as part of China, Trump wrote that “almost all Chips are made in China (Taiwan!).”'),
      p('The law takes effect on the first day of the new Congress, when Democrats are set to take control of both chambers. The confrontation is likely to define the next phase of U.S. chip policy.'),
    ],
    sources: [
      {
        publisher: 'PBS NewsHour / Associated Press',
        title: 'Trump says he won’t sign AI chips export control bill but it can become law without him',
        url: 'https://www.pbs.org/newshour/politics/trump-says-he-wont-sign-ai-chips-export-control-bill-but-it-can-become-law-without-him',
        publishedAt: '2026-12-27T17:47:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'Bloomberg',
        title: 'Asian Stocks Set for Cautious Start; Bitcoin Gains: Markets Wrap',
        url: 'https://www.bloomberg.com/news/articles/2026-12-27/asian-stocks-set-for-cautious-start-bitcoin-gains-markets-wrap',
        publishedAt: '2026-12-27T23:28:00+00:00',
      },
      {
        publisher: 'Associated Press',
        title: 'What to know about how new US chip export curbs would impact China and the world',
        url: 'https://apnews.com/article/trump-china-chips-ai-controls-46ae492ad0c609810f270a41f8b913cd',
        role: 'reference',
      },
    ],
    image: aiImage(
      `${IMG}/01-chips-bill.jpg`,
      'A circular silicon wafer with iridescent circuitry rests on a dark table with the U.S. Capitol dome softly out of focus behind it.',
      'A silicon wafer and the Capitol: the chip-export bill becomes law without a signature. Editorial illustration, not a news photograph.',
      'Editorial still life: silicon wafer with iridescent circuitry on a dark oak table, U.S. Capitol dome softly out of focus at dusk behind it, muted navy and amber, no people or text.',
    ),
    factCheck: { score: 0.97, claimsChecked: 19 },
    createdAt: CREATED,
  }),

  makeStory({
    id: 'story-2026-12-27-02',
    editionId: EDITION_ID,
    rank: 2,
    headline: 'U.S. Flexes Military Muscle Near Cuba as Lawmakers Warn Against War',
    dek: 'Warship sightings and amphibious drills raised fears of an intervention, prompting Democrats and some Republicans to demand congressional authorization.',
    kicker: 'World',
    category: 'World',
    tags: ['Cuba', 'Military', 'Congress', 'Caribbean'],
    summary:
      'U.S. warship movements and amphibious exercises near Cuba drew warnings from lawmakers in both parties, who said President Trump must seek congressional authorization before any military action.',
    blocks: [
      p('The U.S. military conducted maritime and amphibious exercises in the Caribbean and moved additional personnel and resources to its base at Guantánamo Bay on Sunday, even as lawmakers from both parties warned President Donald Trump against launching a war with Cuba.'),
      p('A video showed the amphibious warship USS Hershel “Woody” Williams off the Cuban coast with helicopters on its deck. More than a dozen Air Force refueling tankers flew to Florida in recent days, the Miami Herald reported. A Pentagon official described the movements as routine, but they followed Trump’s warning that Cuba must not possess weapons that threaten the United States.'),
      h('Warnings from the Hill'),
      p('House Speaker-designate Hakeem Jeffries said “a war of aggression is not the answer.” Incoming Senate Armed Services Committee Chair Jack Reed said Trump must seek congressional authorization for any operation, and Republican Sen. Bill Cassidy said the administration had made “zero effort” to show Cuba is a national security threat.'),
      p('Trump, who has spent the holiday at Mar-a-Lago, told NBC News he would decide on military action over the coming weeks. Cuban President Miguel Díaz-Canel has vowed that the island will not surrender, while Caribbean nations offered to mediate. It remained unclear whether Trump would accept.'),
    ],
    sources: [
      {
        publisher: 'NPR',
        title: 'US flexes its muscle as lawmakers warn not to attack Cuba',
        url: 'https://www.npr.org/2026/12/27/nx-s1-6093325/lawmakers-warn-trump-not-to-attack-cuba-as-us-flexes-its-muscle',
        publishedAt: '2026-12-27T17:10:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'NBC News',
        title: 'U.S. flexes muscle near Cuba, and a nor’easter threatens holiday travel: Weekend Rundown',
        url: 'https://www.nbcnews.com/news/us-news/weekend-rundown-december-27-rcna616374',
        publishedAt: '2026-12-27T18:00:00-05:00',
      },
      {
        publisher: 'The Washington Post',
        title: 'Democrats, poised to control Congress, pledge to check Trump on Cuba',
        url: 'https://www.washingtonpost.com/politics/2026/12/27/democrats-poised-control-congress-pledge-check-trump-cuba',
        publishedAt: '2026-12-27T18:14:00-05:00',
      },
      {
        publisher: 'USA Today',
        title: 'Military tankers, warship stoke fears of Trump invasion of Cuba',
        url: 'https://www.usatoday.com/story/news/world/2026/12/26/trump-military-invasion-cuba-fears/93382253007',
        publishedAt: '2026-12-26T15:00:00-05:00',
      },
    ],
    image: aiImage(
      `${IMG}/02-cuba-pressure.jpg`,
      'A gray amphibious warship silhouette patrols calm Caribbean waters at golden hour, a helicopter visible on its deck.',
      'A U.S. amphibious warship in the Caribbean. Editorial illustration; the vessel is not depicted with identifiable markings.',
      'Editorial illustration: gray U.S. Navy amphibious warship silhouette on calm Caribbean waters at golden hour, seen from a distance, helicopter on deck, no hull numbers or flags, tense mood, muted teal and amber.',
    ),
    factCheck: { score: 0.96, claimsChecked: 17 },
    createdAt: CREATED,
  }),

  makeStory({
    id: 'story-2026-12-27-03',
    editionId: EDITION_ID,
    rank: 3,
    headline: 'Powerful Nor’easter Poised to Strike 14 States to Start Year’s Final Week',
    dek: 'Forecasters warned that saturated ground and already-swollen rivers could make the storm more destructive than the system that hit the East Coast before Christmas.',
    kicker: 'Weather & Environment',
    category: 'Environment',
    tags: ['Nor’easter', 'East Coast', 'Flooding', 'Holiday travel'],
    summary:
      'A nor’easter was forecast to sweep from North Carolina to Maine, threatening about 60 million people with heavy rain, high winds, coastal flooding and mountain snow.',
    blocks: [
      p('A ferocious nor’easter was poised Sunday to sweep a 14-state region from North Carolina to Maine, threatening heavy rain, damaging winds, coastal flooding and mountain snow for about 60 million people, including Washington, Philadelphia, New York and Boston.'),
      p('Forecasters said the system could be less severe in some places than last week’s Christmas storm. But because the ground is saturated and rivers are already high, its effects could be worse. Winds could topple trees more easily, and flood watches covered a broad stretch of the East Coast.'),
      p('The National Weather Service warned of rapidly deteriorating conditions from Sunday night into Monday. The storm was expected to undergo explosive intensification near the Mid-Atlantic coast before reaching New England on Monday night. Airlines prepared for widespread delays.'),
      p('The storm arrived at the peak of the holiday travel season, when millions of Americans were returning home. It also threatened a second round of power outages after the Christmas week system knocked out electricity to hundreds of thousands of customers.'),
    ],
    sources: [
      {
        publisher: 'Associated Press',
        title: 'Powerful Nor’easter Poised to Strike 14-State Region to Start Year’s Final Week',
        url: 'https://apnews.com/article/noreaster-storms-weather-flooding-68cb514d05e39a7129d4c4f1a7079e0d',
        publishedAt: '2026-12-27T13:02:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'U.S. News & World Report / Associated Press',
        title: 'Powerful Nor’easter Poised to Strike 14-State Region to Start Year’s Final Week',
        url: 'https://www.usnews.com/news/us/articles/2026-12-27/powerful-noreaster-poised-to-strike-14-state-region-to-start-years-final-week',
        publishedAt: '2026-12-27T13:02:00-05:00',
      },
      {
        publisher: 'NBC News',
        title: 'Powerful nor’easter threatens East Coast with flooding, damaging winds and heavy snow',
        url: 'https://www.nbcnews.com/weather/storms/noreaster-christmas-new-years-holiday-travel-rcna616595',
        publishedAt: '2026-12-27T13:00:00-05:00',
      },
    ],
    image: aiImage(
      `${IMG}/03-storm-arrives.jpg`,
      'Dark storm clouds gather over a New England coastal village while fishing boats sit tied in the harbor.',
      'The calm before the nor’easter: a New England harbor under gathering clouds. Editorial illustration, not a photograph of a specific town.',
      'Editorial illustration: New England coastal village at dusk before a nor’easter, dark storm clouds over clapboard houses, fishing boats in a small harbor, wet pavement, warm window lamps, empty street, muted blue-gray.',
    ),
    factCheck: { score: 0.96, claimsChecked: 14 },
    createdAt: CREATED,
  }),

  makeStory({
    id: 'story-2026-12-27-04',
    editionId: EDITION_ID,
    rank: 4,
    headline: 'Judge Halts Plan to Deport Thousands of Somali Refugees as Trump Targets Remittances',
    dek: 'A Boston federal judge paused the removals until Jan. 8, days after the administration moved to expel more than 4,400 people who had not yet obtained green cards.',
    kicker: 'Immigration & the Courts',
    category: 'National',
    tags: ['Immigration', 'Somali refugees', 'Courts', 'Minnesota'],
    summary:
      'U.S. District Judge Myong Joun temporarily blocked the deportation of more than 4,400 Somali refugees until Jan. 8. President Trump simultaneously announced a ban on remittances to Somalia.',
    blocks: [
      p('A federal judge in Boston on Wednesday temporarily blocked the Trump administration from deporting more than 4,400 Somali refugees who were admitted to the United States but have not obtained permanent residency.'),
      p('U.S. District Judge Myong Joun, an appointee of President Biden, granted an administrative stay through Jan. 8, a day after refugee resettlement groups sued. The policy, announced Dec. 18, rested on a determination by Secretary of State Marco Rubio that the refugees’ continued presence would have “serious adverse foreign policy consequences.”'),
      h('A deadline and a lawsuit'),
      p('Homeland Security Secretary Markwayne Mullin had told the refugees to leave by Feb. 15 or face arrest and removal, offering a $3,000 stipend and a plane ticket to those who departed voluntarily. The government said it would fight the ruling. “District courts in Massachusetts never have the last word,” a lawyer for the Department of Homeland Security said.'),
      p('On Sunday, Trump announced he would issue an executive order barring Somali immigrants from sending money to relatives in Somalia, claiming without evidence that the transfers routinely benefit criminals, terrorists and militants. The announcement deepened a feud with a community that has drawn prominent federal enforcement attention this year.'),
      p('The plaintiffs — African Communities Together, the International Institute of New England and Church World Service — argue that the policy unlawfully targets an entire class of vetted refugees based on nationality. A hearing is expected before the stay expires.'),
    ],
    sources: [
      {
        publisher: 'Associated Press',
        title: 'Trump administration’s plan to deport thousands of Somali refugees put on hold',
        url: 'https://apnews.com/article/somali-refugee-deportation-trump-lawsuit-b6982120b90b63ef9fd8cea44a8d3706',
        publishedAt: '2026-12-23T16:10:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'Politico',
        title: 'Federal judge pauses Trump’s Somali refugee deportation plan',
        url: 'https://www.politico.com/news/2026/12/23/judge-somali-refugee-deportation-pause-01226715',
        publishedAt: '2026-12-23T21:53:00-05:00',
      },
      {
        publisher: 'PBS NewsHour / Associated Press',
        title: 'Trump targets Somali remittances in new national security move',
        url: 'https://www.pbs.org/newshour/politics/trump-targets-somali-remittances-in-new-national-security-move',
        publishedAt: '2026-12-27T16:24:00-05:00',
      },
      {
        publisher: 'CBS News',
        title: 'Judge pauses Trump administration’s new plan to deport Somali refugees',
        url: 'https://www.cbsnews.com/news/judge-somali-refugees-trump-administration-deportations',
        publishedAt: '2026-12-23T14:52:00-05:00',
      },
    ],
    image: aiImage(
      `${IMG}/04-somali-refugees.jpg`,
      'Snow falls on a small neighborhood money-transfer shop in Minneapolis with an American flag and a Somali flag above the door.',
      'A winter street in Minneapolis, home to one of the nation’s largest Somali communities. Editorial illustration; the storefront is generic.',
      'Editorial illustration: quiet Minneapolis main street in winter, small neighborhood money-transfer shop with frosted window and plain unreadable sign shapes, snow falling, American flag and Somali flag above the door, overcast light, no people in foreground.',
    ),
    factCheck: { score: 0.96, claimsChecked: 21 },
    createdAt: CREATED,
  }),

  makeStory({
    id: 'story-2026-12-27-05',
    editionId: EDITION_ID,
    rank: 5,
    headline: 'Russian Strikes Kill at Least 12 Across Ukraine as Christmas Cease-Fire Expires',
    dek: 'Missile and drone attacks resumed within hours of the 48-hour truce’s end, damaging apartment blocks and energy infrastructure as Poland reported a drone incursion.',
    kicker: 'World',
    category: 'World',
    tags: ['Ukraine', 'Russia', 'NATO', 'Poland'],
    summary:
      'Russian attacks killed at least 12 people across Ukraine on Sunday after a 48-hour Christmas cease-fire expired. Poland said a drone that crashed on its territory was likely Russian.',
    blocks: [
      p('Russian missile and drone attacks killed at least 12 people across Ukraine on Sunday, officials said, as fighting surged back within hours of a 48-hour Christmas cease-fire that expired Friday night.'),
      p('Four people were killed in the eastern Donetsk region, where strikes partially destroyed two apartment blocks and damaged 10 others, according to regional governor Vadym Filashkin. Four more died in the northeastern Kharkiv region. Officials in Kyiv, Zaporizhzhia, Ivano-Frankivsk and Mykolaiv also reported deaths, including a pregnant woman killed in a strike on Mykolaiv.'),
      h('A barrage after the truce'),
      p('The attacks followed a barrage on Kyiv shortly after the truce ended that killed one person, wounded at least 13 and cut water, heat and power to parts of the capital. President Volodymyr Zelenskyy said Russia had launched more than 1,750 attack drones and nearly 1,000 guided aerial bombs during the week, and warned that Moscow was stockpiling missiles for a larger barrage around the new year.'),
      p('Poland’s Defense Ministry said a drone that crashed in southeastern Poland on Friday was likely Russian and had been pushed off course by Ukrainian electronic-warfare measures. The incursion added to jitters along NATO’s eastern flank. Moscow has not commented on the Polish report.'),
    ],
    sources: [
      {
        publisher: 'Associated Press',
        title: 'Russian attacks kill 12 in Ukraine as European nations report drone crashes and incursions',
        url: 'https://www.pbs.org/newshour/world/russian-attacks-kill-12-in-ukraine-as-european-nations-report-drone-crashes-and-incursions',
        publishedAt: '2026-12-27T11:42:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'Reuters',
        title: 'Russian drone strikes on Ukraine kill one in Kyiv and six elsewhere',
        url: 'https://www.reuters.com/world/europe/russian-drone-strikes-ukraine-kill-one-kyiv-six-elsewhere-2026-12-27/',
        publishedAt: '2026-12-27T10:15:00+00:00',
      },
      {
        publisher: 'RFE/RL',
        title: 'Renewed Russian Strikes Kill At Least 9, Damage Energy Infrastructure In Ukraine',
        url: 'https://www.rferl.org/a/russian-strikes-ukraine-energy-infrastructure/33928630.html',
        publishedAt: '2026-12-27T12:30:00+00:00',
      },
      {
        publisher: 'France 24',
        title: 'Russian strikes kill at least 12 in Ukraine as neighbouring countries report airspace incursions',
        url: 'https://www.france24.com/en/europe/20261227-russian-strikes-kill-at-least-12-in-ukraine-as-neighbouring-countries-report-airspace-incursions',
        publishedAt: '2026-12-27T15:00:00+00:00',
      },
    ],
    image: aiImage(
      `${IMG}/05-ukraine.jpg`,
      'A winter dawn in a Kyiv residential neighborhood shows an apartment block with shattered windows and thin smoke in the distance.',
      'A residential district in Kyiv at dawn after strikes. Editorial illustration; it does not depict a specific building or victims.',
      'Somber editorial illustration: winter dawn in a Kyiv residential neighborhood, apartment block with shattered windows and a damaged section, thin smoke in the distance, red glow on wet street, bare trees, no casualties or identifiable people.',
    ),
    factCheck: { score: 0.95, claimsChecked: 23 },
    createdAt: CREATED,
  }),

  makeStory({
    id: 'story-2026-12-27-06',
    editionId: EDITION_ID,
    rank: 6,
    headline: '‘Avengers: Doomsday’ Dominates Second-Biggest Christmas Box Office Weekend',
    dek: 'The Marvel epic added an estimated $118 million in its second weekend, holding off ‘Jumanji: Open World’ as theaters posted a holiday haul up 45% from last year.',
    kicker: 'Culture',
    category: 'Culture',
    tags: ['Box office', 'Movies', 'Avengers', 'Holiday weekend'],
    summary:
      '“Avengers: Doomsday” added an estimated $118 million domestically in its second weekend, topping a Christmas frame that Rentrak said totaled about $275 million, up 45% from 2025.',
    blocks: [
      p('“Avengers: Doomsday” remained the dominant force in North American theaters over Christmas, adding an estimated $118 million in its second weekend and fending off a crowded slate of newcomers, according to studio estimates Sunday.'),
      p('The Marvel Studios release, distributed by Disney, has now grossed about $637 million domestically and roughly $1.54 billion worldwide in two weekends, according to industry estimates. It finished first on a holiday frame that Rentrak said produced about $275 million in domestic ticket sales, up 45% from the same weekend last year.'),
      h('Newcomers fall short'),
      p('Sony’s “Jumanji: Open World” opened in second place with $56 million from 3,757 theaters. “Dune: Part Three” took third with $39.3 million, bringing its global total to $348.8 million. Robert Eggers’ gothic horror film “Werwulf,” starring Aaron Taylor-Johnson and Willem Dafoe, opened fourth with $20 million.'),
      p('“The Angry Birds Movie 3” and “Mr. Irrelevant” rounded out the top five with about $9.7 million and $9.5 million, respectively. Box office analysts said the strength of holdover films such as “Doomsday” and “Dune” suggested theaters could enter 2027 with momentum.'),
    ],
    sources: [
      {
        publisher: 'Associated Press',
        title: '‘Avengers: Doomsday’ propels second biggest Christmas box office weekend',
        url: 'https://apnews.com/article/7b9788518b04a9642e8fc959bfa364e9',
        publishedAt: '2026-12-27T13:20:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'Boxoffice Pro',
        title: 'Weekend Box Office: DOOMSDAY Delivers a Very Green Christmas',
        url: 'https://www.boxofficepro.com/weekend-box-office-doomsday-delivers-a-very-green-christmas',
        publishedAt: '2026-12-27T11:00:00-05:00',
      },
      {
        publisher: 'USA Today',
        title: '‘Avengers: Doomsday’ second weekend box office: How did it hold up?',
        url: 'https://www.usatoday.com/story/entertainment/movies/2026/12/27/avengers-doomsday-second-weekend-box-office/93388748007',
        publishedAt: '2026-12-27T12:30:00-05:00',
      },
      {
        publisher: 'Agence France-Presse',
        title: '‘Avengers: Doomsday’ pummels competition at N. America box office',
        url: 'https://www.afp.com/en/avengers-doomsday-pummels-competition-n-america-box-office',
        publishedAt: '2026-12-27T18:00:00+00:00',
      },
    ],
    image: aiImage(
      `${IMG}/06-box-office.jpg`,
      'A projector beam cuts through darkness toward a blank screen in an ornate movie palace with rows of red velvet seats.',
      'A movie palace between screenings. Editorial illustration for the holiday box-office report; no film characters are depicted.',
      'Editorial illustration: grand old movie palace interior at night, rows of empty red velvet seats, bright projector beam cutting through darkness toward a blank glowing screen, one silhouetted usher far off in the aisle, crimson and gold, no text or recognizable characters.',
    ),
    factCheck: { score: 0.97, claimsChecked: 16 },
    createdAt: CREATED,
  }),
];

const words = stories.reduce((sum, story) => sum + story.wordCount, 0);

const runs = makeRuns(
  EDITION_ID,
  PUBLISHED,
  'scheduled',
  standardRunSeeds({
    date: DATE,
    trigger: 'scheduled',
    feedsChecked: 32,
    candidates: 251,
    publishers: 17,
    selected: stories.map((story) => ({
      headline: story.headline,
      category: story.category,
      score: 0.92 - (story.rank - 1) * 0.043,
    })),
    images: 6,
    words,
  }),
);

export const edition20261227: Edition = makeEdition({
  id: EDITION_ID,
  date: DATE,
  issue: 88,
  headline: 'Trump Lets Chip Export Bill Become Law Without Signature',
  subheadline:
    'U.S. warship shadows Cuba · Nor’easter poised to strike 14 states · Judge blocks Somali refugee deportations · Russian strikes kill 12 in Ukraine · ‘Doomsday’ rules Christmas box office',
  editorNote:
    'The Sunday edition leads with a rare bipartisan rebuke on semiconductor exports, then follows the gathering confrontation over Cuba, a second holiday storm, a courtroom reprieve for Somali refugees, renewed war in Ukraine and a resurgent holiday box office.',
  publishedAt: PUBLISHED,
  stories,
  runs,
  generationMs: 498_000,
});
