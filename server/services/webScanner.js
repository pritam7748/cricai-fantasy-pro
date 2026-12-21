import { TEAM_CATALOG, TEAM_CODES } from '../data/teamSquads.js';
import { translateBatchEnToBn } from './translator.js';

const decodeEntities = (str = '') =>
  str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();

const parseRssItems = (xml = '') => {
  const items = [];
  const matches = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);
  for (const m of matches) {
    const block = m[1];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
    const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
    const title = decodeEntities(titleMatch?.[1] || '');
    const link = decodeEntities(linkMatch?.[1] || '');
    const pubDate = decodeEntities(pubMatch?.[1] || '');
    if (title) items.push({ title, link, pubDate });
  }
  return items;
};

const safeFetchText = async (url, timeoutMs = 10000) => {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': 'Mozilla/5.0',
      Accept: 'application/rss+xml, application/xml, text/xml, */*',
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
};

const detectFormat = (text = '', league = 'INTL') => {
  if (league === 'IPL' || league === 'BBL') return 'T20';
  const t = text.toLowerCase();
  if (/\bt20i\b|\bt20\b|twenty20|big bash|bbl|ipl/.test(t)) return 'T20I';
  if (/\bodi\b|one[- ]day/.test(t)) return 'ODI';
  if (/\btest\b|\btests\b|second test|first test|third test/.test(t)) return 'TEST';
  return 'ODI';
};

// Build alias lookup across ALL International, IPL, and BBL teams
const ALIAS_LIST = [];
for (const team of Object.values(TEAM_CATALOG)) {
  for (const alias of team.aliases) {
    const clean = alias.trim().toLowerCase();
    if (clean.length >= 2) {
      ALIAS_LIST.push({ alias: clean, code: team.code, league: team.league || 'INTL' });
    }
  }
}
ALIAS_LIST.sort((a, b) => b.alias.length - a.alias.length);

