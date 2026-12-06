// Puja & Tools: free yearly horoscope (Jupiter, Saturn and Rahu transits from the Moon sign), Vastu guide with a
// live compass, and "How we calculate" (methodology). Registers into window.JyotishaTools; en/te/hi copy.
(function (root) {
  'use strict';
  const tools = root.JyotishaTools || (typeof require === 'function' ? require('./tools.js') : null);
  if (!tools) return;
  const { tool, pick, fill } = tools;
  const { field, select, list } = tools.helpers;

  /* ---------------- Yearly horoscope ---------------- */
  // Gochara from the Moon sign: which houses are good for each slow planet.
  const GOOD = { Jupiter: [2, 5, 7, 9, 11], Saturn: [3, 6, 11], Rahu: [3, 6, 11] };
  const HARD = { Jupiter: [3, 4, 6, 8, 12], Saturn: [1, 2, 4, 8, 12], Rahu: [1, 4, 5, 7, 8, 12] };
  const quality = (planet, house) => (GOOD[planet].includes(house) ? 'good' : HARD[planet].includes(house) ? 'hard' : 'mixed');
  const houseFrom = (moonSign, sign) => ((sign - moonSign + 12) % 12) + 1;
  // Month-by-month: +1 for each slow planet in a good house at mid-month, -1 in a hard one.
  function yearScores(transits, moonSign, year) {
    const months = [];
    for (let month = 1; month <= 12; month += 1) {
      const mid = `${year}-${String(month).padStart(2, '0')}-15`;
      let score = 0;
      for (const planet of ['Jupiter', 'Saturn', 'Rahu']) {
        const run = (transits[planet] || []).find(item => item.start <= mid && mid <= item.end);
        if (!run) continue;
        const q = quality(planet, houseFrom(moonSign, run.sign));
        score += q === 'good' ? 1 : q === 'hard' ? -1 : 0;
      }
      months.push({ month, score });
    }
    return months;
  }
  const YEARLY = {
    en: { sub: 'Your year from Jupiter, Saturn and Rahu, for any Moon sign', sign: 'Moon sign (rashi)', year: 'Year', loading: 'Reading the year’s planets…', failed: 'Could not load the year. Check the connection and try again.',
      run: '{planet} in {sign} (your house {house}) · {from} to {to}', monthly: 'Month by month', marks: { 2: '🌟🌟', 1: '🌟', 0: '⚖️', '-1': '⚠️', '-2': '⚠️⚠️', 3: '🌟🌟🌟', '-3': '⚠️⚠️⚠️' }, best: 'Best months: {months}', careful: 'Go carefully in: {months}',
      yours: 'Not sure of your Moon sign? Make your Kundli once and it is filled in.', note: 'Based on the slow planets from your Moon sign (gochara). Your own dasha and chart change how strongly you feel it.',
      jupiter: ['Jupiter on your Moon: a new chapter starts, but the mind can be restless; keep promises small.', 'Money and family grow; good for savings, gold and family functions.', 'Effort without quick reward; avoid lending and do not change jobs in a hurry.', 'Home worries or a house move; look after mother’s health and your peace of mind.', 'Children, study, love and new ideas are blessed; good for exams and good news.', 'Watch health and debts; avoid disputes at work and pay off loans.', 'Marriage, partnerships and contracts are favoured; a good year for weddings.', 'Obstacles and sudden expenses; keep routines, guard health, avoid big risks.', 'Luck, pilgrimage and blessings of elders; long journeys and higher study go well.', 'Changes at work; take new duties carefully and stay humble with seniors.', 'A year of gains: income, wishes and friends all help you.', 'Expenses, travel and spiritual pull; spend on good causes and sleep well.'],
      saturn: ['Saturn on your Moon (Sade Sati peak): heavy responsibilities; slow and steady work wins.', 'End of Sade Sati: money and speech need care; family duties grow.', 'Courage and hard work pay off; a strong year to push and win.', 'Ardhashtama Shani: home and vehicle matters need care; avoid property risks.', 'Children and plans need patience; study needs extra discipline.', 'Saturn helps you win over enemies, illness and debts; work rewards you.', 'Partnerships and marriage need patience; avoid ego and harsh words.', 'Ashtama Shani: a careful year for health and money; avoid shortcuts.', 'Luck comes slowly; help father and elders and keep faith.', 'Heavy workload with lasting rise in career if you stay honest.', 'Steady gains and old efforts paying off; a good year.', 'Sade Sati begins: expenses and sleep need care; serve the needy.'],
      rahu: ['Rahu on your Moon: confusion and big desires; take advice before big moves.', 'Watch speech and family money; avoid gossip.', 'Bold moves, media, travel and courage succeed.', 'Restless at home; avoid property shortcuts.', 'Speculation and love affairs can mislead; study steadily.', 'Wins over rivals and illness; good for competitive exams.', 'Partnerships can be unusual or confusing; read contracts carefully.', 'Sudden events; guard health and avoid risky dealings.', 'Doubts about beliefs or elders; long travel abroad is possible.', 'Ambition rises; new kinds of work open, keep it ethical.', 'Big gains through networks and technology.', 'Foreign links and expenses; protect sleep and avoid addictions.'],
      planets: { Jupiter: 'Jupiter', Saturn: 'Saturn', Rahu: 'Rahu' } },
    te: { sub: 'గురు, శని, రాహువుల నుంచి ఏ రాశికైనా మీ సంవత్సర ఫలం', sign: 'చంద్ర రాశి', year: 'సంవత్సరం', loading: 'ఈ ఏడాది గ్రహాలు చూస్తున్నాం…', failed: 'సంవత్సర ఫలం రాలేదు. నెట్ చూసి మళ్లీ ప్రయత్నించండి.',
      run: '{planet} {sign}లో (మీకు {house}వ ఇంట) · {from} నుంచి {to}', monthly: 'నెలవారీగా', marks: { 2: '🌟🌟', 1: '🌟', 0: '⚖️', '-1': '⚠️', '-2': '⚠️⚠️', 3: '🌟🌟🌟', '-3': '⚠️⚠️⚠️' }, best: 'మంచి నెలలు: {months}', careful: 'జాగ్రత్తగా ఉండాల్సిన నెలలు: {months}',
      yours: 'మీ చంద్ర రాశి తెలియదా? ఒక్కసారి జాతకం వేస్తే ఇక్కడ వచ్చేస్తుంది.', note: 'మీ చంద్ర రాశి నుంచి మెల్లగా కదిలే గ్రహాల గోచారం ఆధారంగా. మీ దశ, జాతకం దీని బలాన్ని మారుస్తాయి.',
      jupiter: ['జన్మ రాశిలో గురువు: కొత్త అధ్యాయం మొదలు, కానీ మనసు చంచలం; చిన్న మాటలే ఇవ్వండి.', 'డబ్బు, కుటుంబం పెరుగుతాయి; పొదుపు, బంగారం, శుభకార్యాలకు మంచిది.', 'కష్టానికి త్వరగా ఫలితం రాదు; అప్పులు ఇవ్వకండి, తొందరపడి ఉద్యోగం మారకండి.', 'ఇంటి చింతలు లేదా ఇల్లు మారడం; అమ్మ ఆరోగ్యం, మీ మనశ్శాంతి చూసుకోండి.', 'పిల్లలు, చదువు, ప్రేమ, కొత్త ఆలోచనలకు అనుకూలం; పరీక్షలు, శుభవార్తలు.', 'ఆరోగ్యం, అప్పులు జాగ్రత్త; పనిలో గొడవలు వద్దు, రుణాలు తీర్చండి.', 'పెళ్లి, భాగస్వామ్యం, ఒప్పందాలకు అనుకూలం; పెళ్లిళ్లకు మంచి ఏడాది.', 'అడ్డంకులు, అనుకోని ఖర్చులు; దినచర్య పాటించండి, ఆరోగ్యం కాపాడుకోండి, పెద్ద రిస్క్‌లు వద్దు.', 'అదృష్టం, తీర్థయాత్రలు, పెద్దల ఆశీర్వాదం; దూర ప్రయాణాలు, ఉన్నత చదువు బాగుంటాయి.', 'ఉద్యోగంలో మార్పులు; కొత్త బాధ్యతలు జాగ్రత్తగా తీసుకోండి, పై అధికారులతో వినయంగా ఉండండి.', 'లాభాల సంవత్సరం: ఆదాయం, కోరికలు, స్నేహితులు అందరూ సహాయం చేస్తారు.', 'ఖర్చులు, ప్రయాణాలు, ఆధ్యాత్మిక ఆసక్తి; మంచి పనులకు ఖర్చు పెట్టండి, బాగా నిద్రపోండి.'],
      saturn: ['జన్మ శని (ఏలినాటి శని మధ్య భాగం): బాధ్యతలు బరువు; నెమ్మదిగా, నిలకడగా పని చేస్తే గెలుపు.', 'ఏలినాటి శని చివరి భాగం: డబ్బు, మాట జాగ్రత్త; కుటుంబ బాధ్యతలు పెరుగుతాయి.', 'ధైర్యం, కష్టం ఫలిస్తాయి; ముందుకు దూసుకెళ్లే బలమైన ఏడాది.', 'అర్ధాష్టమ శని: ఇల్లు, వాహనం విషయాల్లో జాగ్రత్త; ఆస్తి రిస్క్‌లు వద్దు.', 'పిల్లలు, ప్రణాళికల్లో ఓర్పు; చదువుకు ఎక్కువ క్రమశిక్షణ కావాలి.', 'శత్రువులు, రోగాలు, అప్పులపై శని గెలిపిస్తాడు; పనికి ఫలితం దక్కుతుంది.', 'భాగస్వామ్యం, వివాహంలో ఓర్పు; అహం, కఠిన మాటలు వద్దు.', 'అష్టమ శని: ఆరోగ్యం, డబ్బు విషయంలో జాగ్రత్త ఏడాది; అడ్డదారులు వద్దు.', 'అదృష్టం నెమ్మదిగా వస్తుంది; నాన్నగారికి, పెద్దలకు సహాయం చేయండి, నమ్మకం ఉంచండి.', 'పని భారం ఎక్కువ, నిజాయితీగా ఉంటే ఉద్యోగంలో నిలిచే ఎదుగుదల.', 'నిలకడైన లాభాలు, పాత కష్టానికి ఫలితం; మంచి ఏడాది.', 'ఏలినాటి శని మొదలు: ఖర్చులు, నిద్ర జాగ్రత్త; అవసరమైన వాళ్లకు సేవ చేయండి.'],
      rahu: ['జన్మ రాశిలో రాహువు: గందరగోళం, పెద్ద కోరికలు; పెద్ద నిర్ణయాలకు ముందు సలహా తీసుకోండి.', 'మాట, కుటుంబ డబ్బు జాగ్రత్త; పుకార్లు వద్దు.', 'ధైర్యమైన అడుగులు, మీడియా, ప్రయాణాలు విజయవంతం.', 'ఇంట్లో అశాంతి; ఆస్తి విషయంలో అడ్డదారులు వద్దు.', 'జూదం లాంటి పెట్టుబడులు, ప్రేమ వ్యవహారాలు తప్పుదారి పట్టించవచ్చు; నిలకడగా చదవండి.', 'ప్రత్యర్థులు, రోగాలపై గెలుపు; పోటీ పరీక్షలకు మంచిది.', 'భాగస్వామ్యాలు వింతగా లేదా గందరగోళంగా ఉండవచ్చు; ఒప్పందాలు బాగా చదవండి.', 'అనుకోని సంఘటనలు; ఆరోగ్యం కాపాడుకోండి, రిస్కీ వ్యవహారాలు వద్దు.', 'నమ్మకాలు, పెద్దల విషయంలో సందేహాలు; విదేశీ ప్రయాణం అవకాశం.', 'ఆశయం పెరుగుతుంది; కొత్త రకం పనులు వస్తాయి, నీతిగా ఉండండి.', 'పరిచయాలు, టెక్నాలజీ ద్వారా పెద్ద లాభాలు.', 'విదేశీ సంబంధాలు, ఖర్చులు; నిద్ర కాపాడుకోండి, వ్యసనాలకు దూరం.'],
      planets: { Jupiter: 'గురువు', Saturn: 'శని', Rahu: 'రాహువు' } },
    hi: { sub: 'गुरु, शनि और राहु से किसी भी चंद्र राशि का वार्षिक राशिफल', sign: 'चंद्र राशि', year: 'वर्ष', loading: 'इस साल के ग्रह देख रहे हैं…', failed: 'वार्षिक फल नहीं आया। इंटरनेट देखकर फिर कोशिश करें।',
      run: '{planet} {sign} में (आपके {house}वें भाव में) · {from} से {to}', monthly: 'महीने दर महीने', marks: { 2: '🌟🌟', 1: '🌟', 0: '⚖️', '-1': '⚠️', '-2': '⚠️⚠️', 3: '🌟🌟🌟', '-3': '⚠️⚠️⚠️' }, best: 'अच्छे महीने: {months}', careful: 'सावधानी के महीने: {months}',
      yours: 'अपनी चंद्र राशि नहीं पता? एक बार कुंडली बना लें, यहाँ भर जाएगी।', note: 'आपकी चंद्र राशि से धीमे ग्रहों के गोचर पर आधारित। आपकी दशा और कुंडली इसका असर बदलती हैं।',
      jupiter: ['चंद्र राशि पर गुरु: नया अध्याय शुरू, पर मन बेचैन; छोटे वादे कीजिए।', 'धन और परिवार बढ़ेगा; बचत, सोना और शुभ कार्यों के लिए अच्छा।', 'मेहनत का फल देर से; उधार मत दीजिए, जल्दबाज़ी में नौकरी मत बदलिए।', 'घर की चिंता या घर बदलना; माँ की सेहत और अपनी शांति का ध्यान रखिए।', 'संतान, पढ़ाई, प्रेम और नए विचारों पर कृपा; परीक्षा और शुभ समाचार।', 'सेहत और कर्ज़ पर ध्यान; काम पर विवाद से बचिए, ऋण चुकाइए।', 'विवाह, साझेदारी और अनुबंध अनुकूल; शादियों के लिए अच्छा साल।', 'रुकावटें और अचानक खर्च; दिनचर्या रखिए, सेहत संभालिए, बड़े जोखिम से बचिए।', 'भाग्य, तीर्थ और बड़ों का आशीर्वाद; लंबी यात्रा और उच्च शिक्षा अच्छी।', 'काम में बदलाव; नई ज़िम्मेदारी सोच-समझकर लीजिए, वरिष्ठों से विनम्र रहिए।', 'लाभ का साल: आय, इच्छाएँ और मित्र सब मदद करेंगे।', 'खर्च, यात्रा और अध्यात्म की ओर खिंचाव; अच्छे कामों पर खर्च कीजिए, अच्छी नींद लीजिए।'],
      saturn: ['चंद्र राशि पर शनि (साढ़ेसाती का शिखर): भारी ज़िम्मेदारियाँ; धीरे और लगातार काम से जीत।', 'साढ़ेसाती का अंत: धन और वाणी में सावधानी; पारिवारिक कर्तव्य बढ़ेंगे।', 'साहस और मेहनत रंग लाएगी; आगे बढ़कर जीतने का साल।', 'ढैया (अर्धाष्टम शनि): घर और वाहन के मामलों में सावधानी; संपत्ति के जोखिम से बचिए।', 'संतान और योजनाओं में धैर्य; पढ़ाई में ज़्यादा अनुशासन चाहिए।', 'शनि शत्रु, रोग और कर्ज़ पर जीत दिलाएँगे; काम का फल मिलेगा।', 'साझेदारी और विवाह में धैर्य; अहं और कठोर वचन से बचिए।', 'अष्टम शनि: सेहत और धन में सावधानी का साल; शॉर्टकट से बचिए।', 'भाग्य धीरे आता है; पिता और बड़ों की मदद कीजिए, श्रद्धा रखिए।', 'काम का बोझ ज़्यादा, ईमानदारी रखें तो करियर में टिकाऊ उन्नति।', 'लगातार लाभ और पुरानी मेहनत का फल; अच्छा साल।', 'साढ़ेसाती शुरू: खर्च और नींद पर ध्यान; ज़रूरतमंदों की सेवा कीजिए।'],
      rahu: ['चंद्र राशि पर राहु: भ्रम और बड़ी इच्छाएँ; बड़े कदम से पहले सलाह लीजिए।', 'वाणी और पारिवारिक धन पर ध्यान; गपशप से बचिए।', 'साहसी कदम, मीडिया, यात्रा और हिम्मत सफल।', 'घर में बेचैनी; संपत्ति में शॉर्टकट से बचिए।', 'सट्टा और प्रेम संबंध भटका सकते हैं; लगातार पढ़िए।', 'प्रतिद्वंद्वियों और रोग पर जीत; प्रतियोगी परीक्षाओं के लिए अच्छा।', 'साझेदारी अनोखी या उलझी हो सकती है; अनुबंध ध्यान से पढ़िए।', 'अचानक घटनाएँ; सेहत संभालिए, जोखिम भरे सौदों से बचिए।', 'आस्था या बड़ों को लेकर संदेह; विदेश यात्रा संभव।', 'महत्वाकांक्षा बढ़ेगी; नए तरह के काम खुलेंगे, नैतिक रहिए।', 'संपर्क और तकनीक से बड़ा लाभ।', 'विदेशी संबंध और खर्च; नींद बचाइए, लत से दूर रहिए।'],
      planets: { Jupiter: 'गुरु', Saturn: 'शनि', Rahu: 'राहु' } },
  };
  tool({ key: 'yearly', group: 'more', icon: '🗓️', title: { en: 'Yearly horoscope', te: 'సంవత్సర రాశి ఫలం', hi: 'वार्षिक राशिफल' }, sub: { en: YEARLY.en.sub, te: YEARLY.te.sub, hi: YEARLY.hi.sub },
    render(host, ctx) {
      const copy = pick(YEARLY, ctx.lang), el = ctx.el, thisYear = Number((ctx.todayIso || '').slice(0, 4)) || new Date().getFullYear();
      const savedSign = (ctx.load && ctx.load('yearlySign')) || ctx.moonSign || 1;
      const sign = select(ctx, Array.from({ length: 12 }, (_, i) => [String(i + 1), ctx.signName(i + 1)]), String(savedSign));
      const year = select(ctx, [thisYear, thisYear + 1].map(y => [String(y), String(y)]), String((ctx.load && ctx.load('yearlyYear')) || thisYear));
      const result = el('div', 'tool-result');
      const monthName = m => (ctx.monthName ? ctx.monthName(m) : String(m));
      const day = iso => (ctx.formatDate ? ctx.formatDate(iso) : iso);
      const show = () => {
        const moon = Number(sign.value), y = Number(year.value);
        if (ctx.save) { ctx.save('yearlySign', moon); ctx.save('yearlyYear', y); }
        result.replaceChildren(el('p', 'muted-note', copy.loading));
        Promise.resolve(ctx.post ? ctx.post('/api/year-transits', { year: y }) : null).then(response => {
          if (Number(sign.value) !== moon || Number(year.value) !== y) return;
          const body = response && response.ok && response.body;
          if (!body || body.status !== 'ok') { result.replaceChildren(el('p', 'muted-note', copy.failed)); return; }
          const parts = [];
          for (const planet of ['Jupiter', 'Saturn', 'Rahu']) {
            const box = el('section', 'tool-callout');
            box.appendChild(el('h3', null, `${planet === 'Jupiter' ? '🪐' : planet === 'Saturn' ? '♄' : '☊'} ${copy.planets[planet]}`));
            for (const run of body.transits[planet] || []) {
              const house = houseFrom(moon, run.sign), q = quality(planet, house);
              box.append(el('p', 'muted-note', fill(copy.run, { planet: copy.planets[planet], sign: ctx.signName(run.sign), house: String(house), from: day(run.start), to: day(run.end) })),
                el('p', `yearly-${q}`, `${q === 'good' ? '🌟' : q === 'hard' ? '⚠️' : '⚖️'} ${copy[planet.toLowerCase()][house - 1]}`));
            }
            parts.push(box);
          }
          const scores = yearScores(body.transits, moon, y), grid = el('div', 'yearly-months');
          for (const item of scores) grid.appendChild(el('span', `yearly-month${item.score > 0 ? ' good' : item.score < 0 ? ' hard' : ''}`, `${monthName(item.month)} ${copy.marks[String(item.score)] || ''}`));
          const top = Math.max(...scores.map(s => s.score)), low = Math.min(...scores.map(s => s.score));
          const best = scores.filter(s => s.score === top && top > 0).map(s => monthName(s.month)), careful = scores.filter(s => s.score === low && low < 0).map(s => monthName(s.month));
          parts.push(el('h4', null, copy.monthly), grid);
          if (best.length) parts.push(el('p', null, fill(copy.best, { months: best.join(', ') })));
          if (careful.length) parts.push(el('p', null, fill(copy.careful, { months: careful.join(', ') })));
          result.replaceChildren(...parts);
        }, () => result.replaceChildren(el('p', 'muted-note', copy.failed)));
      };
      sign.addEventListener('change', show); year.addEventListener('change', show);
      host.append(el('p', 'muted-note', copy.sub), field(ctx, copy.sign, sign), field(ctx, copy.year, year));
      if (!ctx.moonSign) host.appendChild(el('p', 'muted-note', copy.yours));
      host.append(result, el('p', 'special-optional', copy.note));
      show();
    } });

  /* ---------------- Vastu guide and compass ---------------- */
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const directionOf = heading => DIRS[Math.round((((Number(heading) % 360) + 360) % 360) / 45) % 8];
  const VASTU = {
    en: { sub: 'Which room suits which direction, with a live compass', compass: 'Compass', start: 'Start compass', facing: 'Your phone points {deg}° · {dir}', hold: 'Hold the phone flat, top edge pointing where you want to check. Keep it away from metal and magnets.', noSensor: 'This phone did not share a compass reading. Use any compass app, then read the guide below.',
      dirs: { N: 'North', NE: 'North-east (Ishanya)', E: 'East', SE: 'South-east (Agneya)', S: 'South', SW: 'South-west (Nairutya)', W: 'West', NW: 'North-west (Vayavya)' },
      lord: { N: 'Kubera · wealth', NE: 'Ishana (Shiva) · water and prayer', E: 'Indra / Sun · health and name', SE: 'Agni · fire', S: 'Yama · strength and rest', SW: 'Nairuti · stability', W: 'Varuna · gains', NW: 'Vayu · movement' },
      good: { N: 'Cash locker facing north, living room, study, open space and green plants.', NE: 'Pooja room, water (well, sump, filter), open space, children’s study. Keep it clean and light.', E: 'Main door, living room, windows for morning sun, study.', SE: 'Kitchen; cook facing east. Electrical items, inverter.', S: 'Master bedroom, store room, heavy cupboards, staircase.', SW: 'Master bedroom (head to south), heavy furniture, locker on the south wall opening north, overhead tank.', W: 'Children’s bedroom, dining room, study, overhead tank.', NW: 'Guest room, toilet, garage, grains store; bedroom for daughters of marriageable age.' },
      avoid: { N: 'Heavy walls, toilets or clutter.', NE: 'Toilet, kitchen, staircase, heavy weight or a dustbin.', E: 'Tall trees or heavy walls blocking the sun.', SE: 'Water tank or sump, bedroom of a young couple.', S: 'Main door if possible; water storage below ground.', SW: 'Main door, toilet, underground water, children’s room.', W: 'Main entrance cut or a big open pit.', NW: 'Pooja room or master bedroom.' },
      tips: ['Sleep with your head to the south or east, never north.', 'Keep the north-east corner the cleanest, lightest part of the home.', 'Keep the centre of the house (Brahmasthana) open and uncluttered.', 'Fix leaking taps and broken clocks; they are said to drain money and time.', 'Light a lamp at the main door in the evening.'], tipsTitle: 'Simple Vastu tips',
      note: 'A traditional guide. Do not break walls or spend big money on Vastu alone; small changes like cleaning, light and furniture placement are enough for most homes.' },
    te: { sub: 'ఏ గది ఏ దిక్కులో ఉండాలి, లైవ్ దిక్సూచితో', compass: 'దిక్సూచి', start: 'దిక్సూచి మొదలుపెట్టు', facing: 'మీ ఫోన్ {deg}° · {dir} వైపు', hold: 'ఫోన్‌ను సమతలంగా పట్టుకుని, పై అంచు చూడాల్సిన వైపు ఉంచండి. ఇనుము, అయస్కాంతాలకు దూరంగా ఉంచండి.', noSensor: 'ఈ ఫోన్ దిక్సూచి రీడింగ్ ఇవ్వలేదు. ఏదైనా కంపాస్ యాప్ వాడి, కింది మార్గదర్శిని చూడండి.',
      dirs: { N: 'ఉత్తరం', NE: 'ఈశాన్యం', E: 'తూర్పు', SE: 'ఆగ్నేయం', S: 'దక్షిణం', SW: 'నైరుతి', W: 'పడమర', NW: 'వాయువ్యం' },
      lord: { N: 'కుబేరుడు · సంపద', NE: 'ఈశానుడు (శివుడు) · నీరు, పూజ', E: 'ఇంద్రుడు / సూర్యుడు · ఆరోగ్యం, పేరు', SE: 'అగ్ని', S: 'యముడు · బలం, విశ్రాంతి', SW: 'నైరుతి · స్థిరత్వం', W: 'వరుణుడు · లాభాలు', NW: 'వాయువు · కదలిక' },
      good: { N: 'ఉత్తరం వైపు తెరుచుకునే డబ్బుల బీరువా, హాలు, చదువు గది, ఖాళీ స్థలం, మొక్కలు.', NE: 'పూజ గది, నీళ్లు (బావి, సంప్, ఫిల్టర్), ఖాళీ స్థలం, పిల్లల చదువు. శుభ్రంగా, తేలికగా ఉంచండి.', E: 'సింహద్వారం, హాలు, ఉదయం ఎండ వచ్చే కిటికీలు, చదువు గది.', SE: 'వంటగది; తూర్పు వైపు తిరిగి వండండి. విద్యుత్ పరికరాలు, ఇన్వర్టర్.', S: 'పెద్దల పడక గది, స్టోర్ రూమ్, బరువైన బీరువాలు, మెట్లు.', SW: 'యజమాని పడక గది (తల దక్షిణం వైపు), బరువైన ఫర్నిచర్, దక్షిణ గోడకు ఉత్తరం వైపు తెరుచుకునే లాకర్, ఓవర్‌హెడ్ ట్యాంక్.', W: 'పిల్లల పడక గది, భోజనాల గది, చదువు గది, ఓవర్‌హెడ్ ట్యాంక్.', NW: 'అతిథి గది, టాయిలెట్, గ్యారేజ్, ధాన్యాల గది; పెళ్లీడు అమ్మాయిల గది.' },
      avoid: { N: 'బరువైన గోడలు, టాయిలెట్లు, చెత్త.', NE: 'టాయిలెట్, వంటగది, మెట్లు, బరువు, చెత్త డబ్బా.', E: 'ఎండను అడ్డుకునే పెద్ద చెట్లు, బరువైన గోడలు.', SE: 'నీటి ట్యాంక్ లేదా సంప్, కొత్త దంపతుల పడక గది.', S: 'వీలైతే సింహద్వారం, భూగర్భ నీటి నిల్వ.', SW: 'సింహద్వారం, టాయిలెట్, భూగర్భ నీరు, పిల్లల గది.', W: 'ప్రధాన ద్వారం కోత, పెద్ద గుంత.', NW: 'పూజ గది, యజమాని పడక గది.' },
      tips: ['తల దక్షిణం లేదా తూర్పు వైపు పెట్టి పడుకోండి, ఉత్తరం వైపు ఎప్పుడూ వద్దు.', 'ఈశాన్య మూల ఇంట్లో అన్నిటికంటే శుభ్రంగా, తేలికగా ఉంచండి.', 'ఇంటి మధ్య భాగం (బ్రహ్మస్థానం) ఖాళీగా ఉంచండి.', 'కారే కుళాయిలు, ఆగిన గడియారాలు బాగు చేయించండి; డబ్బు, సమయం వృథా అవుతాయంటారు.', 'సాయంత్రం సింహద్వారం దగ్గర దీపం పెట్టండి.'], tipsTitle: 'సులువైన వాస్తు సూచనలు',
      note: 'ఇది సంప్రదాయ మార్గదర్శిని. వాస్తు కోసమే గోడలు పగలగొట్టకండి, పెద్ద ఖర్చు చేయకండి; శుభ్రత, వెలుతురు, ఫర్నిచర్ అమరిక లాంటి చిన్న మార్పులు చాలా ఇళ్లకు చాలు.' },
    hi: { sub: 'कौन सा कमरा किस दिशा में हो, लाइव कंपास के साथ', compass: 'कंपास', start: 'कंपास शुरू करें', facing: 'आपका फ़ोन {deg}° · {dir} की ओर', hold: 'फ़ोन को सीधा समतल पकड़िए, ऊपरी किनारा जिस ओर जाँचना है उधर रखिए। लोहे और चुंबक से दूर रखिए।', noSensor: 'इस फ़ोन ने कंपास रीडिंग नहीं दी। कोई भी कंपास ऐप लेकर नीचे की मार्गदर्शिका पढ़िए।',
      dirs: { N: 'उत्तर', NE: 'ईशान (उत्तर-पूर्व)', E: 'पूर्व', SE: 'आग्नेय (दक्षिण-पूर्व)', S: 'दक्षिण', SW: 'नैऋत्य (दक्षिण-पश्चिम)', W: 'पश्चिम', NW: 'वायव्य (उत्तर-पश्चिम)' },
      lord: { N: 'कुबेर · धन', NE: 'ईशान (शिव) · जल और पूजा', E: 'इंद्र / सूर्य · स्वास्थ्य और नाम', SE: 'अग्नि', S: 'यम · बल और विश्राम', SW: 'नैऋति · स्थिरता', W: 'वरुण · लाभ', NW: 'वायु · गति' },
      good: { N: 'उत्तर की ओर खुलने वाली तिजोरी, बैठक, पढ़ाई का कमरा, खुली जगह, पौधे।', NE: 'पूजा घर, जल (कुआँ, सम्प, फ़िल्टर), खुली जगह, बच्चों की पढ़ाई। साफ और हल्का रखिए।', E: 'मुख्य द्वार, बैठक, सुबह की धूप वाली खिड़कियाँ, पढ़ाई।', SE: 'रसोई; पूर्व की ओर मुँह करके पकाइए। बिजली के उपकरण, इन्वर्टर।', S: 'मुख्य शयनकक्ष, स्टोर, भारी अलमारियाँ, सीढ़ियाँ।', SW: 'मालिक का शयनकक्ष (सिर दक्षिण), भारी फ़र्नीचर, दक्षिण दीवार पर उत्तर की ओर खुलने वाली तिजोरी, ओवरहेड टैंक।', W: 'बच्चों का शयनकक्ष, भोजन कक्ष, पढ़ाई, ओवरहेड टैंक।', NW: 'मेहमान कक्ष, शौचालय, गैराज, अनाज भंडार; विवाह योग्य बेटियों का कमरा।' },
      avoid: { N: 'भारी दीवारें, शौचालय या कबाड़।', NE: 'शौचालय, रसोई, सीढ़ी, भारी वज़न या कूड़ेदान।', E: 'धूप रोकने वाले ऊँचे पेड़ या भारी दीवारें।', SE: 'पानी की टंकी या सम्प, नवविवाहितों का कमरा।', S: 'हो सके तो मुख्य द्वार; ज़मीन के नीचे पानी।', SW: 'मुख्य द्वार, शौचालय, भूमिगत पानी, बच्चों का कमरा।', W: 'मुख्य प्रवेश में कटाव या बड़ा गड्ढा।', NW: 'पूजा घर या मुख्य शयनकक्ष।' },
      tips: ['सिर दक्षिण या पूर्व की ओर करके सोइए, उत्तर की ओर कभी नहीं।', 'ईशान कोना घर का सबसे साफ और हल्का हिस्सा रखिए।', 'घर का बीच (ब्रह्मस्थान) खुला और खाली रखिए।', 'टपकते नल और बंद घड़ियाँ ठीक कराइए; कहते हैं इनसे धन और समय बहता है।', 'शाम को मुख्य द्वार पर दीया जलाइए।'], tipsTitle: 'आसान वास्तु सुझाव',
      note: 'यह पारंपरिक मार्गदर्शिका है। केवल वास्तु के लिए दीवारें मत तोड़िए या बड़ा खर्च मत कीजिए; सफ़ाई, रोशनी और फ़र्नीचर की जगह जैसे छोटे बदलाव ज़्यादातर घरों के लिए काफ़ी हैं।' },
  };
  // A compass heading (0 = north, clockwise) from a deviceorientation event, or null.
  let compassListener = null;
  function headingFrom(event) {
    if (!event) return null;
    if (typeof event.webkitCompassHeading === 'number' && Number.isFinite(event.webkitCompassHeading)) return event.webkitCompassHeading;
    if (event.absolute !== false && typeof event.alpha === 'number' && Number.isFinite(event.alpha)) return (360 - event.alpha) % 360;
    return null;
  }
  tool({ key: 'vastu', group: 'more', icon: '🧭', title: { en: 'Vastu guide & compass', te: 'వాస్తు & దిక్సూచి', hi: 'वास्तु और कंपास' }, sub: { en: VASTU.en.sub, te: VASTU.te.sub, hi: VASTU.hi.sub },
    render(host, ctx) {
      const copy = pick(VASTU, ctx.lang), el = ctx.el;
      const chosen = (ctx.load && ctx.load('vastuDir')) || 'NE';
      const dir = select(ctx, DIRS.map(key => [key, copy.dirs[key]]), chosen), detail = el('div', 'tool-result');
      const showDir = key => {
        if (dir.value !== key) dir.value = key;
        if (ctx.save) ctx.save('vastuDir', key);
        detail.replaceChildren(el('h3', 'tool-big', `🧭 ${copy.dirs[key]}`), el('p', 'muted-note', copy.lord[key]), el('p', 'yearly-good', `✅ ${copy.good[key]}`), el('p', 'yearly-hard', `🚫 ${copy.avoid[key]}`));
      };
      dir.addEventListener('change', () => showDir(dir.value));
      const reading = el('p', 'vastu-reading'), needle = el('div', 'vastu-needle', '⬆'), start = el('button', 'cute-btn', `🧭 ${copy.start}`); start.type = 'button';
      let last = '';
      const onTurn = event => {
        const heading = headingFrom(event);
        if (heading === null) return;
        const key = directionOf(heading);
        reading.textContent = fill(copy.facing, { deg: String(Math.round(heading)), dir: copy.dirs[key] });
        needle.style = `transform:rotate(${-Math.round(heading)}deg)`;
        if (key !== last) { last = key; showDir(key); }
      };
      start.addEventListener('click', () => {
        const win = ctx.window || root;
        const listen = () => {
          if (typeof win.addEventListener !== 'function') { reading.textContent = copy.noSensor; return; }
          const kind = 'ondeviceorientationabsolute' in win ? 'deviceorientationabsolute' : 'deviceorientation';
          // One compass at a time: drop the listener of an earlier opening of this tool.
          if (compassListener && typeof win.removeEventListener === 'function') win.removeEventListener(compassListener.kind, compassListener.fn);
          compassListener = { kind, fn: onTurn };
          win.addEventListener(kind, onTurn);
          setTimeout(() => { if (!last) reading.textContent = copy.noSensor; }, 3000);
        };
        const Orientation = win.DeviceOrientationEvent;
        if (Orientation && typeof Orientation.requestPermission === 'function') Orientation.requestPermission().then(state => (state === 'granted' ? listen() : (reading.textContent = copy.noSensor)), () => { reading.textContent = copy.noSensor; });
        else listen();
      });
      const compass = el('section', 'tool-callout vastu-compass');
      compass.append(el('h4', null, copy.compass), needle, reading, el('p', 'muted-note', copy.hold), start);
      host.append(el('p', 'muted-note', copy.sub), compass, field(ctx, '🧭', dir), detail, el('h4', null, copy.tipsTitle), list(ctx, copy.tips, 'tool-steps'), el('p', 'special-optional', copy.note));
      showDir(chosen);
    } });

  /* ---------------- How we calculate (methodology) ---------------- */
  const METHOD = {
    en: { sub: 'The methods behind every number in the app', sections: [
      ['🔭 Planets', 'Positions come from the Astronomy Engine library (geocentric, apparent). We convert them to the sidereal zodiac with the true Lahiri (Chitrapaksha) ayanamsha, the one used by the Indian government’s Rashtriya Panchang.'],
      ['🌅 Panchang day', 'Each day runs from local sunrise to the next sunrise at your city (upper edge of the Sun, standard refraction, sea level). Tithi, Nakshatra, Yoga and Karana show their real start and end times. Rahu Kalam, Yamaganda and Gulika use the eighth-parts of daytime; Choghadiya and Hora use the day and night split from the weekday lord.'],
      ['🗓️ Months and festivals', 'Lunar months are amanta (new moon to new moon), with adhika months found from sankrantis. Festivals follow their tithi rules (for example, the tithi at sunrise, midday or midnight as tradition asks). Tamil, Malayalam and Bengali dates use each region’s sankranti rule.'],
      ['🪐 Kundli', 'Whole-sign houses from the sidereal Lagna; Rahu and Ketu by the mean node; Navamsa by the classic element rule; Vimshottari dasha with 365.25-day years. Birth time zones use the official IANA history for your birthplace.'],
      ['💑 Matching and doshas', 'Guna Milan uses the standard 36-point Ashtakoota tables. Kuja dosha checks houses 1, 2, 4, 7, 8 and 12 from Lagna and Moon; Sade Sati follows Saturn through the 12th, 1st and 2nd from the Moon.'],
      ['🤖 AI answers', 'Chat answers and written reports are made by an AI model from your calculated chart. The numbers come from the calculations above; the wording is the AI’s. Read them as guidance.'],
      ['⚠️ Limits', 'Astrology is a tradition, not a science that can promise results. Calculations can differ slightly from printed almanacs that use other ayanamshas or sunrise rules. For health, money and legal matters, always take expert advice.']] },
    te: { sub: 'యాప్‌లో ప్రతి లెక్క వెనుక ఉన్న పద్ధతులు', sections: [
      ['🔭 గ్రహాలు', 'గ్రహ స్థానాలు Astronomy Engine లైబ్రరీ నుంచి (భూకేంద్రిత, దృశ్య స్థానాలు). భారత ప్రభుత్వ రాష్ట్రీయ పంచాంగం వాడే నిజ లాహిరి (చిత్రపక్ష) అయనాంశతో నిరయన రాశిచక్రంలోకి మారుస్తాం.'],
      ['🌅 పంచాంగ దినం', 'ప్రతి రోజు మీ ఊరిలో సూర్యోదయం నుంచి మరుసటి సూర్యోదయం వరకు (సూర్యుని పై అంచు, సాధారణ వక్రీభవనం). తిథి, నక్షత్రం, యోగం, కరణాలకు అసలు మొదలు, ముగింపు సమయాలు చూపిస్తాం. రాహు కాలం, యమగండం, గుళిక పగటిలో ఎనిమిదో భాగాలతో; చౌఘడియ, హోర వారాధిపతి నుంచి.'],
      ['🗓️ మాసాలు, పండుగలు', 'చాంద్ర మాసాలు అమాంత (అమావాస్య నుంచి అమావాస్య), సంక్రాంతుల నుంచి అధిక మాసాలు. పండుగలు సంప్రదాయ తిథి నియమాల ప్రకారం (సూర్యోదయం, మధ్యాహ్నం లేదా అర్ధరాత్రి తిథి). తమిళ, మలయాళ, బెంగాలీ తేదీలు ఆయా ప్రాంతాల సంక్రాంతి నియమాలతో.'],
      ['🪐 జాతకం', 'నిరయన లగ్నం నుంచి సంపూర్ణ రాశి భావాలు; రాహు కేతువులు సగటు పాతం; నవాంశ సంప్రదాయ తత్వ నియమం; విమ్శోత్తరి దశ 365.25 రోజుల సంవత్సరాలతో. పుట్టిన ఊరి టైమ్ జోన్ అధికారిక IANA చరిత్ర నుంచి.'],
      ['💑 పొంతన, దోషాలు', 'గుణ మేళనం ప్రామాణిక 36 గుణాల అష్టకూట పట్టికలతో. కుజ దోషం లగ్నం, చంద్రుడి నుంచి 1, 2, 4, 7, 8, 12 భావాలు; ఏలినాటి శని చంద్రుడి నుంచి 12, 1, 2 రాశుల్లో శని సంచారం.'],
      ['🤖 AI సమాధానాలు', 'చాట్ సమాధానాలు, రాసిన నివేదికలు మీ జాతక లెక్కల నుంచి AI మోడల్ రాస్తుంది. సంఖ్యలు పై లెక్కల నుంచే; మాటలు AIవి. మార్గదర్శనంగా చదవండి.'],
      ['⚠️ పరిమితులు', 'జ్యోతిషం ఒక సంప్రదాయం, ఫలితాలకు హామీ ఇచ్చే శాస్త్రం కాదు. వేరే అయనాంశ, సూర్యోదయ నియమాలు వాడే ముద్రిత పంచాంగాలతో కొద్దిగా తేడా ఉండవచ్చు. ఆరోగ్యం, డబ్బు, చట్ట విషయాల్లో ఎప్పుడూ నిపుణుల సలహా తీసుకోండి.']] },
    hi: { sub: 'ऐप की हर गणना के पीछे की विधि', sections: [
      ['🔭 ग्रह', 'ग्रहों की स्थिति Astronomy Engine लाइब्रेरी से (भूकेंद्रिक, दृश्य)। भारत सरकार के राष्ट्रीय पंचांग में प्रयुक्त सत्य लाहिरी (चित्रपक्ष) अयनांश से निरयन राशिचक्र में बदलते हैं।'],
      ['🌅 पंचांग दिवस', 'हर दिन आपके शहर में सूर्योदय से अगले सूर्योदय तक (सूर्य का ऊपरी किनारा, मानक अपवर्तन)। तिथि, नक्षत्र, योग और करण के असली आरंभ-समाप्ति समय दिखाते हैं। राहु काल, यमगंड और गुलिक दिन के आठवें भागों से; चौघड़िया और होरा वार स्वामी से।'],
      ['🗓️ मास और त्योहार', 'चांद्र मास अमांत (अमावस्या से अमावस्या), संक्रांतियों से अधिक मास। त्योहार परंपरा के तिथि नियमों से (सूर्योदय, मध्याह्न या अर्धरात्रि की तिथि)। तमिल, मलयालम, बंगाली तिथियाँ हर क्षेत्र के संक्रांति नियम से।'],
      ['🪐 कुंडली', 'निरयन लग्न से संपूर्ण राशि भाव; राहु-केतु मध्यम पात; नवांश पारंपरिक तत्व नियम; विंशोत्तरी दशा 365.25 दिन के वर्ष से। जन्म स्थान का टाइम ज़ोन आधिकारिक IANA इतिहास से।'],
      ['💑 मिलान और दोष', 'गुण मिलान मानक 36 गुण अष्टकूट तालिकाओं से। मांगलिक दोष लग्न और चंद्र से 1, 2, 4, 7, 8, 12 भाव; साढ़ेसाती चंद्र से 12वें, पहले और दूसरे में शनि का गोचर।'],
      ['🤖 AI उत्तर', 'चैट उत्तर और लिखी रिपोर्ट आपकी गणना की गई कुंडली से AI मॉडल लिखता है। अंक ऊपर की गणनाओं से हैं; शब्द AI के। इन्हें मार्गदर्शन मानिए।'],
      ['⚠️ सीमाएँ', 'ज्योतिष एक परंपरा है, परिणाम की गारंटी देने वाला विज्ञान नहीं। दूसरे अयनांश या सूर्योदय नियम वाले छपे पंचांगों से थोड़ा अंतर हो सकता है। स्वास्थ्य, धन और कानूनी मामलों में हमेशा विशेषज्ञ की सलाह लीजिए।']] },
  };
  tool({ key: 'method', group: 'more', icon: '📐', title: { en: 'How we calculate', te: 'మేము ఎలా లెక్కిస్తాం', hi: 'हम कैसे गणना करते हैं' }, sub: { en: METHOD.en.sub, te: METHOD.te.sub, hi: METHOD.hi.sub },
    render(host, ctx) {
      const copy = pick(METHOD, ctx.lang), el = ctx.el;
      host.appendChild(el('p', 'muted-note', copy.sub));
      for (const [title, text] of copy.sections) { const box = el('section', 'tool-callout'); box.append(el('h4', null, title), el('p', null, text)); host.appendChild(box); }
    } });

  const api = { quality, houseFrom, yearScores, directionOf, headingFrom, YEARLY, VASTU, METHOD };
  root.JyotishaMoreTools = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
