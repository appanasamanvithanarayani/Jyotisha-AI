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

  const api = { TIMING_COPY, daySections, fill, pick };
  root.JyotishaTools = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
