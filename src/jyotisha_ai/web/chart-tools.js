// Chart tools for Puja & Tools: Kundli matching by name, KP star & sub lords, planet strength (simplified Shadbala),
// Varshphal (annual chart) and Prashna (question chart). Registers into window.JyotishaTools; en/te/hi copy.
(function (root) {
  'use strict';
  const tools = root.JyotishaTools || (typeof require === 'function' ? require('./tools.js') : null);
  if (!tools) return;
  const { tool, pick, fill } = tools;
  const { field, select, input, list, needKundli } = tools.helpers;
  const fun = () => root.JyotishaFunTools || (typeof require === 'function' ? require('./fun-tools.js') : null);
  const PLANETS7 = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
  const PLANETS9 = [...PLANETS7, 'Rahu', 'Ketu'];
  const button = (ctx, text, cls = 'cute-btn') => { const node = ctx.el('button', cls, text); node.type = 'button'; return node; };

  /* ---------------- Kundli matching by name ---------------- */
  const NAME_MATCH = {
    en: { sub: 'Guna Milan from the first sound of two names', boy: 'Boy’s name', girl: 'Girl’s name', go: 'Match', star: '{name}: {star} pada {pada} (sound “{sound}”), {sign}', noStar: 'Could not read a star from “{name}”. Try writing it in English, Telugu or Hindi letters.',
      score: '{total} / 36 gunas', verdicts: { excellent: 'Excellent match', good: 'Good match', average: 'Average match', low: 'Low match' }, nadi: '⚠️ Nadi dosha (same Nadi)', bhakoot: '⚠️ Bhakoot dosha',
      kootas: { varna: 'Varna', vashya: 'Vashya', tara: 'Tara', yoni: 'Yoni', maitri: 'Graha Maitri', gana: 'Gana', bhakoot: 'Bhakoot', nadi: 'Nadi' },
      note: 'Name matching is used when birth times are not known. It is a rough guide; with birth details, use full Kundli matching.', full: 'Full Kundli matching' },
    te: { sub: 'ఇద్దరి పేర్ల మొదటి అక్షరం నుంచి గుణ మేళనం', boy: 'అబ్బాయి పేరు', girl: 'అమ్మాయి పేరు', go: 'పొంతన చూడండి', star: '{name}: {star} {pada}వ పాదం (“{sound}” అక్షరం), {sign}', noStar: '“{name}” నుంచి నక్షత్రం తెలియలేదు. తెలుగు, హిందీ లేదా ఇంగ్లీష్ అక్షరాల్లో రాసి చూడండి.',
      score: '36కి {total} గుణాలు', verdicts: { excellent: 'చాలా మంచి పొంతన', good: 'మంచి పొంతన', average: 'సాధారణ పొంతన', low: 'తక్కువ పొంతన' }, nadi: '⚠️ నాడీ దోషం (ఒకే నాడి)', bhakoot: '⚠️ భకూట దోషం',
      kootas: { varna: 'వర్ణ', vashya: 'వశ్య', tara: 'తార', yoni: 'యోని', maitri: 'గ్రహ మైత్రి', gana: 'గణ', bhakoot: 'భకూట', nadi: 'నాడి' },
      note: 'పుట్టిన సమయాలు తెలియనప్పుడు పేరు బలం చూస్తారు. ఇది సుమారు అంచనా; పుట్టిన వివరాలు ఉంటే పూర్తి జాతక పొంతన చూడండి.', full: 'పూర్తి జాతక పొంతన' },
    hi: { sub: 'दो नामों के पहले अक्षर से गुण मिलान', boy: 'लड़के का नाम', girl: 'लड़की का नाम', go: 'मिलान करें', star: '{name}: {star} चरण {pada} (“{sound}” अक्षर), {sign}', noStar: '“{name}” से नक्षत्र नहीं मिला। हिंदी, तेलुगु या अंग्रेज़ी अक्षरों में लिखकर देखिए।',
      score: '36 में से {total} गुण', verdicts: { excellent: 'बहुत अच्छा मिलान', good: 'अच्छा मिलान', average: 'सामान्य मिलान', low: 'कम मिलान' }, nadi: '⚠️ नाड़ी दोष (एक ही नाड़ी)', bhakoot: '⚠️ भकूट दोष',
      kootas: { varna: 'वर्ण', vashya: 'वश्य', tara: 'तारा', yoni: 'योनि', maitri: 'ग्रह मैत्री', gana: 'गण', bhakoot: 'भकूट', nadi: 'नाड़ी' },
      note: 'जन्म समय न पता हो तो नाम से मिलान करते हैं। यह मोटा अंदाज़ा है; जन्म विवरण हों तो पूरी कुंडली मिलान कीजिए।', full: 'पूरी कुंडली मिलान' },
  };
  const NAK = 360 / 27;
  // Middle of the star pada as the Moon's longitude for the Guna Milan tables.
  const padaMoon = star => (star.nakshatra - 1) * NAK + (star.pada - 0.5) * (NAK / 4);
  function nameMatch(boy, girl, matchUI) {
    const lib = fun(), a = lib && lib.starFromName(boy), b = lib && lib.starFromName(girl);
    if (!a || !b || !matchUI) return { boy: a, girl: b, result: null };
    return { boy: a, girl: b, result: matchUI.gunaMilan(padaMoon(a), padaMoon(b)) };
  }
  tool({ key: 'namematch', group: 'chart', icon: '💑', title: { en: 'Kundli matching by name', te: 'పేరు బలం (నామ పొంతన)', hi: 'नाम से कुंडली मिलान' }, sub: { en: NAME_MATCH.en.sub, te: NAME_MATCH.te.sub, hi: NAME_MATCH.hi.sub },
    render(host, ctx) {
      const copy = pick(NAME_MATCH, ctx.lang), el = ctx.el, saved = (ctx.load && ctx.load('namematch')) || {};
      const boy = input(ctx, 'text', saved.boy || ''), girl = input(ctx, 'text', saved.girl || ''), go = button(ctx, copy.go), result = el('div', 'tool-result');
      const starName = n => (ctx.names && ctx.names.nakshatraName(n, ctx.lang)) || String(n);
      const show = () => {
        if (!boy.value.trim() || !girl.value.trim()) return;
        if (ctx.save) ctx.save('namematch', { boy: boy.value, girl: girl.value });
        const out = nameMatch(boy.value, girl.value, ctx.matchUI), rows = [];
        for (const [name, star] of [[boy.value, out.boy], [girl.value, out.girl]]) {
          rows.push(el('p', null, star ? fill(copy.star, { name, star: starName(star.nakshatra), pada: String(star.pada), sound: star.sound, sign: ctx.signName(Math.floor(padaMoon(star) / 30) + 1) }) : fill(copy.noStar, { name })));
        }
        if (out.result) {
          const r = out.result, table = el('div', 'tool-table');
          for (const koota of r.kootas) { const row = el('div', 'tool-row'); row.append(el('b', null, copy.kootas[koota.key]), el('span', null, `${koota.points} / ${koota.max}`)); table.appendChild(row); }
          rows.push(el('h3', 'tool-big', `${fill(copy.score, { total: String(r.total) })} · ${copy.verdicts[r.verdict]}`), table);
          if (r.nadiDosha) rows.push(el('p', 'tool-warn', copy.nadi));
          if (r.bhakootDosha) rows.push(el('p', 'tool-warn', copy.bhakoot));
        }
        result.replaceChildren(...rows);
      };
      go.addEventListener('click', show);
      const full = button(ctx, copy.full, 'cute-btn soft'); full.addEventListener('click', () => ctx.openMatch && ctx.openMatch());
      host.append(el('p', 'muted-note', copy.sub), field(ctx, `👦 ${copy.boy}`, boy), field(ctx, `👧 ${copy.girl}`, girl), go, result, el('p', 'special-optional', copy.note), full);
      show();
    } });

  /* ---------------- KP: star lord, sub lord, sub-sub lord ---------------- */
  const DASHA = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];
  const YEARS = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 };
  const SIGN_LORD = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
  // Split a span into the nine Vimshottari parts starting from ``first``; return the lord holding ``offset`` and its inner offset.
  function splitSpan(first, width, offset) {
    let index = DASHA.indexOf(first);
    for (let step = 0; step < 9; step += 1) {
      const lord = DASHA[(index + step) % 9], part = width * YEARS[lord] / 120;
      if (offset < part || step === 8) return { lord, offset: Math.min(offset, part), width: part };
      offset -= part;
    }
    return null;
  }
  function kpLords(longitude) {
    const lon = ((Number(longitude) % 360) + 360) % 360;
    const star = DASHA[Math.floor(lon / NAK) % 9];
    const sub = splitSpan(star, NAK, lon % NAK), subSub = splitSpan(sub.lord, sub.width, sub.offset);
    return { sign: SIGN_LORD[Math.floor(lon / 30)], star, sub: sub.lord, subSub: subSub.lord };
  }
  const KP = {
    en: { sub: 'Sign lord, star lord, sub lord and sub-sub lord of each planet (Krishnamurti Paddhati)', head: ['Planet', 'Sign', 'Star', 'Sub', 'Sub-sub'], lagna: 'Lagna',
      note: 'KP gives most weight to the sub lord: it decides whether the planet’s promise is fulfilled. Calculated on Lahiri positions (KP ayanamsha is a few minutes different) with whole-sign houses; KP house cusps (Placidus) are not used here.' },
    te: { sub: 'ప్రతి గ్రహానికి రాశ్యాధిపతి, నక్షత్రాధిపతి, ఉప అధిపతి, ఉప-ఉప అధిపతి (కృష్ణమూర్తి పద్ధతి)', head: ['గ్రహం', 'రాశి', 'నక్షత్రం', 'ఉప', 'ఉప-ఉప'], lagna: 'లగ్నం',
      note: 'KPలో ఉప అధిపతికే ఎక్కువ ప్రాధాన్యం: గ్రహం ఇచ్చిన మాట నెరవేరుతుందో లేదో అదే చెబుతుంది. లాహిరి స్థానాలతో లెక్కించాం (KP అయనాంశ కొన్ని నిమిషాలు తేడా), సంపూర్ణ రాశి భావాలు; KP భావ సంధులు (ప్లాసిడస్) ఇక్కడ వాడలేదు.' },
    hi: { sub: 'हर ग्रह के राशि स्वामी, नक्षत्र स्वामी, उप स्वामी और उप-उप स्वामी (कृष्णमूर्ति पद्धति)', head: ['ग्रह', 'राशि', 'नक्षत्र', 'उप', 'उप-उप'], lagna: 'लग्न',
      note: 'KP में उप स्वामी सबसे अहम है: वही तय करता है कि ग्रह का वादा पूरा होगा या नहीं। लाहिरी स्थितियों से गणना (KP अयनांश कुछ मिनट अलग), संपूर्ण राशि भाव; KP भाव संधि (प्लासिडस) यहाँ नहीं ली गई।' },
  };
  tool({ key: 'kp', group: 'chart', icon: '🎯', title: { en: 'KP star & sub lords', te: 'KP నక్షత్ర, ఉప అధిపతులు', hi: 'KP नक्षत्र और उप स्वामी' }, sub: { en: 'Krishnamurti Paddhati table from your chart', te: 'మీ జాతకం నుంచి కృష్ణమూర్తి పద్ధతి పట్టిక', hi: 'आपकी कुंडली से कृष्णमूर्ति पद्धति तालिका' },
    render(host, ctx) {
      const copy = pick(KP, ctx.lang), el = ctx.el, details = ctx.details;
      host.appendChild(el('p', 'muted-note', copy.sub));
      if (!details || !details.planets || !details.lagna) { needKundli(host, ctx); return; }
      const table = el('div', 'tool-grid5');
      for (const head of copy.head) table.appendChild(el('b', null, head));
      const rows = [[copy.lagna, details.lagna.sidereal_longitude], ...PLANETS9.filter(p => details.planets[p]).map(p => [ctx.bodyName(p), details.planets[p].sidereal_longitude])];
      for (const [name, lon] of rows) {
        const lords = kpLords(lon);
        table.append(el('span', null, name), ...['sign', 'star', 'sub', 'subSub'].map(key => el('span', key === 'sub' ? 'tool-strong' : null, ctx.bodyName(lords[key]))));
      }
      host.append(table, el('p', 'muted-note', copy.note));
    } });

  /* ---------------- Planet strength (simplified Shadbala) ---------------- */
  const DEEP_EXALT = { Sun: 10, Moon: 33, Mars: 298, Mercury: 165, Jupiter: 95, Venus: 357, Saturn: 200 };
  const NAISARGIKA = { Sun: 60, Moon: 51.43, Venus: 42.86, Jupiter: 34.29, Mercury: 25.71, Mars: 17.14, Saturn: 8.57 };
  const DIG_HOUSE = { Sun: 10, Mars: 10, Jupiter: 1, Mercury: 1, Moon: 4, Venus: 4, Saturn: 7 };
  const FRIENDS = { Sun: [['Moon', 'Mars', 'Jupiter'], ['Venus', 'Saturn']], Moon: [['Sun', 'Mercury'], []], Mars: [['Sun', 'Moon', 'Jupiter'], ['Mercury']],
    Mercury: [['Sun', 'Venus'], ['Moon']], Jupiter: [['Sun', 'Moon', 'Mars'], ['Mercury', 'Venus']], Venus: [['Mercury', 'Saturn'], ['Sun', 'Moon']], Saturn: [['Mercury', 'Venus'], ['Sun', 'Moon', 'Mars']] };
  const arc = (a, b) => { const d = Math.abs((((a - b) % 360) + 360) % 360); return d > 180 ? 360 - d : d; };
  // Main parts of Shadbala in virupas (60 = one rupa): exaltation, sign (own/friend/enemy), direction, natural, paksha and motion.
  function planetStrength(details) {
    if (!details || !details.planets || !details.lagna) return null;
    const lagna = Number(details.lagna.sidereal_longitude), sun = Number(details.planets.Sun.sidereal_longitude), moon = Number(details.planets.Moon.sidereal_longitude);
    const elong = arc(moon, sun);
    const rows = PLANETS7.map(planet => {
      const row = details.planets[planet], lon = Number(row.sidereal_longitude);
      const uchcha = arc(lon, DEEP_EXALT[planet] + 180) / 3;
      const lord = SIGN_LORD[Math.floor(lon / 30)];
      const sign = lord === planet ? 30 : FRIENDS[planet][0].includes(lord) ? 15 : FRIENDS[planet][1].includes(lord) ? 3.75 : 7.5;
      const dig = (180 - arc(lon, lagna + (DIG_HOUSE[planet] - 1) * 30)) / 3;
      const benefic = ['Moon', 'Mercury', 'Jupiter', 'Venus'].includes(planet);
      const paksha = benefic ? elong / 3 : (180 - elong) / 3;
      const motion = ['Sun', 'Moon'].includes(planet) ? 30 : row.retrograde ? 60 : 30;
      const parts = { uchcha, sign, dig, naisargika: NAISARGIKA[planet], paksha, motion };
      const total = Object.values(parts).reduce((sum, value) => sum + value, 0);
      return { planet, parts, total: Math.round(total * 10) / 10 };
    });
    const best = Math.max(...rows.map(row => row.total));
    return rows.map(row => ({ ...row, percent: Math.round(row.total / best * 100) })).sort((a, b) => b.total - a.total);
  }
  const STRENGTH = {
    en: { sub: 'Which planets are strongest in your chart (main parts of Shadbala)', strongest: 'Strongest: {planet}. Its matters come easily to you.', weakest: 'Weakest: {planet}. Its remedy helps most.',
      parts: 'Counted: exaltation, sign, direction (dig bala), natural strength, waxing/waning Moon (paksha) and retrograde motion. Time-based (kala) and aspect (drik) strengths are not included, so read this as a ranking, not full Shadbala in rupas.', remedy: '🪐 Planet remedies' },
    te: { sub: 'మీ జాతకంలో ఏ గ్రహాలు బలంగా ఉన్నాయి (షడ్బలంలో ముఖ్య భాగాలు)', strongest: 'బలమైన గ్రహం: {planet}. దీని విషయాలు మీకు సులువుగా వస్తాయి.', weakest: 'బలహీన గ్రహం: {planet}. దీని పరిహారం ఎక్కువ సహాయం చేస్తుంది.',
      parts: 'లెక్కించినవి: ఉచ్చ బలం, రాశి బలం, దిగ్బలం, నైసర్గిక బలం, పక్ష బలం, వక్ర చేష్టా బలం. కాల బలం, దృగ్బలం ఇందులో లేవు, అందుకే దీన్ని రూపాల్లో పూర్తి షడ్బలంగా కాకుండా వరుస క్రమంగా చూడండి.', remedy: '🪐 గ్రహ పరిహారాలు' },
    hi: { sub: 'आपकी कुंडली में कौन से ग्रह सबसे बली हैं (षड्बल के मुख्य भाग)', strongest: 'सबसे बली: {planet}। इसके विषय आपको आसानी से मिलते हैं।', weakest: 'सबसे निर्बल: {planet}। इसका उपाय सबसे ज़्यादा मदद करेगा।',
      parts: 'गिने गए: उच्च बल, राशि बल, दिग्बल, नैसर्गिक बल, पक्ष बल और वक्री चेष्टा बल। काल बल और दृग्बल शामिल नहीं, इसलिए इसे रूपों में पूरा षड्बल नहीं, क्रम मानिए।', remedy: '🪐 ग्रहों के उपाय' },
  };
  tool({ key: 'shadbala', group: 'chart', icon: '💪', title: { en: 'Planet strength (Shadbala)', te: 'గ్రహ బలం (షడ్బలం)', hi: 'ग्रह बल (षड्बल)' }, sub: { en: STRENGTH.en.sub, te: STRENGTH.te.sub, hi: STRENGTH.hi.sub },
    render(host, ctx) {
      const copy = pick(STRENGTH, ctx.lang), el = ctx.el, rows = planetStrength(ctx.details);
      host.appendChild(el('p', 'muted-note', copy.sub));
      if (!rows) { needKundli(host, ctx); return; }
      const bars = el('div', 'tool-bars');
      for (const row of rows) {
        const line = el('div', 'tool-bar-row'), track = el('div', 'tool-bar'), fillBar = el('i');
        fillBar.style = `width:${row.percent}%`;
        track.appendChild(fillBar);
        line.append(el('b', null, ctx.bodyName(row.planet)), track, el('small', null, `${row.percent}%`));
        bars.appendChild(line);
      }
      host.append(bars, el('p', null, fill(copy.strongest, { planet: ctx.bodyName(rows[0].planet) })), el('p', null, fill(copy.weakest, { planet: ctx.bodyName(rows[rows.length - 1].planet) })),
        el('p', 'muted-note', copy.parts));
      const go = button(ctx, copy.remedy, 'cute-btn soft');
      go.addEventListener('click', () => { tools.openTool('remedies'); if (ctx.rerender) ctx.rerender(); });
      host.appendChild(go);
    } });

  /* ---------------- Varshphal ---------------- */
  const MUNTHA = {
    en: ['Muntha in the 1st: health and confidence rise; a year to start things yourself.', 'Muntha in the 2nd: money and family gain; speak gently.', 'Muntha in the 3rd: courage, short trips and help from siblings.', 'Muntha in the 4th: home matters need care; look after mother’s and your own peace.', 'Muntha in the 5th: children, study and good ideas bring joy.', 'Muntha in the 6th: work hard on health and avoid disputes; enemies lose.', 'Muntha in the 7th: partnerships and marriage need patience; avoid ego clashes.', 'Muntha in the 8th: a careful year: guard health, avoid risks and big loans.', 'Muntha in the 9th: luck, blessings, pilgrimage and help from elders.', 'Muntha in the 10th: rise at work, recognition and new responsibility.', 'Muntha in the 11th: gains, wishes fulfilled and helpful friends.', 'Muntha in the 12th: expenses and travel; give charity and sleep well.'],
    te: ['ముంథా 1వ భావంలో: ఆరోగ్యం, ఆత్మవిశ్వాసం పెరుగుతాయి; స్వయంగా పనులు మొదలుపెట్టే ఏడాది.', 'ముంథా 2వ భావంలో: డబ్బు, కుటుంబ లాభం; మృదువుగా మాట్లాడండి.', 'ముంథా 3వ భావంలో: ధైర్యం, చిన్న ప్రయాణాలు, తోబుట్టువుల సహాయం.', 'ముంథా 4వ భావంలో: ఇంటి విషయాల్లో జాగ్రత్త; అమ్మ, మీ మనశ్శాంతి చూసుకోండి.', 'ముంథా 5వ భావంలో: పిల్లలు, చదువు, మంచి ఆలోచనలు ఆనందం ఇస్తాయి.', 'ముంథా 6వ భావంలో: ఆరోగ్యం కోసం శ్రమించండి, గొడవలు వద్దు; శత్రువులు ఓడిపోతారు.', 'ముంథా 7వ భావంలో: భాగస్వామ్యం, వివాహంలో ఓర్పు కావాలి; అహం వద్దు.', 'ముంథా 8వ భావంలో: జాగ్రత్త ఏడాది: ఆరోగ్యం కాపాడుకోండి, రిస్క్‌లు, పెద్ద అప్పులు వద్దు.', 'ముంథా 9వ భావంలో: అదృష్టం, ఆశీర్వాదాలు, తీర్థయాత్ర, పెద్దల సహాయం.', 'ముంథా 10వ భావంలో: ఉద్యోగంలో ఎదుగుదల, గుర్తింపు, కొత్త బాధ్యత.', 'ముంథా 11వ భావంలో: లాభాలు, కోరికలు నెరవేరడం, సహాయపడే స్నేహితులు.', 'ముంథా 12వ భావంలో: ఖర్చులు, ప్రయాణాలు; దానం చేయండి, బాగా నిద్రపోండి.'],
    hi: ['मुंथा पहले भाव में: स्वास्थ्य और आत्मविश्वास बढ़ता है; खुद काम शुरू करने का साल।', 'मुंथा दूसरे भाव में: धन और परिवार में लाभ; मीठा बोलिए।', 'मुंथा तीसरे भाव में: साहस, छोटी यात्राएँ और भाई-बहनों की मदद।', 'मुंथा चौथे भाव में: घर के मामलों में ध्यान; माँ और अपनी शांति का ख्याल।', 'मुंथा पाँचवें भाव में: संतान, पढ़ाई और अच्छे विचार खुशी देंगे।', 'मुंथा छठे भाव में: सेहत पर मेहनत कीजिए, विवाद से बचिए; शत्रु हारेंगे।', 'मुंथा सातवें भाव में: साझेदारी और विवाह में धैर्य; अहं के टकराव से बचिए।', 'मुंथा आठवें भाव में: सावधानी का साल: सेहत संभालिए, जोखिम और बड़े कर्ज़ से बचिए।', 'मुंथा नौवें भाव में: भाग्य, आशीर्वाद, तीर्थ और बड़ों की मदद।', 'मुंथा दसवें भाव में: काम में तरक्की, पहचान और नई ज़िम्मेदारी।', 'मुंथा ग्यारहवें भाव में: लाभ, इच्छाएँ पूरी और मददगार मित्र।', 'मुंथा बारहवें भाव में: खर्च और यात्राएँ; दान कीजिए, अच्छी नींद लीजिए।'],
  };
  const VARSH = {
    en: { sub: 'Your annual (Tajik) chart: from one birthday to the next', year: 'Year starting on your birthday in', go: 'Show', loading: 'Calculating the annual chart…', failed: 'Could not calculate it. Check the connection and try again.',
      starts: 'Your year begins: {time}', lagna: 'Varsha Lagna: {sign} (lord {lord})', muntha: 'Muntha: {sign}, house {house} (lord {lord})', houses: 'Planets by house this year', house: 'House {n}',
      note: 'Cast for your birth place when the Sun returns to its exact birth position. The year lord (Varshesha) is not chosen here.' },
    te: { sub: 'మీ వార్షిక (తాజిక) చక్రం: ఒక పుట్టినరోజు నుంచి తర్వాతి దాకా', year: 'ఈ సంవత్సరంలో పుట్టినరోజుతో మొదలయ్యే ఏడాది', go: 'చూపించు', loading: 'వార్షిక చక్రం లెక్కిస్తున్నాం…', failed: 'లెక్కించలేకపోయాం. నెట్ చూసి మళ్లీ ప్రయత్నించండి.',
      starts: 'మీ సంవత్సరం మొదలు: {time}', lagna: 'వర్ష లగ్నం: {sign} (అధిపతి {lord})', muntha: 'ముంథా: {sign}, {house}వ భావం (అధిపతి {lord})', houses: 'ఈ ఏడాది భావాల్లో గ్రహాలు', house: '{n}వ భావం',
      note: 'సూర్యుడు పుట్టినప్పటి సరిగ్గా అదే స్థానానికి తిరిగి వచ్చిన క్షణం, మీ పుట్టిన ఊరికి వేసిన చక్రం. వర్షేశుడిని ఇక్కడ ఎంచలేదు.' },
    hi: { sub: 'आपकी वार्षिक (ताजिक) कुंडली: एक जन्मदिन से अगले तक', year: 'इस साल के जन्मदिन से शुरू होने वाला वर्ष', go: 'दिखाएँ', loading: 'वार्षिक कुंडली बना रहे हैं…', failed: 'गणना नहीं हो सकी। इंटरनेट देखकर फिर कोशिश करें।',
      starts: 'आपका वर्ष शुरू: {time}', lagna: 'वर्ष लग्न: {sign} (स्वामी {lord})', muntha: 'मुंथा: {sign}, भाव {house} (स्वामी {lord})', houses: 'इस साल भावों में ग्रह', house: 'भाव {n}',
      note: 'जब सूर्य ठीक जन्म वाली स्थिति में लौटते हैं, उस क्षण आपके जन्म स्थान के लिए बनी कुंडली। वर्षेश यहाँ नहीं चुना गया।' },
  };
  const housesTable = (ctx, planets, label) => {
    const box = ctx.el('div', 'tool-table');
    for (let house = 1; house <= 12; house += 1) {
      const here = PLANETS9.filter(p => planets[p] && planets[p].whole_sign_bhava === house).map(p => ctx.bodyName(p) + (planets[p].retrograde && !['Rahu', 'Ketu'].includes(p) ? ' (R)' : ''));
      if (!here.length) continue;
      const row = ctx.el('div', 'tool-row'); row.append(ctx.el('b', null, fill(label, { n: String(house) })), ctx.el('span', null, here.join(', '))); box.appendChild(row);
    }
    return box;
  };
  tool({ key: 'varshphal', group: 'chart', icon: '📅', title: { en: 'Varshphal (annual chart)', te: 'వర్షఫలం', hi: 'वर्षफल' }, sub: { en: VARSH.en.sub, te: VARSH.te.sub, hi: VARSH.hi.sub },
    render(host, ctx) {
      const copy = pick(VARSH, ctx.lang), el = ctx.el, profile = ctx.profile;
      host.appendChild(el('p', 'muted-note', copy.sub));
      if (!profile || !profile.dob || !ctx.post) { needKundli(host, ctx); return; }
      const thisYear = Number((ctx.todayIso || '').slice(0, 4)) || new Date().getFullYear(), birthYear = Number(profile.dob.slice(0, 4));
      // Before this year's birthday, the running Varshphal started last year.
      const running = (ctx.todayIso || '').slice(5) < profile.dob.slice(5) ? thisYear - 1 : thisYear;
      const years = []; for (let y = Math.max(birthYear + 1, running - 2); y <= Math.min(2099, running + 3); y += 1) years.push([String(y), String(y)]);
      const year = select(ctx, years, String((ctx.load && ctx.load('varshYear')) || running)), result = el('div', 'tool-result');
      const show = () => {
        const chosen = Number(year.value);
        if (ctx.save) ctx.save('varshYear', chosen);
        result.replaceChildren(el('p', 'muted-note', copy.loading));
        Promise.resolve(ctx.post('/api/varshphal', { dob: profile.dob, tob: profile.tob, pob: profile.pob, year: chosen })).then(({ ok, body }) => {
          if (Number(year.value) !== chosen) return;
          const v = ok && body && body.status === 'ok' && body.varshphal;
          if (!v) { result.replaceChildren(el('p', 'muted-note', copy.failed)); return; }
          const muntha = (MUNTHA[ctx.lang] || MUNTHA.en)[v.muntha.house - 1];
          const time = ctx.formatDate ? `${ctx.formatDate(v.moment_local.slice(0, 10))}, ${v.moment_local.slice(11, 16)}` : v.moment_local.replace('T', ' ');
          const head = el('section', 'tool-callout');
          head.append(el('p', null, fill(copy.starts, { time })), el('h3', null, fill(copy.lagna, { sign: ctx.signName(v.lagna.rashi_index), lord: ctx.bodyName(v.lagna.lord) })),
            el('p', null, fill(copy.muntha, { sign: ctx.signName(v.muntha.rashi_index), house: String(v.muntha.house), lord: ctx.bodyName(v.muntha.lord) })), el('p', 'tool-strong', muntha));
          result.replaceChildren(head, el('h4', null, copy.houses), housesTable(ctx, v.planets, copy.house));
        }, () => result.replaceChildren(el('p', 'muted-note', copy.failed)));
      };
      year.addEventListener('change', show);
      host.append(field(ctx, copy.year, year), result, el('p', 'muted-note', copy.note));
      show();
    } });

  /* ---------------- Prashna (question chart) ---------------- */
  const TOPICS = { general: 1, marriage: 7, job: 10, money: 11, health: 6, travel: 9, study: 5, children: 5, property: 4, legal: 6 };
  const KENDRA_TRIKONA = [1, 4, 5, 7, 9, 10];
  // Traditional signs read from the question chart; returns a score and the reasons.
  function prashnaReading(chart, topic) {
    const house = TOPICS[topic] || 1, planets = chart.planets, lagna = chart.lagna.rashi_index;
    const houseOf = planet => planets[planet] && planets[planet].whole_sign_bhava;
    const lordOfHouse = h => SIGN_LORD[(lagna - 1 + h - 1) % 12];
    const reasons = [];
    const add = (points, key) => reasons.push({ points, key });
    add(KENDRA_TRIKONA.includes(houseOf(chart.lagna.lord)) ? 1 : 0, KENDRA_TRIKONA.includes(houseOf(chart.lagna.lord)) ? 'lagnaLordGood' : 'lagnaLordWeak');
    const topicLord = lordOfHouse(house), topicHouse = houseOf(topicLord);
    add([...KENDRA_TRIKONA, 11].includes(topicHouse) ? 1 : [6, 8, 12].includes(topicHouse) ? -1 : 0, [...KENDRA_TRIKONA, 11].includes(topicHouse) ? 'topicLordGood' : [6, 8, 12].includes(topicHouse) ? 'topicLordBad' : 'topicLordMid');
    add([6, 8, 12].includes(houseOf('Moon')) ? -1 : 1, [6, 8, 12].includes(houseOf('Moon')) ? 'moonBad' : 'moonGood');
    const benefics = ['Jupiter', 'Venus', 'Mercury'].filter(p => [1, house].includes(houseOf(p)));
    if (benefics.length) add(1, 'beneficHelps');
    const malefics = ['Saturn', 'Mars', 'Rahu', 'Ketu'].filter(p => houseOf(p) === house);
    if (malefics.length) add(-1, 'maleficBlocks');
    const tithi = ((chart.moon.tithi_index - 1) % 15) + 1;
    if ([4, 9, 14].includes(tithi)) add(-1, 'riktaTithi');
    const score = reasons.reduce((sum, r) => sum + r.points, 0);
    return { score, verdict: score >= 3 ? 'yes' : score >= 1 ? 'effort' : 'delay', reasons, topicLord, benefics, malefics };
  }
  const PRASHNA = {
    en: { sub: 'Ask your question now; the chart of this minute answers', think: 'Sit quietly, think of one clear question, then pick its topic and press Ask.', topic: 'Topic', ask: 'Ask now', loading: 'Casting the chart for this minute…', failed: 'Could not cast the chart. Check the connection and city.',
      topics: { general: 'General', marriage: 'Marriage & love', job: 'Job & career', money: 'Money & gains', health: 'Health', travel: 'Travel & abroad', study: 'Study & exams', children: 'Children', property: 'House & property', legal: 'Court case & disputes' },
      chart: 'Prashna Lagna: {sign} at {time} in {place}', verdicts: { yes: '🌟 The signs are favourable: likely yes.', effort: '🙂 Mixed signs: it can happen with effort and patience.', delay: '⏳ The signs show delay or obstacles now; ask again after some time.' },
      reasons: { lagnaLordGood: 'The Lagna lord sits in a strong house: you have the strength to get it.', lagnaLordWeak: 'The Lagna lord is not in a strong house: your own push is low now.', topicLordGood: 'The lord of the matter ({planet}) is well placed.', topicLordBad: 'The lord of the matter ({planet}) is in a hidden house (6, 8 or 12).', topicLordMid: 'The lord of the matter ({planet}) is neutral.', moonGood: 'The Moon (the mind of the question) is well placed.', moonBad: 'The Moon is in 6, 8 or 12: worry is clouding the matter.', beneficHelps: 'A benefic ({planets}) supports the matter.', maleficBlocks: 'A malefic ({planets}) sits on the matter: expect some struggle.', riktaTithi: 'Today is a Rikta tithi (4, 9 or 14): not a strong day to begin.' },
      note: 'Traditional Prashna signs for guidance only. Ask one question once; for health, money or legal matters also take expert advice.' },
    te: { sub: 'మీ ప్రశ్న ఇప్పుడే అడగండి; ఈ క్షణపు చక్రం సమాధానం చెబుతుంది', think: 'ప్రశాంతంగా కూర్చుని ఒక స్పష్టమైన ప్రశ్న మనసులో తలచుకోండి, తర్వాత అంశం ఎంచుకుని అడగండి నొక్కండి.', topic: 'అంశం', ask: 'ఇప్పుడు అడగండి', loading: 'ఈ క్షణానికి చక్రం వేస్తున్నాం…', failed: 'చక్రం వేయలేకపోయాం. నెట్, ఊరు చూడండి.',
      topics: { general: 'సాధారణం', marriage: 'పెళ్లి, ప్రేమ', job: 'ఉద్యోగం', money: 'డబ్బు, లాభం', health: 'ఆరోగ్యం', travel: 'ప్రయాణం, విదేశం', study: 'చదువు, పరీక్షలు', children: 'సంతానం', property: 'ఇల్లు, ఆస్తి', legal: 'కోర్టు కేసు, వివాదం' },
      chart: 'ప్రశ్న లగ్నం: {sign}, {time}, {place}', verdicts: { yes: '🌟 సూచనలు అనుకూలం: జరిగే అవకాశం ఎక్కువ.', effort: '🙂 మిశ్రమ సూచనలు: ప్రయత్నం, ఓర్పుతో జరుగుతుంది.', delay: '⏳ ఇప్పుడు ఆలస్యం లేదా అడ్డంకులు కనిపిస్తున్నాయి; కొంత కాలం తర్వాత మళ్లీ అడగండి.' },
      reasons: { lagnaLordGood: 'లగ్నాధిపతి బలమైన భావంలో ఉన్నాడు: సాధించే శక్తి మీకు ఉంది.', lagnaLordWeak: 'లగ్నాధిపతి బలమైన భావంలో లేడు: ఇప్పుడు మీ ప్రయత్నం తక్కువ.', topicLordGood: 'విషయానికి అధిపతి ({planet}) మంచి స్థానంలో ఉన్నాడు.', topicLordBad: 'విషయానికి అధిపతి ({planet}) 6, 8, 12 భావాల్లో ఉన్నాడు.', topicLordMid: 'విషయానికి అధిపతి ({planet}) మధ్యస్థంగా ఉన్నాడు.', moonGood: 'చంద్రుడు (ప్రశ్న మనసు) మంచి స్థానంలో ఉన్నాడు.', moonBad: 'చంద్రుడు 6, 8, 12లో: చింత విషయాన్ని కమ్ముతోంది.', beneficHelps: 'శుభ గ్రహం ({planets}) సహాయం చేస్తోంది.', maleficBlocks: 'పాప గ్రహం ({planets}) విషయం మీద ఉంది: కొంత కష్టం ఉంటుంది.', riktaTithi: 'ఈ రోజు రిక్త తిథి (4, 9, 14): మొదలుపెట్టడానికి బలమైన రోజు కాదు.' },
      note: 'మార్గదర్శనం కోసం సంప్రదాయ ప్రశ్న సూచనలు మాత్రమే. ఒక ప్రశ్న ఒక్కసారే అడగండి; ఆరోగ్యం, డబ్బు, కోర్టు విషయాల్లో నిపుణుల సలహా కూడా తీసుకోండి.' },
    hi: { sub: 'अपना प्रश्न अभी पूछिए; इस क्षण की कुंडली उत्तर देगी', think: 'शांत बैठकर एक साफ प्रश्न मन में सोचिए, फिर विषय चुनकर पूछें दबाइए।', topic: 'विषय', ask: 'अभी पूछें', loading: 'इस क्षण की कुंडली बना रहे हैं…', failed: 'कुंडली नहीं बन सकी। इंटरनेट और शहर देखिए।',
      topics: { general: 'सामान्य', marriage: 'विवाह और प्रेम', job: 'नौकरी और करियर', money: 'धन और लाभ', health: 'स्वास्थ्य', travel: 'यात्रा और विदेश', study: 'पढ़ाई और परीक्षा', children: 'संतान', property: 'घर और संपत्ति', legal: 'कोर्ट केस और विवाद' },
      chart: 'प्रश्न लग्न: {sign}, {time}, {place}', verdicts: { yes: '🌟 संकेत अनुकूल हैं: हाँ की संभावना।', effort: '🙂 मिले-जुले संकेत: मेहनत और धैर्य से हो सकता है।', delay: '⏳ अभी देरी या रुकावट दिखती है; कुछ समय बाद फिर पूछिए।' },
      reasons: { lagnaLordGood: 'लग्नेश बली भाव में है: आपमें पाने की शक्ति है।', lagnaLordWeak: 'लग्नेश बली भाव में नहीं: अभी आपका प्रयास कम है।', topicLordGood: 'विषय का स्वामी ({planet}) अच्छी स्थिति में है।', topicLordBad: 'विषय का स्वामी ({planet}) 6, 8 या 12 भाव में है।', topicLordMid: 'विषय का स्वामी ({planet}) सामान्य है।', moonGood: 'चंद्रमा (प्रश्न का मन) अच्छी स्थिति में है।', moonBad: 'चंद्रमा 6, 8 या 12 में: चिंता विषय को ढक रही है।', beneficHelps: 'शुभ ग्रह ({planets}) साथ दे रहा है।', maleficBlocks: 'पाप ग्रह ({planets}) विषय पर है: कुछ संघर्ष रहेगा।', riktaTithi: 'आज रिक्ता तिथि (4, 9 या 14) है: शुरुआत के लिए बली दिन नहीं।' },
      note: 'केवल मार्गदर्शन के लिए पारंपरिक प्रश्न संकेत। एक प्रश्न एक ही बार पूछिए; स्वास्थ्य, धन या कानूनी मामलों में विशेषज्ञ की सलाह भी लीजिए।' },
  };
  tool({ key: 'prashna', group: 'chart', icon: '❓', title: { en: 'Prashna (ask a question)', te: 'ప్రశ్న శాస్త్రం', hi: 'प्रश्न कुंडली' }, sub: { en: PRASHNA.en.sub, te: PRASHNA.te.sub, hi: PRASHNA.hi.sub },
    render(host, ctx) {
      const copy = pick(PRASHNA, ctx.lang), el = ctx.el;
      const topic = select(ctx, Object.keys(TOPICS).map(key => [key, copy.topics[key]]), (ctx.load && ctx.load('prashnaTopic')) || 'general');
      const ask = button(ctx, `🙏 ${copy.ask}`), result = el('div', 'tool-result');
      ask.addEventListener('click', () => {
        const chosen = topic.value;
        if (ctx.save) ctx.save('prashnaTopic', chosen);
        if (!ctx.city || !ctx.post) { result.replaceChildren(el('p', 'muted-note', copy.failed)); return; }
        result.replaceChildren(el('p', 'muted-note', copy.loading));
        Promise.resolve(ctx.post('/api/prashna', { place: ctx.city })).then(({ ok, body }) => {
          const chart = ok && body && body.status === 'ok' && body.prashna;
          if (!chart) { result.replaceChildren(el('p', 'muted-note', copy.failed)); return; }
          const reading = prashnaReading(chart, chosen);
          const why = reading.reasons.map(r => fill(copy.reasons[r.key], { planet: ctx.bodyName(reading.topicLord), planets: (r.key === 'beneficHelps' ? reading.benefics : reading.malefics).map(ctx.bodyName).join(', ') }));
          result.replaceChildren(el('p', 'muted-note', fill(copy.chart, { sign: ctx.signName(chart.lagna.rashi_index), time: chart.moment_local.slice(11, 16), place: body.place || ctx.city })),
            el('h3', 'tool-big', copy.verdicts[reading.verdict]), list(ctx, why));
          if (ctx.onOpen) ctx.onOpen('prashna_ask');
        }, () => result.replaceChildren(el('p', 'muted-note', copy.failed)));
      });
      host.append(el('p', 'muted-note', copy.sub), el('p', 'tool-callout', copy.think), field(ctx, copy.topic, topic), ask, result, el('p', 'special-optional', copy.note));
    } });

  const api = { nameMatch, padaMoon, kpLords, planetStrength, prashnaReading, MUNTHA, TOPICS };
  root.JyotishaChartTools = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
