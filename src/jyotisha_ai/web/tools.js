/*
 * Extra Panchang timings and the Tools hub: Choghadiya, Hora, the day's Lagna table and a 7-day timings table,
 * plus devotional, dosha, numerology and other small tools. Words in English, Telugu and Hindi (others fall
 * back to English). Pure functions are exported for tests; rendering takes the app's own helpers.
 */
(function (root) {
  'use strict';
  const pick = (table, lang) => table[lang] || table.en;
  const fill = (text, values) => Object.entries(values).reduce((out, [key, value]) => out.split(`{${key}}`).join(value), text);

  /* ---------------- Timings ---------------- */
  const TIMING_COPY = {
    en: {
      choghadiya: 'Choghadiya · day and night', hora: 'Hora · planetary hours', lagna: 'Lagna (rising sign) through the day',
      week: 'Next 7 days · key timings', day: 'Day', night: 'Night', now: 'now',
      names: { amrit: 'Amrit', shubh: 'Shubh', labh: 'Labh', char: 'Char', udveg: 'Udveg', rog: 'Rog', kaal: 'Kaal' },
      quality: { good: 'good', neutral: 'fine for travel', bad: 'avoid new work' },
      horaUse: { Sun: 'government work, meeting seniors', Moon: 'travel, family, public dealings', Mars: 'property, courage, sports',
        Mercury: 'study, business, writing, calls', Jupiter: 'puja, learning, money matters, marriage talks', Venus: 'arts, shopping, clothes, romance',
        Saturn: 'hard labour, old pending work; not for new starts' },
      chogNote: 'Amrit, Shubh and Labh are good for starting work; Char is fine for travel; Udveg, Rog and Kaal are avoided for new beginnings.',
      lagnaNote: 'A fixed sign (Taurus, Leo, Scorpio, Aquarius) rising is preferred for things meant to last, like a housewarming.',
      rahu: 'Rahu', yama: 'Yama', gulika: 'Gulika', abhijit: 'Abhijit', weekNote: 'For your city. Abhijit is not used on Wednesdays.',
    },
    te: {
      choghadiya: 'చౌఘడియ · పగలు, రాత్రి', hora: 'హోరలు · గ్రహ హోరా సమయాలు', lagna: 'ఈ రోజు లగ్నాలు',
      week: 'రాబోయే 7 రోజులు · ముఖ్య సమయాలు', day: 'పగలు', night: 'రాత్రి', now: 'ఇప్పుడు',
      names: { amrit: 'అమృత', shubh: 'శుభ', labh: 'లాభ', char: 'చర', udveg: 'ఉద్వేగ', rog: 'రోగ', kaal: 'కాల' },
      quality: { good: 'మంచిది', neutral: 'ప్రయాణానికి సరే', bad: 'కొత్త పనులు వద్దు' },
      horaUse: { Sun: 'ప్రభుత్వ పనులు, పెద్దవాళ్లను కలవడం', Moon: 'ప్రయాణం, కుటుంబం, ప్రజలతో పనులు', Mars: 'భూమి, ఇల్లు, ధైర్యంతో చేసే పనులు',
        Mercury: 'చదువు, వ్యాపారం, రాతపని, ఫోన్లు', Jupiter: 'పూజ, చదువు, డబ్బు విషయాలు, పెళ్లి మాటలు', Venus: 'కళలు, కొనుగోళ్లు, బట్టలు, ప్రేమ',
        Saturn: 'కష్టమైన పని, పాత పెండింగ్ పనులు; కొత్తవి మొదలుపెట్టకండి' },
      chogNote: 'అమృత, శుభ, లాభ సమయాల్లో పనులు మొదలుపెట్టండి; చర ప్రయాణానికి సరే; ఉద్వేగ, రోగ, కాల సమయాల్లో కొత్త పనులు మొదలుపెట్టకండి.',
      lagnaNote: 'గృహప్రవేశం లాంటి స్థిరంగా ఉండాల్సిన పనులకు స్థిర లగ్నం (వృషభ, సింహ, వృశ్చిక, కుంభ) మంచిది.',
      rahu: 'రాహు', yama: 'యమ', gulika: 'గుళిక', abhijit: 'అభిజిత్', weekNote: 'మీ నగరానికి. బుధవారం అభిజిత్ తీసుకోరు.',
    },
    hi: {
      choghadiya: 'चौघड़िया · दिन और रात', hora: 'होरा · ग्रहों के घंटे', lagna: 'आज के लग्न',
      week: 'अगले 7 दिन · मुख्य समय', day: 'दिन', night: 'रात', now: 'अभी',
      names: { amrit: 'अमृत', shubh: 'शुभ', labh: 'लाभ', char: 'चर', udveg: 'उद्वेग', rog: 'रोग', kaal: 'काल' },
      quality: { good: 'शुभ', neutral: 'यात्रा के लिए ठीक', bad: 'नया काम न करें' },
      horaUse: { Sun: 'सरकारी काम, बड़ों से मिलना', Moon: 'यात्रा, परिवार, लोगों से जुड़े काम', Mars: 'ज़मीन-जायदाद, साहस के काम',
        Mercury: 'पढ़ाई, व्यापार, लिखना, बातचीत', Jupiter: 'पूजा, शिक्षा, पैसों के काम, विवाह की बात', Venus: 'कला, खरीदारी, कपड़े, प्रेम',
        Saturn: 'मेहनत का काम, पुराने अटके काम; नई शुरुआत नहीं' },
      chogNote: 'अमृत, शुभ और लाभ में काम शुरू कीजिए; चर यात्रा के लिए ठीक है; उद्वेग, रोग और काल में नई शुरुआत मत कीजिए।',
      lagnaNote: 'गृह प्रवेश जैसे टिकाऊ कामों के लिए स्थिर लग्न (वृषभ, सिंह, वृश्चिक, कुंभ) अच्छा माना जाता है।',
      rahu: 'राहु', yama: 'यम', gulika: 'गुलिक', abhijit: 'अभिजित', weekNote: 'आपके शहर के लिए। बुधवार को अभिजित नहीं लिया जाता।',
    },
  };
  const QUALITY_MARK = { good: '🟢', neutral: '🟡', bad: '🔴' };
  const within = (nowIso, start, end) => !!(nowIso && start && end && start <= nowIso && nowIso < end);

  // Sections for the day Panchang: ctx = { lang, clock(iso, date), signName(i), bodyName(name), section(title, rows, kind), nowIso, weekRows }
  /* ---------------- Regional calendars ---------------- */
  const REGIONAL = {
    tamil: { native: ['சித்திரை', 'வைகாசி', 'ஆனி', 'ஆடி', 'ஆவணி', 'புரட்டாசி', 'ஐப்பசி', 'கார்த்திகை', 'மார்கழி', 'தை', 'மாசி', 'பங்குனி'],
      roman: ['Chithirai', 'Vaikasi', 'Aani', 'Aadi', 'Avani', 'Purattasi', 'Aippasi', 'Karthigai', 'Margazhi', 'Thai', 'Maasi', 'Panguni'] },
    malayalam: { native: ['മേടം', 'ഇടവം', 'മിഥുനം', 'കർക്കടകം', 'ചിങ്ങം', 'കന്നി', 'തുലാം', 'വൃശ്ചികം', 'ധനു', 'മകരം', 'കുംഭം', 'മീനം'],
      roman: ['Medam', 'Edavam', 'Midhunam', 'Karkidakam', 'Chingam', 'Kanni', 'Thulam', 'Vrischikam', 'Dhanu', 'Makaram', 'Kumbham', 'Meenam'] },
    bengali: { native: ['বৈশাখ', 'জ্যৈষ্ঠ', 'আষাঢ়', 'শ্রাবণ', 'ভাদ্র', 'আশ্বিন', 'কার্তিক', 'অগ্রহায়ণ', 'পৌষ', 'মাঘ', 'ফাল্গুন', 'চৈত্র'],
      roman: ['Boishakh', 'Joishtho', 'Asharh', 'Srabon', 'Bhadro', 'Ashwin', 'Kartik', 'Ogrohayon', 'Poush', 'Magh', 'Falgun', 'Choitro'] },
    kannada: ['ಚೈತ್ರ', 'ವೈಶಾಖ', 'ಜ್ಯೇಷ್ಠ', 'ಆಷಾಢ', 'ಶ್ರಾವಣ', 'ಭಾದ್ರಪದ', 'ಆಶ್ವಯುಜ', 'ಕಾರ್ತಿಕ', 'ಮಾರ್ಗಶಿರ', 'ಪುಷ್ಯ', 'ಮಾಘ', 'ಫಾಲ್ಗುಣ'],
  };
  const REGIONAL_COPY = {
    en: { title: 'Regional calendars', tamil: 'Tamil', malayalam: 'Malayalam (Kollam)', bengali: 'Bengali', amanta: 'Telugu · Kannada · Marathi', purnimanta: 'North India (Purnimanta)', gujarati: 'Gujarati', years: 'Era years',
      tamilYear: '{name} year', me: 'ME {year}', bangabda: '{year} Bangabda', vs: 'Vikram Samvat {year}', shaka: 'Shaka {shaka} · Vikram Samvat {vikram}', adhika: 'Adhika ', paksha: { shukla: 'Shukla paksha', krishna: 'Krishna paksha' },
      note: 'Solar months (Tamil, Malayalam, Bengali) start by each region’s sankranti rule; a local almanac may differ by a day.' },
    te: { title: 'ప్రాంతీయ క్యాలెండర్లు', tamil: 'తమిళం', malayalam: 'మలయాళం (కొల్లం)', bengali: 'బెంగాలీ', amanta: 'తెలుగు · కన్నడ · మరాఠీ', purnimanta: 'ఉత్తర భారతం (పూర్ణిమాంత)', gujarati: 'గుజరాతీ', years: 'శకాలు',
      tamilYear: '{name} సంవత్సరం', me: 'కొల్లం {year}', bangabda: 'బంగాబ్ద {year}', vs: 'విక్రమ సంవత్ {year}', shaka: 'శాలివాహన శకం {shaka} · విక్రమ సంవత్ {vikram}', adhika: 'అధిక ', paksha: { shukla: 'శుక్ల పక్షం', krishna: 'కృష్ణ పక్షం' },
      note: 'సౌర మాసాలు (తమిళం, మలయాళం, బెంగాలీ) ఆయా ప్రాంతాల సంక్రాంతి నియమం ప్రకారం మొదలవుతాయి; స్థానిక పంచాంగంలో ఒక రోజు తేడా ఉండవచ్చు.' },
    hi: { title: 'क्षेत्रीय कैलेंडर', tamil: 'तमिल', malayalam: 'मलयालम (कोल्लम)', bengali: 'बंगाली', amanta: 'तेलुगु · कन्नड़ · मराठी', purnimanta: 'उत्तर भारत (पूर्णिमांत)', gujarati: 'गुजराती', years: 'संवत',
      tamilYear: '{name} वर्ष', me: 'कोल्लम {year}', bangabda: 'बंगाब्द {year}', vs: 'विक्रम संवत {year}', shaka: 'शक {shaka} · विक्रम संवत {vikram}', adhika: 'अधिक ', paksha: { shukla: 'शुक्ल पक्ष', krishna: 'कृष्ण पक्ष' },
      note: 'सौर मास (तमिल, मलयालम, बंगाली) हर क्षेत्र के संक्रांति नियम से शुरू होते हैं; स्थानीय पंचांग में एक दिन का अंतर हो सकता है।' },
  };
  // Pure: the regional dates for one Panchang day. Years switch at each calendar's own new year.
  function regionalDates(day) {
    if (!day || !day.date) return null;
    const [year, month] = day.date.split('-').map(Number), out = {};
    const solar = day.solar_months;
    if (solar) {
      const afterNewYear = sign => month > 4 || (month === 4 && sign === 1);   // Mesha sankranti, mid-April
      out.tamil = { ...solar.tamil, cycle: ((year - (afterNewYear(solar.tamil.sign) ? 1987 : 1988)) % 60 + 60) % 60 + 1 };
      const ml = solar.malayalam;
      out.malayalam = { ...ml, year: year - (month > 8 || (month === 8 && ml.sign === 5) ? 824 : 825) };   // new year on Chingam 1
      out.bengali = { ...solar.bengali, year: year - (afterNewYear(solar.bengali.sign) ? 593 : 594) };
    }
    const lunar = day.lunar_month;
    if (lunar >= 1 && lunar <= 12) {
      const krishna = day.paksha === 'krishna';
      const shaka = year - (month <= 4 && lunar >= 11 ? 79 : 78);
      out.lunar = { amanta: lunar, purnimanta: krishna ? lunar % 12 + 1 : lunar, paksha: day.paksha, adhika: !!day.adhika_month,
        shaka, vikram: shaka + 135, gujarati: shaka + (lunar >= 8 ? 135 : 134) };
    }
    return out;
  }
  function regionalSection(day, ctx) {
    const dates = regionalDates(day);
    if (!dates || (!dates.tamil && !dates.lunar)) return null;
    const copy = pick(REGIONAL_COPY, ctx.lang), rows = [];
    const solarRow = (key, item, extra) => {
      const names = REGIONAL[key], index = item.sign - 1;
      rows.push([copy[key], [{ text: `${names.native[index]} ${item.day}${extra ? `, ${extra}` : ''}`, note: `${names.roman[index]} ${item.day}` }]]);
    };
    if (dates.tamil) {
      const cycle = ctx.names && ctx.names.samvatsaraName ? ctx.names.samvatsaraName(dates.tamil.cycle, ctx.lang) : '';
      solarRow('tamil', dates.tamil, cycle ? fill(copy.tamilYear, { name: cycle }) : '');
      solarRow('malayalam', dates.malayalam, fill(copy.me, { year: String(dates.malayalam.year) }));
      solarRow('bengali', dates.bengali, fill(copy.bangabda, { year: String(dates.bengali.year) }));
    }
    if (dates.lunar) {
      const l = dates.lunar, masa = n => (ctx.names && ctx.names.masaName ? ctx.names.masaName(n, ctx.lang) : String(n));
      const paksha = copy.paksha[l.paksha] || '';
      rows.push([copy.amanta, [{ text: `${l.adhika ? copy.adhika : ''}${masa(l.amanta)} · ${paksha}`, note: `ಕನ್ನಡ: ${REGIONAL.kannada[l.amanta - 1]}` }]]);
      rows.push([copy.purnimanta, [{ text: `${masa(l.purnimanta)} · ${paksha}` }]]);
      rows.push([copy.gujarati, [{ text: `${masa(l.amanta)} · ${fill(copy.vs, { year: String(l.gujarati) })}` }]]);
      rows.push([copy.years, [{ text: fill(copy.shaka, { shaka: String(l.shaka), vikram: String(l.vikram) }) }]]);
    }
    rows.push(['ℹ️', [{ text: copy.note }]]);
    return ctx.section(copy.title, rows, 'calm');
  }

  function daySections(day, ctx) {
    if (!day) return [];
    const copy = pick(TIMING_COPY, ctx.lang), date = day.date, out = [];
    const range = (a, b) => `${ctx.clock(a, date)} – ${ctx.clock(b, date)}`;
    if (Array.isArray(day.choghadiya) && day.choghadiya.length) {
      const rows = [false, true].map(night => [night ? `🌙 ${copy.night}` : `☀️ ${copy.day}`, day.choghadiya.filter(item => !!item.night === night).map(item => ({
        text: `${QUALITY_MARK[item.quality] || ''} ${copy.names[item.name] || item.name} · ${range(item.starts_at, item.ends_at)}`,
        note: `${copy.quality[item.quality] || ''}${within(ctx.nowIso, item.starts_at, item.ends_at) ? ` · ◀ ${copy.now}` : ''}` }))]);
      rows.push(['ℹ️', [{ text: copy.chogNote }]]);
      out.push(ctx.section(copy.choghadiya, rows, 'calm'));
    }
    if (Array.isArray(day.hora) && day.hora.length) {
      const rows = day.hora.map(item => [`${item.night ? '🌙' : '☀️'} ${range(item.starts_at, item.ends_at)}`, [{
        text: ctx.bodyName(item.planet), note: `${copy.horaUse[item.planet] || ''}${within(ctx.nowIso, item.starts_at, item.ends_at) ? ` · ◀ ${copy.now}` : ''}` }]]);
      out.push(ctx.section(copy.hora, rows, 'calm'));
    }
    if (Array.isArray(day.lagna) && day.lagna.length) {
      const rows = day.lagna.map(item => [ctx.signName(item.rashi_index), [{ text: range(item.starts_at, item.ends_at),
        note: within(ctx.nowIso, item.starts_at, item.ends_at) ? `◀ ${copy.now}` : '' }]]);
      rows.push(['ℹ️', [{ text: copy.lagnaNote }]]);
      out.push(ctx.section(copy.lagna, rows, 'calm'));
    }
    const regional = regionalSection(day, ctx);
    if (regional) out.push(regional);
    const week = (ctx.weekRows || []).filter(row => row && row.timings && row.date >= date).slice(0, 7);
    if (week.length > 1) {
      const rows = week.map(row => {
        const t = row.timings, wd = new Date(`${row.date}T12:00:00Z`).getUTCDay();
        const lines = [[copy.rahu, t.rahu_kalam], [copy.yama, t.yamaganda], [copy.gulika, t.gulika_kalam], [copy.abhijit, wd === 3 ? null : t.abhijit]]
          .filter(([, span]) => Array.isArray(span)).map(([label, span]) => ({ text: `${label}: ${ctx.clock(span[0], row.date)} – ${ctx.clock(span[1], row.date)}` }));
        return [ctx.dateLabel ? ctx.dateLabel(row.date) : row.date, lines];
      });
      rows.push(['ℹ️', [{ text: copy.weekNote }]]);
      out.push(ctx.section(copy.week, rows, 'calm'));
    }
    return out;
  }


  /* ---------------- Doshas (Kaal Sarp, Pitra, Shrapit, Grahan, Guru Chandal) ---------------- */
  const DOSHA_COPY = {
    en: {
      yes: 'Present', partial: 'Partly present', no: 'Not present', remedy: 'What to do',
      kaalSarp: { title: 'Kaal Sarp dosha', means: 'All seven planets sit on one side of Rahu and Ketu. People with it often see delays first and steady rise later; effort pays, just a little late.',
        partialMeans: 'Six of the seven planets are on one side of Rahu and Ketu, so this is only a mild, partial Kaal Sarp.',
        noMeans: 'The planets are spread on both sides of Rahu and Ketu, so there is no Kaal Sarp in this chart.',
        type: 'Type: {name} Kaal Sarp (Rahu in house {house}).',
        remedy: 'On Nagula Chavithi or Naga Panchami, and on any Monday, pour milk on a Shiva lingam or at a naga stone. Say Om Namah Shivaya 108 times. Once in life, if you can, take part in a Sarpa Dosha puja at a Subrahmanya or Kalahasti temple.',
        names: { anant: 'Anant', kulik: 'Kulik', vasuki: 'Vasuki', shankhpal: 'Shankhpal', padma: 'Padma', mahapadma: 'Mahapadma', takshak: 'Takshak', karkotak: 'Karkotak', shankhachur: 'Shankhachur', ghatak: 'Ghatak', vishdhar: 'Vishdhar', sheshnag: 'Sheshnag' } },
      pitra: { title: 'Pitra dosha', means: 'Points to unfinished duties towards the ancestors. It shows as small family hurdles that ease once the elders are remembered properly.',
        noMeans: 'No Pitra dosha by the usual checks.',
        reasons: { sun_with_rahu: 'The Sun is with Rahu.', sun_with_ketu: 'The Sun is with Ketu.', rahu_in_9th: 'Rahu is in the 9th house, the house of father and ancestors.', ketu_in_9th: 'Ketu is in the 9th house, the house of father and ancestors.', sun_with_saturn_in_9th: 'The Sun and Saturn sit together in the 9th house.' },
        remedy: 'Every Amavasya, offer water with black sesame (tarpanam) to your ancestors, and feed crows a little cooked rice. In Mahalaya Paksha do the shraddham or give food to a Brahmin or a poor family in their name.' },
      shrapit: { title: 'Shrapit dosha', means: 'Saturn and Rahu sit together. Things may need double effort and patience; honest, steady work removes it slowly.',
        noMeans: 'Saturn and Rahu are not together, so there is no Shrapit dosha.',
        remedy: 'Every Saturday light a sesame-oil lamp for Shani and Hanuman, say the Hanuman Chalisa once, and give food or black sesame to a poor worker. Never cheat or speak harshly to servants.' },
      grahan: { title: 'Grahan dosha', means: 'The Sun or Moon sits with Rahu or Ketu, like an eclipse in the chart. It can bring worry or confidence dips; prayer to the Sun and Moon steadies it.',
        noMeans: 'Neither the Sun nor the Moon is with Rahu or Ketu, so there is no Grahan dosha.',
        reasons: { sun_with_rahu: 'The Sun is with Rahu.', sun_with_ketu: 'The Sun is with Ketu.', moon_with_rahu: 'The Moon is with Rahu.', moon_with_ketu: 'The Moon is with Ketu.' },
        remedy: 'Give arghya to the rising Sun every morning and read Aditya Hrudayam on Sundays. On Mondays pour milk on the Shiva lingam. During an eclipse, sit and chant; bathe after it ends and give some rice and dal in charity.' },
      guruChandal: { title: 'Guru Chandal dosha', means: 'Jupiter, the planet of wisdom and the guru, sits with {node}. It asks you to respect teachers and elders and not to take shortcuts in values.',
        noMeans: 'Jupiter is not with Rahu or Ketu, so there is no Guru Chandal dosha.',
        remedy: 'On Thursdays visit a Vishnu, Sai or Dakshinamurthy temple, offer yellow flowers and chana dal, and say Om Gurave Namaha 108 times. Touch the feet of your parents and teachers, and give books to a student.' },
      rahu: 'Rahu', ketu: 'Ketu',
    },
    te: {
      yes: 'ఉంది', partial: 'పాక్షికంగా ఉంది', no: 'లేదు', remedy: 'ఏం చేయాలి',
      kaalSarp: { title: 'కాలసర్ప దోషం', means: 'ఏడు గ్రహాలూ రాహు-కేతువుల మధ్య ఒక వైపే ఉన్నాయి. ఇలాంటి వాళ్లకు మొదట ఆలస్యాలు వచ్చినా తర్వాత నిలకడగా పైకి వస్తారు; కష్టానికి ఫలితం కొంచెం ఆలస్యంగా వస్తుంది.',
        partialMeans: 'ఏడింటిలో ఆరు గ్రహాలు ఒక వైపు ఉన్నాయి, కాబట్టి ఇది తేలికపాటి పాక్షిక కాలసర్ప దోషం మాత్రమే.',
        noMeans: 'గ్రహాలు రాహు-కేతువులకు రెండు వైపులా ఉన్నాయి, కాబట్టి ఈ జాతకంలో కాలసర్ప దోషం లేదు.',
        type: 'రకం: {name} కాలసర్పం (రాహువు {house}వ ఇంట్లో).',
        remedy: 'నాగుల చవితి, నాగ పంచమి రోజుల్లో, ఏ సోమవారమైనా శివలింగానికి గానీ పుట్టలో నాగదేవతకు గానీ పాలు పోయండి. ఓం నమః శివాయ 108 సార్లు చెప్పండి. వీలైతే జీవితంలో ఒక్కసారి సుబ్రహ్మణ్యస్వామి గుడిలో గానీ శ్రీకాళహస్తిలో గానీ సర్ప దోష పూజలో పాల్గొనండి.',
        names: { anant: 'అనంత', kulik: 'కులిక', vasuki: 'వాసుకి', shankhpal: 'శంఖపాల', padma: 'పద్మ', mahapadma: 'మహాపద్మ', takshak: 'తక్షక', karkotak: 'కర్కోటక', shankhachur: 'శంఖచూడ', ghatak: 'ఘాతక', vishdhar: 'విషధర', sheshnag: 'శేషనాగ' } },
      pitra: { title: 'పితృ దోషం', means: 'పెద్దల పట్ల తీరని బాధ్యతలను చూపిస్తుంది. కుటుంబంలో చిన్న చిన్న ఆటంకాలుగా కనిపిస్తుంది; పెద్దలను సరిగ్గా తలుచుకుంటే తగ్గుతుంది.',
        noMeans: 'మామూలుగా చూసే నియమాల ప్రకారం పితృ దోషం లేదు.',
        reasons: { sun_with_rahu: 'సూర్యుడు రాహువుతో కలిసి ఉన్నాడు.', sun_with_ketu: 'సూర్యుడు కేతువుతో కలిసి ఉన్నాడు.', rahu_in_9th: 'రాహువు తండ్రి, పెద్దల స్థానమైన 9వ ఇంట్లో ఉన్నాడు.', ketu_in_9th: 'కేతువు తండ్రి, పెద్దల స్థానమైన 9వ ఇంట్లో ఉన్నాడు.', sun_with_saturn_in_9th: 'సూర్యుడు, శని 9వ ఇంట్లో కలిసి ఉన్నారు.' },
        remedy: 'ప్రతి అమావాస్యకు పెద్దలకు నల్ల నువ్వులతో తర్పణం వదలండి, కాకులకు కొంచెం అన్నం పెట్టండి. మహాలయ పక్షంలో శ్రాద్ధం పెట్టండి, లేదా వాళ్ల పేరు మీద ఒక బ్రాహ్మణుడికో పేద కుటుంబానికో భోజనం పెట్టండి.' },
      shrapit: { title: 'శాపిత (శ్రాపిత) దోషం', means: 'శని, రాహువు కలిసి ఉన్నారు. పనులకు రెట్టింపు కష్టం, ఓపిక అవసరం అవుతాయి; నిజాయితీగా నిలకడగా పనిచేస్తే మెల్లగా తొలగిపోతుంది.',
        noMeans: 'శని, రాహువు కలిసి లేరు, కాబట్టి శాపిత దోషం లేదు.',
        remedy: 'ప్రతి శనివారం శనీశ్వరుడికి, ఆంజనేయస్వామికి నువ్వుల నూనె దీపం పెట్టి, ఒక్కసారి హనుమాన్ చాలీసా చదవండి. పేద కూలీకి భోజనం గానీ నల్ల నువ్వులు గానీ ఇవ్వండి. పనివాళ్లను ఎప్పుడూ మోసం చేయకండి, కటువుగా మాట్లాడకండి.' },
      grahan: { title: 'గ్రహణ దోషం', means: 'సూర్యుడు గానీ చంద్రుడు గానీ రాహు-కేతువులతో కలిసి ఉన్నారు, జాతకంలో గ్రహణం లాగా. ఆందోళన, ఆత్మవిశ్వాసం తగ్గడం రావచ్చు; సూర్య, చంద్రుల ప్రార్థనతో నిలకడ వస్తుంది.',
        noMeans: 'సూర్యుడు, చంద్రుడు రాహు-కేతువులతో కలిసి లేరు, కాబట్టి గ్రహణ దోషం లేదు.',
        reasons: { sun_with_rahu: 'సూర్యుడు రాహువుతో ఉన్నాడు.', sun_with_ketu: 'సూర్యుడు కేతువుతో ఉన్నాడు.', moon_with_rahu: 'చంద్రుడు రాహువుతో ఉన్నాడు.', moon_with_ketu: 'చంద్రుడు కేతువుతో ఉన్నాడు.' },
        remedy: 'రోజూ ఉదయం సూర్యుడికి అర్ఘ్యం ఇచ్చి, ఆదివారం ఆదిత్య హృదయం చదవండి. సోమవారం శివలింగానికి పాలు పోయండి. గ్రహణం సమయంలో కూర్చుని జపం చేసి, గ్రహణం విడిచాక స్నానం చేసి, కొంచెం బియ్యం, పప్పు దానం చేయండి.' },
      guruChandal: { title: 'గురు చండాల దోషం', means: 'జ్ఞానానికి, గురువుకు కారకుడైన గురుగ్రహం {node}తో కలిసి ఉన్నాడు. గురువులను, పెద్దలను గౌరవించమని, విలువల్లో అడ్డదారులు తొక్కవద్దని చెబుతుంది.',
        noMeans: 'గురుగ్రహం రాహు-కేతువులతో కలిసి లేడు, కాబట్టి గురు చండాల దోషం లేదు.',
        remedy: 'గురువారం విష్ణు ఆలయానికో సాయిబాబా గుడికో దక్షిణామూర్తి సన్నిధికో వెళ్లి పసుపు పూలు, శనగపప్పు సమర్పించి, ఓం గురవే నమః 108 సార్లు చెప్పండి. అమ్మానాన్నలకు, గురువులకు కాళ్లకు నమస్కరించండి, విద్యార్థికి పుస్తకాలు ఇవ్వండి.' },
      rahu: 'రాహువు', ketu: 'కేతువు',
    },
    hi: {
      yes: 'है', partial: 'आंशिक रूप से है', no: 'नहीं है', remedy: 'क्या करें',
      kaalSarp: { title: 'काल सर्प दोष', means: 'सातों ग्रह राहु-केतु के एक ही तरफ़ हैं। ऐसे लोगों को पहले देरी मिलती है और बाद में स्थिर उन्नति; मेहनत का फल थोड़ा देर से मिलता है।',
        partialMeans: 'सात में से छह ग्रह एक तरफ़ हैं, इसलिए यह हल्का, आंशिक काल सर्प ही है।',
        noMeans: 'ग्रह राहु-केतु के दोनों तरफ़ हैं, इसलिए इस कुंडली में काल सर्प दोष नहीं है।',
        type: 'प्रकार: {name} काल सर्प (राहु {house}वें भाव में)।',
        remedy: 'नाग पंचमी को और किसी भी सोमवार को शिवलिंग पर या नाग देवता को दूध चढ़ाइए। ॐ नमः शिवाय 108 बार बोलिए। हो सके तो जीवन में एक बार त्र्यंबकेश्वर, उज्जैन या कालहस्ती में सर्प दोष पूजा में शामिल होइए।',
        names: { anant: 'अनंत', kulik: 'कुलिक', vasuki: 'वासुकि', shankhpal: 'शंखपाल', padma: 'पद्म', mahapadma: 'महापद्म', takshak: 'तक्षक', karkotak: 'कर्कोटक', shankhachur: 'शंखचूड़', ghatak: 'घातक', vishdhar: 'विषधर', sheshnag: 'शेषनाग' } },
      pitra: { title: 'पितृ दोष', means: 'पूर्वजों के प्रति अधूरे कर्तव्यों की ओर इशारा करता है। परिवार में छोटी-छोटी रुकावटों के रूप में दिखता है; पितरों को ठीक से याद करने पर कम होता है।',
        noMeans: 'आम नियमों के हिसाब से पितृ दोष नहीं है।',
        reasons: { sun_with_rahu: 'सूर्य राहु के साथ है।', sun_with_ketu: 'सूर्य केतु के साथ है।', rahu_in_9th: 'राहु नौवें भाव में है, जो पिता और पूर्वजों का भाव है।', ketu_in_9th: 'केतु नौवें भाव में है, जो पिता और पूर्वजों का भाव है।', sun_with_saturn_in_9th: 'सूर्य और शनि नौवें भाव में साथ हैं।' },
        remedy: 'हर अमावस्या को पितरों को काले तिल वाला जल (तर्पण) दीजिए और कौवों को थोड़ा पका चावल खिलाइए। पितृ पक्ष में श्राद्ध कीजिए, या उनके नाम से किसी ब्राह्मण या गरीब परिवार को भोजन कराइए।' },
      shrapit: { title: 'श्रापित दोष', means: 'शनि और राहु साथ हैं। कामों में दुगनी मेहनत और धैर्य लगता है; ईमानदारी से लगातार काम करने पर धीरे-धीरे हटता है।',
        noMeans: 'शनि और राहु साथ नहीं हैं, इसलिए श्रापित दोष नहीं है।',
        remedy: 'हर शनिवार शनि देव और हनुमान जी के लिए तिल के तेल का दीया जलाइए, एक बार हनुमान चालीसा पढ़िए और किसी गरीब मज़दूर को भोजन या काले तिल दीजिए। काम करने वालों से कभी धोखा या कड़वी बात मत कीजिए।' },
      grahan: { title: 'ग्रहण दोष', means: 'सूर्य या चंद्र राहु-केतु के साथ है, जैसे कुंडली में ग्रहण। चिंता या आत्मविश्वास में कमी आ सकती है; सूर्य और चंद्र की उपासना से स्थिरता आती है।',
        noMeans: 'सूर्य और चंद्र राहु-केतु के साथ नहीं हैं, इसलिए ग्रहण दोष नहीं है।',
        reasons: { sun_with_rahu: 'सूर्य राहु के साथ है।', sun_with_ketu: 'सूर्य केतु के साथ है।', moon_with_rahu: 'चंद्र राहु के साथ है।', moon_with_ketu: 'चंद्र केतु के साथ है।' },
        remedy: 'रोज़ सुबह उगते सूर्य को अर्घ्य दीजिए और रविवार को आदित्य हृदय स्तोत्र पढ़िए। सोमवार को शिवलिंग पर दूध चढ़ाइए। ग्रहण के समय बैठकर जप कीजिए; ग्रहण खत्म होने पर नहाकर थोड़ा चावल-दाल दान कीजिए।' },
      guruChandal: { title: 'गुरु चांडाल दोष', means: 'ज्ञान और गुरु के कारक बृहस्पति {node} के साथ हैं। यह गुरुओं और बड़ों का आदर करने और मूल्यों में शॉर्टकट न लेने को कहता है।',
        noMeans: 'बृहस्पति राहु-केतु के साथ नहीं हैं, इसलिए गुरु चांडाल दोष नहीं है।',
        remedy: 'गुरुवार को विष्णु मंदिर, साईं मंदिर या बृहस्पति देव के दर्शन कीजिए, पीले फूल और चने की दाल चढ़ाइए और ॐ गुरवे नमः 108 बार बोलिए। माता-पिता और गुरुओं के पैर छुइए और किसी विद्यार्थी को किताबें दीजिए।' },
      rahu: 'राहु', ketu: 'केतु',
    },
  };
  // Cards for the extra doshas: [{ key, title, status, good, lines, remedy }]
  function doshaCards(doshas, lang) {
    if (!doshas) return [];
    const copy = pick(DOSHA_COPY, lang), cards = [];
    const ks = doshas.kaal_sarp;
    if (ks) {
      const c = copy.kaalSarp, status = ks.present ? copy.yes : ks.partial ? copy.partial : copy.no;
      const lines = ks.present || ks.partial ? [ks.present ? c.means : c.partialMeans, fill(c.type, { name: c.names[ks.type] || ks.type, house: ks.rahu_house })] : [c.noMeans];
      cards.push({ key: 'kaal_sarp', title: c.title, status, good: !ks.present && !ks.partial, lines, remedy: ks.present || ks.partial ? c.remedy : '' });
    }
    const simple = (key, c, item, reasons) => {
      if (!item) return;
      cards.push({ key, title: c.title, status: item.present ? copy.yes : copy.no, good: !item.present,
        lines: item.present ? [c.means, ...reasons] : [c.noMeans], remedy: item.present ? c.remedy : '' });
    };
    simple('pitra', copy.pitra, doshas.pitra, ((doshas.pitra || {}).reasons || []).map(r => copy.pitra.reasons[r]).filter(Boolean));
    simple('shrapit', copy.shrapit, doshas.shrapit, []);
    simple('grahan', copy.grahan, doshas.grahan, ((doshas.grahan || {}).reasons || []).map(r => copy.grahan.reasons[r]).filter(Boolean));
    if (doshas.guru_chandal) {
      const node = (doshas.guru_chandal.with || []).map(n => copy[n] || n).join(', ');
      const c = { ...copy.guruChandal, means: fill(copy.guruChandal.means, { node }) };
      simple('guru_chandal', c, doshas.guru_chandal, []);
    }
    return cards;
  }


  /* ---------------- The Tools hub ---------------- */
  const HUB_COPY = {
    en: { title: 'Puja & Tools', intro: 'Sankalp, mantras, remedies and more, in one place.', back: '‹ All tools', needKundli: 'This needs your Kundli. Make it once and it is saved.', makeKundli: 'Make my Kundli', copy: 'Copy', copied: 'Copied', share: 'Share', loading: 'Loading the Panchang…', failed: 'Could not load the Panchang. Check the connection and try again.', retry: 'Try again',
      groups: { puja: 'Puja and mantra', chart: 'From your chart', numbers: 'Numbers', fun: 'Just for fun', more: 'Year, home & about the app' } },
    te: { title: 'పూజ & ఉపకరణాలు', intro: 'సంకల్పం, మంత్రాలు, పరిహారాలు అన్నీ ఒకే చోట.', back: '‹ అన్ని ఉపకరణాలు', needKundli: 'దీనికి మీ జాతకం కావాలి. ఒక్కసారి వేస్తే దాచి ఉంచుతాం.', makeKundli: 'నా జాతకం వేయండి', copy: 'కాపీ', copied: 'కాపీ అయింది', share: 'షేర్', loading: 'పంచాంగం తెస్తున్నాం…', failed: 'పంచాంగం రాలేదు. నెట్ చూసి మళ్లీ ప్రయత్నించండి.', retry: 'మళ్లీ ప్రయత్నించండి',
      groups: { puja: 'పూజ, మంత్రం', chart: 'మీ జాతకం నుంచి', numbers: 'సంఖ్యలు', fun: 'సరదాకి', more: 'సంవత్సరం, ఇల్లు & యాప్ గురించి' } },
    hi: { title: 'पूजा और उपकरण', intro: 'संकल्प, मंत्र, उपाय और बहुत कुछ, एक ही जगह।', back: '‹ सभी उपकरण', needKundli: 'इसके लिए आपकी कुंडली चाहिए। एक बार बना लें, सहेज कर रखेंगे।', makeKundli: 'मेरी कुंडली बनाएँ', copy: 'कॉपी', copied: 'कॉपी हो गया', share: 'शेयर', loading: 'पंचांग ला रहे हैं…', failed: 'पंचांग नहीं आया। इंटरनेट देखकर फिर कोशिश करें।', retry: 'फिर कोशिश करें',
      groups: { puja: 'पूजा और मंत्र', chart: 'आपकी कुंडली से', numbers: 'अंक', fun: 'मनोरंजन के लिए', more: 'वर्ष, घर और ऐप के बारे में' } },
  };
  const TOOL_LIST = [];   // { key, group, icon, title: {en,te,hi}, sub: {en,te,hi}, render(host, ctx) }
  const hubState = { tool: null };
  function tool(def) { TOOL_LIST.push(def); return def; }
  function toolTitle(def, lang) { return def.title[lang] || def.title.en; }

  function renderHub(host, ctx) {
    const copy = pick(HUB_COPY, ctx.lang), el = ctx.el;
    host.replaceChildren();
    const current = TOOL_LIST.find(def => def.key === hubState.tool);
    if (current) {
      const back = el('button', 'cute-btn soft tool-back', copy.back); back.type = 'button';
      back.addEventListener('click', () => { hubState.tool = null; renderHub(host, ctx); });
      const panel = el('section', `tool-panel tool-${current.key}`);
      panel.append(el('h2', 'tool-title', `${current.icon} ${toolTitle(current, ctx.lang)}`));
      host.append(back, panel);
      try { current.render(panel, { ...ctx, copy, rerender: () => renderHub(host, ctx) }); } catch (error) { panel.appendChild(el('p', 'muted-note', copy.failed)); }
      return;
    }
    host.append(el('h2', 'tool-hub-title', `🧰 ${copy.title}`), el('p', 'muted-note', copy.intro));
    for (const group of Object.keys(copy.groups)) {
      const defs = TOOL_LIST.filter(def => def.group === group);
      if (!defs.length) continue;
      const box = el('section', 'tool-group'), grid = el('div', 'tool-grid-list');
      for (const def of defs) {
        const button = el('button', 'tool-tile'); button.type = 'button';
        button.dataset.tool = def.key;
        button.append(el('span', 'tool-ic', def.icon), el('b', null, toolTitle(def, ctx.lang)), el('small', null, def.sub[ctx.lang] || def.sub.en));
        button.addEventListener('click', () => {
          if (ctx.onOpen) ctx.onOpen(def.key);
          if (def.action) { if (typeof ctx[def.action] === 'function') ctx[def.action](); return; }
          hubState.tool = def.key; renderHub(host, ctx);
        });
        grid.appendChild(button);
      }
      box.append(el('h3', 'home-h', copy.groups[group]), grid);
      host.appendChild(box);
    }
  }
  function openTool(key) { hubState.tool = TOOL_LIST.some(def => def.key === key) ? key : null; }
  const needKundli = (host, ctx) => {
    const box = ctx.el('div', 'tool-need');
    const go = ctx.el('button', 'cute-btn', ctx.copy.makeKundli); go.type = 'button';
    go.addEventListener('click', () => ctx.openKundli && ctx.openKundli());
    box.append(ctx.el('p', null, ctx.copy.needKundli), go);
    host.appendChild(box);
  };
  const shareRow = (host, ctx, title, text) => {
    const row = ctx.el('div', 'tool-actions');
    const copyBtn = ctx.el('button', 'cute-btn soft', `📋 ${ctx.copy.copy}`); copyBtn.type = 'button';
    copyBtn.addEventListener('click', () => {
      try { root.navigator.clipboard.writeText(text); copyBtn.textContent = `✅ ${ctx.copy.copied}`; } catch (_error) { /* not allowed here */ }
    });
    const share = ctx.el('button', 'cute-btn soft', `📤 ${ctx.copy.share}`); share.type = 'button';
    share.addEventListener('click', () => ctx.shareText && ctx.shareText(title, text));
    row.append(copyBtn, share);
    host.appendChild(row);
  };
  const field = (ctx, label, input) => { const box = ctx.el('label', 'tool-field'); box.append(ctx.el('span', null, label), input); return box; };
  const input = (ctx, type, value, placeholder) => { const node = ctx.el('input'); node.type = type; node.value = value || ''; if (placeholder) node.placeholder = placeholder; return node; };
  const select = (ctx, options, value) => {
    const node = ctx.el('select');
    for (const [key, label] of options) { const option = ctx.el('option', null, label); option.value = key; if (key === value) option.selected = true; node.appendChild(option); }
    node.value = value;
    return node;
  };
  const list = (ctx, items, className = 'tool-list') => { const ul = ctx.el('ul', className); for (const item of items) if (item) ul.appendChild(ctx.el('li', null, item)); return ul; };

  /* ---------------- Sankalp ---------------- */
  // Three scripts: Telugu, Devanagari and plain Roman. Sanskrit forms, not the everyday names.
  const SANKALP = {
    te: {
      text: 'మమోపాత్త సమస్త దురితక్షయ ద్వారా శ్రీ పరమేశ్వర ప్రీత్యర్థం, శుభే శోభనే ముహూర్తే, శ్రీ మహావిష్ణోరాజ్ఞయా ప్రవర్తమానస్య అద్య బ్రహ్మణః ద్వితీయ పరార్ధే, శ్వేతవరాహ కల్పే, వైవస్వత మన్వంతరే, కలియుగే ప్రథమ పాదే, జంబూద్వీపే, భరతవర్షే, భరతఖండే, {place} ప్రదేశే, అస్మిన్ వర్తమాన వ్యావహారిక చాంద్రమానేన శ్రీ {samvatsara} నామ సంవత్సరే, {ayana}, {ritu} ఋతౌ, {masa}{paksha} పక్షే, {tithi} తిథౌ, {vasara} వాసరే, {nakshatra} నక్షత్రే, శుభ యోగే, శుభ కరణే, ఏవంగుణ విశేషణ విశిష్టాయాం శుభతిథౌ, శ్రీమాన్ {gotra} గోత్రః {name} నామధేయః {wife}మమ సకుటుంబస్య క్షేమ స్థైర్య విజయ అభయ ఆయురారోగ్య ఐశ్వర్యాభివృద్ధ్యర్థం, ధర్మార్థ కామ మోక్ష చతుర్విధ ఫల పురుషార్థ సిద్ధ్యర్థం, ఇష్ట కామ్యార్థ సిద్ధ్యర్థం, శ్రీ {deity} ప్రీత్యర్థం, యావచ్ఛక్తి ధ్యాన ఆవాహనాది షోడశోపచార పూజాం కరిష్యే॥',
      masa: '{name} మాసే, ', wife: 'ధర్మపత్నీ సమేతః ', gotra: '(గోత్రం)', name: '(పేరు)',
      ayana: ['ఉత్తరాయణే', 'దక్షిణాయనే'], ritu: ['వసంత', 'గ్రీష్మ', 'వర్ష', 'శరద్', 'హేమంత', 'శిశిర'], paksha: { shukla: 'శుక్ల', krishna: 'కృష్ణ' },
      vasara: ['భాను', 'ఇందు', 'భౌమ', 'సౌమ్య', 'గురు', 'భృగు', 'స్థిర'],
      months: ['చైత్ర', 'వైశాఖ', 'జ్యేష్ఠ', 'ఆషాఢ', 'శ్రావణ', 'భాద్రపద', 'ఆశ్వయుజ', 'కార్తీక', 'మార్గశిర', 'పుష్య', 'మాఘ', 'ఫాల్గుణ'],
      tithi: ['ప్రతిపత్', 'ద్వితీయ', 'తృతీయ', 'చతుర్థి', 'పంచమి', 'షష్ఠి', 'సప్తమి', 'అష్టమి', 'నవమి', 'దశమి', 'ఏకాదశి', 'ద్వాదశి', 'త్రయోదశి', 'చతుర్దశి', 'పూర్ణిమా', 'అమావాస్యా'],
      nakshatra: ['అశ్వినీ', 'భరణీ', 'కృత్తికా', 'రోహిణీ', 'మృగశిర', 'ఆర్ద్రా', 'పునర్వసు', 'పుష్య', 'ఆశ్లేషా', 'మఘా', 'పూర్వఫల్గునీ', 'ఉత్తరఫల్గునీ', 'హస్త', 'చిత్రా', 'స్వాతీ', 'విశాఖా', 'అనూరాధా', 'జ్యేష్ఠా', 'మూలా', 'పూర్వాషాఢా', 'ఉత్తరాషాఢా', 'శ్రవణ', 'ధనిష్ఠా', 'శతభిషక్', 'పూర్వాభాద్ర', 'ఉత్తరాభాద్ర', 'రేవతీ'],
      deity: { ganesha: 'మహాగణపతి', shiva: 'పరమేశ్వర', vishnu: 'మహావిష్ణు', lakshmi: 'మహాలక్ష్మీ', venkateswara: 'వేంకటేశ్వర స్వామి', durga: 'దుర్గా పరమేశ్వరీ', hanuman: 'ఆంజనేయ స్వామి', subrahmanya: 'సుబ్రహ్మణ్య స్వామి', satyanarayana: 'సత్యనారాయణ స్వామి', navagraha: 'నవగ్రహ దేవతా' },
    },
    sa: {
      text: 'ममोपात्त समस्त दुरितक्षय द्वारा श्री परमेश्वर प्रीत्यर्थं, शुभे शोभने मुहूर्ते, श्री महाविष्णोराज्ञया प्रवर्तमानस्य अद्य ब्रह्मणः द्वितीय परार्धे, श्वेतवराह कल्पे, वैवस्वत मन्वन्तरे, कलियुगे प्रथम चरणे, जम्बूद्वीपे, भरतवर्षे, भरतखण्डे, {place} प्रदेशे, अस्मिन् वर्तमाने व्यावहारिक चान्द्रमानेन श्री {samvatsara} नाम संवत्सरे, {ayana}, {ritu} ऋतौ, {masa}{paksha} पक्षे, {tithi} तिथौ, {vasara} वासरे, {nakshatra} नक्षत्रे, शुभ योगे, शुभ करणे, एवं गुण विशेषण विशिष्टायां शुभतिथौ, {gotra} गोत्रः {name} नामधेयः {wife}मम सकुटुम्बस्य क्षेम स्थैर्य विजय अभय आयुरारोग्य ऐश्वर्याभिवृद्ध्यर्थं, धर्मार्थ काम मोक्ष चतुर्विध फल पुरुषार्थ सिद्ध्यर्थं, इष्ट काम्यार्थ सिद्ध्यर्थं, श्री {deity} प्रीत्यर्थं यथाशक्ति ध्यान आवाहनादि षोडशोपचार पूजां करिष्ये॥',
      masa: '{name} मासे, ', wife: 'धर्मपत्नी समेतः ', gotra: '(गोत्र)', name: '(नाम)',
      ayana: ['उत्तरायणे', 'दक्षिणायने'], ritu: ['वसन्त', 'ग्रीष्म', 'वर्षा', 'शरद्', 'हेमन्त', 'शिशिर'], paksha: { shukla: 'शुक्ल', krishna: 'कृष्ण' },
      vasara: ['भानु', 'इन्दु', 'भौम', 'सौम्य', 'गुरु', 'भृगु', 'स्थिर'],
      months: ['चैत्र', 'वैशाख', 'ज्येष्ठ', 'आषाढ', 'श्रावण', 'भाद्रपद', 'आश्विन', 'कार्तिक', 'मार्गशीर्ष', 'पौष', 'माघ', 'फाल्गुन'],
      tithi: ['प्रतिपत्', 'द्वितीया', 'तृतीया', 'चतुर्थी', 'पञ्चमी', 'षष्ठी', 'सप्तमी', 'अष्टमी', 'नवमी', 'दशमी', 'एकादशी', 'द्वादशी', 'त्रयोदशी', 'चतुर्दशी', 'पूर्णिमा', 'अमावास्या'],
      nakshatra: ['अश्विनी', 'भरणी', 'कृत्तिका', 'रोहिणी', 'मृगशिरा', 'आर्द्रा', 'पुनर्वसु', 'पुष्य', 'आश्लेषा', 'मघा', 'पूर्वफाल्गुनी', 'उत्तरफाल्गुनी', 'हस्त', 'चित्रा', 'स्वाती', 'विशाखा', 'अनुराधा', 'ज्येष्ठा', 'मूल', 'पूर्वाषाढा', 'उत्तराषाढा', 'श्रवण', 'धनिष्ठा', 'शतभिषक्', 'पूर्वभाद्रपदा', 'उत्तरभाद्रपदा', 'रेवती'],
      deity: { ganesha: 'महागणपति', shiva: 'परमेश्वर', vishnu: 'महाविष्णु', lakshmi: 'महालक्ष्मी', venkateswara: 'वेङ्कटेश्वर स्वामी', durga: 'दुर्गा परमेश्वरी', hanuman: 'हनुमत्', subrahmanya: 'सुब्रह्मण्य स्वामी', satyanarayana: 'सत्यनारायण स्वामी', navagraha: 'नवग्रह देवता' },
    },
    en: {
      text: 'Mamopatta samasta duritakshaya dvara Shri Parameshvara prityartham, shubhe shobhane muhurte, Shri Mahavishnor ajnaya pravartamanasya adya Brahmanah dvitiya parardhe, Shvetavaraha kalpe, Vaivasvata manvantare, Kaliyuge prathama pade, Jambudvipe, Bharatavarshe, Bharatakhande, {place} pradeshe, asmin vartamane vyavaharika chandramanena Shri {samvatsara} nama samvatsare, {ayana}, {ritu} ritau, {masa}{paksha} pakshe, {tithi} tithau, {vasara} vasare, {nakshatra} nakshatre, shubha yoge, shubha karane, evam guna visheshana vishishtayam shubha tithau, {gotra} gotrah {name} namadheyah {wife}mama sakutumbasya kshema sthairya vijaya abhaya ayurarogya aishvaryabhivriddhyartham, dharmartha kama moksha chaturvidha phala purushartha siddhyartham, ishta kamyartha siddhyartham, Shri {deity} prityartham yathashakti dhyana avahanadi shodashopachara pujam karishye.',
      masa: '{name} mase, ', wife: 'dharmapatni sametah ', gotra: '(gotra)', name: '(name)',
      ayana: ['Uttarayane', 'Dakshinayane'], ritu: ['Vasanta', 'Grishma', 'Varsha', 'Sharad', 'Hemanta', 'Shishira'], paksha: { shukla: 'Shukla', krishna: 'Krishna' },
      vasara: ['Bhanu', 'Indu', 'Bhauma', 'Saumya', 'Guru', 'Bhrigu', 'Sthira'],
      months: ['Chaitra', 'Vaishakha', 'Jyeshtha', 'Ashadha', 'Shravana', 'Bhadrapada', 'Ashvayuja', 'Kartika', 'Margashira', 'Pushya', 'Magha', 'Phalguna'],
      tithi: ['Pratipat', 'Dvitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dvadashi', 'Trayodashi', 'Chaturdashi', 'Purnima', 'Amavasya'],
      nakshatra: ['Ashvini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purvaphalguni', 'Uttaraphalguni', 'Hasta', 'Chitra', 'Svati', 'Vishakha', 'Anuradha', 'Jyeshtha', 'Mula', 'Purvashadha', 'Uttarashadha', 'Shravana', 'Dhanishtha', 'Shatabhishak', 'Purvabhadra', 'Uttarabhadra', 'Revati'],
      deity: { ganesha: 'Mahaganapati', shiva: 'Parameshvara', vishnu: 'Mahavishnu', lakshmi: 'Mahalakshmi', venkateswara: 'Venkateshvara Svami', durga: 'Durga Parameshvari', hanuman: 'Hanumat', subrahmanya: 'Subrahmanya Svami', satyanarayana: 'Satyanarayana Svami', navagraha: 'Navagraha devata' },
    },
  };
  const SANKALP_UI = {
    en: { sub: 'Your puja sankalp, filled in for today', date: 'Date of the puja', time: 'Time of the puja', gotra: 'Gotra (optional)', name: 'Your name (optional)', deity: 'Puja for', wife: 'Doing the puja with my wife', script: 'Say it in',
      scripts: { te: 'Telugu script', sa: 'Devanagari', en: 'English letters' }, make: 'Fill in my sankalp', how: 'How to take the sankalp',
      steps: ['Sit facing east or north after your bath, with the lamp lit.', 'Take a little water, a few akshatas (rice with turmeric) and a flower in your right palm, and cover it with your left hand.', 'Say the sankalp slowly, word by word. Where it says gotra and name, say yours.', 'At "karishye", let the water and rice fall into the plate in front of the god. Then start the puja.'],
      filled: 'Filled in for {place}, {date} at {time}: {tithi} tithi, {nakshatra} nakshatra.' },
    te: { sub: 'ఈ రోజు పంచాంగంతో మీ పూజ సంకల్పం', date: 'పూజ తేదీ', time: 'పూజ సమయం', gotra: 'గోత్రం (ఐచ్ఛికం)', name: 'మీ పేరు (ఐచ్ఛికం)', deity: 'ఏ దేవుడి పూజ', wife: 'ధర్మపత్నితో కలిసి పూజ చేస్తున్నాను', script: 'ఏ లిపిలో',
      scripts: { te: 'తెలుగు లిపి', sa: 'దేవనాగరి', en: 'ఇంగ్లీష్ అక్షరాలు' }, make: 'నా సంకల్పం తయారు చేయండి', how: 'సంకల్పం ఎలా చెప్పుకోవాలి',
      steps: ['స్నానం చేసి, దీపం వెలిగించి, తూర్పు గానీ ఉత్తరం గానీ ముఖం పెట్టి కూర్చోండి.', 'కుడి అరచేతిలో కొంచెం నీళ్లు, కొన్ని అక్షింతలు, ఒక పువ్వు తీసుకుని ఎడమ చేత్తో మూయండి.', 'సంకల్పం నెమ్మదిగా, మాట మాటగా చెప్పండి. గోత్రం, పేరు దగ్గర మీవి చెప్పండి.', '"కరిష్యే" అనగానే నీళ్లు, అక్షింతలు దేవుడి ముందున్న పళ్లెంలో వదలండి. తర్వాత పూజ మొదలుపెట్టండి.'],
      filled: '{place}, {date} {time} కి: {tithi} తిథి, {nakshatra} నక్షత్రం.' },
    hi: { sub: 'आज के पंचांग से भरा आपका पूजा संकल्प', date: 'पूजा की तिथि', time: 'पूजा का समय', gotra: 'गोत्र (वैकल्पिक)', name: 'आपका नाम (वैकल्पिक)', deity: 'किसकी पूजा', wife: 'धर्मपत्नी के साथ पूजा कर रहा हूँ', script: 'किस लिपि में',
      scripts: { te: 'तेलुगु लिपि', sa: 'देवनागरी', en: 'अंग्रेज़ी अक्षर' }, make: 'मेरा संकल्प भरें', how: 'संकल्प कैसे लें',
      steps: ['नहाकर, दीया जलाकर पूर्व या उत्तर की ओर मुँह करके बैठिए।', 'दाहिनी हथेली में थोड़ा जल, कुछ अक्षत और एक फूल लीजिए और बाएँ हाथ से ढक लीजिए।', 'संकल्प धीरे-धीरे, शब्द-शब्द बोलिए। गोत्र और नाम की जगह अपना बोलिए।', '"करिष्ये" कहते ही जल और अक्षत भगवान के सामने की थाली में छोड़ दीजिए। फिर पूजा शुरू कीजिए।'],
      filled: '{place}, {date} {time} के लिए: {tithi} तिथि, {nakshatra} नक्षत्र।' },
  };
  const segmentAt = (items, at) => (items || []).find(item => (!item.starts_at || item.starts_at <= at) && (!item.ends_at || at < item.ends_at)) || (items || [])[0] || null;
  // The sankalp words for a day and time: { text, tithi, nakshatra } (indices are 1-based as the server sends them).
  function sankalpText(day, options, names) {
    const words = SANKALP[options.script] || SANKALP.en;
    const at = `${day.date}T${options.time || '12:00'}`;
    const tithi = segmentAt(day.tithi, at), star = segmentAt(day.nakshatra, at);
    const tithiIndex = tithi ? tithi.index : 1, starIndex = star ? star.index : 1;
    const paksha = tithiIndex <= 15 ? 'shukla' : 'krishna';
    const tithiWord = tithiIndex === 15 ? words.tithi[14] : tithiIndex === 30 ? words.tithi[15] : words.tithi[(tithiIndex - 1) % 15];
    const sun = Number(day.sun_rashi_index) || 1;
    const uttarayana = [10, 11, 12, 1, 2, 3].includes(sun);
    const ritu = day.lunar_month ? Math.floor((day.lunar_month - 1) / 2) : Math.floor(((sun % 12)) / 2);
    const weekday = ((Number(day.weekday_index_sunday_first) || 1) - 1) % 7;
    const scriptLang = options.script === 'te' ? 'te' : options.script === 'sa' ? 'hi' : 'en';
    const samvatsara = day.samvatsara_index && names ? names.samvatsaraName(day.samvatsara_index, scriptLang) : '';
    const text = fill(words.text, {
      place: options.place || 'Bharata', samvatsara: samvatsara || '—', ayana: words.ayana[uttarayana ? 0 : 1], ritu: words.ritu[ritu],
      masa: day.lunar_month ? fill(words.masa, { name: words.months[day.lunar_month - 1] }) : '', paksha: words.paksha[paksha],
      tithi: tithiWord, vasara: words.vasara[weekday], nakshatra: words.nakshatra[starIndex - 1],
      gotra: (options.gotra || '').trim() || words.gotra, name: (options.name || '').trim() || words.name,
      wife: options.wife ? words.wife : '', deity: words.deity[options.deity] || words.deity.ganesha,
    });
    return { text, tithiIndex, starIndex };
  }
  tool({ key: 'sankalp', group: 'puja', icon: '🪔', title: { en: 'Sankalp mantra', te: 'పూజ సంకల్పం', hi: 'संकल्प मंत्र' }, sub: { en: SANKALP_UI.en.sub, te: SANKALP_UI.te.sub, hi: SANKALP_UI.hi.sub },
    render(host, ctx) {
      const ui = pick(SANKALP_UI, ctx.lang), el = ctx.el, saved = ctx.load('sankalp') || {};
      const now = new Date(), pad = n => String(n).padStart(2, '0');
      const dateIn = input(ctx, 'date', saved.date && saved.date >= ctx.todayIso ? saved.date : ctx.todayIso);
      const timeIn = input(ctx, 'time', `${pad(now.getHours())}:${pad(now.getMinutes())}`);
      const gotraIn = input(ctx, 'text', saved.gotra || ''), nameIn = input(ctx, 'text', saved.name || ctx.userName || '');
      const deities = Object.keys(SANKALP.en.deity).map(key => [key, (ctx.lang === 'te' ? SANKALP.te : ctx.lang === 'hi' ? SANKALP.sa : SANKALP.en).deity[key]]);
      const deityIn = select(ctx, deities, saved.deity || 'ganesha');
      const scriptIn = select(ctx, Object.entries(ui.scripts), saved.script || (ctx.lang === 'te' ? 'te' : ctx.lang === 'en' ? 'en' : 'sa'));
      const wifeIn = input(ctx, 'checkbox'); wifeIn.checked = !!saved.wife;
      const wifeBox = el('label', 'tool-check'); wifeBox.append(wifeIn, el('span', null, ui.wife));
      const go = el('button', 'cute-btn', `🪔 ${ui.make}`); go.type = 'button';
      const out = el('div', 'tool-out');
      const form = el('div', 'tool-form');
      form.append(field(ctx, ui.date, dateIn), field(ctx, ui.time, timeIn), field(ctx, ui.gotra, gotraIn), field(ctx, ui.name, nameIn), field(ctx, ui.deity, deityIn), field(ctx, ui.script, scriptIn), wifeBox, go);
      host.append(el('p', 'muted-note', ui.sub), form, out);
      const show = async () => {
        const options = { date: dateIn.value || ctx.todayIso, time: timeIn.value || '12:00', gotra: gotraIn.value, name: nameIn.value, deity: deityIn.value, script: scriptIn.value, wife: !!wifeIn.checked };
        ctx.save('sankalp', { gotra: options.gotra, name: options.name, deity: options.deity, script: options.script, wife: options.wife });
        out.replaceChildren(el('p', 'muted-note', ctx.copy.loading));
        let day = null;
        try { day = await ctx.fetchDay(options.date); } catch (_error) { day = null; }
        if (!day) { out.replaceChildren(el('p', 'muted-note', ctx.copy.failed)); return; }
        const place = String(day.place || ctx.city || '').split(',')[0];
        const result = sankalpText(day, { ...options, place }, ctx.names);
        const block = el('blockquote', `sankalp-text script-${options.script}`, result.text);
        const filled = fill(ui.filled, { place, date: ctx.formatDate(options.date), time: options.time, tithi: ctx.names.tithiName(result.tithiIndex, ctx.lang) || '', nakshatra: ctx.names.nakshatraName(result.starIndex, ctx.lang) || '' });
        out.replaceChildren(el('p', 'tool-filled', filled), block);
        shareRow(out, ctx, toolTitle(TOOL_LIST.find(d => d.key === 'sankalp'), ctx.lang), result.text);
        out.append(el('h4', null, ui.how), list(ctx, ui.steps, 'tool-steps'));
      };
      go.addEventListener('click', () => { void show(); });
      void show();
    } });

  /* ---------------- Beej mantras with a counter ---------------- */
  const BEEJ = [
    { key: 'Sun', sa: 'ॐ ह्रां ह्रीं ह्रौं सः सूर्याय नमः', te: 'ఓం హ్రాం హ్రీం హ్రౌం సః సూర్యాయ నమః', en: 'Om Hraam Hreem Hraum Sah Suryaya Namah', count: 7000, day: 0 },
    { key: 'Moon', sa: 'ॐ श्रां श्रीं श्रौं सः चन्द्रमसे नमः', te: 'ఓం శ్రాం శ్రీం శ్రౌం సః చంద్రమసే నమః', en: 'Om Shraam Shreem Shraum Sah Chandramase Namah', count: 11000, day: 1 },
    { key: 'Mars', sa: 'ॐ क्रां क्रीं क्रौं सः भौमाय नमः', te: 'ఓం క్రాం క్రీం క్రౌం సః భౌమాయ నమః', en: 'Om Kraam Kreem Kraum Sah Bhaumaya Namah', count: 10000, day: 2 },
    { key: 'Mercury', sa: 'ॐ ब्रां ब्रीं ब्रौं सः बुधाय नमः', te: 'ఓం బ్రాం బ్రీం బ్రౌం సః బుధాయ నమః', en: 'Om Braam Breem Braum Sah Budhaya Namah', count: 9000, day: 3 },
    { key: 'Jupiter', sa: 'ॐ ग्रां ग्रीं ग्रौं सः गुरवे नमः', te: 'ఓం గ్రాం గ్రీం గ్రౌం సః గురవే నమః', en: 'Om Graam Greem Graum Sah Gurave Namah', count: 19000, day: 4 },
    { key: 'Venus', sa: 'ॐ द्रां द्रीं द्रौं सः शुक्राय नमः', te: 'ఓం ద్రాం ద్రీం ద్రౌం సః శుక్రాయ నమః', en: 'Om Draam Dreem Draum Sah Shukraya Namah', count: 16000, day: 5 },
    { key: 'Saturn', sa: 'ॐ प्रां प्रीं प्रौं सः शनैश्चराय नमः', te: 'ఓం ప్రాం ప్రీం ప్రౌం సః శనైశ్చరాయ నమః', en: 'Om Praam Preem Praum Sah Shanaishcharaya Namah', count: 23000, day: 6 },
    { key: 'Rahu', sa: 'ॐ भ्रां भ्रीं भ्रौं सः राहवे नमः', te: 'ఓం భ్రాం భ్రీం భ్రౌం సః రాహవే నమః', en: 'Om Bhraam Bhreem Bhraum Sah Rahave Namah', count: 18000, day: 6 },
    { key: 'Ketu', sa: 'ॐ स्रां स्रीं स्रौं सः केतवे नमः', te: 'ఓం స్రాం స్రీం స్రౌం సః కేతవే నమః', en: 'Om Sraam Sreem Sraum Sah Ketave Namah', count: 17000, day: 2 },
    { key: 'ganesha', sa: 'ॐ गं गणपतये नमः', te: 'ఓం గం గణపతయే నమః', en: 'Om Gam Ganapataye Namah', count: 108, day: 3 },
    { key: 'lakshmi', sa: 'ॐ श्रीं महालक्ष्म्यै नमः', te: 'ఓం శ్రీం మహాలక్ష్మ్యై నమః', en: 'Om Shreem Mahalakshmyai Namah', count: 108, day: 5 },
    { key: 'saraswati', sa: 'ॐ ऐं सरस्वत्यै नमः', te: 'ఓం ఐం సరస్వత్యై నమః', en: 'Om Aim Sarasvatyai Namah', count: 108, day: 4 },
    { key: 'durga', sa: 'ॐ दुं दुर्गायै नमः', te: 'ఓం దుం దుర్గాయై నమః', en: 'Om Dum Durgayai Namah', count: 108, day: 2 },
    { key: 'hanuman', sa: 'ॐ हं हनुमते नमः', te: 'ఓం హం హనుమతే నమః', en: 'Om Ham Hanumate Namah', count: 108, day: 2 },
    { key: 'shiva', sa: 'ॐ नमः शिवाय', te: 'ఓం నమః శివాయ', en: 'Om Namah Shivaya', count: 108, day: 1 },
    { key: 'vishnu', sa: 'ॐ नमो नारायणाय', te: 'ఓం నమో నారాయణాయ', en: 'Om Namo Narayanaya', count: 108, day: 4 },
    { key: 'subrahmanya', sa: 'ॐ शरवणभवाय नमः', te: 'ఓం శరవణభవాయ నమః', en: 'Om Sharavanabhavaya Namah', count: 108, day: 2 },
  ];
  const BEEJ_UI = {
    en: { sub: 'Seed mantras of the nine planets and the main gods, with a counter', pick: 'Choose a mantra', day: 'Best day: {day}', full: 'Full count for the planet (done over 40 days or more): {count}', daily: 'Chant at least one mala of 108 each day.', tap: 'Tap for each chant', reset: 'Reset', rounds: 'Malas: {n}',
      how: 'Bathe, light a lamp, sit facing east, and chant with a clear mind. Keep the same time each day. Women may chant every mantra here.',
      gods: { ganesha: 'Ganesha', lakshmi: 'Lakshmi', saraswati: 'Saraswati', durga: 'Durga', hanuman: 'Hanuman', shiva: 'Shiva', vishnu: 'Vishnu', subrahmanya: 'Subrahmanya' },
      days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] },
    te: { sub: 'నవగ్రహాల, ముఖ్య దేవతల బీజ మంత్రాలు, లెక్కపెట్టే కౌంటర్‌తో', pick: 'మంత్రం ఎంచుకోండి', day: 'మంచి రోజు: {day}', full: 'గ్రహానికి పూర్తి జపం (40 రోజులు లేదా ఎక్కువలో): {count}', daily: 'రోజూ కనీసం ఒక మాల (108 సార్లు) చేయండి.', tap: 'ప్రతి జపానికి తట్టండి', reset: 'మళ్లీ మొదలు', rounds: 'మాలలు: {n}',
      how: 'స్నానం చేసి, దీపం పెట్టి, తూర్పు ముఖంగా కూర్చుని, మనసు నిలిపి జపం చేయండి. రోజూ ఒకే సమయం పాటించండి.',
      gods: { ganesha: 'వినాయకుడు', lakshmi: 'లక్ష్మీదేవి', saraswati: 'సరస్వతి', durga: 'దుర్గమ్మ', hanuman: 'ఆంజనేయస్వామి', shiva: 'శివుడు', vishnu: 'విష్ణుమూర్తి', subrahmanya: 'సుబ్రహ్మణ్యస్వామి' },
      days: ['ఆదివారం', 'సోమవారం', 'మంగళవారం', 'బుధవారం', 'గురువారం', 'శుక్రవారం', 'శనివారం'] },
    hi: { sub: 'नवग्रह और मुख्य देवताओं के बीज मंत्र, गिनती के साथ', pick: 'मंत्र चुनें', day: 'अच्छा दिन: {day}', full: 'ग्रह का पूरा जाप (40 या अधिक दिनों में): {count}', daily: 'रोज़ कम से कम एक माला (108) कीजिए।', tap: 'हर जाप पर टैप करें', reset: 'फिर से', rounds: 'मालाएँ: {n}',
      how: 'नहाकर, दीया जलाकर, पूर्व की ओर मुँह करके, मन लगाकर जाप कीजिए। रोज़ एक ही समय रखिए।',
      gods: { ganesha: 'गणेश', lakshmi: 'लक्ष्मी', saraswati: 'सरस्वती', durga: 'दुर्गा', hanuman: 'हनुमान', shiva: 'शिव', vishnu: 'विष्णु', subrahmanya: 'कार्तिकेय' },
      days: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'] },
  };
  /* ---------------- Festival puja guides ---------------- */
  const pujaGuides = ctx => ctx.pujaGuides || root.JyotishaPujaGuides || null;
  tool({ key: 'festivals', group: 'puja', icon: '🎉', title: { en: 'Festival puja guides', te: 'పండుగ పూజా విధానాలు', hi: 'त्योहार पूजा विधि' },
    sub: { en: 'Samagri, vidhi, katha, do’s and don’ts', te: 'సామగ్రి, పూజా విధానం, కథ, చేయాల్సినవి', hi: 'सामग्री, विधि, कथा, क्या करें-न करें' },
    render(host, ctx) {
      const guides = pujaGuides(ctx), el = ctx.el;
      if (!guides) { host.appendChild(el('p', 'muted-note', ctx.copy.failed)); return; }
      const copy = guides.ui(ctx.lang);
      host.appendChild(el('p', 'muted-note', copy.toolSub));
      // Upcoming festivals first (when the calendar knows their dates), the rest in the year's order.
      const today = ctx.todayIso || '';
      const next = {};
      for (const event of (ctx.events || [])) {
        if (!event || !event.key || !event.date || event.date < today) continue;
        const key = guides.guideKey(event.key);
        if (guides.hasGuide(key) && (!next[key] || event.date < next[key])) next[key] = event.date;
      }
      // Undated ones follow, from the current month round the year.
      const month = Number(today.slice(5, 7)) || 1, ahead = key => ((guides.MONTH && guides.MONTH[key]) || 13) - month + (((guides.MONTH && guides.MONTH[key]) || 13) < month ? 12 : 0);
      const keys = guides.keys().map((key, index) => ({ key, index, date: next[key] || null }))
        .sort((a, b) => (a.date && b.date ? a.date.localeCompare(b.date) : a.date ? -1 : b.date ? 1 : ahead(a.key) - ahead(b.key) || a.index - b.index));
      const name = key => (ctx.festivalName && ctx.festivalName(key)) || (ctx.specialTitle && ctx.specialTitle(key)) || key.replace(/_/g, ' ');
      let chosen = ctx.load && ctx.load('festival');
      if (!guides.hasGuide(chosen)) chosen = keys[0].key;
      const chips = el('div', 'puja-chips');
      for (const item of keys) {
        const chip = el('button', `puja-chip${item.key === chosen ? ' active' : ''}`, item.date && ctx.formatDate ? `${name(item.key)} · ${ctx.formatDate(item.date)}` : name(item.key));
        chip.type = 'button'; chip.dataset.festival = item.key;
        chip.addEventListener('click', () => { if (ctx.save) ctx.save('festival', item.key); ctx.rerender(); });
        chips.appendChild(chip);
      }
      host.append(el('h4', null, copy.pickFestival), chips, el('h3', 'puja-guide-title', `🪔 ${name(chosen)}`), guides.renderGuide(el, chosen, ctx.lang));
    } });

  tool({ key: 'beej', group: 'puja', icon: '🕉️', title: { en: 'Beej mantras', te: 'బీజ మంత్రాలు', hi: 'बीज मंत्र' }, sub: { en: BEEJ_UI.en.sub, te: BEEJ_UI.te.sub, hi: BEEJ_UI.hi.sub },
    render(host, ctx) {
      const ui = pick(BEEJ_UI, ctx.lang), el = ctx.el, saved = ctx.load('beej') || {};
      const label = item => ui.gods[item.key] || ctx.bodyName(item.key);
      const chooser = select(ctx, BEEJ.map(item => [item.key, label(item)]), saved.key || 'Sun');
      const out = el('div', 'tool-out');
      host.append(el('p', 'muted-note', ui.sub), field(ctx, ui.pick, chooser), out);
      const show = () => {
        const item = BEEJ.find(row => row.key === chooser.value) || BEEJ[0];
        const state = ctx.load('beej') || {}, count = state.key === item.key ? Number(state.count) || 0 : 0;
        const mantra = ctx.lang === 'te' ? item.te : ctx.lang === 'en' ? `${item.en}\n${item.sa}` : item.sa;
        const counter = el('button', 'beej-tap', String(count % 108)); counter.type = 'button';
        const rounds = el('p', 'muted-note', fill(ui.rounds, { n: String(Math.floor(count / 108)) }));
        const reset = el('button', 'cute-btn soft', ui.reset); reset.type = 'button';
        let current = count;
        counter.addEventListener('click', () => { current += 1; counter.textContent = String(current % 108); rounds.textContent = fill(ui.rounds, { n: String(Math.floor(current / 108)) }); ctx.save('beej', { key: item.key, count: current }); });
        reset.addEventListener('click', () => { current = 0; counter.textContent = '0'; rounds.textContent = fill(ui.rounds, { n: '0' }); ctx.save('beej', { key: item.key, count: 0 }); });
        out.replaceChildren(el('blockquote', 'beej-mantra', mantra), el('p', null, fill(ui.day, { day: ui.days[item.day] })),
          el('p', null, item.count > 108 ? fill(ui.full, { count: item.count.toLocaleString('en-IN') }) : ui.daily), el('p', 'muted-note', ui.how),
          el('small', 'muted-note', ui.tap), counter, rounds, reset);
        shareRow(out, ctx, label(item), `${mantra}`);
      };
      chooser.addEventListener('change', () => { ctx.save('beej', { key: chooser.value, count: 0 }); show(); });
      show();
    } });

  /* ---------------- Remedies for each planet ---------------- */
  const PLANET_REMEDY = {
    en: {
      sub: 'Simple remedies for each of the nine planets', weakTitle: 'Planets in your chart that ask for care', none: 'No planet in your chart is debilitated or badly placed; keep the daily habits below.',
      weakWhy: { debilitated: 'debilitated in {sign}', dusthana: 'in house {house}' }, signs: 'Signs it needs care', do: 'What to do',
      Sun: { signs: 'Low confidence, trouble with father or bosses, eyes and heart need care.', do: ['Offer water to the rising Sun every morning from a copper vessel.', 'Read Aditya Hrudayam on Sundays.', 'Give wheat and jaggery to someone in need on Sunday.', 'Respect your father and seniors; get up before sunrise.'] },
      Moon: { signs: 'Restless mind, mood swings, poor sleep, worry about mother.', do: ['On Mondays pour water or milk on the Shiva lingam.', 'Say Om Namah Shivaya 108 times on Mondays.', 'Give rice, milk or white clothes on Monday.', 'Look after your mother and drink enough water.'] },
      Mars: { signs: 'Quick anger, quarrels with siblings, cuts and burns, property disputes.', do: ['On Tuesdays light a lamp before Hanuman and read the Chalisa.', 'Visit a Subrahmanya temple on Tuesday or Shashthi.', 'Give red lentils (masoor dal) on Tuesday.', 'Do physical work or exercise and keep your temper down.'] },
      Mercury: { signs: 'Trouble in studies, speech, business deals and nerves.', do: ['On Wednesdays offer durva grass to Ganapati.', 'Read Vishnu Sahasranamam on Wednesdays.', 'Give green gram and notebooks to students.', 'Speak gently and keep your word in business.'] },
      Jupiter: { signs: 'Delay in marriage or children, money stuck, lack of guidance.', do: ['On Thursdays visit a Dakshinamurthy, Sai or Vishnu temple with yellow flowers.', 'Say Om Gurave Namaha 108 times on Thursdays.', 'Give chana dal, turmeric and bananas, or feed people at annadanam.', 'Respect teachers and elders.'] },
      Venus: { signs: 'Problems in marriage and comforts, skin and sugar levels need care.', do: ['On Fridays light a ghee lamp for Lakshmi Devi and offer white flowers.', 'Read Sri Suktam or Lakshmi Ashtottaram on Fridays.', 'Give rice, curd, sugar or white clothes on Friday.', 'Keep the house clean and respect women at home.'] },
      Saturn: { signs: 'Delays, hard work with little reward, joint pain, loneliness.', do: ['On Saturdays light a sesame-oil lamp for Shani and visit Venkateswara or Hanuman.', 'Say Om Sham Shanaishcharaya Namaha 108 times.', 'Give black sesame, oil or a blanket to a poor worker.', 'Be fair to servants and workers; never cheat.'] },
      Rahu: { signs: 'Confusion, sudden ups and downs, fears, bad habits.', do: ['Worship Durga Ammavaru on Tuesdays and Fridays; Rahu kalam puja is traditional.', 'Say Om Rahave Namaha 108 times on Saturdays.', 'Feed a street dog; give blankets to the poor.', 'Keep away from alcohol, gambling and shortcuts.'] },
      Ketu: { signs: 'Loss of interest, sudden detachment, small injuries, skin trouble.', do: ['Pray to Ganapati every day and offer durva grass.', 'Say Om Ketave Namaha 108 times on Tuesdays.', 'Feed a street dog; give a multi-coloured blanket to the poor.', 'Spend some time daily in quiet prayer or meditation.'] },
    },
    te: {
      sub: 'నవగ్రహాలకు సులభ పరిహారాలు', weakTitle: 'మీ జాతకంలో జాగ్రత్త కోరే గ్రహాలు', none: 'మీ జాతకంలో నీచలో గానీ దుస్థానంలో గానీ ఉన్న గ్రహం లేదు; కింద రోజువారీ అలవాట్లు పాటించండి.',
      weakWhy: { debilitated: '{sign}లో నీచ', dusthana: '{house}వ ఇంట్లో' }, signs: 'ఈ సంకేతాలు కనిపిస్తే', do: 'ఏం చేయాలి',
      Sun: { signs: 'ఆత్మవిశ్వాసం తగ్గడం, తండ్రితో గానీ పై అధికారులతో గానీ ఇబ్బంది, కళ్లు, గుండె జాగ్రత్త.', do: ['రోజూ ఉదయం రాగి చెంబుతో సూర్యుడికి అర్ఘ్యం ఇవ్వండి.', 'ఆదివారం ఆదిత్య హృదయం చదవండి.', 'ఆదివారం అవసరమున్నవాళ్లకు గోధుమలు, బెల్లం ఇవ్వండి.', 'నాన్నగారిని, పెద్దలను గౌరవించండి; సూర్యోదయానికి ముందే లేవండి.'] },
      Moon: { signs: 'మనసు నిలకడ లేకపోవడం, మూడ్ మారడం, నిద్ర పట్టకపోవడం, అమ్మ గురించి దిగులు.', do: ['సోమవారం శివలింగానికి నీళ్లో పాలో పోయండి.', 'సోమవారం ఓం నమః శివాయ 108 సార్లు చెప్పండి.', 'సోమవారం బియ్యం, పాలు గానీ తెల్లబట్టలు గానీ దానం చేయండి.', 'అమ్మను బాగా చూసుకోండి, నీళ్లు సరిగా తాగండి.'] },
      Mars: { signs: 'తొందరగా కోపం, అన్నదమ్ములతో గొడవలు, దెబ్బలు, భూమి తగాదాలు.', do: ['మంగళవారం ఆంజనేయస్వామి ముందు దీపం పెట్టి హనుమాన్ చాలీసా చదవండి.', 'మంగళవారం గానీ షష్ఠి రోజు గానీ సుబ్రహ్మణ్యస్వామి గుడికి వెళ్లండి.', 'మంగళవారం ఎర్ర కందిపప్పు (మసూర్) దానం చేయండి.', 'శరీర శ్రమ, వ్యాయామం చేయండి; కోపం తగ్గించుకోండి.'] },
      Mercury: { signs: 'చదువులో, మాటలో, వ్యాపార లావాదేవీల్లో ఇబ్బంది, నరాల బలహీనత.', do: ['బుధవారం వినాయకుడికి గరిక సమర్పించండి.', 'బుధవారం విష్ణు సహస్రనామం చదవండి.', 'విద్యార్థులకు పెసలు, నోట్‌బుక్కులు ఇవ్వండి.', 'మెత్తగా మాట్లాడండి, వ్యాపారంలో మాట నిలబెట్టుకోండి.'] },
      Jupiter: { signs: 'పెళ్లి, సంతానం ఆలస్యం, డబ్బు ఆగిపోవడం, సరైన మార్గదర్శనం లేకపోవడం.', do: ['గురువారం దక్షిణామూర్తి, సాయిబాబా లేదా విష్ణు ఆలయానికి పసుపు పూలతో వెళ్లండి.', 'గురువారం ఓం గురవే నమః 108 సార్లు చెప్పండి.', 'శనగపప్పు, పసుపు, అరటిపండ్లు దానం చేయండి, లేదా అన్నదానంలో భోజనం పెట్టండి.', 'గురువులను, పెద్దలను గౌరవించండి.'] },
      Venus: { signs: 'దాంపత్యంలో, సుఖసౌకర్యాల్లో ఇబ్బంది; చర్మం, షుగర్ జాగ్రత్త.', do: ['శుక్రవారం లక్ష్మీదేవికి నెయ్యి దీపం పెట్టి తెల్లపూలు సమర్పించండి.', 'శుక్రవారం శ్రీసూక్తం గానీ లక్ష్మీ అష్టోత్తరం గానీ చదవండి.', 'శుక్రవారం బియ్యం, పెరుగు, పంచదార గానీ తెల్లబట్టలు గానీ దానం చేయండి.', 'ఇల్లు శుభ్రంగా ఉంచండి, ఇంట్లో ఆడవాళ్లను గౌరవించండి.'] },
      Saturn: { signs: 'ఆలస్యాలు, ఎంత కష్టపడ్డా ఫలితం తక్కువ, కీళ్ల నొప్పులు, ఒంటరితనం.', do: ['శనివారం శనీశ్వరుడికి నువ్వుల నూనె దీపం పెట్టి, వెంకటేశ్వరస్వామి లేదా ఆంజనేయస్వామి గుడికి వెళ్లండి.', 'ఓం శం శనైశ్చరాయ నమః 108 సార్లు చెప్పండి.', 'పేద కూలీకి నల్ల నువ్వులు, నూనె గానీ దుప్పటి గానీ ఇవ్వండి.', 'పనివాళ్లతో న్యాయంగా ఉండండి; ఎప్పుడూ మోసం చేయకండి.'] },
      Rahu: { signs: 'అయోమయం, ఒక్కసారిగా ఎత్తుపల్లాలు, భయాలు, చెడు అలవాట్లు.', do: ['మంగళ, శుక్రవారాల్లో దుర్గమ్మను పూజించండి; రాహుకాలంలో దీపం పెట్టడం ఆచారం.', 'శనివారం ఓం రాహవే నమః 108 సార్లు చెప్పండి.', 'వీధి కుక్కకు అన్నం పెట్టండి; పేదలకు దుప్పట్లు ఇవ్వండి.', 'మద్యం, జూదం, అడ్డదారులకు దూరంగా ఉండండి.'] },
      Ketu: { signs: 'దేనిమీదా ఆసక్తి లేకపోవడం, ఒక్కసారిగా వైరాగ్యం, చిన్న గాయాలు, చర్మ సమస్యలు.', do: ['రోజూ వినాయకుడిని ప్రార్థించి గరిక సమర్పించండి.', 'మంగళవారం ఓం కేతవే నమః 108 సార్లు చెప్పండి.', 'వీధి కుక్కకు అన్నం పెట్టండి; పేదలకు రంగురంగుల దుప్పటి ఇవ్వండి.', 'రోజూ కొంతసేపు నిశ్శబ్దంగా ప్రార్థన గానీ ధ్యానం గానీ చేయండి.'] },
    },
    hi: {
      sub: 'नौ ग्रहों के सरल उपाय', weakTitle: 'आपकी कुंडली में जिन ग्रहों पर ध्यान चाहिए', none: 'आपकी कुंडली में कोई ग्रह नीच या बुरे भाव में नहीं है; नीचे की रोज़ की आदतें रखिए।',
      weakWhy: { debilitated: '{sign} में नीच', dusthana: '{house}वें भाव में' }, signs: 'ये संकेत दिखें तो', do: 'क्या करें',
      Sun: { signs: 'आत्मविश्वास में कमी, पिता या बॉस से तनाव, आँखों और दिल का ध्यान।', do: ['रोज़ सुबह तांबे के लोटे से सूर्य को जल चढ़ाइए।', 'रविवार को आदित्य हृदय स्तोत्र पढ़िए।', 'रविवार को ज़रूरतमंद को गेहूँ और गुड़ दीजिए।', 'पिता और बड़ों का आदर कीजिए; सूर्योदय से पहले उठिए।'] },
      Moon: { signs: 'बेचैन मन, मूड बदलना, नींद न आना, माँ की चिंता।', do: ['सोमवार को शिवलिंग पर जल या दूध चढ़ाइए।', 'सोमवार को ॐ नमः शिवाय 108 बार बोलिए।', 'सोमवार को चावल, दूध या सफेद कपड़े दान कीजिए।', 'माँ का ख़याल रखिए और पानी पूरा पीजिए।'] },
      Mars: { signs: 'जल्दी गुस्सा, भाई-बहनों से झगड़े, चोट, ज़मीन के विवाद।', do: ['मंगलवार को हनुमान जी के सामने दीया जलाकर चालीसा पढ़िए।', 'मंगलवार को मसूर की दाल दान कीजिए।', 'मंगलवार या षष्ठी को कार्तिकेय के दर्शन कीजिए।', 'शारीरिक मेहनत या व्यायाम कीजिए और गुस्से पर काबू रखिए।'] },
      Mercury: { signs: 'पढ़ाई, बोलचाल, व्यापार के सौदों और नसों में परेशानी।', do: ['बुधवार को गणेश जी को दूर्वा चढ़ाइए।', 'बुधवार को विष्णु सहस्रनाम पढ़िए।', 'विद्यार्थियों को मूँग और कॉपियाँ दीजिए।', 'मीठा बोलिए और व्यापार में वादा निभाइए।'] },
      Jupiter: { signs: 'विवाह या संतान में देरी, पैसा अटकना, सही मार्गदर्शन न मिलना।', do: ['गुरुवार को पीले फूल लेकर विष्णु, साईं या बृहस्पति देव के दर्शन कीजिए।', 'गुरुवार को ॐ गुरवे नमः 108 बार बोलिए।', 'चने की दाल, हल्दी, केले दान कीजिए या भंडारे में भोजन कराइए।', 'गुरुओं और बड़ों का आदर कीजिए।'] },
      Venus: { signs: 'वैवाहिक जीवन और सुख-सुविधा में दिक्कत; त्वचा और शुगर का ध्यान।', do: ['शुक्रवार को लक्ष्मी माँ के लिए घी का दीया जलाकर सफेद फूल चढ़ाइए।', 'शुक्रवार को श्री सूक्त या लक्ष्मी अष्टोत्तर पढ़िए।', 'शुक्रवार को चावल, दही, चीनी या सफेद कपड़े दान कीजिए।', 'घर साफ रखिए और घर की महिलाओं का आदर कीजिए।'] },
      Saturn: { signs: 'देरी, मेहनत ज़्यादा फल कम, जोड़ों का दर्द, अकेलापन।', do: ['शनिवार को शनि देव के लिए तिल के तेल का दीया जलाइए और हनुमान जी के दर्शन कीजिए।', 'ॐ शं शनैश्चराय नमः 108 बार बोलिए।', 'किसी गरीब मज़दूर को काले तिल, तेल या कंबल दीजिए।', 'काम करने वालों के साथ न्याय कीजिए; कभी धोखा मत दीजिए।'] },
      Rahu: { signs: 'उलझन, अचानक उतार-चढ़ाव, डर, बुरी आदतें।', do: ['मंगलवार और शुक्रवार को दुर्गा माँ की पूजा कीजिए।', 'शनिवार को ॐ राहवे नमः 108 बार बोलिए।', 'कुत्ते को रोटी खिलाइए; गरीबों को कंबल दीजिए।', 'शराब, जुए और शॉर्टकट से दूर रहिए।'] },
      Ketu: { signs: 'किसी चीज़ में मन न लगना, अचानक वैराग्य, छोटी चोटें, त्वचा की दिक्कत।', do: ['रोज़ गणेश जी की प्रार्थना कीजिए और दूर्वा चढ़ाइए।', 'मंगलवार को ॐ केतवे नमः 108 बार बोलिए।', 'कुत्ते को रोटी खिलाइए; गरीबों को रंग-बिरंगा कंबल दीजिए।', 'रोज़ कुछ देर शांत होकर प्रार्थना या ध्यान कीजिए।'] },
    },
  };
  const PLANETS9 = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
  // Planets that ask for care: debilitated, or (Sun to Saturn) in house 6, 8 or 12 from the Lagna.
  function weakPlanets(details) {
    const planets = details && details.planets;
    if (!planets) return [];
    const out = [];
    for (const name of PLANETS9) {
      const row = planets[name];
      if (!row) continue;
      if (row.dignity === 'debilitated') out.push({ planet: name, why: 'debilitated', sign: row.rashi_index });
      else if (!['Rahu', 'Ketu'].includes(name) && [6, 8, 12].includes(Number(row.whole_sign_bhava)) && row.dignity !== 'own' && row.dignity !== 'exalted') out.push({ planet: name, why: 'dusthana', house: Number(row.whole_sign_bhava) });
    }
    return out;
  }
  tool({ key: 'remedies', group: 'puja', icon: '🪐', title: { en: 'Planet remedies', te: 'గ్రహ పరిహారాలు', hi: 'ग्रहों के उपाय' }, sub: { en: PLANET_REMEDY.en.sub, te: PLANET_REMEDY.te.sub, hi: PLANET_REMEDY.hi.sub },
    render(host, ctx) {
      const copy = pick(PLANET_REMEDY, ctx.lang), el = ctx.el;
      host.appendChild(el('p', 'muted-note', copy.sub));
      if (ctx.details) {
        const weak = weakPlanets(ctx.details), box = el('section', 'tool-callout');
        box.appendChild(el('h4', null, copy.weakTitle));
        box.appendChild(weak.length ? list(ctx, weak.map(item => `${ctx.bodyName(item.planet)}: ${fill(copy.weakWhy[item.why], { sign: ctx.signName(item.sign), house: String(item.house) })}`)) : el('p', null, copy.none));
        host.appendChild(box);
      }
      for (const name of PLANETS9) {
        const item = copy[name], card = el('details', 'tool-card');
        card.append(el('summary', null, `${ctx.bodyName(name)}`), el('p', null, `${copy.signs}: ${item.signs}`), el('h5', null, copy.do), list(ctx, item.do, 'tool-steps'));
        if (ctx.details && weakPlanets(ctx.details).some(w => w.planet === name)) card.open = true;
        host.appendChild(card);
      }
    } });

  /* ---------------- Rudraksha ---------------- */
  const RUDRAKSHA = {
    en: { sub: 'Which rudraksha suits you, and how to wear it', yours: 'For your Lagna ({sign}, ruled by {planet}): {mukhi} mukhi', moonYours: 'From your Moon sign ({sign}, ruled by {planet}): {mukhi} mukhi', safe: 'Five mukhi suits everyone and is the safest to start with.', mukhi: '{n} mukhi', how: 'How to wear it',
      steps: ['Buy a real bead from a trusted temple shop; check it sinks in water and the lines run end to end.', 'On a Monday morning, bathe and wash the bead in raw milk, then in Ganga water or clean water.', 'Keep it before Shiva, light a lamp, and say Om Namah Shivaya 108 times.', 'Wear it in a red or black thread, or silver, so it touches the skin. Take it off at night, at funerals and in the bathroom.'],
      rows: [[1, 'Sun', 'Lord Shiva', 'focus, leadership, inner calm'], [2, 'Moon', 'Ardhanarishvara', 'peace of mind, harmony between husband and wife'], [3, 'Mars', 'Agni', 'confidence, freedom from past guilt'], [4, 'Mercury', 'Brahma', 'memory, speech, studies'], [5, 'Jupiter', 'Kalagni Rudra', 'health, calm; good for everyone'], [6, 'Venus', 'Kartikeya', 'love, art, willpower'], [7, 'Saturn', 'Mahalakshmi', 'money flow, relief in Saturn periods'], [8, 'Rahu', 'Ganesha', 'removes obstacles, steadies the mind'], [9, 'Ketu', 'Durga', 'courage and protection'], [10, '', 'Vishnu', 'protection from negativity and evil eye'], [11, '', 'Hanuman', 'courage, safe travel'], [12, 'Sun', 'Surya', 'radiance, success in government work'], [13, 'Venus', 'Kamadeva', 'attraction, wishes fulfilled'], [14, 'Saturn', 'Hanuman and Shiva', 'intuition, strong protection']] },
    te: { sub: 'మీకు ఏ రుద్రాక్ష సరిపోతుంది, ఎలా ధరించాలి', yours: 'మీ లగ్నం ({sign}, అధిపతి {planet}) ప్రకారం: {mukhi} ముఖి', moonYours: 'మీ చంద్రరాశి ({sign}, అధిపతి {planet}) ప్రకారం: {mukhi} ముఖి', safe: 'పంచముఖి అందరికీ సరిపోతుంది; మొదట దాంతో మొదలుపెట్టడం సురక్షితం.', mukhi: '{n} ముఖి', how: 'ఎలా ధరించాలి',
      steps: ['నమ్మకమైన ఆలయ దుకాణంలో అసలైన రుద్రాక్ష కొనండి; నీళ్లలో మునుగుతుందా, రేఖలు చివరి వరకు ఉన్నాయా చూడండి.', 'సోమవారం ఉదయం స్నానం చేసి, రుద్రాక్షను పచ్చిపాలతో, తర్వాత గంగాజలంతో గానీ శుభ్రమైన నీళ్లతో గానీ కడగండి.', 'శివుడి ముందు పెట్టి, దీపం వెలిగించి, ఓం నమః శివాయ 108 సార్లు చెప్పండి.', 'ఎర్ర దారంలో గానీ నల్ల దారంలో గానీ వెండిలో గానీ ఒంటికి తగిలేలా ధరించండి. రాత్రి, అంత్యక్రియలకు వెళ్లినప్పుడు, బాత్‌రూమ్‌లో తీసేయండి.'],
      rows: [[1, 'Sun', 'పరమశివుడు', 'ఏకాగ్రత, నాయకత్వం, మనశ్శాంతి'], [2, 'Moon', 'అర్ధనారీశ్వరుడు', 'మనశ్శాంతి, భార్యాభర్తల అన్యోన్యత'], [3, 'Mars', 'అగ్నిదేవుడు', 'ఆత్మవిశ్వాసం, పాత బాధల నుంచి విముక్తి'], [4, 'Mercury', 'బ్రహ్మదేవుడు', 'జ్ఞాపకశక్తి, మాట, చదువు'], [5, 'Jupiter', 'కాలాగ్ని రుద్రుడు', 'ఆరోగ్యం, ప్రశాంతత; అందరికీ మంచిది'], [6, 'Venus', 'కుమారస్వామి', 'ప్రేమ, కళలు, సంకల్పబలం'], [7, 'Saturn', 'మహాలక్ష్మి', 'ధనప్రవాహం, శని దశల్లో ఉపశమనం'], [8, 'Rahu', 'వినాయకుడు', 'ఆటంకాలు తొలగిస్తుంది, మనసు నిలుపుతుంది'], [9, 'Ketu', 'దుర్గమ్మ', 'ధైర్యం, రక్షణ'], [10, '', 'విష్ణుమూర్తి', 'దృష్టి దోషం, చెడు నుంచి రక్షణ'], [11, '', 'ఆంజనేయస్వామి', 'ధైర్యం, క్షేమంగా ప్రయాణం'], [12, 'Sun', 'సూర్యభగవానుడు', 'తేజస్సు, ప్రభుత్వ పనుల్లో విజయం'], [13, 'Venus', 'మన్మథుడు', 'ఆకర్షణ, కోరికలు నెరవేరడం'], [14, 'Saturn', 'ఆంజనేయస్వామి, శివుడు', 'అంతర్దృష్టి, గట్టి రక్షణ']] },
    hi: { sub: 'कौन सा रुद्राक्ष आपके लिए सही है और कैसे पहनें', yours: 'आपके लग्न ({sign}, स्वामी {planet}) के अनुसार: {mukhi} मुखी', moonYours: 'आपकी चंद्र राशि ({sign}, स्वामी {planet}) के अनुसार: {mukhi} मुखी', safe: 'पंचमुखी सबके लिए ठीक है; शुरुआत उसी से करना सबसे सुरक्षित है।', mukhi: '{n} मुखी', how: 'कैसे पहनें',
      steps: ['भरोसेमंद मंदिर की दुकान से असली रुद्राक्ष लीजिए; देखिए कि पानी में डूबता है और धारियाँ सिरे से सिरे तक हैं।', 'सोमवार सुबह नहाकर रुद्राक्ष को कच्चे दूध से, फिर गंगाजल या साफ पानी से धोइए।', 'शिव जी के सामने रखकर दीया जलाइए और ॐ नमः शिवाय 108 बार बोलिए।', 'लाल या काले धागे या चाँदी में ऐसे पहनिए कि त्वचा को छुए। रात में, अंतिम संस्कार में और बाथरूम में उतार दीजिए।'],
      rows: [[1, 'Sun', 'भगवान शिव', 'एकाग्रता, नेतृत्व, मन की शांति'], [2, 'Moon', 'अर्धनारीश्वर', 'मन की शांति, पति-पत्नी में सामंजस्य'], [3, 'Mars', 'अग्नि देव', 'आत्मविश्वास, पुराने बोझ से मुक्ति'], [4, 'Mercury', 'ब्रह्मा', 'याददाश्त, वाणी, पढ़ाई'], [5, 'Jupiter', 'कालाग्नि रुद्र', 'स्वास्थ्य, शांति; सबके लिए अच्छा'], [6, 'Venus', 'कार्तिकेय', 'प्रेम, कला, इच्छाशक्ति'], [7, 'Saturn', 'महालक्ष्मी', 'धन का प्रवाह, शनि की दशा में राहत'], [8, 'Rahu', 'गणेश', 'बाधाएँ दूर, मन स्थिर'], [9, 'Ketu', 'दुर्गा', 'साहस और रक्षा'], [10, '', 'विष्णु', 'नज़र और नकारात्मकता से रक्षा'], [11, '', 'हनुमान', 'साहस, सुरक्षित यात्रा'], [12, 'Sun', 'सूर्य', 'तेज, सरकारी कामों में सफलता'], [13, 'Venus', 'कामदेव', 'आकर्षण, इच्छाएँ पूरी'], [14, 'Saturn', 'हनुमान और शिव', 'अंतर्ज्ञान, मज़बूत रक्षा']] },
  };
  const SIGN_LORD = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
  const LORD_MUKHI = { Sun: 1, Moon: 2, Mars: 3, Mercury: 4, Jupiter: 5, Venus: 6, Saturn: 7 };
  tool({ key: 'rudraksha', group: 'puja', icon: '📿', title: { en: 'Rudraksha guide', te: 'రుద్రాక్ష', hi: 'रुद्राक्ष' }, sub: { en: RUDRAKSHA.en.sub, te: RUDRAKSHA.te.sub, hi: RUDRAKSHA.hi.sub },
    render(host, ctx) {
      const copy = pick(RUDRAKSHA, ctx.lang), el = ctx.el;
      host.appendChild(el('p', 'muted-note', copy.sub));
      const lagna = ctx.details && ctx.details.lagna ? ctx.details.lagna.rashi_index : null;
      const moon = ctx.details && ctx.details.planets && ctx.details.planets.Moon ? ctx.details.planets.Moon.rashi_index : ctx.moonSign || null;
      const mine = [];
      if (lagna) { const lord = SIGN_LORD[lagna - 1]; mine.push(fill(copy.yours, { sign: ctx.signName(lagna), planet: ctx.bodyName(lord), mukhi: String(LORD_MUKHI[lord]) })); }
      else if (moon) { const lord = SIGN_LORD[moon - 1]; mine.push(fill(copy.moonYours, { sign: ctx.signName(moon), planet: ctx.bodyName(lord), mukhi: String(LORD_MUKHI[lord]) })); }
      mine.push(copy.safe);
      const box = el('section', 'tool-callout'); box.appendChild(list(ctx, mine)); host.appendChild(box);
      const table = el('div', 'tool-table');
      for (const [n, planet, deity, use] of copy.rows) {
        const row = el('div', 'tool-row'); row.append(el('b', null, fill(copy.mukhi, { n: String(n) })), el('span', null, `${deity}${planet ? ` · ${ctx.bodyName(planet)}` : ''}`), el('small', null, use));
        table.appendChild(row);
      }
      host.append(table, el('h4', null, copy.how), list(ctx, copy.steps, 'tool-steps'));
      if (!ctx.details) needKundli(host, ctx);
    } });

  /* ---------------- Ishta devata ---------------- */
  const ISHTA = {
    en: { sub: 'Your family-chosen god from the chart (Jaimini method)', ak: 'Atmakaraka (soul planet): {planet}', kk: 'Karakamsha (its Navamsa sign): {sign}', twelfth: '12th from Karakamsha: {sign}', by: 'Deity shown by {planet}', yours: 'Your Ishta Devata: {deity}', how: 'How to worship',
      deity: { Sun: 'Lord Shiva or Sri Rama', Moon: 'Gauri (Parvati) or Sri Krishna', Mars: 'Subrahmanya Swamy or Hanuman', Mercury: 'Lord Vishnu', Jupiter: 'Dakshinamurthy or Lord Vishnu', Venus: 'Mahalakshmi', Saturn: 'Venkateswara Swamy', Rahu: 'Durga Ammavaru', Ketu: 'Lord Ganesha' },
      steps: { Sun: 'Every Sunday offer water to the Sun and visit a Shiva or Rama temple. Read Rama Raksha Stotram or say Om Namah Shivaya 108 times.', Moon: 'On Mondays and Fridays light a lamp for Gauri or Krishna, offer white flowers and milk sweets, and sing a bhajan.', Mars: 'On Tuesdays and Shashthi visit Subrahmanya or Hanuman, offer red flowers, and read Skanda Shashti Kavacham or the Hanuman Chalisa.', Mercury: 'On Wednesdays offer tulasi to Vishnu and read Vishnu Sahasranamam.', Jupiter: 'On Thursdays offer yellow flowers to Dakshinamurthy or Vishnu and read Guru Stotram.', Venus: 'On Fridays clean the house, light a ghee lamp for Lakshmi and read Sri Suktam or Kanakadhara Stotram.', Saturn: 'On Saturdays visit Venkateswara Swamy, light a sesame-oil lamp and say Om Namo Venkatesaya 108 times.', Rahu: 'On Tuesdays and Fridays light a lamp for Durga and read Durga Saptashati or the Lalita Sahasranamam.', Ketu: 'Every day offer durva grass to Ganapati and say Om Gam Ganapataye Namaha 108 times; Sankashti Chaturthi is special.' } },
    te: { sub: 'జాతకం ప్రకారం మీ ఇష్టదైవం (జైమిని పద్ధతి)', ak: 'ఆత్మకారకుడు: {planet}', kk: 'కారకాంశం (నవాంశ రాశి): {sign}', twelfth: 'కారకాంశానికి 12వ రాశి: {sign}', by: '{planet} చూపించే దైవం', yours: 'మీ ఇష్టదైవం: {deity}', how: 'ఎలా ఆరాధించాలి',
      deity: { Sun: 'పరమశివుడు గానీ శ్రీరాముడు గానీ', Moon: 'గౌరీదేవి గానీ శ్రీకృష్ణుడు గానీ', Mars: 'సుబ్రహ్మణ్యస్వామి గానీ ఆంజనేయస్వామి గానీ', Mercury: 'శ్రీమహావిష్ణువు', Jupiter: 'దక్షిణామూర్తి గానీ శ్రీమహావిష్ణువు గానీ', Venus: 'మహాలక్ష్మి', Saturn: 'శ్రీ వేంకటేశ్వరస్వామి', Rahu: 'దుర్గమ్మ', Ketu: 'వినాయకుడు' },
      steps: { Sun: 'ప్రతి ఆదివారం సూర్యుడికి అర్ఘ్యం ఇచ్చి, శివాలయానికో రామాలయానికో వెళ్లండి. రామరక్షా స్తోత్రం చదవండి, లేదా ఓం నమః శివాయ 108 సార్లు చెప్పండి.', Moon: 'సోమ, శుక్రవారాల్లో గౌరీదేవికో కృష్ణుడికో దీపం పెట్టి, తెల్లపూలు, పాలతో చేసిన తీపి నైవేద్యం పెట్టి, ఒక భజన పాడండి.', Mars: 'మంగళవారం, షష్ఠి రోజుల్లో సుబ్రహ్మణ్యస్వామి గానీ ఆంజనేయస్వామి గానీ గుడికి వెళ్లి ఎర్రపూలు సమర్పించి, స్కంద షష్ఠి కవచం గానీ హనుమాన్ చాలీసా గానీ చదవండి.', Mercury: 'బుధవారం విష్ణుమూర్తికి తులసి సమర్పించి విష్ణు సహస్రనామం చదవండి.', Jupiter: 'గురువారం దక్షిణామూర్తికో విష్ణుమూర్తికో పసుపు పూలు సమర్పించి గురు స్తోత్రం చదవండి.', Venus: 'శుక్రవారం ఇల్లు శుభ్రం చేసి, లక్ష్మీదేవికి నెయ్యి దీపం పెట్టి, శ్రీసూక్తం గానీ కనకధారా స్తోత్రం గానీ చదవండి.', Saturn: 'శనివారం వెంకటేశ్వరస్వామి గుడికి వెళ్లి, నువ్వుల నూనె దీపం పెట్టి, ఓం నమో వేంకటేశాయ 108 సార్లు చెప్పండి.', Rahu: 'మంగళ, శుక్రవారాల్లో దుర్గమ్మకు దీపం పెట్టి, లలితా సహస్రనామం చదవండి.', Ketu: 'రోజూ వినాయకుడికి గరిక సమర్పించి ఓం గం గణపతయే నమః 108 సార్లు చెప్పండి; సంకష్ట చతుర్థి ప్రత్యేకం.' } },
    hi: { sub: 'कुंडली से आपके इष्ट देवता (जैमिनी पद्धति)', ak: 'आत्मकारक: {planet}', kk: 'कारकांश (नवांश राशि): {sign}', twelfth: 'कारकांश से 12वीं राशि: {sign}', by: '{planet} से दिखने वाले देवता', yours: 'आपके इष्ट देवता: {deity}', how: 'कैसे आराधना करें',
      deity: { Sun: 'भगवान शिव या श्री राम', Moon: 'गौरी (पार्वती) या श्री कृष्ण', Mars: 'कार्तिकेय या हनुमान जी', Mercury: 'भगवान विष्णु', Jupiter: 'दक्षिणामूर्ति या भगवान विष्णु', Venus: 'महालक्ष्मी', Saturn: 'वेंकटेश्वर (बालाजी)', Rahu: 'दुर्गा माँ', Ketu: 'गणेश जी' },
      steps: { Sun: 'हर रविवार सूर्य को जल चढ़ाइए और शिव या राम मंदिर जाइए। राम रक्षा स्तोत्र पढ़िए या ॐ नमः शिवाय 108 बार बोलिए।', Moon: 'सोमवार और शुक्रवार को गौरी या कृष्ण के लिए दीया जलाइए, सफेद फूल और दूध की मिठाई का भोग लगाइए, एक भजन गाइए।', Mars: 'मंगलवार और षष्ठी को कार्तिकेय या हनुमान जी के दर्शन कीजिए, लाल फूल चढ़ाइए और हनुमान चालीसा पढ़िए।', Mercury: 'बुधवार को विष्णु जी को तुलसी चढ़ाइए और विष्णु सहस्रनाम पढ़िए।', Jupiter: 'गुरुवार को दक्षिणामूर्ति या विष्णु जी को पीले फूल चढ़ाइए और गुरु स्तोत्र पढ़िए।', Venus: 'शुक्रवार को घर साफ कीजिए, लक्ष्मी माँ के लिए घी का दीया जलाइए और श्री सूक्त या कनकधारा स्तोत्र पढ़िए।', Saturn: 'शनिवार को बालाजी के दर्शन कीजिए, तिल के तेल का दीया जलाइए और ॐ नमो वेंकटेशाय 108 बार बोलिए।', Rahu: 'मंगलवार और शुक्रवार को दुर्गा माँ के लिए दीया जलाइए और दुर्गा सप्तशती या ललिता सहस्रनाम पढ़िए।', Ketu: 'रोज़ गणेश जी को दूर्वा चढ़ाइए और ॐ गं गणपतये नमः 108 बार बोलिए; संकष्टी चतुर्थी खास है।' } },
  };
  const BENEFIC_ORDER = ['Jupiter', 'Venus', 'Moon', 'Mercury', 'Sun', 'Mars', 'Saturn', 'Rahu', 'Ketu'];
  // Jaimini: the Atmakaraka is the planet (Sun to Saturn) with the highest degree in its sign; the deity comes from
  // the planet in the 12th sign from its Navamsa sign, or else that sign's lord.
  function ishtaDevata(details) {
    const planets = details && details.planets, navamsa = details && details.navamsa && details.navamsa.positions;
    if (!planets || !navamsa) return null;
    const seven = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].filter(name => planets[name]);
    if (!seven.length) return null;
    const ak = seven.reduce((best, name) => (Number(planets[name].degree_in_sign) > Number(planets[best].degree_in_sign) ? name : best), seven[0]);
    const karakamsha = Number(navamsa[ak] || planets[ak].navamsa_rashi_index);
    const twelfth = (karakamsha + 10) % 12 + 1;
    const occupant = BENEFIC_ORDER.find(name => Number(navamsa[name]) === twelfth);
    return { atmakaraka: ak, karakamsha, twelfth, planet: occupant || SIGN_LORD[twelfth - 1], byOccupant: !!occupant };
  }
  tool({ key: 'ishta', group: 'chart', icon: '🙏', title: { en: 'Ishta Devata', te: 'ఇష్టదైవం', hi: 'इष्ट देवता' }, sub: { en: ISHTA.en.sub, te: ISHTA.te.sub, hi: ISHTA.hi.sub },
    render(host, ctx) {
      const copy = pick(ISHTA, ctx.lang), el = ctx.el;
      host.appendChild(el('p', 'muted-note', copy.sub));
      const found = ishtaDevata(ctx.details);
      if (!found) { needKundli(host, ctx); return; }
      const card = el('section', 'tool-callout');
      card.append(el('h3', 'tool-answer', `🙏 ${fill(copy.yours, { deity: copy.deity[found.planet] })}`),
        list(ctx, [fill(copy.ak, { planet: ctx.bodyName(found.atmakaraka) }), fill(copy.kk, { sign: ctx.signName(found.karakamsha) }), fill(copy.twelfth, { sign: ctx.signName(found.twelfth) }), fill(copy.by, { planet: ctx.bodyName(found.planet) })]));
      host.append(card, el('h4', null, copy.how), el('p', null, copy.steps[found.planet]));
    } });

  /* ---------------- Sri Ram Shalaka Prashnavali ---------------- */
  // Nine chaupais of the Ramcharitmanas laid into a 15 x 15 square: every ninth square spells one of them.
  const CHAUPAIS = ['सुनु सिय सत्य असीस हमारी। पूजिहि मन कामना तुम्हारी॥', 'प्रबिसि नगर कीजे सब काजा। हृदयँ राखि कोसलपुर राजा॥', 'उघरहिं अंत न होइ निबाहू। कालनेमि जिमि रावन राहू॥',
    'बिधि बस सुजन कुसंगत परहीं। फनि मनि सम निज गुन अनुसरहीं॥', 'होइहि सोइ जो राम रचि राखा। को करि तरक बढ़ावै साखा॥', 'मुद मंगलमय संत समाजू। जो जग जंगम तीरथराजू॥',
    'गरल सुधा रिपु करहिं मिताई। गोपद सिंधु अनल सितलाई॥', 'बरुन कुबेर सुरेस समीरा। रन सनमुख धरि काह न धीरा॥', 'सुफल मनोरथ होहुँ तुम्हारे। रामु लखनु सुनि भए सुखारे॥'];
  const AKSHARA = /(?:[क-हक़-य़]़?्)*[क-हक़-य़]़?[ा-ौॢॣ]?[ँं]?|[अ-औ][ँं]?/g;
  // Exactly 25 squares per chaupai: split a vowel sign off its letter when short, join two bare letters when long.
  function chaupaiCells(text) {
    const cells = text.match(AKSHARA) || [];
    for (let i = cells.length - 1; cells.length < 25 && i >= 0; i -= 1) {
      const cell = cells[i], last = cell.slice(-1);
      if (cell.length > 1 && /[ा-ौँं]/.test(last)) cells.splice(i, 1, cell.slice(0, -1), last);
    }
    for (let i = 0; cells.length > 25 && i < cells.length - 1; i += 1) {
      if (cells[i].length === 1 && cells[i + 1].length === 1) cells.splice(i, 2, cells[i] + cells[i + 1]);
    }
    while (cells.length < 25) cells.push('॰');
    return cells.slice(0, 25);
  }
  const SHALAKA_GRID = (() => { const rows = CHAUPAIS.map(chaupaiCells), grid = []; for (let i = 0; i < 225; i += 1) grid.push(rows[i % 9][Math.floor(i / 9)]); return grid; })();
  const SHALAKA = {
    en: { sub: 'Ask Sri Rama a question and touch a square', how: 'Bathe, sit quietly, think of Sri Rama and your question with a clear mind, then touch any one square. The answer comes from the chaupai that every ninth square spells.', again: 'Ask another question',
      answer: ['Sita Mata’s blessing: what you wish will be fulfilled. Go ahead.', 'Begin the work with Sri Rama in your heart; it will be done.', 'Not good for now. What is built on falsehood does not last; wait and stay honest.', 'Watch your company. Good people stay good like a gem on a serpent; be careful, the result is mixed.', 'What Rama has decided will happen. Do your duty and leave the result to him; the answer is not clear yet.', 'Very good. Joy and auspiciousness, like the company of saints. Go ahead.', 'Success. Even enemies turn friendly and big difficulties become small.', 'Doubtful. You will need courage and patience to win this.', 'Your wish will be fulfilled. Good news is coming.'] },
    te: { sub: 'శ్రీరాముడిని మనసులో ప్రశ్న అడిగి, ఒక గడిని తాకండి', how: 'స్నానం చేసి, ప్రశాంతంగా కూర్చుని, శ్రీరాముడిని, మీ ప్రశ్నను మనసులో తలుచుకుని, ఏదో ఒక గడిని తాకండి. ప్రతి తొమ్మిదో గడి కలిపి వచ్చే చౌపాయీయే సమాధానం.', again: 'ఇంకో ప్రశ్న అడగండి',
      answer: ['సీతమ్మ ఆశీర్వాదం: మీ కోరిక నెరవేరుతుంది. ముందుకు వెళ్లండి.', 'శ్రీరాముడిని గుండెలో పెట్టుకుని పని మొదలుపెట్టండి; పని అవుతుంది.', 'ఇప్పుడు అనుకూలం కాదు. అబద్ధం మీద నిలిచింది నిలవదు; ఆగండి, నిజాయితీగా ఉండండి.', 'మీ చుట్టూ ఉన్నవాళ్లను చూసుకోండి. మంచివాళ్లు పాము తలపై మణిలా మంచిగానే ఉంటారు; జాగ్రత్త, ఫలితం మిశ్రమం.', 'రాముడు ఏం నిర్ణయించాడో అదే జరుగుతుంది. మీ పని మీరు చేసి ఫలితం ఆయనకు వదలండి; సమాధానం ఇంకా స్పష్టం కాదు.', 'చాలా మంచిది. సత్సంగం లాగా ఆనందం, శుభం. ముందుకు వెళ్లండి.', 'విజయం. శత్రువులు కూడా మిత్రులవుతారు, పెద్ద కష్టాలు చిన్నవవుతాయి.', 'సందేహమే. గెలవాలంటే ధైర్యం, ఓపిక కావాలి.', 'మీ కోరిక నెరవేరుతుంది. శుభవార్త వస్తుంది.'] },
    hi: { sub: 'श्री राम से मन में प्रश्न पूछकर कोई एक खाना छुइए', how: 'नहाकर, शांत बैठकर, श्री राम और अपने प्रश्न का ध्यान कीजिए, फिर कोई एक खाना छुइए। हर नौवें खाने से बनने वाली चौपाई ही उत्तर है।', again: 'दूसरा प्रश्न पूछें',
      answer: ['सीता माता का आशीर्वाद: आपकी कामना पूरी होगी। आगे बढ़िए।', 'श्री राम को हृदय में रखकर काम शुरू कीजिए; काम बनेगा।', 'अभी अनुकूल नहीं। झूठ पर टिका काम नहीं निभता; रुकिए और ईमानदार रहिए।', 'संगति का ध्यान रखिए। अच्छे लोग साँप के सिर की मणि की तरह अच्छे ही रहते हैं; सावधान, फल मिला-जुला है।', 'जो राम ने रच रखा है वही होगा। अपना कर्म कीजिए, फल उन पर छोड़िए; उत्तर अभी स्पष्ट नहीं।', 'बहुत शुभ। संत समाज जैसा आनंद और मंगल। आगे बढ़िए।', 'सफलता। शत्रु भी मित्र बनेंगे और बड़ी मुश्किलें छोटी हो जाएँगी।', 'संदेह है। जीतने के लिए साहस और धैर्य चाहिए।', 'आपका मनोरथ सफल होगा। शुभ समाचार आएगा।'] },
  };
  tool({ key: 'shalaka', group: 'puja', icon: '🏹', title: { en: 'Ram Shalaka Prashnavali', te: 'రామ శలాక ప్రశ్నావళి', hi: 'राम शलाका प्रश्नावली' }, sub: { en: SHALAKA.en.sub, te: SHALAKA.te.sub, hi: SHALAKA.hi.sub },
    render(host, ctx) {
      const copy = pick(SHALAKA, ctx.lang), el = ctx.el;
      const grid = el('div', 'shalaka-grid'), out = el('div', 'tool-out');
      SHALAKA_GRID.forEach((cell, index) => {
        const square = el('button', 'shalaka-cell', cell); square.type = 'button';
        square.setAttribute('aria-label', `${index + 1}`);
        square.addEventListener('click', () => {
          const which = index % 9;
          out.replaceChildren(el('blockquote', 'shalaka-chaupai', CHAUPAIS[which]), el('p', 'tool-answer', copy.answer[which]));
          const again = el('button', 'cute-btn soft', copy.again); again.type = 'button';
          again.addEventListener('click', () => ctx.rerender());
          out.appendChild(again);
          if (out.scrollIntoView) out.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        grid.appendChild(square);
      });
      host.append(el('p', 'muted-note', copy.how), grid, out);
    } });

  /* ---------------- Numerology extras ---------------- */
  const sumDigits = value => String(value).replace(/\D/g, '').split('').reduce((sum, d) => sum + Number(d), 0);
  const reduceTo = (value, keepMasters) => { let n = Math.abs(Math.trunc(Number(value) || 0)); while (n > 9 && !(keepMasters && [11, 22, 33].includes(n))) n = sumDigits(n); return n; };
  const parseDob = dob => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dob || '')); return m ? { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) } : null; };
  const PYTHAGOREAN = letter => ((letter.charCodeAt(0) - 97) % 9) + 1;
  const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
  // Soul urge (vowels), personality (consonants) and expression (all letters), Pythagorean values, master numbers kept.
  function nameNumbers(name) {
    const letters = String(name || '').toLowerCase().replace(/[^a-z]/g, '').split('');
    if (!letters.length) return null;
    const total = list => list.reduce((sum, letter) => sum + PYTHAGOREAN(letter), 0);
    const vowels = letters.filter(letter => VOWELS.has(letter)), consonants = letters.filter(letter => !VOWELS.has(letter));
    return { soul: reduceTo(total(vowels), true), personality: reduceTo(total(consonants), true), expression: reduceTo(total(letters), true) };
  }
  // Lo Shu: count of each digit 1-9 in the date of birth, plus the Moolank and Bhagyank (a common Indian practice).
  const LOSHU_LAYOUT = [4, 9, 2, 3, 5, 7, 8, 1, 6];
  const LOSHU_PLANES = { mental: [4, 9, 2], emotional: [3, 5, 7], practical: [8, 1, 6], thought: [4, 3, 8], will: [9, 5, 1], action: [2, 7, 6], golden: [4, 5, 6], silver: [2, 5, 8] };
  function loShu(dob, withCore = true) {
    const d = parseDob(dob);
    if (!d) return null;
    const counts = Array(10).fill(0);
    for (const ch of dob.replace(/\D/g, '')) if (ch !== '0') counts[Number(ch)] += 1;
    if (withCore) { counts[reduceTo(d.day)] += 1; counts[reduceTo(sumDigits(dob))] += 1; }
    const missing = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(n => !counts[n]);
    const planes = Object.keys(LOSHU_PLANES).filter(key => LOSHU_PLANES[key].every(n => counts[n]));
    return { counts, missing, planes };
  }
  // Kua (Feng Shui) number; the year changes at the Chinese new year, taken as 4 February.
  function kuaNumber(dob, gender) {
    const d = parseDob(dob);
    if (!d) return null;
    const year = d.month === 1 || (d.month === 2 && d.day < 4) ? d.year - 1 : d.year;
    const tail = reduceTo(year % 100);
    let kua = gender === 'female' ? reduceTo(tail + (year >= 2000 ? 6 : 5)) : reduceTo((year >= 2000 ? 9 : 10) - tail);
    if (kua === 0) kua = 9;
    if (kua === 5) kua = gender === 'female' ? 8 : 2;
    return { kua, group: [1, 3, 4, 9].includes(kua) ? 'east' : 'west', year };
  }
  const KUA_DIRECTIONS = { 1: ['SE', 'E', 'S', 'N'], 2: ['NE', 'W', 'NW', 'SW'], 3: ['S', 'N', 'SE', 'E'], 4: ['N', 'S', 'E', 'SE'], 6: ['W', 'NE', 'SW', 'NW'], 7: ['NW', 'SW', 'NE', 'W'], 8: ['SW', 'NW', 'W', 'NE'], 9: ['E', 'SE', 'N', 'S'] };
  const houseNumber = value => { const text = String(value || '').toLowerCase(); const total = [...text].reduce((sum, ch) => sum + (/[0-9]/.test(ch) ? Number(ch) : /[a-z]/.test(ch) ? PYTHAGOREAN(ch) : 0), 0); return total ? reduceTo(total) : 0; };
  // Destiny matrix core: day, month, year and their sums, each kept within 1-22 (the Major Arcana).
  const to22 = n => { let v = Number(n) || 0; while (v > 22) v = sumDigits(v); return v || 22; };
  function destinyMatrix(dob) {
    const d = parseDob(dob);
    if (!d) return null;
    const a = to22(d.day), b = to22(d.month), c = to22(sumDigits(d.year)), e = to22(a + b + c), center = to22(a + b + c + e);
    return { personality: a, talent: b, money: c, karma: e, comfort: center };
  }
  function angelNumber(value) {
    const digits = String(value || '').replace(/\D/g, '');
    if (!digits) return null;
    const special = ['1234', '1212', '1010', '1111', '2222', '0000'].find(item => digits === item);
    const repeated = /^(\d)\1+$/.test(digits) ? Number(digits[0]) : null;
    return { digits, special: special || null, base: repeated !== null ? repeated : reduceTo(sumDigits(digits)) };
  }

  const NUM_COPY = {
    en: {
      dob: 'Date of birth', name: 'Full name (English letters)', gender: 'Gender', male: 'Male', female: 'Female', show: 'Show', house: 'House or flat number', number: 'The number you keep seeing',
      loshu: { title: 'Lo Shu grid', sub: 'The 3×3 magic square from your birth date', missing: 'Missing numbers', present: 'Strong planes', none: 'None', note: 'Your Moolank and Bhagyank are added to the birth-date digits, as most Indian numerologists do.',
        planes: { mental: 'Mental plane (4-9-2): sharp thinking', emotional: 'Emotional plane (3-5-7): feelings and spirit', practical: 'Practical plane (8-1-6): hands-on success', thought: 'Thought plane (4-3-8): planning', will: 'Will plane (9-5-1): determination', action: 'Action plane (2-7-6): getting things done', golden: 'Golden Raj Yoga (4-5-6): property and success', silver: 'Silver Raj Yoga (2-5-8): steady growth' },
        missingMeans: { 1: 'expressing yourself; speak up', 2: 'sensitivity and patience', 3: 'imagination and confidence', 4: 'order and discipline', 5: 'balance and staying grounded', 6: 'home and family duty', 7: 'luck through effort; learn from setbacks', 8: 'money management and patience', 9: 'ambition and kindness to others' },
        remedy: 'For a missing number, wear its colour or chant for its planet on its day: 1 Sun, 2 Moon, 3 Jupiter, 4 Rahu, 5 Mercury, 6 Venus, 7 Ketu, 8 Saturn, 9 Mars.' },
      kua: { title: 'Kua number', sub: 'Your lucky directions (Feng Shui)', result: 'Kua {n} · {group} group', groups: { east: 'East', west: 'West' }, uses: ['Success and money', 'Health', 'Love and family', 'Growth and study'], tip: 'Sit facing your success direction at work, and sleep with your head towards the health or growth direction. Born before 4 February? The previous year is used.', dirs: { N: 'North', S: 'South', E: 'East', W: 'West', NE: 'North-east', NW: 'North-west', SE: 'South-east', SW: 'South-west' } },
      soul: { title: 'Soul urge and personality', sub: 'What your heart wants, from your name', soul: 'Soul urge (heart’s desire)', personality: 'Personality (how others see you)', expression: 'Expression (your talents)',
        means: { 1: 'to lead and be independent', 2: 'peace, love and partnership', 3: 'joy, art and expressing yourself', 4: 'security and a solid life', 5: 'freedom, travel and variety', 6: 'family, care and harmony', 7: 'knowledge, quiet and spiritual depth', 8: 'success, power and wealth', 9: 'serving others and big ideals', 11: 'inspiring others; a master number', 22: 'building something great; a master number', 33: 'healing and teaching; a master number' } },
      houseNo: { title: 'House number', sub: 'The energy of your home number', result: 'Your house number reduces to {n}',
        means: { 1: 'Independence and new starts; good for self-employed people. Keep the entrance bright.', 2: 'Peace and partnership; good for couples. Avoid clutter and keep fresh flowers.', 3: 'Joy, learning and friends; good for families with children.', 4: 'Hard work and stability; save steadily and keep the house in good repair.', 5: 'Change, travel and business; keep a calm corner for rest.', 6: 'Love, family and comfort; the best number for a family home.', 7: 'Study, prayer and quiet; good for scholars. Add warmth and light.', 8: 'Money and discipline; good for business, but keep a lamp lit in the south-west.', 9: 'Energy and generosity; good for service. Avoid quarrels at home.' } },
      matrix: { title: 'Destiny matrix', sub: 'Your five core energies from the birth date', parts: { personality: 'Personality', talent: 'Talent', money: 'Money and work', karma: 'Karmic lesson', comfort: 'Comfort zone (centre)' } },
      angel: { title: 'Angel numbers', sub: 'What a repeating number means', none: 'Type a number like 111 or 1212.',
        base: { 0: 'A fresh start; God is close to you. Pray and begin.', 1: 'New beginnings; your thoughts are turning real, so keep them positive.', 2: 'Balance and partnership; be patient, things are working out.', 3: 'Blessings and growth; express yourself and trust your guides.', 4: 'Protection and hard work; your effort is being supported.', 5: 'Change is coming; stay flexible and safe.', 6: 'Family and home need care; balance money and love.', 7: 'Luck and spiritual learning; keep going on this path.', 8: 'Money and abundance; use it wisely and share.', 9: 'An ending makes room for something new; finish what is pending.' },
        special: { '1234': 'Step by step progress; keep things simple.', '1212': 'Stay positive; a new phase of growth is starting.', '1010': 'Spiritual awakening; trust yourself and move forward.', '1111': 'A wish window; think of what you truly want and pray.', '2222': 'Trust the timing; relationships are being healed.', '0000': 'A full circle; a big new beginning.' } },
      arcana: ['', 'Magician · skill', 'High Priestess · intuition', 'Empress · abundance', 'Emperor · authority', 'Hierophant · tradition', 'Lovers · choice and love', 'Chariot · drive', 'Justice · balance', 'Hermit · wisdom', 'Wheel of Fortune · luck', 'Strength · courage', 'Hanged Man · patience', 'Transformation · change', 'Temperance · harmony', 'The Devil · desire', 'The Tower · sudden change', 'The Star · hope', 'The Moon · imagination', 'The Sun · joy', 'Judgement · renewal', 'The World · completion', 'The Fool · freedom'],
    },
    te: {
      dob: 'పుట్టిన తేదీ', name: 'పూర్తి పేరు (ఇంగ్లీష్ అక్షరాల్లో)', gender: 'లింగం', male: 'పురుషుడు', female: 'స్త్రీ', show: 'చూపించండి', house: 'ఇంటి లేదా ఫ్లాట్ నంబర్', number: 'పదే పదే కనిపిస్తున్న సంఖ్య',
      loshu: { title: 'లో షు గ్రిడ్', sub: 'పుట్టిన తేదీ నుంచి 3×3 మాయా చతురస్రం', missing: 'లేని సంఖ్యలు', present: 'బలమైన రేఖలు', none: 'ఏవీ లేవు', note: 'చాలామంది భారతీయ సంఖ్యాశాస్త్రజ్ఞుల లాగే, మీ మూలాంకం, భాగ్యాంకం కూడా కలిపాం.',
        planes: { mental: 'మానసిక రేఖ (4-9-2): పదునైన ఆలోచన', emotional: 'భావోద్వేగ రేఖ (3-5-7): భావాలు, ఆధ్యాత్మికత', practical: 'ఆచరణ రేఖ (8-1-6): చేతలతో విజయం', thought: 'ఆలోచన రేఖ (4-3-8): ప్రణాళిక', will: 'సంకల్ప రేఖ (9-5-1): పట్టుదల', action: 'కార్య రేఖ (2-7-6): పని పూర్తి చేయడం', golden: 'స్వర్ణ రాజయోగం (4-5-6): ఆస్తి, విజయం', silver: 'రజత రాజయోగం (2-5-8): నిలకడైన ఎదుగుదల' },
        missingMeans: { 1: 'మనసులో మాట బయటకు చెప్పడం', 2: 'సున్నితత్వం, ఓపిక', 3: 'ఊహాశక్తి, ఆత్మవిశ్వాసం', 4: 'క్రమశిక్షణ', 5: 'సమతుల్యత, నిలకడ', 6: 'ఇల్లు, కుటుంబ బాధ్యత', 7: 'కష్టంతో అదృష్టం; ఎదురుదెబ్బల నుంచి నేర్చుకోవడం', 8: 'డబ్బు నిర్వహణ, ఓపిక', 9: 'ఆశయం, ఇతరుల పట్ల దయ' },
        remedy: 'లేని సంఖ్యకు, దాని గ్రహం రోజు దాని రంగు వేసుకోండి లేదా ఆ గ్రహ మంత్రం చెప్పండి: 1 సూర్యుడు, 2 చంద్రుడు, 3 గురువు, 4 రాహువు, 5 బుధుడు, 6 శుక్రుడు, 7 కేతువు, 8 శని, 9 కుజుడు.' },
      kua: { title: 'కువా సంఖ్య', sub: 'మీకు కలిసొచ్చే దిక్కులు (ఫెంగ్ షుయ్)', result: 'కువా {n} · {group} వర్గం', groups: { east: 'తూర్పు', west: 'పడమర' }, uses: ['విజయం, డబ్బు', 'ఆరోగ్యం', 'ప్రేమ, కుటుంబం', 'ఎదుగుదల, చదువు'], tip: 'పనిలో విజయ దిక్కు వైపు ముఖం పెట్టి కూర్చోండి, ఆరోగ్య లేదా ఎదుగుదల దిక్కు వైపు తల పెట్టి పడుకోండి. ఫిబ్రవరి 4 కంటే ముందు పుట్టారా? ముందు సంవత్సరం తీసుకుంటాం.', dirs: { N: 'ఉత్తరం', S: 'దక్షిణం', E: 'తూర్పు', W: 'పడమర', NE: 'ఈశాన్యం', NW: 'వాయువ్యం', SE: 'ఆగ్నేయం', SW: 'నైరుతి' } },
      soul: { title: 'ఆత్మ సంఖ్య, వ్యక్తిత్వ సంఖ్య', sub: 'మీ పేరు నుంచి మీ మనసు కోరేది', soul: 'ఆత్మ సంఖ్య (మనసు కోరిక)', personality: 'వ్యక్తిత్వం (ఇతరులకు ఎలా కనిపిస్తారు)', expression: 'అభివ్యక్తి (మీ ప్రతిభ)',
        means: { 1: 'నాయకత్వం, స్వతంత్రంగా ఉండటం', 2: 'శాంతి, ప్రేమ, తోడు', 3: 'సంతోషం, కళ, మనసు విప్పి చెప్పడం', 4: 'భద్రత, స్థిరమైన జీవితం', 5: 'స్వేచ్ఛ, ప్రయాణాలు, కొత్తదనం', 6: 'కుటుంబం, ఆదరణ, సామరస్యం', 7: 'జ్ఞానం, ప్రశాంతత, ఆధ్యాత్మికత', 8: 'విజయం, అధికారం, సంపద', 9: 'సేవ, గొప్ప ఆదర్శాలు', 11: 'ఇతరులకు స్ఫూర్తి; మాస్టర్ సంఖ్య', 22: 'గొప్పది నిర్మించడం; మాస్టర్ సంఖ్య', 33: 'నయం చేయడం, బోధించడం; మాస్టర్ సంఖ్య' } },
      houseNo: { title: 'ఇంటి నంబర్', sub: 'మీ ఇంటి సంఖ్య శక్తి', result: 'మీ ఇంటి నంబర్ కలిపితే {n}',
        means: { 1: 'స్వతంత్రం, కొత్త ఆరంభాలు; సొంత వ్యాపారం చేసేవాళ్లకు మంచిది. గుమ్మం దగ్గర వెలుతురు ఉంచండి.', 2: 'శాంతి, తోడు; దంపతులకు మంచిది. చెత్త పేరుకోనివ్వకండి, తాజా పూలు పెట్టండి.', 3: 'సంతోషం, చదువు, స్నేహితులు; పిల్లలున్న కుటుంబాలకు మంచిది.', 4: 'కష్టం, స్థిరత్వం; క్రమంగా పొదుపు చేయండి, ఇంటికి మరమ్మతులు వాయిదా వేయకండి.', 5: 'మార్పు, ప్రయాణం, వ్యాపారం; విశ్రాంతికి ఒక ప్రశాంత మూల ఉంచండి.', 6: 'ప్రేమ, కుటుంబం, సుఖం; కుటుంబ ఇంటికి ఉత్తమ సంఖ్య.', 7: 'చదువు, ప్రార్థన, ప్రశాంతత; పండితులకు మంచిది. వెలుతురు, వెచ్చదనం పెంచండి.', 8: 'డబ్బు, క్రమశిక్షణ; వ్యాపారానికి మంచిది, నైరుతిలో దీపం పెట్టండి.', 9: 'శక్తి, దానగుణం; సేవకు మంచిది. ఇంట్లో గొడవలు రానివ్వకండి.' } },
      matrix: { title: 'డెస్టినీ మ్యాట్రిక్స్', sub: 'పుట్టిన తేదీ నుంచి మీ ఐదు ముఖ్య శక్తులు', parts: { personality: 'వ్యక్తిత్వం', talent: 'ప్రతిభ', money: 'డబ్బు, పని', karma: 'కర్మ పాఠం', comfort: 'సౌకర్య కేంద్రం' } },
      angel: { title: 'ఏంజెల్ నంబర్లు', sub: 'పదే పదే కనిపించే సంఖ్య అర్థం', none: '111 లేదా 1212 లాంటి సంఖ్య టైప్ చేయండి.',
        base: { 0: 'కొత్త ఆరంభం; దేవుడు మీకు దగ్గరగా ఉన్నాడు. ప్రార్థించి మొదలుపెట్టండి.', 1: 'కొత్త ఆరంభాలు; మీ ఆలోచనలు నిజమవుతున్నాయి, మంచిగా ఆలోచించండి.', 2: 'సమతుల్యత, తోడు; ఓపిక పట్టండి, పనులు సర్దుకుంటున్నాయి.', 3: 'ఆశీర్వాదం, ఎదుగుదల; మనసు విప్పి చెప్పండి.', 4: 'రక్షణ, కష్టం; మీ ప్రయత్నానికి తోడు ఉంది.', 5: 'మార్పు వస్తోంది; సర్దుకుపోండి, జాగ్రత్తగా ఉండండి.', 6: 'ఇల్లు, కుటుంబం మీద శ్రద్ధ పెట్టండి; డబ్బు, ప్రేమ రెండూ చూసుకోండి.', 7: 'అదృష్టం, ఆధ్యాత్మిక జ్ఞానం; ఇదే దారిలో వెళ్లండి.', 8: 'డబ్బు, సమృద్ధి; తెలివిగా వాడండి, పంచుకోండి.', 9: 'ఒకటి ముగిసి కొత్తదానికి చోటు; పెండింగ్ పనులు పూర్తి చేయండి.' },
        special: { '1234': 'అడుగు అడుగుగా పురోగతి; సరళంగా ఉంచండి.', '1212': 'సానుకూలంగా ఉండండి; కొత్త ఎదుగుదల దశ మొదలవుతోంది.', '1010': 'ఆధ్యాత్మిక మేల్కొలుపు; మిమ్మల్ని మీరు నమ్మి ముందుకు వెళ్లండి.', '1111': 'కోరిక తీరే సమయం; నిజంగా ఏం కావాలో తలుచుకుని ప్రార్థించండి.', '2222': 'సమయాన్ని నమ్మండి; సంబంధాలు బాగుపడుతున్నాయి.', '0000': 'ఒక చక్రం పూర్తి; పెద్ద కొత్త ఆరంభం.' } },
      arcana: ['', 'మాంత్రికుడు · నైపుణ్యం', 'పూజారిణి · అంతర్దృష్టి', 'సామ్రాజ్ఞి · సమృద్ధి', 'చక్రవర్తి · అధికారం', 'గురువు · సంప్రదాయం', 'ప్రేమికులు · ఎంపిక, ప్రేమ', 'రథం · ముందడుగు', 'న్యాయం · సమతుల్యత', 'సన్యాసి · జ్ఞానం', 'అదృష్ట చక్రం · అదృష్టం', 'బలం · ధైర్యం', 'వేలాడే మనిషి · ఓపిక', 'పరివర్తన · మార్పు', 'సంయమనం · సామరస్యం', 'బంధనాలు · కోరికలు', 'గోపురం · హఠాత్ మార్పు', 'నక్షత్రం · ఆశ', 'చంద్రుడు · ఊహ', 'సూర్యుడు · ఆనందం', 'జాగృతి · పునరుత్తేజం', 'ప్రపంచం · పరిపూర్ణత', 'మూర్ఖుడు · స్వేచ్ఛ'],
    },
    hi: {
      dob: 'जन्म तिथि', name: 'पूरा नाम (अंग्रेज़ी अक्षरों में)', gender: 'लिंग', male: 'पुरुष', female: 'स्त्री', show: 'दिखाएँ', house: 'मकान या फ़्लैट नंबर', number: 'बार-बार दिखने वाला अंक',
      loshu: { title: 'लो शु ग्रिड', sub: 'जन्म तिथि से 3×3 जादुई वर्ग', missing: 'जो अंक नहीं हैं', present: 'मज़बूत रेखाएँ', none: 'कोई नहीं', note: 'ज़्यादातर भारतीय अंक ज्योतिषियों की तरह, आपका मूलांक और भाग्यांक भी जोड़ा गया है।',
        planes: { mental: 'मानसिक रेखा (4-9-2): तेज़ सोच', emotional: 'भावनात्मक रेखा (3-5-7): भावनाएँ, आध्यात्म', practical: 'व्यावहारिक रेखा (8-1-6): काम से सफलता', thought: 'विचार रेखा (4-3-8): योजना', will: 'इच्छाशक्ति रेखा (9-5-1): दृढ़ता', action: 'कर्म रेखा (2-7-6): काम पूरा करना', golden: 'स्वर्ण राजयोग (4-5-6): संपत्ति, सफलता', silver: 'रजत राजयोग (2-5-8): स्थिर उन्नति' },
        missingMeans: { 1: 'अपनी बात खुलकर कहना', 2: 'संवेदनशीलता, धैर्य', 3: 'कल्पना, आत्मविश्वास', 4: 'अनुशासन', 5: 'संतुलन, स्थिरता', 6: 'घर-परिवार की ज़िम्मेदारी', 7: 'मेहनत से भाग्य; ठोकर से सीखना', 8: 'पैसे का प्रबंधन, धैर्य', 9: 'महत्वाकांक्षा, दूसरों पर दया' },
        remedy: 'जो अंक नहीं है, उसके ग्रह के दिन उसका रंग पहनिए या उस ग्रह का मंत्र बोलिए: 1 सूर्य, 2 चंद्र, 3 गुरु, 4 राहु, 5 बुध, 6 शुक्र, 7 केतु, 8 शनि, 9 मंगल।' },
      kua: { title: 'कुआ नंबर', sub: 'आपकी शुभ दिशाएँ (फेंग शुई)', result: 'कुआ {n} · {group} समूह', groups: { east: 'पूर्व', west: 'पश्चिम' }, uses: ['सफलता और धन', 'स्वास्थ्य', 'प्रेम और परिवार', 'उन्नति और पढ़ाई'], tip: 'काम पर सफलता की दिशा की ओर मुँह करके बैठिए, और स्वास्थ्य या उन्नति की दिशा में सिर करके सोइए। 4 फ़रवरी से पहले जन्म? पिछला वर्ष लिया गया है।', dirs: { N: 'उत्तर', S: 'दक्षिण', E: 'पूर्व', W: 'पश्चिम', NE: 'ईशान', NW: 'वायव्य', SE: 'आग्नेय', SW: 'नैऋत्य' } },
      soul: { title: 'आत्मा अंक और व्यक्तित्व अंक', sub: 'आपके नाम से आपके मन की चाह', soul: 'आत्मा अंक (मन की इच्छा)', personality: 'व्यक्तित्व (दूसरों को कैसे दिखते हैं)', expression: 'अभिव्यक्ति (आपकी प्रतिभा)',
        means: { 1: 'नेतृत्व और आज़ादी', 2: 'शांति, प्रेम और साथ', 3: 'आनंद, कला और खुलकर कहना', 4: 'सुरक्षा और स्थिर जीवन', 5: 'आज़ादी, यात्रा और नयापन', 6: 'परिवार, देखभाल और सामंजस्य', 7: 'ज्ञान, शांति और आध्यात्म', 8: 'सफलता, अधिकार और धन', 9: 'सेवा और ऊँचे आदर्श', 11: 'दूसरों को प्रेरित करना; मास्टर अंक', 22: 'कुछ बड़ा बनाना; मास्टर अंक', 33: 'उपचार और शिक्षा; मास्टर अंक' } },
      houseNo: { title: 'मकान नंबर', sub: 'आपके घर के अंक की ऊर्जा', result: 'आपका मकान नंबर जोड़कर {n} बनता है',
        means: { 1: 'स्वतंत्रता और नई शुरुआत; अपना काम करने वालों के लिए अच्छा। प्रवेश द्वार पर रोशनी रखिए।', 2: 'शांति और साथ; दंपतियों के लिए अच्छा। कबाड़ मत जमा कीजिए, ताज़े फूल रखिए।', 3: 'आनंद, पढ़ाई और दोस्त; बच्चों वाले परिवार के लिए अच्छा।', 4: 'मेहनत और स्थिरता; नियमित बचत कीजिए, मरम्मत टालिए मत।', 5: 'बदलाव, यात्रा और व्यापार; आराम के लिए एक शांत कोना रखिए।', 6: 'प्रेम, परिवार और सुख; परिवार के घर के लिए सबसे अच्छा अंक।', 7: 'पढ़ाई, प्रार्थना और शांति; विद्वानों के लिए अच्छा। रोशनी और गर्माहट बढ़ाइए।', 8: 'धन और अनुशासन; व्यापार के लिए अच्छा, नैऋत्य में दीया जलाइए।', 9: 'ऊर्जा और उदारता; सेवा के लिए अच्छा। घर में झगड़े मत होने दीजिए।' } },
      matrix: { title: 'डेस्टिनी मैट्रिक्स', sub: 'जन्म तिथि से आपकी पाँच मुख्य ऊर्जाएँ', parts: { personality: 'व्यक्तित्व', talent: 'प्रतिभा', money: 'धन और काम', karma: 'कर्म का पाठ', comfort: 'आराम का केंद्र' } },
      angel: { title: 'एंजल नंबर', sub: 'बार-बार दिखने वाले अंक का अर्थ', none: '111 या 1212 जैसा अंक लिखिए।',
        base: { 0: 'नई शुरुआत; भगवान आपके पास हैं। प्रार्थना करके शुरू कीजिए।', 1: 'नई शुरुआत; आपके विचार सच हो रहे हैं, अच्छा सोचिए।', 2: 'संतुलन और साथ; धैर्य रखिए, बातें बन रही हैं।', 3: 'आशीर्वाद और उन्नति; खुलकर अपनी बात कहिए।', 4: 'रक्षा और मेहनत; आपके प्रयास को साथ मिल रहा है।', 5: 'बदलाव आ रहा है; लचीले और सावधान रहिए।', 6: 'घर-परिवार पर ध्यान दीजिए; पैसा और प्रेम दोनों संभालिए।', 7: 'भाग्य और आध्यात्मिक ज्ञान; इसी राह पर चलते रहिए।', 8: 'धन और समृद्धि; समझदारी से खर्च कीजिए और बाँटिए।', 9: 'एक अंत, नई चीज़ के लिए जगह; अधूरे काम पूरे कीजिए।' },
        special: { '1234': 'कदम-दर-कदम प्रगति; चीज़ें सरल रखिए।', '1212': 'सकारात्मक रहिए; उन्नति का नया दौर शुरू हो रहा है।', '1010': 'आध्यात्मिक जागृति; खुद पर भरोसा करके आगे बढ़िए।', '1111': 'मनोकामना का समय; जो सच में चाहिए उसे सोचकर प्रार्थना कीजिए।', '2222': 'समय पर भरोसा रखिए; रिश्ते सुधर रहे हैं।', '0000': 'एक चक्र पूरा; बड़ी नई शुरुआत।' } },
      arcana: ['', 'जादूगर · कौशल', 'महापुजारिन · अंतर्ज्ञान', 'सम्राज्ञी · समृद्धि', 'सम्राट · अधिकार', 'गुरु · परंपरा', 'प्रेमी · चुनाव और प्रेम', 'रथ · आगे बढ़ना', 'न्याय · संतुलन', 'साधु · ज्ञान', 'भाग्य चक्र · भाग्य', 'शक्ति · साहस', 'लटका हुआ व्यक्ति · धैर्य', 'परिवर्तन · बदलाव', 'संयम · सामंजस्य', 'बंधन · इच्छाएँ', 'मीनार · अचानक बदलाव', 'तारा · आशा', 'चंद्रमा · कल्पना', 'सूर्य · आनंद', 'जागृति · नवीनता', 'संसार · पूर्णता', 'मूर्ख · स्वतंत्रता'],
    },
  };
  // A tiny form: inputs, a Show button and an output box; `run(values)` returns nodes for the output.
  function numberTool(host, ctx, fields, run) {
    const el = ctx.el, form = el('div', 'tool-form'), out = el('div', 'tool-out'), inputs = {};
    const copy = pick(NUM_COPY, ctx.lang), saved = ctx.load('numbers') || {};
    for (const [key, label, type, options] of fields) {
      const node = type === 'select' ? select(ctx, options, saved[key] || options[0][0]) : input(ctx, type, saved[key] !== undefined ? saved[key] : key === 'dob' ? ctx.userDob : key === 'name' ? ctx.userName : '');
      inputs[key] = node; form.appendChild(field(ctx, label, node));
    }
    const go = el('button', 'cute-btn', copy.show); go.type = 'button';
    form.appendChild(go);
    host.append(form, out);
    const show = () => {
      const values = Object.fromEntries(Object.entries(inputs).map(([key, node]) => [key, node.value]));
      ctx.save('numbers', { ...(ctx.load('numbers') || {}), ...values });
      out.replaceChildren(...run(values).filter(Boolean));
    };
    go.addEventListener('click', show);
    if (Object.values(inputs).every(node => node.value)) show();
  }
  const numTool = (key, icon, render) => tool({ key, group: 'numbers', icon, title: { en: NUM_COPY.en[key].title, te: NUM_COPY.te[key].title, hi: NUM_COPY.hi[key].title },
    sub: { en: NUM_COPY.en[key].sub, te: NUM_COPY.te[key].sub, hi: NUM_COPY.hi[key].sub }, render(host, ctx) { host.appendChild(ctx.el('p', 'muted-note', pick(NUM_COPY, ctx.lang)[key].sub)); render(host, ctx, pick(NUM_COPY, ctx.lang)); } });

  numTool('loshu', '🔢', (host, ctx, copy) => numberTool(host, ctx, [['dob', copy.dob, 'date']], ({ dob }) => {
    const result = loShu(dob);
    if (!result) return [ctx.el('p', 'muted-note', copy.dob)];
    const grid = ctx.el('div', 'loshu-grid');
    for (const n of LOSHU_LAYOUT) grid.appendChild(ctx.el('div', `loshu-cell${result.counts[n] ? '' : ' empty'}`, result.counts[n] ? String(n).repeat(result.counts[n]) : '·'));
    const c = copy.loshu;
    return [grid,
      ctx.el('h4', null, c.present), result.planes.length ? list(ctx, result.planes.map(key => c.planes[key])) : ctx.el('p', null, c.none),
      ctx.el('h4', null, c.missing), result.missing.length ? list(ctx, result.missing.map(n => `${n}: ${c.missingMeans[n]}`)) : ctx.el('p', null, c.none),
      result.missing.length ? ctx.el('p', null, c.remedy) : null, ctx.el('p', 'muted-note', c.note)];
  }));
  numTool('kua', '🧭', (host, ctx, copy) => numberTool(host, ctx, [['dob', copy.dob, 'date'], ['gender', copy.gender, 'select', [['male', copy.male], ['female', copy.female]]]], ({ dob, gender }) => {
    const result = kuaNumber(dob, gender);
    if (!result) return [ctx.el('p', 'muted-note', copy.dob)];
    const c = copy.kua, dirs = KUA_DIRECTIONS[result.kua];
    return [ctx.el('h3', 'tool-answer', fill(c.result, { n: String(result.kua), group: c.groups[result.group] })),
      list(ctx, dirs.map((dir, i) => `${c.uses[i]}: ${c.dirs[dir]}`)), ctx.el('p', 'muted-note', c.tip)];
  }));
  numTool('soul', '💗', (host, ctx, copy) => numberTool(host, ctx, [['name', copy.name, 'text']], ({ name }) => {
    const result = nameNumbers(name);
    if (!result) return [ctx.el('p', 'muted-note', copy.name)];
    const c = copy.soul;
    return [list(ctx, [['soul', result.soul], ['personality', result.personality], ['expression', result.expression]].map(([key, n]) => `${c[key]}: ${n} · ${c.means[n] || ''}`))];
  }));
  numTool('houseNo', '🏠', (host, ctx, copy) => numberTool(host, ctx, [['house', copy.house, 'text']], ({ house }) => {
    const n = houseNumber(house), c = copy.houseNo;
    if (!n) return [ctx.el('p', 'muted-note', copy.house)];
    return [ctx.el('h3', 'tool-answer', fill(c.result, { n: String(n) })), ctx.el('p', null, c.means[n])];
  }));
  numTool('matrix', '🔮', (host, ctx, copy) => numberTool(host, ctx, [['dob', copy.dob, 'date']], ({ dob }) => {
    const result = destinyMatrix(dob);
    if (!result) return [ctx.el('p', 'muted-note', copy.dob)];
    const c = copy.matrix;
    return [list(ctx, Object.keys(c.parts).map(key => `${c.parts[key]}: ${result[key]} · ${copy.arcana[result[key]]}`))];
  }));
  numTool('angel', '👼', (host, ctx, copy) => numberTool(host, ctx, [['angel', copy.number, 'text']], ({ angel }) => {
    const result = angelNumber(angel), c = copy.angel;
    if (!result) return [ctx.el('p', 'muted-note', c.none)];
    return [ctx.el('h3', 'tool-answer', result.digits), ctx.el('p', null, result.special ? c.special[result.special] : c.base[result.base])];
  }));

  // Shortcuts to pages the app already has, so the hub lists everything in one place.
  tool({ key: 'numerology', group: 'numbers', icon: '🧮', action: 'openNumerology', title: { en: 'Moolank, Bhagyank & lucky numbers', te: 'మూలాంకం, భాగ్యాంకం, అదృష్ట సంఖ్యలు', hi: 'मूलांक, भाग्यांक और शुभ अंक' }, sub: { en: 'Your core numbers from birth date and name', te: 'పుట్టిన తేదీ, పేరు నుంచి మీ ముఖ్య సంఖ్యలు', hi: 'जन्म तिथि और नाम से आपके मुख्य अंक' } });
  tool({ key: 'doshas', group: 'chart', icon: '🧿', action: 'openDoshas', title: { en: 'Dosha check', te: 'దోష పరిశీలన', hi: 'दोष जाँच' }, sub: { en: 'Kuja, Kaal Sarp, Pitra, Shrapit, Grahan, Guru Chandal, Sade Sati', te: 'కుజ, కాలసర్ప, పితృ, శాపిత, గ్రహణ, గురు చండాల, ఏలినాటి శని', hi: 'मांगलिक, काल सर्प, पितृ, श्रापित, ग्रहण, गुरु चांडाल, साढ़ेसाती' } });

  const api = { TIMING_COPY, daySections, DOSHA_COPY, doshaCards, fill, pick, HUB_COPY, TOOL_LIST, renderHub, openTool, hubState,
    sankalpText, weakPlanets, ishtaDevata, chaupaiCells, SHALAKA_GRID, CHAUPAIS, BEEJ,
    nameNumbers, loShu, kuaNumber, KUA_DIRECTIONS, houseNumber, destinyMatrix, angelNumber, NUM_COPY,
    REGIONAL, regionalDates, tool, helpers: { shareRow, field, input, select, list, needKundli } };
  root.JyotishaTools = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
