// More Puja & Tools entries: name letters by birth star (namakshar), Chinese zodiac, Venus & Mars signs and Saturn return.
// Registers into window.JyotishaTools (tools.js must load first). en/te/hi copy; other languages read English.
(function (root) {
  'use strict';
  const tools = root.JyotishaTools || (typeof require === 'function' ? require('./tools.js') : null);
  if (!tools) return;
  const { tool, pick, fill } = tools;
  const { field, select, input, list, needKundli, shareRow } = tools.helpers;

  /* ---------------- Namakshar: first letters for a name from the birth star pada ---------------- */
  // The traditional Avakahada table: four sounds per nakshatra, one per pada.
  const NAMAKSHAR = {
    en: ['Chu Che Cho La', 'Li Lu Le Lo', 'A I U E', 'O Va Vi Vu', 'Ve Vo Ka Ki', 'Ku Gha Nga Chha', 'Ke Ko Ha Hi', 'Hu He Ho Da', 'Di Du De Do',
      'Ma Mi Mu Me', 'Mo Ta Ti Tu', 'Te To Pa Pi', 'Pu Sha Na Tha', 'Pe Po Ra Ri', 'Ru Re Ro Ta', 'Ti Tu Te To', 'Na Ni Nu Ne', 'No Ya Yi Yu',
      'Ye Yo Bha Bhi', 'Bhu Dha Pha Dha', 'Bhe Bho Ja Ji', 'Khi Khu Khe Kho', 'Ga Gi Gu Ge', 'Go Sa Si Su', 'Se So Da Di', 'Du Tha Jha Na', 'De Do Cha Chi'],
    te: ['చు చే చో లా', 'లీ లూ లే లో', 'అ ఇ ఉ ఎ', 'ఒ వ వి వు', 'వే వో క కి', 'కు ఘ ఙ ఛ', 'కే కో హ హి', 'హు హే హో డ', 'డి డు డే డో',
      'మ మి ము మె', 'మో ట టి టు', 'టే టో ప పి', 'పు ష ణ ఠ', 'పే పో ర రి', 'రు రే రో త', 'తి తు తే తో', 'న ని ను నే', 'నో య యి యు',
      'యే యో భ భి', 'భు ధ ఫ ఢ', 'భే భో జ జి', 'ఖి ఖు ఖే ఖో', 'గ గి గు గే', 'గో స సి సు', 'సే సో ద ది', 'దు థ ఝ ఞ', 'దే దో చ చి'],
    hi: ['चु चे चो ला', 'ली लू ले लो', 'अ इ उ ए', 'ओ वा वी वू', 'वे वो का की', 'कू घ ङ छ', 'के को हा ही', 'हू हे हो डा', 'डी डू डे डो',
      'मा मी मू मे', 'मो टा टी टू', 'टे टो पा पी', 'पू ष ण ठ', 'पे पो रा री', 'रू रे रो ता', 'ती तू ते तो', 'ना नी नू ने', 'नो या यी यू',
      'ये यो भा भी', 'भू धा फा ढा', 'भे भो जा जी', 'खी खू खे खो', 'गा गी गू गे', 'गो सा सी सू', 'से सो दा दी', 'दू थ झ ञ', 'दे दो चा ची'],
  };
  function namakshar(nakshatra, pada, lang = 'en') {
    if (!(nakshatra >= 1 && nakshatra <= 27)) return null;
    const row = (NAMAKSHAR[lang] || NAMAKSHAR.en)[nakshatra - 1].split(' ');
    return { all: row, pada: pada >= 1 && pada <= 4 ? row[pada - 1] : null };
  }
  // Which star pada a name's first sound belongs to (longest matching Roman sound wins). Used for name matching.
  // Roman, Telugu or Devanagari names; the script decides the table. Short and long vowels count as the same sound,
  // so "సీత"/"सिया" match "సి"/"सी". Approximate: a few sounds sit in two stars; the first one is used.
  const VOWEL_FOLD = { te: [[/ా/g, ''], [/ీ/g, 'ి'], [/ూ/g, 'ు'], [/ె/g, 'ే'], [/ొ/g, 'ో']], hi: [[/ा/g, ''], [/ि/g, 'ी'], [/ु/g, 'ू']] };
  const fold = (text, script) => (VOWEL_FOLD[script] || []).reduce((out, [from, to]) => out.replace(from, to), text);
  function starFromName(name) {
    const raw = String(name || '').trim();
    const script = /[\u0C00-\u0C7F]/.test(raw) ? 'te' : /[\u0900-\u097F]/.test(raw) ? 'hi' : 'en';
    const word = script === 'en' ? raw.toLowerCase().replace(/[^a-z]/g, '') : fold(raw.replace(/\s+/g, ''), script);
    if (!word) return null;
    let best = null;
    NAMAKSHAR[script].forEach((row, star) => row.split(' ').forEach((sound, index) => {
      const key = script === 'en' ? sound.toLowerCase() : fold(sound, script);
      if (key && word.startsWith(key) && (!best || key.length > best.key.length)) best = { nakshatra: star + 1, pada: index + 1, sound, key };
    }));
    // A Roman cluster like "Kr" or "Sr" takes its first consonant with "a".
    if (!best && script === 'en' && word.length > 1) return starFromName(`${word[0]}a`);
    return best && { nakshatra: best.nakshatra, pada: best.pada, sound: best.sound };
  }
  const NAMES_UI = {
    en: { sub: 'Lucky first letters for a name, from the birth star', yours: 'Your birth star: {star}, pada {pada}', letter: 'Your name letter: {letter}', all: 'All four letters of {star}: {letters}',
      baby: 'For a baby', star: 'Birth star (nakshatra)', pada: 'Pada', babyLetter: 'Start the name with: {letter}', others: 'Other padas of this star: {letters}',
      how: ['The priest gives the name letter from the Moon’s star pada at the time of birth; ask the hospital for the exact birth time.', 'The name only needs to start with this sound; the rest can be any good name you like.', 'Many families keep this as the “star name” for pujas and use another name at school; both are fine.'] },
    te: { sub: 'జన్మ నక్షత్రం ప్రకారం పేరుకు అదృష్ట అక్షరాలు', yours: 'మీ జన్మ నక్షత్రం: {star}, {pada}వ పాదం', letter: 'మీ పేరు అక్షరం: {letter}', all: '{star} నాలుగు అక్షరాలు: {letters}',
      baby: 'పాపాయి/బాబు కోసం', star: 'జన్మ నక్షత్రం', pada: 'పాదం', babyLetter: 'పేరు ఈ అక్షరంతో మొదలుపెట్టండి: {letter}', others: 'ఈ నక్షత్రం ఇతర పాదాలు: {letters}',
      how: ['పుట్టిన సమయంలో చంద్రుడి నక్షత్ర పాదం నుంచి పంతులుగారు పేరు అక్షరం చెబుతారు; ఆసుపత్రిలో సరైన పుట్టిన సమయం అడిగి తీసుకోండి.', 'పేరు ఈ శబ్దంతో మొదలైతే చాలు; మిగతాది మీకు నచ్చిన మంచి పేరు ఏదైనా పెట్టవచ్చు.', 'చాలా ఇళ్లలో దీన్ని పూజలకు “నక్షత్ర నామం”గా ఉంచి, బడిలో వేరే పేరు వాడతారు; రెండూ సరైనవే.'] },
    hi: { sub: 'जन्म नक्षत्र से नाम के शुभ अक्षर', yours: 'आपका जन्म नक्षत्र: {star}, चरण {pada}', letter: 'आपके नाम का अक्षर: {letter}', all: '{star} के चारों अक्षर: {letters}',
      baby: 'शिशु के लिए', star: 'जन्म नक्षत्र', pada: 'चरण', babyLetter: 'नाम इस अक्षर से शुरू कीजिए: {letter}', others: 'इस नक्षत्र के बाकी चरण: {letters}',
      how: ['पंडित जी जन्म समय पर चंद्रमा के नक्षत्र चरण से नाम का अक्षर बताते हैं; अस्पताल से सही जन्म समय ज़रूर लें।', 'नाम बस इस ध्वनि से शुरू होना चाहिए; बाकी कोई भी अच्छा नाम रख सकते हैं।', 'कई घरों में इसे पूजा का “नक्षत्र नाम” रखते हैं और स्कूल में दूसरा नाम; दोनों ठीक हैं।'] },
  };
  tool({ key: 'namakshar', group: 'chart', icon: '👶', title: { en: 'Baby name letters', te: 'పేరు అక్షరాలు (నామాక్షరం)', hi: 'नामाक्षर (शिशु नाम)' },
    sub: { en: NAMES_UI.en.sub, te: NAMES_UI.te.sub, hi: NAMES_UI.hi.sub },
    render(host, ctx) {
      const copy = pick(NAMES_UI, ctx.lang), el = ctx.el, lang = ['te', 'hi'].includes(ctx.lang) ? ctx.lang : 'en';
      const moon = ctx.details && ctx.details.planets && ctx.details.planets.Moon;
      const starName = n => (ctx.names && ctx.names.nakshatraName(n, ctx.lang)) || String(n);
      if (moon && moon.nakshatra_index) {
        const mine = namakshar(moon.nakshatra_index, moon.nakshatra_pada, lang);
        const box = el('section', 'tool-callout');
        box.append(el('p', null, fill(copy.yours, { star: starName(moon.nakshatra_index), pada: String(moon.nakshatra_pada) })),
          el('h3', 'tool-big', fill(copy.letter, { letter: mine.pada })), el('p', 'muted-note', fill(copy.all, { star: starName(moon.nakshatra_index), letters: mine.all.join(' · ') })));
        host.appendChild(box);
      } else needKundli(host, ctx);
      const saved = (ctx.load && ctx.load('namakshar')) || { star: moon ? moon.nakshatra_index : 1, pada: moon ? moon.nakshatra_pada : 1 };
      const star = select(ctx, Array.from({ length: 27 }, (_, i) => [String(i + 1), starName(i + 1)]), String(saved.star));
      const pada = select(ctx, [1, 2, 3, 4].map(p => [String(p), String(p)]), String(saved.pada));
      const result = el('div', 'tool-result');
      const show = () => {
        const s = Number(star.value), p = Number(pada.value), row = namakshar(s, p, lang);
        if (ctx.save) ctx.save('namakshar', { star: s, pada: p });
        result.replaceChildren(el('h3', 'tool-big', fill(copy.babyLetter, { letter: row.pada })),
          el('p', 'muted-note', fill(copy.others, { letters: row.all.filter((_, i) => i !== p - 1).join(' · ') })));
      };
      star.addEventListener('change', show); pada.addEventListener('change', show);
      host.append(el('h4', null, `👶 ${copy.baby}`), field(ctx, copy.star, star), field(ctx, copy.pada, pada), result, list(ctx, copy.how, 'tool-steps'));
      show();
    } });

  /* ---------------- Chinese zodiac ---------------- */
  const ANIMALS = ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake', 'horse', 'goat', 'monkey', 'rooster', 'dog', 'pig'];
  const ELEMENTS = ['metal', 'water', 'wood', 'fire', 'earth'];
  // Chinese New Year falls between 21 Jan and 20 Feb: before that the sign is last year's; in between it depends on the year.
  function chineseZodiac(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!match) return null;
    const year = Number(match[1]), md = Number(match[2]) * 100 + Number(match[3]);
    const sign = y => ({ year: y, animal: ANIMALS[((y - 2020) % 12 + 12) % 12], element: ELEMENTS[Math.floor((((y % 10) + 10) % 10) / 2)] });
    if (md < 121) return { ...sign(year - 1), cusp: null };
    if (md > 220) return { ...sign(year), cusp: null };
    return { ...sign(year), cusp: sign(year - 1) };
  }
  const CHINESE = {
    en: { sub: 'Your animal year and element, for fun', date: 'Date of birth', yours: '{element} {animal}', cusp: 'Born near Chinese New Year: if you were born before it that year, your sign is the {element} {animal}.', fun: 'For fun only. This is the Chinese system, not Vedic astrology.',
      animals: { rat: 'Rat', ox: 'Ox', tiger: 'Tiger', rabbit: 'Rabbit', dragon: 'Dragon', snake: 'Snake', horse: 'Horse', goat: 'Goat', monkey: 'Monkey', rooster: 'Rooster', dog: 'Dog', pig: 'Pig' },
      elements: { metal: 'Metal', water: 'Water', wood: 'Wood', fire: 'Fire', earth: 'Earth' },
      traits: { rat: 'Quick, clever and good with money. You spot chances others miss.', ox: 'Steady, honest and hard-working. People trust you to finish what you start.', tiger: 'Brave and warm-hearted. You protect the people you love and like a challenge.', rabbit: 'Gentle, kind and careful. You keep the peace and have good taste.', dragon: 'Confident and full of energy. You like big plans and people follow you.', snake: 'Wise and quiet. You think deeply and trust your instinct.', horse: 'Free, cheerful and active. You love travel and new things.', goat: 'Soft-hearted and creative. You care for others and love beauty.', monkey: 'Witty and curious. You solve problems fast and make people laugh.', rooster: 'Hard-working and honest. You notice details and speak your mind.', dog: 'Loyal and fair. You stand by your friends and dislike injustice.', pig: 'Generous and easy-going. You enjoy good food and good company.' },
      elementNote: { metal: 'Metal adds firmness and discipline.', water: 'Water adds wisdom and flexibility.', wood: 'Wood adds growth and kindness.', fire: 'Fire adds passion and drive.', earth: 'Earth adds patience and balance.' } },
    te: { sub: 'మీ జంతు సంవత్సరం, తత్వం (సరదాకి)', date: 'పుట్టిన తేదీ', yours: '{element} {animal}', cusp: 'చైనీస్ కొత్త సంవత్సరం దగ్గర పుట్టారు: ఆ ఏడాది దానికంటే ముందు పుడితే మీ రాశి {element} {animal}.', fun: 'సరదాకి మాత్రమే. ఇది చైనా పద్ధతి, వేద జ్యోతిషం కాదు.',
      animals: { rat: 'ఎలుక', ox: 'ఎద్దు', tiger: 'పులి', rabbit: 'కుందేలు', dragon: 'డ్రాగన్', snake: 'పాము', horse: 'గుర్రం', goat: 'మేక', monkey: 'కోతి', rooster: 'కోడిపుంజు', dog: 'కుక్క', pig: 'పంది' },
      elements: { metal: 'లోహ', water: 'జల', wood: 'కాష్ఠ', fire: 'అగ్ని', earth: 'భూ' },
      traits: { rat: 'చురుకు, తెలివి, డబ్బు విషయంలో నేర్పు. ఇతరులు చూడని అవకాశాలు మీరు చూస్తారు.', ox: 'నిలకడ, నిజాయితీ, కష్టపడే స్వభావం. మొదలుపెట్టింది పూర్తి చేస్తారని నమ్ముతారు.', tiger: 'ధైర్యం, మంచి మనసు. మీ వాళ్లను కాపాడతారు, సవాళ్లంటే ఇష్టం.', rabbit: 'మృదువు, దయ, జాగ్రత్త. శాంతిని కాపాడతారు, మంచి అభిరుచి.', dragon: 'ఆత్మవిశ్వాసం, ఉత్సాహం. పెద్ద ప్రణాళికలు, మిమ్మల్ని అనుసరిస్తారు.', snake: 'జ్ఞానం, మౌనం. లోతుగా ఆలోచిస్తారు, అంతరాత్మను నమ్ముతారు.', horse: 'స్వేచ్ఛ, ఉల్లాసం, చురుకు. ప్రయాణాలు, కొత్తవి ఇష్టం.', goat: 'మెత్తని మనసు, సృజనాత్మకత. ఇతరుల గురించి పట్టించుకుంటారు.', monkey: 'చమత్కారం, ఆసక్తి. సమస్యలు త్వరగా పరిష్కరించి నవ్విస్తారు.', rooster: 'కష్టపడతారు, నిజాయితీ. చిన్న విషయాలు గమనించి సూటిగా మాట్లాడతారు.', dog: 'విశ్వాసం, న్యాయం. స్నేహితులకు అండగా ఉంటారు, అన్యాయం నచ్చదు.', pig: 'దానగుణం, సులువైన స్వభావం. మంచి భోజనం, మంచి సహవాసం ఇష్టం.' },
      elementNote: { metal: 'లోహ తత్వం దృఢత్వం, క్రమశిక్షణ ఇస్తుంది.', water: 'జల తత్వం జ్ఞానం, సర్దుబాటు ఇస్తుంది.', wood: 'కాష్ఠ తత్వం ఎదుగుదల, దయ ఇస్తుంది.', fire: 'అగ్ని తత్వం ఉత్సాహం, పట్టుదల ఇస్తుంది.', earth: 'భూ తత్వం ఓర్పు, సమతుల్యం ఇస్తుంది.' } },
    hi: { sub: 'आपका पशु वर्ष और तत्व, मनोरंजन के लिए', date: 'जन्म तिथि', yours: '{element} {animal}', cusp: 'चीनी नव वर्ष के पास जन्म: उस साल उससे पहले जन्मे हों तो आपकी राशि {element} {animal} है।', fun: 'केवल मनोरंजन के लिए। यह चीनी पद्धति है, वैदिक ज्योतिष नहीं।',
      animals: { rat: 'चूहा', ox: 'बैल', tiger: 'बाघ', rabbit: 'खरगोश', dragon: 'ड्रैगन', snake: 'साँप', horse: 'घोड़ा', goat: 'बकरी', monkey: 'बंदर', rooster: 'मुर्गा', dog: 'कुत्ता', pig: 'सूअर' },
      elements: { metal: 'धातु', water: 'जल', wood: 'काष्ठ', fire: 'अग्नि', earth: 'पृथ्वी' },
      traits: { rat: 'तेज़, चतुर और पैसे में समझदार। दूसरों से छूटे मौके आप देख लेते हैं।', ox: 'स्थिर, ईमानदार और मेहनती। लोग भरोसा करते हैं कि आप काम पूरा करेंगे।', tiger: 'बहादुर और दिल के अच्छे। अपनों की रक्षा करते हैं, चुनौती पसंद है।', rabbit: 'कोमल, दयालु और सावधान। शांति रखते हैं, अच्छी रुचि।', dragon: 'आत्मविश्वासी और ऊर्जावान। बड़ी योजनाएँ, लोग आपके पीछे चलते हैं।', snake: 'बुद्धिमान और शांत। गहराई से सोचते हैं, अंतर्मन पर भरोसा।', horse: 'आज़ाद, खुशमिज़ाज और सक्रिय। यात्रा और नई चीज़ें पसंद।', goat: 'नरम दिल और रचनात्मक। दूसरों का ध्यान रखते हैं, सुंदरता से प्रेम।', monkey: 'हाज़िरजवाब और जिज्ञासु। जल्दी हल निकालते हैं, सबको हँसाते हैं।', rooster: 'मेहनती और ईमानदार। बारीकी देखते हैं और साफ बोलते हैं।', dog: 'वफ़ादार और न्यायप्रिय। दोस्तों के साथ खड़े रहते हैं।', pig: 'उदार और सहज। अच्छा खाना और अच्छी संगत पसंद।' },
      elementNote: { metal: 'धातु तत्व दृढ़ता और अनुशासन देता है।', water: 'जल तत्व बुद्धि और लचीलापन देता है।', wood: 'काष्ठ तत्व विकास और दया देता है।', fire: 'अग्नि तत्व जोश और लगन देता है।', earth: 'पृथ्वी तत्व धैर्य और संतुलन देता है।' } },
  };
  const ANIMAL_EMOJI = { rat: '🐀', ox: '🐂', tiger: '🐅', rabbit: '🐇', dragon: '🐉', snake: '🐍', horse: '🐎', goat: '🐐', monkey: '🐒', rooster: '🐓', dog: '🐕', pig: '🐖' };
  tool({ key: 'chinese', group: 'fun', icon: '🐉', title: { en: 'Chinese zodiac', te: 'చైనీస్ రాశి', hi: 'चीनी राशि' }, sub: { en: CHINESE.en.sub, te: CHINESE.te.sub, hi: CHINESE.hi.sub },
    render(host, ctx) {
      const copy = pick(CHINESE, ctx.lang), el = ctx.el;
      const date = input(ctx, 'date', (ctx.load && ctx.load('chineseDob')) || ctx.userDob || '');
      const result = el('div', 'tool-result');
      const show = () => {
        const sign = chineseZodiac(date.value);
        if (!sign) { result.replaceChildren(); return; }
        if (ctx.save) ctx.save('chineseDob', date.value);
        const name = s => fill(copy.yours, { element: copy.elements[s.element], animal: copy.animals[s.animal] });
        result.replaceChildren(el('h3', 'tool-big', `${ANIMAL_EMOJI[sign.animal]} ${name(sign)} · ${sign.year}`), el('p', null, copy.traits[sign.animal]), el('p', 'muted-note', copy.elementNote[sign.element]),
          ...(sign.cusp ? [el('p', 'muted-note', fill(copy.cusp, { element: copy.elements[sign.cusp.element], animal: copy.animals[sign.cusp.animal] }))] : []));
      };
      date.addEventListener('change', show); date.addEventListener('input', show);
      host.append(el('p', 'muted-note', copy.sub), field(ctx, copy.date, date), result, el('p', 'special-optional', copy.fun));
      show();
    } });

  /* ---------------- Venus and Mars signs ---------------- */
  const VENUS_MARS = {
    en: { sub: 'How you love (Venus) and how you act (Mars), from your chart', venus: '💗 Venus in {sign}', mars: '🔥 Mars in {sign}', retro: ' (retrograde: feelings turn inward and take time to show)',
      note: 'Vedic (sidereal) signs, so they may differ from Western sites by one sign.',
      venusText: ['You fall in love fast and show it openly. You like excitement in a relationship.', 'You love slowly and loyally. Comfort, good food and touch matter to you.', 'You love through talk and fun. A partner must also be a friend.', 'You love with care, like family. You need emotional safety.', 'You love grandly and generously. You like to be admired and to admire.', 'You show love by helping and doing small things right.', 'You love harmony and beauty. You are a natural partner and peacemaker.', 'You love deeply and with full loyalty. You do not forget, good or bad.', 'You love freely and honestly. A partner must respect your space and beliefs.', 'You love seriously and for the long term. You show it through duty.', 'You love as a friend first. You need freedom and unusual ideas.', 'You love with your whole heart and forgive easily. Very romantic and giving.'],
      marsText: ['Fast, direct and brave. You start things at once; learn to finish them.', 'Slow to start but very hard to stop. Steady effort wins for you.', 'Your energy goes into ideas and talk. You do many things at once.', 'You fight for family and feelings. Moods can change your energy.', 'Bold and proud. You lead from the front and want credit for your work.', 'Practical and precise. You work hard on details; avoid over-criticism.', 'You act after weighing both sides. You dislike open fights.', 'Intense and determined. You never give up once you decide.', 'Energetic for a cause. You fight for what you believe is right.', 'Disciplined and ambitious. You climb slowly and surely.', 'Energy for groups and new ideas. You work best for a bigger goal.', 'Gentle energy that works through feeling and imagination; rest well.'] },
    te: { sub: 'మీ జాతకం నుంచి ప్రేమించే తీరు (శుక్రుడు), పని చేసే తీరు (కుజుడు)', venus: '💗 శుక్రుడు {sign}లో', mars: '🔥 కుజుడు {sign}లో', retro: ' (వక్రం: భావాలు లోపలే ఉంచుకుని ఆలస్యంగా బయటపెడతారు)',
      note: 'ఇవి వేద (నిరయన) రాశులు, అందుకే పాశ్చాత్య సైట్లకంటే ఒక రాశి తేడా ఉండవచ్చు.',
      venusText: ['త్వరగా ప్రేమలో పడి బహిరంగంగా చూపిస్తారు. బంధంలో ఉత్సాహం ఇష్టం.', 'నెమ్మదిగా, నమ్మకంగా ప్రేమిస్తారు. సౌకర్యం, మంచి భోజనం, స్పర్శ ముఖ్యం.', 'మాటలు, సరదాలతో ప్రేమ చూపిస్తారు. జీవిత భాగస్వామి స్నేహితుడు కూడా కావాలి.', 'కుటుంబంలా జాగ్రత్తగా ప్రేమిస్తారు. మనసుకు భద్రత కావాలి.', 'గొప్పగా, ఉదారంగా ప్రేమిస్తారు. మెచ్చుకోవడం, మెప్పు పొందడం ఇష్టం.', 'సహాయం చేసి, చిన్న పనులు సరిగ్గా చేసి ప్రేమ చూపిస్తారు.', 'సామరస్యం, అందం ఇష్టం. సహజంగా మంచి జోడీ, సర్దుబాటు చేసే మనిషి.', 'లోతుగా, పూర్తి విశ్వాసంతో ప్రేమిస్తారు. మంచైనా చెడైనా మర్చిపోరు.', 'స్వేచ్ఛగా, నిజాయితీగా ప్రేమిస్తారు. మీ స్వేచ్ఛను, నమ్మకాలను గౌరవించాలి.', 'గంభీరంగా, దీర్ఘకాలం ప్రేమిస్తారు. బాధ్యతతో ప్రేమ చూపిస్తారు.', 'ముందు స్నేహితుడిగా ప్రేమిస్తారు. స్వేచ్ఛ, కొత్త ఆలోచనలు కావాలి.', 'మనస్ఫూర్తిగా ప్రేమించి సులువుగా క్షమిస్తారు. చాలా రొమాంటిక్, ఇచ్చే మనసు.'],
      marsText: ['వేగం, సూటిదనం, ధైర్యం. వెంటనే మొదలుపెడతారు; పూర్తి చేయడం నేర్చుకోండి.', 'మొదలుపెట్టడం నెమ్మది, కానీ ఆపడం కష్టం. నిలకడ మీకు గెలుపు.', 'శక్తి ఆలోచనలు, మాటల్లోకి వెళ్తుంది. ఒకేసారి చాలా పనులు చేస్తారు.', 'కుటుంబం, భావాల కోసం పోరాడతారు. మూడ్ మీ శక్తిని మారుస్తుంది.', 'ధైర్యం, గౌరవం. ముందుండి నడిపిస్తారు, పనికి గుర్తింపు కావాలి.', 'ఆచరణాత్మకం, ఖచ్చితం. చిన్న విషయాల మీద శ్రమిస్తారు; అతిగా విమర్శించకండి.', 'రెండు వైపులా ఆలోచించి పని చేస్తారు. బహిరంగ గొడవలు నచ్చవు.', 'తీవ్రత, పట్టుదల. నిర్ణయించుకుంటే వదలరు.', 'ఒక లక్ష్యం కోసం ఉత్సాహం. సరైనదని నమ్మినదాని కోసం పోరాడతారు.', 'క్రమశిక్షణ, ఆశయం. నెమ్మదిగా కానీ ఖచ్చితంగా ఎదుగుతారు.', 'సమూహాలు, కొత్త ఆలోచనల కోసం శక్తి. పెద్ద లక్ష్యం కోసం బాగా పని చేస్తారు.', 'భావన, ఊహతో పనిచేసే మృదువైన శక్తి; బాగా విశ్రాంతి తీసుకోండి.'] },
    hi: { sub: 'आपकी कुंडली से प्रेम का ढंग (शुक्र) और काम का ढंग (मंगल)', venus: '💗 शुक्र {sign} में', mars: '🔥 मंगल {sign} में', retro: ' (वक्री: भावनाएँ भीतर रहती हैं और देर से दिखती हैं)',
      note: 'ये वैदिक (निरयन) राशियाँ हैं, इसलिए पश्चिमी साइटों से एक राशि अलग हो सकती है।',
      venusText: ['जल्दी प्यार में पड़ते हैं और खुलकर जताते हैं। रिश्ते में रोमांच पसंद।', 'धीरे और वफ़ादारी से प्यार करते हैं। आराम, अच्छा खाना और स्पर्श ज़रूरी।', 'बातों और मस्ती से प्यार जताते हैं। साथी दोस्त भी होना चाहिए।', 'परिवार की तरह देखभाल से प्यार करते हैं। मन की सुरक्षा चाहिए।', 'शान से, खुले दिल से प्यार करते हैं। सराहना देना-पाना पसंद।', 'मदद करके और छोटे काम ठीक करके प्यार जताते हैं।', 'सामंजस्य और सुंदरता पसंद। स्वाभाविक जोड़ीदार और सुलह कराने वाले।', 'गहराई और पूरी वफ़ादारी से प्यार करते हैं। अच्छा-बुरा भूलते नहीं।', 'आज़ादी और ईमानदारी से प्यार करते हैं। साथी आपकी जगह और विश्वास का सम्मान करे।', 'गंभीरता से, लंबे समय के लिए प्यार करते हैं। कर्तव्य से जताते हैं।', 'पहले दोस्त की तरह प्यार करते हैं। आज़ादी और नए विचार चाहिए।', 'पूरे दिल से प्यार करते हैं और आसानी से माफ़ करते हैं। बहुत रोमांटिक।'],
      marsText: ['तेज़, सीधे और बहादुर। तुरंत शुरू करते हैं; पूरा करना सीखिए।', 'शुरू करने में धीमे, पर रुकना मुश्किल। लगन से जीतते हैं।', 'ऊर्जा विचारों और बातों में जाती है। एक साथ कई काम करते हैं।', 'परिवार और भावनाओं के लिए लड़ते हैं। मूड ऊर्जा बदलता है।', 'साहसी और स्वाभिमानी। आगे रहकर नेतृत्व करते हैं, श्रेय चाहते हैं।', 'व्यावहारिक और सटीक। बारीकी पर मेहनत; ज़्यादा आलोचना से बचिए।', 'दोनों पक्ष तौलकर काम करते हैं। खुले झगड़े पसंद नहीं।', 'तीव्र और दृढ़। ठान लिया तो पीछे नहीं हटते।', 'किसी उद्देश्य के लिए ऊर्जावान। सही बात के लिए लड़ते हैं।', 'अनुशासित और महत्वाकांक्षी। धीरे पर पक्का ऊपर चढ़ते हैं।', 'समूह और नए विचारों के लिए ऊर्जा। बड़े लक्ष्य के लिए अच्छा काम।', 'भावना और कल्पना से चलने वाली कोमल ऊर्जा; अच्छा आराम कीजिए।'] },
  };
  tool({ key: 'venusmars', group: 'chart', icon: '💞', title: { en: 'Venus & Mars signs', te: 'శుక్ర, కుజ రాశులు', hi: 'शुक्र और मंगल राशि' }, sub: { en: VENUS_MARS.en.sub, te: VENUS_MARS.te.sub, hi: VENUS_MARS.hi.sub },
    render(host, ctx) {
      const copy = pick(VENUS_MARS, ctx.lang), el = ctx.el, planets = ctx.details && ctx.details.planets;
      host.appendChild(el('p', 'muted-note', copy.sub));
      if (!planets || !planets.Venus || !planets.Mars) { needKundli(host, ctx); return; }
      for (const [planet, title, texts] of [['Venus', copy.venus, copy.venusText], ['Mars', copy.mars, copy.marsText]]) {
        const row = planets[planet], box = el('section', 'tool-callout');
        box.append(el('h3', null, fill(title, { sign: ctx.signName(row.rashi_index) })), el('p', null, `${texts[row.rashi_index - 1]}${row.retrograde ? copy.retro : ''}`));
        host.appendChild(box);
      }
      host.appendChild(el('p', 'muted-note', copy.note));
    } });

  /* ---------------- Saturn return ---------------- */
  const SATURN_RETURN = {
    en: { sub: 'When Saturn comes back to its birth sign (around 30, 59 and 88)', natal: 'Saturn in your chart: {sign}', row: '{n} return: {start} to {end} (age {a1}–{a2})', ords: ['First', 'Second', 'Third'], now: 'You are in it now.', past: 'Done', next: 'Coming up',
      meaning: ['Saturn takes about 29½ years to go round the zodiac. When it reaches its birth sign again, life asks you to grow up a step.', 'The first return (around 29–32) often brings a settled career, marriage or a move, and drops what is not working.', 'The second (around 58–61) is a time to review life, hand over duties and look inward.', 'It is hard work, not bad luck. Things built honestly in these years last.'],
      remedy: ['Light a sesame-oil lamp on Saturdays and visit Hanuman or Venkateswara Swamy.', 'Serve the old, the poor and workers; Saturn is pleased by humble service.', 'Keep your word and your routine; discipline is the best remedy.'], refresh: 'Open your Kundli again to calculate this.' },
    te: { sub: 'శని తన జన్మ రాశికి తిరిగి వచ్చేది (దాదాపు 30, 59, 88 ఏళ్లకు)', natal: 'మీ జాతకంలో శని: {sign}', row: '{n} శని పునరాగమనం: {start} నుంచి {end} (వయసు {a1}–{a2})', ords: ['మొదటి', 'రెండో', 'మూడో'], now: 'ఇప్పుడు ఇందులోనే ఉన్నారు.', past: 'అయిపోయింది', next: 'రాబోతోంది',
      meaning: ['శని రాశిచక్రం చుట్టి రావడానికి దాదాపు 29½ ఏళ్లు పడుతుంది. మళ్లీ జన్మ రాశికి వచ్చినప్పుడు జీవితం మిమ్మల్ని ఒక మెట్టు పెద్దవాళ్లను చేస్తుంది.', 'మొదటిది (దాదాపు 29–32) తరచూ ఉద్యోగంలో స్థిరత్వం, పెళ్లి లేదా మార్పు తెస్తుంది, పనికిరానివి వదిలిపోతాయి.', 'రెండోది (దాదాపు 58–61) జీవితాన్ని సమీక్షించుకుని, బాధ్యతలు అప్పగించి, లోపలికి చూసుకునే సమయం.', 'ఇది కష్టపడే కాలం, దురదృష్టం కాదు. ఈ ఏళ్లలో నిజాయితీగా కట్టినవి నిలుస్తాయి.'],
      remedy: ['శనివారాలు నువ్వుల నూనె దీపం పెట్టి హనుమంతుడిని గానీ వేంకటేశ్వర స్వామిని గానీ దర్శించుకోండి.', 'వృద్ధులకు, పేదలకు, పనివాళ్లకు సేవ చేయండి; వినయంతో చేసే సేవకు శని ప్రసన్నుడవుతాడు.', 'మాట నిలబెట్టుకోండి, దినచర్య పాటించండి; క్రమశిక్షణే గొప్ప పరిహారం.'], refresh: 'దీన్ని లెక్కించడానికి మీ జాతకం మళ్లీ తెరవండి.' },
    hi: { sub: 'जब शनि अपनी जन्म राशि में लौटते हैं (लगभग 30, 59 और 88 की उम्र)', natal: 'आपकी कुंडली में शनि: {sign}', row: '{n} शनि वापसी: {start} से {end} (उम्र {a1}–{a2})', ords: ['पहली', 'दूसरी', 'तीसरी'], now: 'आप अभी इसी में हैं।', past: 'बीत गई', next: 'आने वाली',
      meaning: ['शनि को राशिचक्र घूमने में लगभग 29½ साल लगते हैं। जन्म राशि में लौटने पर जीवन आपको एक कदम और परिपक्व बनाता है।', 'पहली (लगभग 29–32) अक्सर करियर में स्थिरता, विवाह या बदलाव लाती है, जो काम नहीं कर रहा वह छूटता है।', 'दूसरी (लगभग 58–61) जीवन की समीक्षा, ज़िम्मेदारियाँ सौंपने और भीतर देखने का समय है।', 'यह मेहनत का समय है, दुर्भाग्य नहीं। इन सालों में ईमानदारी से बना टिकता है।'],
      remedy: ['शनिवार को तिल के तेल का दीया जलाइए और हनुमान जी या वेंकटेश्वर स्वामी के दर्शन कीजिए।', 'बुज़ुर्गों, गरीबों और मज़दूरों की सेवा कीजिए; विनम्र सेवा से शनि प्रसन्न होते हैं।', 'वचन और दिनचर्या निभाइए; अनुशासन सबसे अच्छा उपाय है।'], refresh: 'इसकी गणना के लिए अपनी कुंडली फिर से खोलिए।' },
  };
  tool({ key: 'saturnreturn', group: 'chart', icon: '🪐', title: { en: 'Saturn return', te: 'శని పునరాగమనం', hi: 'शनि वापसी' }, sub: { en: SATURN_RETURN.en.sub, te: SATURN_RETURN.te.sub, hi: SATURN_RETURN.hi.sub },
    render(host, ctx) {
      const copy = pick(SATURN_RETURN, ctx.lang), el = ctx.el, details = ctx.details;
      host.appendChild(el('p', 'muted-note', copy.sub));
      if (!details || !details.planets || !details.planets.Saturn) { needKundli(host, ctx); return; }
      const box = el('section', 'tool-callout');
      box.appendChild(el('h3', null, fill(copy.natal, { sign: ctx.signName(details.planets.Saturn.rashi_index) })));
      const month = ctx.todayIso ? ctx.todayIso.slice(0, 7) : '';
      if (Array.isArray(details.saturn_return)) {
        for (const item of details.saturn_return) {
          const status = item.start <= month && month <= item.end ? copy.now : item.end < month ? copy.past : copy.next;
          const label = m => (ctx.formatMonth ? ctx.formatMonth(m) : m);
          box.appendChild(el('p', item.start <= month && month <= item.end ? 'tool-now' : null, `${fill(copy.row, { n: copy.ords[item.number - 1] || String(item.number), start: label(item.start), end: label(item.end), a1: String(Math.floor(item.age_start)), a2: String(Math.ceil(item.age_end)) })} · ${status}`));
        }
      } else box.appendChild(el('p', 'muted-note', copy.refresh));
      host.append(box, list(ctx, copy.meaning), el('h4', null, '🪔'), list(ctx, copy.remedy, 'tool-steps'));
    } });

  /* ---------------- Eye twitch (Samudrika folk belief) ---------------- */
  const TWITCH = {
    en: { sub: 'What the old folk belief says about a twitching eye', side: 'Which eye?', who: 'You are', right: 'Right eye', left: 'Left eye', man: 'Man', woman: 'Woman',
      good: 'Folk belief says this is a good sign: good news, money or meeting someone dear may come soon.', careful: 'Folk belief says be a little careful: a worry or small quarrel may come. Stay calm and say a prayer; nothing bad is fixed.',
      health: 'Most twitching comes from tiredness, screens, stress or too much tea or coffee. Sleep well, drink water and rest your eyes. See a doctor if it lasts more than a week.', fun: 'A folk belief, for fun.' },
    te: { sub: 'కన్ను అదిరితే పెద్దలు ఏమంటారు', side: 'ఏ కన్ను?', who: 'మీరు', right: 'కుడి కన్ను', left: 'ఎడమ కన్ను', man: 'పురుషుడు', woman: 'స్త్రీ',
      good: 'పెద్దల మాట ప్రకారం ఇది శుభ సూచకం: త్వరలో మంచి వార్త, డబ్బు, లేదా ఆత్మీయుల కలయిక.', careful: 'పెద్దల మాట ప్రకారం కొంచెం జాగ్రత్త: చిన్న చింత గానీ గొడవ గానీ రావచ్చు. ప్రశాంతంగా ఉండి ఒక ప్రార్థన చేయండి; చెడు ఏదీ ఖాయం కాదు.',
      health: 'కన్ను అదరడం చాలాసార్లు అలసట, ఫోన్ స్క్రీన్, ఒత్తిడి, ఎక్కువ టీ/కాఫీ వల్ల వస్తుంది. బాగా నిద్రపోండి, నీళ్లు తాగండి, కళ్లకు విశ్రాంతి ఇవ్వండి. వారం దాటితే డాక్టర్‌ను చూడండి.', fun: 'జానపద నమ్మకం, సరదాకి.' },
    hi: { sub: 'आँख फड़कने पर पुरानी मान्यता क्या कहती है', side: 'कौन सी आँख?', who: 'आप हैं', right: 'दाहिनी आँख', left: 'बाईं आँख', man: 'पुरुष', woman: 'स्त्री',
      good: 'मान्यता है कि यह शुभ संकेत है: जल्द अच्छी खबर, धन या किसी प्रिय से मिलना हो सकता है।', careful: 'मान्यता है कि थोड़ा सावधान रहें: कोई चिंता या छोटा झगड़ा आ सकता है। शांत रहिए और प्रार्थना कीजिए; कुछ भी बुरा तय नहीं है।',
      health: 'ज़्यादातर फड़कन थकान, स्क्रीन, तनाव या ज़्यादा चाय-कॉफ़ी से होती है। अच्छी नींद लीजिए, पानी पीजिए, आँखों को आराम दीजिए। हफ़्ते से ज़्यादा रहे तो डॉक्टर को दिखाइए।', fun: 'लोक मान्यता, मनोरंजन के लिए।' },
  };
  // Right is lucky for men, left for women.
  const twitchMeaning = (side, who) => ((side === 'right') === (who === 'man') ? 'good' : 'careful');
  tool({ key: 'twitch', group: 'fun', icon: '👁️', title: { en: 'Eye twitching meaning', te: 'కన్ను అదరడం', hi: 'आँख फड़कना' }, sub: { en: TWITCH.en.sub, te: TWITCH.te.sub, hi: TWITCH.hi.sub },
    render(host, ctx) {
      const copy = pick(TWITCH, ctx.lang), el = ctx.el, saved = (ctx.load && ctx.load('twitch')) || { side: 'right', who: 'man' };
      const side = select(ctx, [['right', copy.right], ['left', copy.left]], saved.side), who = select(ctx, [['man', copy.man], ['woman', copy.woman]], saved.who);
      const result = el('div', 'tool-result');
      const show = () => { if (ctx.save) ctx.save('twitch', { side: side.value, who: who.value }); const kind = twitchMeaning(side.value, who.value);
        result.replaceChildren(el('h3', 'tool-big', kind === 'good' ? '🌟' : '🙏'), el('p', null, copy[kind])); };
      side.addEventListener('change', show); who.addEventListener('change', show);
      host.append(el('p', 'muted-note', copy.sub), field(ctx, copy.side, side), field(ctx, copy.who, who), result, el('p', 'tool-callout', `🩺 ${copy.health}`), el('p', 'special-optional', copy.fun));
      show();
    } });

  /* ---------------- Moles (Samudrika folk meanings) ---------------- */
  const MOLE_PLACES = ['forehead', 'eyebrow', 'nose', 'rightCheek', 'leftCheek', 'lips', 'chin', 'ear', 'neck', 'chest', 'stomach', 'back', 'rightPalm', 'leftPalm', 'feet'];
  const MOLES = {
    en: { sub: 'What a mole on each part of the body means in Samudrika Shastra', fun: 'A folk belief, for fun. Show any mole that grows, bleeds or changes shape to a doctor.',
      places: { forehead: 'Forehead', eyebrow: 'Eyebrow', nose: 'Nose', rightCheek: 'Right cheek', leftCheek: 'Left cheek', lips: 'Lips', chin: 'Chin', ear: 'Ear', neck: 'Neck', chest: 'Chest', stomach: 'Stomach', back: 'Back', rightPalm: 'Right palm', leftPalm: 'Left palm', feet: 'Feet' },
      meaning: { forehead: 'Name and respect in society; you are a natural leader.', eyebrow: 'A happy married life and many journeys.', nose: 'Talent and quick thinking, with a quick temper too.', rightCheek: 'Love from family and steady wealth.', leftCheek: 'You spend freely and enjoy life; save a little.', lips: 'Love of good food and a romantic heart.', chin: 'Responsible and hard-working; family depends on you.', ear: 'Good luck and a long life.', neck: 'A comfortable life and a gift for art or music.', chest: 'A happy heart and a caring nature.', stomach: 'Love of food and comfort; watch your health.', back: 'A hard worker who keeps secrets well.', rightPalm: 'Money comes to you through your own effort.', leftPalm: 'Money comes and goes; plan your spending.', feet: 'Travel, maybe abroad.' } },
    te: { sub: 'శరీరంలో ఏ చోట పుట్టుమచ్చకు సాముద్రిక శాస్త్రం ఏమి చెబుతుంది', fun: 'జానపద నమ్మకం, సరదాకి. పెరిగే, రక్తం వచ్చే, ఆకారం మారే మచ్చను డాక్టర్‌కు చూపించండి.',
      places: { forehead: 'నుదురు', eyebrow: 'కనుబొమ్మ', nose: 'ముక్కు', rightCheek: 'కుడి చెంప', leftCheek: 'ఎడమ చెంప', lips: 'పెదవులు', chin: 'గడ్డం', ear: 'చెవి', neck: 'మెడ', chest: 'ఛాతీ', stomach: 'పొట్ట', back: 'వీపు', rightPalm: 'కుడి అరచేయి', leftPalm: 'ఎడమ అరచేయి', feet: 'పాదాలు' },
      meaning: { forehead: 'సమాజంలో పేరు, గౌరవం; సహజ నాయకులు.', eyebrow: 'సంతోషమైన వైవాహిక జీవితం, ఎన్నో ప్రయాణాలు.', nose: 'ప్రతిభ, త్వరగా ఆలోచించే గుణం, కొంచెం కోపం కూడా.', rightCheek: 'కుటుంబ ప్రేమ, నిలకడైన సంపద.', leftCheek: 'ధారాళంగా ఖర్చు చేసి జీవితం ఆనందిస్తారు; కొంచెం దాచుకోండి.', lips: 'మంచి భోజనం ఇష్టం, రొమాంటిక్ మనసు.', chin: 'బాధ్యత, కష్టపడే గుణం; కుటుంబం మీపై ఆధారపడుతుంది.', ear: 'అదృష్టం, దీర్ఘాయువు.', neck: 'సుఖమైన జీవితం, కళ లేదా సంగీతంలో ప్రతిభ.', chest: 'సంతోషమైన మనసు, పట్టించుకునే స్వభావం.', stomach: 'భోజనం, సుఖం ఇష్టం; ఆరోగ్యం చూసుకోండి.', back: 'కష్టపడతారు, రహస్యాలు కాపాడతారు.', rightPalm: 'సొంత కష్టంతో డబ్బు వస్తుంది.', leftPalm: 'డబ్బు వస్తుంది పోతుంది; ఖర్చు ప్లాన్ చేసుకోండి.', feet: 'ప్రయాణాలు, బహుశా విదేశాలు.' } },
    hi: { sub: 'सामुद्रिक शास्त्र में शरीर के हर अंग पर तिल का अर्थ', fun: 'लोक मान्यता, मनोरंजन के लिए। जो तिल बढ़े, खून आए या आकार बदले, डॉक्टर को दिखाइए।',
      places: { forehead: 'माथा', eyebrow: 'भौंह', nose: 'नाक', rightCheek: 'दाहिना गाल', leftCheek: 'बायाँ गाल', lips: 'होंठ', chin: 'ठोड़ी', ear: 'कान', neck: 'गर्दन', chest: 'छाती', stomach: 'पेट', back: 'पीठ', rightPalm: 'दाहिनी हथेली', leftPalm: 'बाईं हथेली', feet: 'पैर' },
      meaning: { forehead: 'समाज में नाम और सम्मान; स्वाभाविक नेता।', eyebrow: 'सुखी वैवाहिक जीवन और कई यात्राएँ।', nose: 'प्रतिभा और तेज़ दिमाग, साथ में थोड़ा गुस्सा भी।', rightCheek: 'परिवार का प्यार और स्थिर धन।', leftCheek: 'खुलकर खर्च करते हैं और जीवन का आनंद लेते हैं; थोड़ा बचाइए।', lips: 'अच्छे खाने का शौक और रोमांटिक दिल।', chin: 'ज़िम्मेदार और मेहनती; परिवार आप पर निर्भर।', ear: 'सौभाग्य और लंबी आयु।', neck: 'आरामदायक जीवन और कला या संगीत में प्रतिभा।', chest: 'खुश दिल और देखभाल करने वाला स्वभाव।', stomach: 'खाने और आराम का शौक; सेहत का ध्यान रखिए।', back: 'मेहनती और राज़ रखने वाले।', rightPalm: 'अपनी मेहनत से धन आता है।', leftPalm: 'धन आता-जाता है; खर्च की योजना बनाइए।', feet: 'यात्राएँ, शायद विदेश।' } },
  };
  tool({ key: 'moles', group: 'fun', icon: '🔍', title: { en: 'Mole meanings', te: 'పుట్టుమచ్చల ఫలితాలు', hi: 'तिल का अर्थ' }, sub: { en: MOLES.en.sub, te: MOLES.te.sub, hi: MOLES.hi.sub },
    render(host, ctx) {
      const copy = pick(MOLES, ctx.lang), el = ctx.el;
      const place = select(ctx, MOLE_PLACES.map(key => [key, copy.places[key]]), (ctx.load && ctx.load('mole')) || 'forehead');
      const result = el('div', 'tool-result');
      const show = () => { if (ctx.save) ctx.save('mole', place.value); result.replaceChildren(el('h3', 'tool-big', copy.places[place.value]), el('p', null, copy.meaning[place.value])); };
      place.addEventListener('change', show);
      host.append(el('p', 'muted-note', copy.sub), field(ctx, '📍', place), result, el('p', 'special-optional', copy.fun));
      show();
    } });

  /* ---------------- Market mood (entertainment only) ---------------- */
  const NAK_LORDS = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];
  const MOOD_OF = { Jupiter: 'calm', Venus: 'calm', Mercury: 'calm', Sun: 'mixed', Moon: 'mixed', Mars: 'jumpy', Saturn: 'jumpy', Rahu: 'jumpy', Ketu: 'jumpy' };
  const MARKET = {
    en: { sub: 'What traditional market astrologers would say about today’s mood. Entertainment only.', star: 'Today’s Moon star: {star} (ruled by {planet})', loading: 'Reading today’s Panchang…', failed: 'Could not load today’s Panchang.',
      mood: { calm: '🌤️ Old almanacs call this a calm, hopeful day.', mixed: '⛅ Old almanacs call this a mixed day: some ups, some downs.', jumpy: '🌪️ Old almanacs call this a jumpy, emotional day.' },
      warn: '⚠️ This is NOT investment advice. Astrology cannot predict prices. Never buy or sell because of a star; talk to a registered adviser and invest only what you can afford to lose.' },
    te: { sub: 'పాత మార్కెట్ జ్యోతిష్యులు ఈ రోజు వాతావరణం గురించి ఏమంటారు. సరదాకి మాత్రమే.', star: 'ఈ రోజు చంద్ర నక్షత్రం: {star} ({planet} అధిపతి)', loading: 'ఈ రోజు పంచాంగం చూస్తున్నాం…', failed: 'ఈ రోజు పంచాంగం రాలేదు.',
      mood: { calm: '🌤️ పాత పంచాంగాలు దీన్ని ప్రశాంతమైన, ఆశాజనకమైన రోజు అంటాయి.', mixed: '⛅ పాత పంచాంగాలు దీన్ని మిశ్రమ రోజు అంటాయి: కొంత పైకి, కొంత కిందకి.', jumpy: '🌪️ పాత పంచాంగాలు దీన్ని ఒడిదుడుకుల, ఉద్వేగాల రోజు అంటాయి.' },
      warn: '⚠️ ఇది పెట్టుబడి సలహా కాదు. జ్యోతిషం ధరలను చెప్పలేదు. నక్షత్రం చూసి కొనకండి, అమ్మకండి; నమోదైన సలహాదారుతో మాట్లాడండి, పోయినా తట్టుకోగలిగినంతే పెట్టండి.' },
    hi: { sub: 'पुराने बाज़ार ज्योतिषी आज के मिज़ाज के बारे में क्या कहते। केवल मनोरंजन।', star: 'आज का चंद्र नक्षत्र: {star} (स्वामी {planet})', loading: 'आज का पंचांग देख रहे हैं…', failed: 'आज का पंचांग नहीं आया।',
      mood: { calm: '🌤️ पुराने पंचांग इसे शांत, आशा भरा दिन कहते हैं।', mixed: '⛅ पुराने पंचांग इसे मिला-जुला दिन कहते हैं: कुछ ऊपर, कुछ नीचे।', jumpy: '🌪️ पुराने पंचांग इसे उतार-चढ़ाव और भावनाओं का दिन कहते हैं।' },
      warn: '⚠️ यह निवेश सलाह नहीं है। ज्योतिष भाव नहीं बता सकता। नक्षत्र देखकर कभी न खरीदें न बेचें; पंजीकृत सलाहकार से बात करें और उतना ही लगाएँ जितना खो सकें।' },
  };
  const marketMood = nakshatra => (nakshatra >= 1 && nakshatra <= 27 ? { lord: NAK_LORDS[(nakshatra - 1) % 9], mood: MOOD_OF[NAK_LORDS[(nakshatra - 1) % 9]] } : null);
  tool({ key: 'market', group: 'fun', icon: '📈', title: { en: 'Market mood (for fun)', te: 'మార్కెట్ మూడ్ (సరదాకి)', hi: 'बाज़ार का मिज़ाज (मनोरंजन)' }, sub: { en: 'Today’s star and the old almanac’s mood. Not advice.', te: 'ఈ రోజు నక్షత్రం, పాత పంచాంగం మాట. సలహా కాదు.', hi: 'आज का नक्षत्र और पुराने पंचांग की बात। सलाह नहीं।' },
    render(host, ctx) {
      const copy = pick(MARKET, ctx.lang), el = ctx.el, result = el('div', 'tool-result', copy.loading);
      host.append(el('p', 'muted-note', copy.sub), result, el('p', 'tool-callout', copy.warn));
      const show = day => {
        const star = day && day.nakshatra && day.nakshatra[0] && day.nakshatra[0].index, mood = marketMood(star);
        if (!mood) { result.replaceChildren(el('p', 'muted-note', copy.failed)); return; }
        result.replaceChildren(el('p', null, fill(copy.star, { star: (ctx.names && ctx.names.nakshatraName(star, ctx.lang)) || String(star), planet: ctx.bodyName(mood.lord) })), el('h3', 'tool-big', copy.mood[mood.mood]));
      };
      Promise.resolve(ctx.fetchDay ? ctx.fetchDay(ctx.todayIso) : null).then(show, () => show(null));
    } });

  const api = { NAMAKSHAR, namakshar, twitchMeaning, MOLE_PLACES, MOLES, marketMood, starFromName, chineseZodiac, ANIMALS, VENUS_MARS, SATURN_RETURN };
  root.JyotishaFunTools = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