const extractTeamPair = (title = '') => {
  const lower = ` ${title.toLowerCase()} `;
  if (/\bwomen\b|\bwbbl\b|\bwpl\b|\bunder-19\b|\bu19\b|\bindia a\b|\baustralia a\b/.test(lower)) {
    return null;
  }

  // Prefer matching within the same league (IPL vs IPL, BBL vs BBL, INTL vs INTL)
  const found = [];
  for (const entry of ALIAS_LIST) {
    const escaped = entry.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`);
    const m = lower.match(re);
    if (m && m.index !== undefined && !found.some((f) => f.code === entry.code)) {
      found.push({ code: entry.code, league: entry.league, idx: m.index });
    }
  }

  found.sort((x, y) => x.idx - y.idx);
  for (const leagueGroup of ['IPL', 'BBL', 'INTL']) {
    const same = found.filter((f) => f.league === leagueGroup);
    if (same.length >= 2) {
      return { pair: [same[0].code, same[1].code], league: leagueGroup };
    }
  }
  return null;
};

const inferVenueForPair = (teamA, teamB, format, league) => {
  const venueByHost = {
    IND: { en: 'Wankhede Stadium, Mumbai', bn: 'ওয়াংখেড়ে স্টেডিয়াম, মুম্বাই', pitch: 'batting' },
    AUS: { en: 'MCG, Melbourne', bn: 'এমসিজি, মেলবোর্ন', pitch: 'pace' },
    ENG: { en: "Lord's, London", bn: 'লর্ডস, লন্ডন', pitch: 'pace' },
    NZ: { en: 'Hagley Oval, Christchurch', bn: 'হ্যাগলি ওভাল, ক্রাইস্টচার্চ', pitch: 'pace' },
    SA: { en: 'Wanderers, Johannesburg', bn: 'ওয়ান্ডারার্স, জোহানেসবার্গ', pitch: 'pace' },
    PAK: { en: 'Gaddafi Stadium, Lahore', bn: 'গাদ্দাফি স্টেডিয়াম, লাহোর', pitch: 'batting' },
    BAN: { en: 'Sher-e-Bangla, Mirpur', bn: 'শেরেবাংলা, মিরপুর', pitch: 'spin' },
    SL: { en: 'R. Premadasa, Colombo', bn: 'আর. প্রেমাদাসা, কলম্বো', pitch: 'spin' },
    WI: { en: 'Kensington Oval, Barbados', bn: 'কেনসিংটন ওভাল, বার্বাডোস', pitch: 'balanced' },
    AFG: { en: 'Sharjah Cricket Stadium', bn: 'শারজাহ ক্রিকেট স্টেডিয়াম', pitch: 'spin' },
    // IPL venues
    MI: { en: 'Wankhede Stadium, Mumbai', bn: 'ওয়াংখেড়ে স্টেডিয়াম, মুম্বাই', pitch: 'batting' },
    CSK: { en: 'Chepauk, Chennai', bn: 'চিপক স্টেডিয়াম, চেন্নাই', pitch: 'spin' },
    KKR: { en: 'Eden Gardens, Kolkata', bn: 'ইডেন গার্ডেনস, কলকাতা', pitch: 'batting' },
    RCB: { en: 'Chinnaswamy, Bengaluru', bn: 'চিন্নাস্বামী, বেঙ্গালুরু', pitch: 'batting' },
    SRH: { en: 'Uppal Stadium, Hyderabad', bn: 'উপ্পল স্টেডিয়াম, হায়দরাবাদ', pitch: 'batting' },
    // BBL venues
    SYS: { en: 'SCG, Sydney', bn: 'এসসিজি, সিডনি', pitch: 'balanced' },
    SYT: { en: 'ENGIE Stadium, Sydney', bn: 'সিডনি শো-গ্রাউন্ড', pitch: 'balanced' },
    PRS: { en: 'Optus Stadium, Perth', bn: 'অপটাস স্টেডিয়াম, পার্থ', pitch: 'pace' },
    BRH: { en: 'The Gabba, Brisbane', bn: 'গাব্বা, ব্রিসবেন', pitch: 'pace' },
  };
  const v = venueByHost[teamA] || venueByHost[teamB] || venueByHost.IND;
  return {
    name: { en: v.en, bn: v.bn },
    pitchType: v.pitch,
    parScore:
      league === 'IPL' || format === 'T20' || format === 'T20I'
        ? v.pitch === 'batting'
          ? '188 - 212'
          : v.pitch === 'spin'
            ? '152 - 170'
            : '168 - 186'
        : format === 'ODI'
          ? v.pitch === 'batting'
            ? '295 - 325'
            : v.pitch === 'spin'
              ? '235 - 260'
              : '265 - 290'
          : '310 - 360 (1st Inn)',
  };
};

// Ensures INTL, IPL & BBL fixtures are always represented
const CURATED_UPCOMING = [
  // INTL
  { a: 'IND', b: 'SL', league: 'INTL', format: 'ODI', label: '2nd ODI' },
  { a: 'AUS', b: 'NZ', league: 'INTL', format: 'TEST', label: '2nd Test' },
  { a: 'BAN', b: 'ENG', league: 'INTL', format: 'T20I', label: '1st T20I' },
  { a: 'PAK', b: 'SA', league: 'INTL', format: 'ODI', label: '3rd ODI' },
  // IPL
  { a: 'MI', b: 'CSK', league: 'IPL', format: 'T20', label: 'El Clásico • IPL' },
  { a: 'KKR', b: 'RCB', league: 'IPL', format: 'T20', label: 'IPL Match' },
  { a: 'SRH', b: 'MI', league: 'IPL', format: 'T20', label: 'IPL Match' },
  // BBL
  { a: 'SYS', b: 'SYT', league: 'BBL', format: 'T20', label: 'Sydney Smash • BBL' },
  { a: 'PRS', b: 'BRH', league: 'BBL', format: 'T20', label: 'BBL Clash' },
];

export async function scanUpcomingMatches() {
  const startedAt = Date.now();
  const sourcesChecked = [];
  const rawHeadlines = [];

  const feeds = [
    {
      name: 'Google News INTL',
      url: 'https://news.google.com/rss/search?q=cricket+vs+T20+OR+ODI+OR+Test+preview+when:7d&hl=en-IN&gl=IN&ceid=IN:en',
    },
    {
      name: 'Google News IPL',
      url: 'https://news.google.com/rss/search?q=IPL+match+vs+Mumbai+OR+Chennai+OR+Kolkata+OR+RCB+OR+SRH+when:14d&hl=en-IN&gl=IN&ceid=IN:en',
    },
    {
      name: 'Google News BBL',
      url: 'https://news.google.com/rss/search?q=BBL+Big+Bash+Sixers+OR+Thunder+OR+Scorchers+OR+Heat+when:14d&hl=en-AU&gl=AU&ceid=AU:en',
    },
    {
      name: 'BBC Sport Cricket',
      url: 'https://feeds.bbci.co.uk/sport/cricket/rss.xml',
    },
    {
      name: 'ESPNcricinfo RSS',
      url: 'https://www.espncricinfo.com/rss/content/story/feeds/0.xml',
    },
  ];

  await Promise.all(
    feeds.map(async (feed) => {
      try {
        const xml = await safeFetchText(feed.url, 9500);
        const items = parseRssItems(xml).slice(0, 18);
        sourcesChecked.push({ name: feed.name, ok: true, count: items.length });
        items.forEach((it) => rawHeadlines.push({ ...it, source: feed.name }));
      } catch (err) {
        sourcesChecked.push({ name: feed.name, ok: false, error: err.message, count: 0 });
      }
    })
  );

  const fixtureMap = new Map();

  for (const item of rawHeadlines) {
    const extracted = extractTeamPair(item.title);
    if (!extracted) continue;
    const { pair, league } = extracted;
    const [a, b] = pair;
    const sortedKey = `${league}:${[a, b].sort().join('-')}`;
    const format = detectFormat(item.title, league);

    if (!fixtureMap.has(sortedKey)) {
      const venue = inferVenueForPair(a, b, format, league);
      fixtureMap.set(sortedKey, {
        id: `${a.toLowerCase()}-vs-${b.toLowerCase()}-${format.toLowerCase()}`,
        league,
        teamACode: a,
        teamBCode: b,
        teamA: {
          code: a,
          name: TEAM_CATALOG[a].name,
          color: TEAM_CATALOG[a].color,
          accent: TEAM_CATALOG[a].accent,
        },
        teamB: {
          code: b,
          name: TEAM_CATALOG[b].name,
          color: TEAM_CATALOG[b].color,
          accent: TEAM_CATALOG[b].accent,
        },
        format,
        matchLabel: {
          en: `${league} • ${format}`,
          bn: `${league} • ${format}`,
        },
        venue: venue.name,
        pitchType: venue.pitchType,
        parScore: venue.parScore,
        sourceType: 'live-web',
        sourceName: item.source,
        headline: item.title,
        headlineUrl: item.link,
        pubDate: item.pubDate || new Date().toISOString(),
        relatedNews: [{ title: item.title, url: item.link, source: item.source }],
      });
    }
  }

  for (const cur of CURATED_UPCOMING) {
    const sortedKey = `${cur.league}:${[cur.a, cur.b].sort().join('-')}`;
    if (fixtureMap.has(sortedKey)) continue;
    const venue = inferVenueForPair(cur.a, cur.b, cur.format, cur.league);
    fixtureMap.set(sortedKey, {
      id: `${cur.a.toLowerCase()}-vs-${cur.b.toLowerCase()}-${cur.format.toLowerCase()}`,
      league: cur.league,
      teamACode: cur.a,
      teamBCode: cur.b,
      teamA: {
        code: cur.a,
        name: TEAM_CATALOG[cur.a].name,
        color: TEAM_CATALOG[cur.a].color,
        accent: TEAM_CATALOG[cur.a].accent,
      },
      teamB: {
        code: cur.b,
        name: TEAM_CATALOG[cur.b].name,
        color: TEAM_CATALOG[cur.b].color,
        accent: TEAM_CATALOG[cur.b].accent,
      },
      format: cur.format,
      matchLabel: {
        en: `${cur.league} • ${cur.label}`,
        bn: `${cur.league} • ${cur.label}`,
      },
      venue: venue.name,
      pitchType: venue.pitchType,
      parScore: venue.parScore,
      sourceType: 'curated',
      sourceName: 'Schedule Pool',
      headline: `${TEAM_CATALOG[cur.a].name.en} vs ${TEAM_CATALOG[cur.b].name.en} — ${cur.label}`,
      headlineUrl: '',
      pubDate: new Date().toISOString(),
      relatedNews: [],
    });
  }

  const matches = Array.from(fixtureMap.values());

  return {
    scannedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    sourcesChecked,
    totalHeadlinesScanned: rawHeadlines.length,
    liveWebMatchesCount: matches.filter((m) => m.sourceType === 'live-web').length,
    matches,
    availableTeams: TEAM_CODES,
    leagues: ['INTL', 'IPL', 'BBL'],
  };
}

export async function fetchMatchWebIntel(teamACode, teamBCode, allPlayers) {
  const teamA = TEAM_CATALOG[teamACode];
  const teamB = TEAM_CATALOG[teamBCode];
  if (!teamA || !teamB) {
    return { headlines: [], playerSignals: {}, pitchHint: null };
  }

  const leagueWord = teamA.league === 'IPL' ? 'IPL' : teamA.league === 'BBL' ? 'BBL Big Bash' : 'cricket';
  const query = encodeURIComponent(
    `${teamA.name.en} ${teamB.name.en} ${leagueWord} preview OR pitch OR injury OR squad`
  );
  const urls = [
    {
      name: 'Google News',
      url: `https://news.google.com/rss/search?q=${query}&hl=en-IN&gl=IN&ceid=IN:en`,
    },
    {
      name: 'ESPNcricinfo',
      url: 'https://www.espncricinfo.com/rss/content/story/feeds/0.xml',
    },
  ];

  const headlines = [];
  await Promise.all(
    urls.map(async (src) => {
      try {
        const xml = await safeFetchText(src.url, 9500);
        const items = parseRssItems(xml).slice(0, 15);
        for (const it of items) {
          const lower = it.title.toLowerCase();
          if (
            src.name === 'Google News' ||
            lower.includes(teamA.name.en.toLowerCase()) ||
            lower.includes(teamB.name.en.toLowerCase())
          ) {
            headlines.push({
              title: it.title,
              url: it.link,
              source: src.name,
              pubDate: it.pubDate,
            });
          }
        }
      } catch {
        // Ignore single source timeout gracefully
      }
    })
  );

  const uniqueHeadlines = [];
  for (const h of headlines) {
    if (!uniqueHeadlines.some((u) => u.title === h.title)) {
      uniqueHeadlines.push(h);
    }
  }

  const playerSignals = {};
  const combinedText = uniqueHeadlines.map((h) => h.title.toLowerCase()).join(' | ');

  for (const p of allPlayers) {
    const key = p.surname.toLowerCase();
    if (key.length < 4) continue;
    const matchedLine = uniqueHeadlines.find((h) =>
      h.title.toLowerCase().includes(key)
    );
    if (!matchedLine) continue;
    const t = matchedLine.title.toLowerCase();

    if (/injur|scan|ruled out|doubt|miss|rested|strain|niggle|blow/.test(t)) {
      playerSignals[p.id] = {
        type: 'injury',
        headline: matchedLine.title,
        source: matchedLine.source,
        delta: -12,
      };
    } else if (/ton|century|fifty|hundred|five-for|hat-trick|break through|dominant|star|form|win|potm/.test(t)) {
      playerSignals[p.id] = {
        type: 'hot',
        headline: matchedLine.title,
        source: matchedLine.source,
        delta: 7,
      };
    }
  }

  let pitchHint = null;
  if (/spin|turn|dust|dry/.test(combinedText)) pitchHint = 'spin';
  else if (/pace|seam|bounce|green|swing/.test(combinedText)) pitchHint = 'pace';
  else if (/flat|batting paradise|high[- ]scoring|run[- ]fest/.test(combinedText)) pitchHint = 'batting';

  const topHeadlines = uniqueHeadlines.slice(0, 8);
  const bnTitles = await translateBatchEnToBn(topHeadlines.map((h) => h.title));
  const localizedHeadlines = topHeadlines.map((h, i) => ({
    ...h,
    titleBn: bnTitles[i] || h.title,
  }));

  // Map translated headlines into playerSignals too
  const titleBnMap = new Map(localizedHeadlines.map((h) => [h.title, h.titleBn]));
  for (const sig of Object.values(playerSignals)) {
    sig.headlineBn = titleBnMap.get(sig.headline) || sig.headline;
  }

  return {
    headlines: localizedHeadlines,
    playerSignals,
    pitchHint,
  };
}
