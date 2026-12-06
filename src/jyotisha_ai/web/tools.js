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

  const api = { TIMING_COPY, daySections, DOSHA_COPY, doshaCards, fill, pick };
  root.JyotishaTools = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
