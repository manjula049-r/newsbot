import type { Edition, Story } from '../../shared/types.ts';
import { aiImage, h, makeEdition, makeRuns, makeStory, p, standardRunSeeds } from './helpers.ts';

const EDITION_ID = 'ed-2026-12-28';
const DATE = '2026-12-28';
const CREATED = '2026-12-28T05:42:00-05:00';
const PUBLISHED = '2026-12-28T06:02:00-05:00';
const IMG = '/images/editions/2026-12-28';

const stories: Story[] = [
  makeStory({
    id: 'story-2026-12-28-01',
    editionId: EDITION_ID,
    rank: 1,
    headline: 'U.S. Strikes Naval Shipyard in Havana as Standoff With Cuba Escalates',
    dek: 'President Trump says the attack destroyed an offensive drone and missile program. Cuba denies possessing such weapons, has severed diplomatic ties and ordered American diplomats out.',
    kicker: 'The Lead · Politics & National Security',
    category: 'Politics',
    tags: ['Cuba', 'Trump administration', 'Military', 'Congress'],
    summary:
      'U.S. fighter jets struck a Havana naval shipyard before dawn Monday. Cuba cut diplomatic ties and denied it has offensive weapons aimed at the United States as lawmakers demanded evidence for the strike.',
    blocks: [
      p('The United States launched predawn airstrikes Monday on a naval shipyard in Havana, an operation President Donald Trump said was meant to destroy a Cuban drone and missile program that he described as a “direct threat” to the American homeland.'),
      p('The attack, carried out by F-35 fighter jets, was the most significant known U.S. military action against Cuba since the failed Bay of Pigs invasion in 1961. It followed months of escalating threats from Washington, tighter sanctions and a U.S. campaign to cut off the island’s oil imports, which has deepened an economic crisis and left much of Cuba without reliable power.'),
      h('A strike framed as self-defense'),
      p('Speaking at his Mar-a-Lago club in Florida, Trump said the military had “destroyed the Military Facility and Naval Shipyard in the Port of Havana,” where he said Cuba had been building amphibious and aerial attack drones. “Our strike on Cuba was completely successful, and all offensive weapons, of which there were many, have been eliminated and destroyed,” he said. He warned that any Cuban retaliation would bring a far more powerful attack: “We’re not finished.”'),
      p('Defense Secretary Pete Hegseth said the operation targeted Cuba’s “offensive drone and missile program.” Secretary of State Marco Rubio, the son of Cuban immigrants and the architect of the administration’s hard line toward the island, cast the action as a necessary response to a threat from a communist government 90 miles from Florida.'),
      h('Cuba severs diplomatic ties'),
      p('Cuban President Miguel Díaz-Canel said Cuba had neither acquired nor developed offensive weapons capable of attacking the United States. He called the strike a “limited but completely unjustified attack” and an “international crime,” and said his government would “respond with force” if necessary.'),
      p('Cuba announced it was severing its remaining diplomatic ties with Washington and ordered American diplomats to leave Havana. Foreign Minister Bruno Rodríguez said no offensive military material intended to attack U.S. territory was present at the site. The Cuban government said at least one person was injured, according to NPR.'),
      h('Lawmakers demand evidence'),
      p('The strike drew swift scrutiny on Capitol Hill, including from incoming Democratic committee leaders who are due to take control of Congress in days. Senators Mark Warner and Representative Jim Himes, the incoming chairs of the intelligence committees, said after briefings that nothing in the intelligence they had reviewed suggested an imminent threat that justified the strikes.'),
      p('Senator Chris Coons, who is poised to lead the Foreign Relations Committee, said Rubio had agreed to testify before senators. Republican Senator Mike Lee of Utah said he looked forward to being briefed on why the airstrikes were necessary and why Congress was not asked to declare war.'),
      p('The administration has not publicly presented evidence that Cuba possessed drones able to reach the United States. Trump told CNN that U.S. intelligence had not found a statement showing an imminent attack, but he argued that the weapons stockpile itself was alarming. Independent weapons experts told The Associated Press that images released after the strike appeared to show small, unsophisticated devices.'),
      h('A region on edge'),
      p('The U.S. Embassy urged American citizens in Cuba to shelter in place and remain out of sight, and the Federal Aviation Administration barred U.S. airlines from Cuban airspace until Tuesday morning. In Miami’s Little Havana, crowds waved Cuban flags and celebrated. Governments in Latin America and Europe condemned the attack or urged restraint, and Caribbean nations offered to mediate.'),
    ],
    sources: [
      {
        publisher: 'Associated Press',
        title: 'US strikes Cuba in a major escalation leading to a diplomatic rupture',
        url: 'https://apnews.com/article/cuba-us-attack-31f06da8fbbb543007301cf1b18bf8d1',
        publishedAt: '2026-12-28T17:30:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'NPR',
        title: 'Trump says U.S. launched ‘precision strike’ against Cuba',
        url: 'https://www.npr.org/2026/12/28/nx-s1-6093249/trump-cuba-us-strike',
        publishedAt: '2026-12-28T06:49:00-05:00',
      },
      {
        publisher: 'NPR',
        title: 'World leaders react to U.S. attack on Cuba, predominantly with condemnation',
        url: 'https://www.npr.org/2026/12/28/nx-s1-6093984/world-react-us-attack-cuba',
        publishedAt: '2026-12-28T10:00:00-05:00',
      },
      {
        publisher: 'CNN',
        title: 'Cuba latest: US attacks Cuba with airstrikes on Havana shipyard',
        url: 'https://www.cnn.com/2026/12/28/politics/live-news/us-cuba-trump-strike-intl-hnk',
        publishedAt: '2026-12-28T10:44:00-05:00',
      },
      {
        publisher: 'Reuters via U.S. News',
        title: 'US Urges Its Citizens in Cuba to Shelter in Place, Remain Out of Sight',
        url: 'https://www.usnews.com/news/world/articles/2026-12-28/us-urges-its-citizens-in-cuba-to-shelter-in-place-remain-out-of-sight',
        publishedAt: '2026-12-28T12:10:00-05:00',
      },
    ],
    image: aiImage(
      `${IMG}/01-havana.jpg`,
      'Dawn breaks over Havana’s harbor and skyline as a thin column of smoke rises in the distance near the port.',
      'Dawn over Havana’s harbor. The image is an artist’s conception of the day’s events, not a photograph from the scene.',
      'Editorial illustration of Havana harbor at dawn with a distant smoke plume near the port shipyard; muted, overcast, documentary in tone; no recognizable individuals or text.',
    ),
    factCheck: { score: 0.96, claimsChecked: 29 },
    createdAt: CREATED,
  }),

  makeStory({
    id: 'story-2026-12-28-02',
    editionId: EDITION_ID,
    rank: 2,
    headline: 'Nor’easter Becomes Bomb Cyclone, Cutting Power and Halting Holiday Travel',
    dek: 'The storm stretched from North Carolina to Maine, grounding flights, flooding roads and knocking out power to hundreds of thousands days after a Christmas week system.',
    kicker: 'Weather & Environment',
    category: 'Environment',
    tags: ['Nor’easter', 'East Coast', 'Travel', 'Power outages'],
    summary:
      'A rapidly intensifying nor’easter knocked out power to more than 600,000 customers, canceled hundreds of flights and threatened flooding from the Mid-Atlantic to New England.',
    blocks: [
      p('A powerful nor’easter undergoing “explosive intensification” off the Mid-Atlantic coast moved up the Eastern Seaboard on Monday, bringing heavy rain, damaging winds and blizzard conditions in the mountains as millions of Americans tried to return home after Christmas.'),
      p('The National Weather Service said the storm would affect at least 14 states and Washington, D.C., from North Carolina to Maine, a region home to roughly 60 million people. Forecasters warned that saturated ground left by the previous week’s storm made trees more likely to fall and rivers more likely to flood.'),
      h('Power out and flights grounded'),
      p('More than 600,000 homes and businesses had lost electricity by Monday afternoon, according to PowerOutage.us figures cited by The Weather Channel. Virginia and West Virginia accounted for the largest share, and West Virginia Gov. Patrick Morrisey declared a state of emergency in 15 counties. New Jersey also declared a statewide emergency.'),
      p('FlightAware data cited by news outlets showed more than 900 flights canceled and thousands delayed across the country by midday, with the heaviest disruptions at LaGuardia, John F. Kennedy International and Boston Logan International airports. Boston Logan had more than 180 cancellations by late morning. Cape Air grounded nearly all of its flights in the Northeast and said customers could rebook through Jan. 5.'),
      p('Airlines and airports warned that conditions would worsen through the evening commute. The storm was expected to bring 1 to 4 inches of rain from the Delmarva Peninsula through southern and eastern New England, with gusts of 50 to 60 mph near the coast, according to the Weather Prediction Center.'),
      h('Snow in the mountains, floods at the shore'),
      p('Cold air on the western side of the system produced heavy, wet snow in the central and northern Appalachians. More than 20 inches fell in parts of West Virginia, and blizzard warnings covered Highland County, Va., and Pendleton County, W.Va., where 15 to 25 inches were forecast with gusts above 40 mph. Upstate New York, Vermont, New Hampshire and western Maine also braced for snow.'),
      p('Along the coast, forecasters warned of moderate tidal flooding, beach erosion and dangerous surf from strong onshore winds. Several bridges in Maryland closed, and officials in New Jersey and on Long Island urged residents in flood-prone areas to prepare for the second round of severe weather in less than a week.'),
      p('The rain and snow were expected to taper off from south to north on Tuesday, but rivers swollen by both storms could remain above flood stage into the middle of the week, forecasters said.'),
    ],
    sources: [
      {
        publisher: 'Associated Press',
        title: 'Powerful nor’easter poised to strike 14-state region to start year’s final week',
        url: 'https://apnews.com/article/noreaster-storms-weather-flooding-68cb514d05e39a7129d4c4f1a7079e0d',
        publishedAt: '2026-12-27T13:02:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'NPR',
        title: 'Nor’easter delays travel as millions head home after Christmas',
        url: 'https://www.npr.org/2026/12/28/nx-s1-6093312/noreaster-delays-travel-as-millions-head-home-after-christmas',
        publishedAt: '2026-12-28T06:50:00-05:00',
      },
      {
        publisher: 'The Boston Globe',
        title: 'Nor’easter: More than 180 flights canceled in Boston',
        url: 'https://www.bostonglobe.com/2026/12/28/metro/noreaster-boston-logan-flights-noreaster',
        publishedAt: '2026-12-28T13:10:00-05:00',
      },
      {
        publisher: 'The Weather Channel',
        title: 'Nor’easter hammers the East Coast: Live updates',
        url: 'https://weather.com/2026/12/28/news/weather/liveblogs/east-coast-noreaster-updates',
        publishedAt: '2026-12-28T11:59:00-05:00',
      },
      {
        publisher: 'CNN',
        title: 'Live updates: Winter storm brings snow, wind and rain',
        url: 'https://www.cnn.com/2026/12/27/weather/live-news/northeast-mid-atlantic-noreaster-after-christmas',
        publishedAt: '2026-12-28T09:21:00-05:00',
      },
    ],
    image: aiImage(
      `${IMG}/02-noreaster.jpg`,
      'Large waves break over a granite seawall in a New England coastal town during a nor’easter.',
      'Waves break over a New England seawall as the nor’easter arrives. The image is an editorial illustration, not a photograph of a specific location.',
      'Editorial illustration of a fierce nor’easter hitting a New England coastal town: huge waves over a granite seawall, sea spray, slanting rain, dark clouds, one tiny distant figure; cold blue-gray palette.',
    ),
    factCheck: { score: 0.95, claimsChecked: 24 },
    createdAt: CREATED,
  }),

  makeStory({
    id: 'story-2026-12-28-03',
    editionId: EDITION_ID,
    rank: 3,
    headline: 'Singapore Charges Megaspeed Over $161.8 Million in Nvidia-Powered Servers',
    dek: 'Prosecutors allege the cloud-computing firm conspired to transfer 576 servers containing advanced chips. The case adds to a widening inquiry touching Nvidia and U.S. export controls.',
    kicker: 'Technology & Trade',
    category: 'Technology',
    tags: ['Nvidia', 'Megaspeed', 'Singapore', 'AI chips', 'Export controls'],
    summary:
      'Megaspeed International faces two charges in Singapore over an alleged conspiracy to transfer 576 servers containing Nvidia chips. It is the seventh company charged in a widening probe.',
    blocks: [
      p('Singapore prosecutors charged cloud-computing company Megaspeed International on Monday with two offenses alleging it conspired to illegally transfer 576 servers containing Nvidia chips worth about $161.8 million, a case at the center of a widening international inquiry into the movement of advanced AI hardware.'),
      p('According to charge sheets described by Singapore police and local media, Megaspeed is accused of conspiring with Aperia International to move the servers to another Singapore-registered firm, Superphi. Prosecutors said the servers were the proceeds of criminal conduct because Aperia and a related company, Aperia Cloud Services (II), had bought them using allegedly false declarations.'),
      p('The charges cover transactions between January and May 2024. They involve 512 Dell servers valued at about $142.8 million and 64 Asus servers worth about $19 million, according to The Next Web and The Business Times. The servers contained Nvidia’s H800 chips, according to accounts of the court proceedings.'),
      h('A widening probe'),
      p('Megaspeed is the seventh company charged in the investigation, which police have described as complex and transnational. Five individuals have also been charged. Superphi was charged in November, and Aperia and its affiliate face fraud charges over the declarations. The case was adjourned to Feb. 22 to give Megaspeed’s lawyer time to review the charges. The company has denied wrongdoing.'),
      p('The Singapore case does not accuse Megaspeed of violating U.S. export controls. Separately, U.S. prosecutors earlier this month accused Chinese businessperson Shuwei Shao and two others of conspiring to divert Nvidia-powered servers to China, alleging Shao financed purchases for Megaspeed and its customers. Megaspeed has not been charged in the United States.'),
      h('Nvidia’s turbulent year'),
      p('The charges deepen a remarkable year for Nvidia, the world’s most valuable chipmaker and a bellwether of the AI boom. Megaspeed was previously led by Alice Huang, whose relationship with Nvidia Chief Executive Jensen Huang became public this fall. The CEO resigned in November, then was reinstated less than two weeks later after intervention by President Trump, The Associated Press reported. U.S. officials have said they believe Alice Huang was a Chinese intelligence asset.'),
      p('Singapore authorities also appointed an inspector this month to examine Megaspeed’s rapid financial growth and corporate activities. Senior Minister K. Shanmugam said Singapore would not allow itself to be used as a conduit for circumventing foreign export controls.'),
      p('The case is being watched in Washington, where Congress approved legislation this month tightening restrictions on Chinese access to advanced U.S. chips and chipmaking equipment. The rules are scheduled to take effect Friday.'),
    ],
    sources: [
      {
        publisher: 'Associated Press',
        title: 'Singapore charges Megaspeed in widening Nvidia chip probe',
        url: 'https://apnews.com/article/singapore-megaspeed-charges-nvidia-chips-transfers-98d10c6a918aaebd940a7efabb7768c2',
        publishedAt: '2026-12-28T05:20:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'Singapore Police Force',
        title: 'Megaspeed International Pte Ltd charged for conspiring to illegally transfer servers containing Nvidia chips',
        url: 'https://www.police.gov.sg/media-hub/news/2026/12/20261228_megaspeed_international_pte_ltd_charged_for_conspiring_to_illegally_transfer_servers_containing_nvidia_chips_which_were_benefits_of_criminal_conduct',
        publishedAt: '2026-12-28T08:00:00+08:00',
      },
      {
        publisher: 'CNA',
        title: 'Former Nvidia customer Megaspeed charged over conspiracy to transfer servers worth US$161.8 million',
        url: 'https://www.channelnewsasia.com/singapore/nvidia-megaspeed-charged-alleged-criminal-proceeds-6738441',
        publishedAt: '2026-12-28T12:30:00+08:00',
      },
      {
        publisher: 'BBC News',
        title: 'Megaspeed: Singapore becomes first country to charge firm in Nvidia scandal',
        url: 'https://www.bbc.com/news/articles/c6wyy9080x2mo',
        publishedAt: '2026-12-28T10:00:00+08:00',
      },
      {
        publisher: 'NPR',
        title: 'Singapore charges Megaspeed over alleged illegal transfers of Nvidia AI chips',
        url: 'https://www.npr.org/2026/12/28/nx-s1-6093808/singapore-megaspeed-nvidia-chips',
        publishedAt: '2026-12-28T06:48:00-05:00',
      },
      {
        publisher: 'The Next Web',
        title: 'Singapore charges Megaspeed over $161.8M of servers with Nvidia chips',
        url: 'https://thenextweb.com/news/singapore-megaspeed-criminal-charges-proceeds-nvidia',
        publishedAt: '2026-12-28T08:37:00+01:00',
      },
    ],
    image: aiImage(
      `${IMG}/03-chips.jpg`,
      'Close-up of advanced AI accelerator chips on server boards inside a dim data center, with rows of indicator lights behind.',
      'A data center housing the kind of AI hardware at the center of the Megaspeed case. Editorial illustration; not a photograph of the company’s facilities.',
      'Editorial illustration of advanced AI accelerator chips on server boards inside a dim data center, rows of amber and teal indicator lights receding behind, macro lens, cool metal with warm accents, no logos.',
    ),
    factCheck: { score: 0.96, claimsChecked: 26 },
    createdAt: CREATED,
  }),

  makeStory({
    id: 'story-2026-12-28-04',
    editionId: EDITION_ID,
    rank: 4,
    headline: 'Wall Street Slips as Cuba Strike and Tech Pullback Weigh on Markets',
    dek: 'The S&P 500 fell 0.2% and the Nasdaq lost 0.4% in the first session after Christmas. Travel and technology shares led the decline, while retailers and some chipmakers rose.',
    kicker: 'Business & Economy',
    category: 'Economy',
    tags: ['Wall Street', 'Stocks', 'Federal Reserve', 'Oil'],
    summary:
      'The S&P 500 closed 0.2% lower at 7,418.97 as travel and technology shares fell after the Cuba strikes. Retailers gained, and investors looked ahead to Federal Reserve minutes and new chip rules.',
    blocks: [
      p('U.S. stocks closed modestly lower Monday as investors weighed the military strike on Cuba and a fresh pullback in large technology shares, with travel companies among the hardest hit.'),
      p('The S&P 500 fell 11.96 points, or 0.2%, to 7,418.97, giving back part of a two-week winning streak. The Dow Jones Industrial Average dropped 57.23 points, or 0.1%, to 50,481.92. The Nasdaq composite slid 96.52 points, or 0.4%, to 25,090.63 after falling as much as 1.2% early in the session.'),
      h('Travel and tech under pressure'),
      p('Cruise operators declined as investors assessed the implications of the Havana strikes for regional travel. Carnival fell 1.9%, Royal Caribbean Group lost 2.3% and Norwegian Cruise Line Holdings dropped 3%, according to The Associated Press. American Airlines slipped 0.6% and Delta Air Lines 0.8%.'),
      p('Technology heavyweights also dragged on the market. Meta fell 1.1%, Alphabet dropped 0.9%, Oracle slid 1.9% and Netflix lost 1.5%. Micron Technology declined 1.8%, while Nvidia finished flat after trading lower for most of the day. Advanced Micro Devices rose 0.6%.'),
      p('Chipmakers have been volatile ahead of legislation that would impose stronger curbs on Chinese access to advanced U.S. chips and chipmaking equipment. The measure, which Congress approved, is set to take effect Friday.'),
      h('Retailers buck the trend'),
      p('Discount and retail chains were bright spots. Dollar Tree climbed 4.3%, Target rose 2.7% and Best Buy gained 2.5%. Seven of the 11 S&P 500 sectors closed lower, with communication services the weakest and consumer staples the strongest.'),
      p('In commodities, Brent crude, the international benchmark, fell 0.7% to settle at $90.15 a barrel. It remains well above its $72 level before the United States and Israel attacked Iran in February. The yield on the 10-year Treasury edged down to 5.03% from 5.04%.'),
      p('Trading volume was light in a holiday-shortened week. Investors are waiting for minutes from the Federal Reserve’s December meeting, due Wednesday, after the central bank raised interest rates and signaled more tightening could follow. Wall Street expects another rate increase in January. Markets will be closed Friday for New Year’s Day.'),
    ],
    sources: [
      {
        publisher: 'Associated Press',
        title: 'US stocks slip following US strikes on Cuba, pullback in Big Tech stocks',
        url: 'https://apnews.com/article/stocks-markets-ai-trump-oil-a810c9f2147ee8a8e9b1cfc45771f3fe',
        publishedAt: '2026-12-28T16:42:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'Barchart',
        title: 'How major US stock indexes fared Monday 12/28/2026',
        url: 'https://www.barchart.com/story/news/9458199/how-major-us-stock-indexes-fared-monday-12-28-2026',
        publishedAt: '2026-12-28T16:30:00-05:00',
      },
      {
        publisher: 'Yahoo Finance',
        title: 'US stocks slip following US strikes on Cuba, pullback in Big Tech stocks',
        url: 'https://finance.yahoo.com/markets/stocks/articles/us-stocks-slip-following-us-214226356.html',
        publishedAt: '2026-12-28T16:42:00-05:00',
      },
    ],
    image: aiImage(
      `${IMG}/04-markets.jpg`,
      'The columns of a neoclassical stock exchange facade and an American flag are seen through a rain-streaked window reflecting market screens.',
      'Wall Street on a gray winter afternoon. The image is an editorial illustration, not a photograph of the trading session.',
      'Editorial illustration of Wall Street on a gray winter afternoon: neoclassical stock exchange facade with columns and an American flag, seen through a rain-streaked window with reflections of glowing market screens, blurred pedestrians with umbrellas.',
    ),
    factCheck: { score: 0.98, claimsChecked: 27 },
    createdAt: CREATED,
  }),

  makeStory({
    id: 'story-2026-12-28-05',
    editionId: EDITION_ID,
    rank: 5,
    headline: 'California Extends Genetic Privacy Protections to Life and Disability Insurance',
    dek: 'A state law taking effect Jan. 1 bars insurers from using DNA data in underwriting, closing a gap in federal protections and renewing a national debate over genetic privacy.',
    kicker: 'Health & Science',
    category: 'Health & Science',
    tags: ['Genetic privacy', 'California', 'Insurance', 'GINA', 'Health policy'],
    summary:
      'California’s Safeguarding Genetic Information Act takes effect Jan. 1, barring life, long-term care and disability insurers from using DNA data in underwriting. It is the second state to close a federal loophole.',
    blocks: [
      p('California will ring in the new year with one of the most significant expansions of genetic privacy in a generation: starting Jan. 1, life, long-term care and non-health disability insurers in the state may no longer use DNA data in underwriting decisions.'),
      p('The Safeguarding Genetic Information Act, passed in September, makes California the second state after Florida to close a major loophole left by the federal Genetic Information Nondiscrimination Act of 2008. GINA bars employers and health insurers from discriminating on the basis of genetic information, but it does not cover life, long-term care or disability insurance, or housing and mortgage lending.'),
      h('A promise left to the states'),
      p('Sharon Terry, president of the advocacy group Genetic Alliance and one of the architects of GINA, told STAT that excluding life and disability insurers was the compromise needed to pass the federal law. “We felt it was a floor,” she said, assuming states would go further. But after Florida acted in 2020, similar bills elsewhere stalled or were watered down, according to Anya Prince, a health and genetic privacy researcher at the University of Iowa College of Law.'),
      p('Most states still allow life insurers to use genetic information that appears in an applicant’s medical records. Some require consent, but Prince said that offers limited protection because refusing consent can lead an insurer to reject an application.'),
      h('Insurers push back'),
      p('The American Council of Life Insurers opposed the California measure. John Mangan, the group’s vice president and deputy of state relations, told STAT that the law restricts access to relevant medical information and could make coverage more expensive and less accessible for middle-income families. He noted that once a life, long-term care or disability policy is issued, its price cannot be changed based on new health information.'),
      p('The National Conference of Insurance Legislators adopted a model act this year that allows insurers to use medical records and requires consent in some circumstances. The life insurance industry supports that approach.'),
      h('Why now'),
      p('The debate is sharpening as genetic testing becomes routine in cancer care and chronic disease screening. Doctors increasingly order polygenic risk scores for conditions such as diabetes, Alzheimer’s and heart disease, and new blood tests can detect tumor DNA. Newborn sequencing programs could put genetic data in millions of medical records from birth.'),
      p('Prince said she expects a wave of state legislation next year, with lawmakers choosing between the industry-backed model and the stronger California and Florida approach. For now, what an insurer can learn from a person’s DNA depends heavily on where that person lives.'),
    ],
    sources: [
      {
        publisher: 'STAT News',
        title: 'California extends genetic privacy protections to life and disability insurance on Jan. 1',
        url: 'https://www.statnews.com/2026/12/28/california-safeguarding-genetic-information-act-closes-federal-loophole',
        publishedAt: '2026-12-28T05:00:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'University of Iowa College of Law',
        title: 'Genetic Privacy Legislative Tracker',
        url: 'https://geneticprivacy.lib.uiowa.edu/index.html',
        role: 'reference',
      },
      {
        publisher: 'NCOIL',
        title: 'Genetic Testing Model Act (adopted April 2026)',
        url: 'https://ncoil.org/wp-content/uploads/2025/10/NCOIL-Genetic-Testing-Model-Adopted-April-2026.pdf',
        role: 'reference',
      },
    ],
    image: aiImage(
      `${IMG}/05-genetics.jpg`,
      'A glass model of a DNA double helix sits on a dark desk beside an open insurance file folder and a fountain pen.',
      'DNA data and the insurance file: the frontier of genetic privacy. Editorial illustration; no real applicant’s information is depicted.',
      'Editorial still life: glass DNA double helix model on a dark walnut desk beside an open manila insurance folder and a silver fountain pen, soft window light, shallow depth of field, muted neutrals, no readable text.',
    ),
    factCheck: { score: 0.96, claimsChecked: 21 },
    createdAt: CREATED,
  }),

  makeStory({
    id: 'story-2026-12-28-06',
    editionId: EDITION_ID,
    rank: 6,
    headline: 'Botched Executions and a Historic Firing Squad Test the Death Penalty’s Machinery',
    dek: 'From halted lethal injections in Tennessee to the military’s first firing squad execution since 1945, 2026 exposed deepening strains in capital punishment as public support fell to a record low.',
    kicker: 'Justice & Society',
    category: 'Justice',
    tags: ['Death penalty', 'Supreme Court', 'Military justice', 'California'],
    summary:
      'Three attempted executions were widely seen as botched in 2026, and the U.S. military carried out its first firing squad execution since 1945. Gallup found death penalty support below 50% for the first time since 1971.',
    blocks: [
      p('The year in American capital punishment was defined as much by the executions that went wrong as by those that were carried out.'),
      p('States conducted 42 executions in 2026, more than half of them in Florida, according to NPR. Yet three attempted executions were widely regarded as botched after prison staff struggled for long periods to place intravenous lines, and the U.S. military carried out its first firing squad execution in more than eight decades.'),
      h('Three troubled executions'),
      p('In Tennessee on Sept. 30, Christa Pike became the first person known to survive a lethal injection attempt. Witness Catherine Sweeney, a reporter for WPLN News, told NPR that Pike said she felt as though her vein were about to burst as staff tried repeatedly to insert an IV. Pike, convicted of murder in 1996, remains in prison.'),
      p('On May 21, Tennessee staff spent more than an hour trying to insert an IV into Tony Carruthers’ arms and feet before the execution was halted, according to his lawyer. In Texas on Nov. 19, witnesses said Reinaldo Dennes screamed as staff took more than an hour to place his IV lines before he was executed. Prisons in both states said they believed protocols were followed. Tennessee Gov. Bill Lee called off the state’s remaining executions for the year and ordered a review.'),
      h('A firing squad at Fort Hood'),
      p('On Dec. 5, former Army Maj. Nidal Hasan was executed by a 14-soldier firing squad at Fort Hood, with four soldiers firing live rounds. Hasan was convicted in 2013 of killing 13 people at the Army base. It was the first military firing squad execution since 1945. The Pentagon had considered livestreaming the execution, a plan that drew condemnation from retired officers and the public before Trump dropped it. Hasan’s request for a stay to pursue a federal appeal was denied by the Supreme Court.'),
      h('Clemency in California'),
      p('In November, Gov. Gavin Newsom announced plans to commute the sentences of all 548 people on California’s death row, the largest such action in U.S. history. “I firmly believe that state-sanctioned killing is incompatible with California’s values,” Newsom wrote. Some prosecutors, victims’ families and political leaders opposed the move. The commutations are not final, and those for prisoners with more than one felony require approval from the California Supreme Court.'),
      p('Meanwhile, a Gallup poll found support for the death penalty had fallen below 50% for the first time since 1971. The shift has not ended executions, but it has intensified the debate over how, and whether, states can carry them out.'),
    ],
    sources: [
      {
        publisher: 'NPR',
        title: 'Death penalty in 2026 had botched executions, a firing squad',
        url: 'https://www.npr.org/2026/12/28/nx-s1-6088104/death-penalty-2026-year-executions',
        publishedAt: '2026-12-28T05:00:00-05:00',
        role: 'primary',
      },
      {
        publisher: 'Gallup',
        title: 'Death Penalty Support Drops Below Majority Level',
        url: 'https://news.gallup.com/poll/716483/death-penalty-support-drops-below-majority-level.aspx',
        role: 'supporting',
      },
    ],
    image: aiImage(
      `${IMG}/06-justice.jpg`,
      'A prison guard tower and coils of razor wire are silhouetted against a pale winter dusk sky, with a single candle glowing at the base of the fence.',
      'A guard tower at dusk. The image is an editorial illustration about capital punishment, not a photograph of a prison or execution site.',
      'Somber editorial illustration: lone prison guard tower and coils of razor wire silhouetted against a pale winter dusk sky, long shadows across an empty frosty field, a single candle glowing at the fence; charcoal and slate with faint amber, no people.',
    ),
    factCheck: { score: 0.95, claimsChecked: 22 },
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
    feedsChecked: 34,
    candidates: 287,
    publishers: 19,
    selected: stories.map((story) => ({
      headline: story.headline,
      category: story.category,
      score: 0.94 - (story.rank - 1) * 0.045,
    })),
    images: 6,
    words,
  }),
);

export const edition20261228: Edition = makeEdition({
  id: EDITION_ID,
  date: DATE,
  issue: 89,
  headline: 'U.S. Strikes Havana Naval Shipyard as Standoff With Cuba Escalates',
  subheadline:
    'Nor’easter cuts power and grounds flights · Singapore charges Megaspeed over Nvidia servers · Wall Street slips · California expands genetic privacy',
  editorNote:
    'Six stories shaping America this Monday, chosen for consequence rather than clicks. The edition leads with the U.S. strike on Cuba and follows the storm, the AI-chip inquiry, the markets, a new genetic-privacy shield and a reckoning over capital punishment. Every article is reported from named sources; every illustration is labeled.',
  publishedAt: PUBLISHED,
  stories,
  runs,
  generationMs: 526_000,
});
