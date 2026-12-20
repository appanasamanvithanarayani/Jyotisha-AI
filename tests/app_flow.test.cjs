const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
require('./load-locales.cjs');

const root = path.join(__dirname, '..', 'src', 'jyotisha_ai', 'web');
const calendar = require(path.join(root, 'calendar-ui.js'));
const names = require(path.join(root, 'panchang-names.js'));
const specialCopy = require(path.join(root, 'special-copy.js'));
const toolsLib = require(path.join(root, 'tools.js'));
const pujaGuides = require(path.join(root, 'puja-guides.js'));
const funTools = require(path.join(root, 'fun-tools.js'));
const chartTools = require(path.join(root, 'chart-tools.js'));
const moreTools = require(path.join(root, 'more-tools.js'));
const chart = require(path.join(root, 'chart-ui.js'));
const match = require(path.join(root, 'match-ui.js'));
const nudges = require(path.join(root, 'nudges.js'));
const art = require(path.join(root, 'art.js'));
const numerologyTool = require(path.join(root, 'numerology.js'));
const day = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'day_panchang_bengaluru_2026-10-30.json'), 'utf8'));
const month = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'month_calendar_bengaluru_2026-10.json'), 'utf8'));

test('all five bottom tabs stay in one grid row', () => {
  const css = fs.readFileSync(path.join(root, 'app.css'), 'utf8');
  const navRules = [...css.matchAll(/(?:^|\n)\.bottom-nav\s*\{([^}]+)\}/g)];
  assert.equal(navRules.length, 1);
  assert.match(navRules[0][1], /grid-template-columns:repeat\(5,1fr\)/);
  const html = fs.readFileSync(path.join(root, 'birth.html'), 'utf8');
  assert.deepEqual(html.match(/<a href="#(?:home|calendar|kundli|relationship|chat|rashi)"/g).map(link => link.slice(10, -1)), ['home', 'calendar', 'rashi', 'chat', 'kundli']);
});

test('the month-view day numbers use a colour that is readable in the dark/mystic themes, not a fixed dark one', () => {
  const css = fs.readFileSync(path.join(root, 'app.css'), 'utf8');
  const rule = css.match(/\.month-day b\s*\{([^}]+)\}/);
  assert.ok(rule, 'a .month-day b rule exists');
  assert.doesNotMatch(rule[1], /--night2/, '--night2 is not redefined for the dark/mystic themes, so text set to it disappears on their (also dark) card background');
});

test('every pop-up added straight to the page floats above it, not pushed to the bottom by the body>* rule', () => {
  const css = fs.readFileSync(path.join(root, 'app.css'), 'utf8');
  // body>*:not(...){position:relative} outranks a single class, so floating layers need !important to stay fixed.
  assert.match(css, /body>\*:not\([^{]*\{position:relative/, 'the rule these layers have to beat still exists');
  for (const name of ['curiosity-popup', 'toast', 'update-popup']) {
    const rule = css.match(new RegExp(`\\.${name}\\{([^}]+)\\}`));
    assert.ok(rule, `.${name} rule exists`);
    assert.match(rule[1], /position:fixed!important/, `.${name} must stay fixed on screen`);
  }
});

test("the Android app's hardware Back button (window.__jyotishaBack) steps back through visited screens, then exits from Home", async () => {
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  const page = name => app.element('top').children.find(item => item.id === `page-${name}`).hidden === false;
  const back = () => app.context.window.__jyotishaBack();
  assert.ok(page('home'));
  assert.equal(back(), false);                 // already on Home: native should exit the app, not loop
  homeCard(app, 'Palm reading').listeners.click();
  assert.ok(page('palm'));
  homeCard(app, 'Tarot').listeners.click();
  assert.ok(page('tarot'));
  assert.equal(back(), true);
  assert.ok(page('palm'), 'Back goes to the screen actually visited before, not straight to Home');
  assert.equal(back(), true);
  assert.ok(page('home'));
  assert.equal(back(), false);                 // back on Home with nothing left: exit again
});

test('Android app: a newer Play Store version pops up an update card on Home, remembered as dismissed until a further update', async () => {
  const opened = [];
  const AppUpdate = {
    getAppUpdateInfo: async () => ({ updateAvailability: 2, currentVersionCode: '10', availableVersionCode: '11' }),
    openAppStore: async () => opened.push('store'),
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, capacitor: { Plugins: { AppUpdate }, isNativePlatform: () => true } });
  await settle();
  await new Promise(resolve => setTimeout(resolve, 3000)); await settle();
  let popup = app.context.document.body.children.find(item => item.className === 'update-popup');
  assert.ok(popup, 'the update card appears once Home has settled');
  const [title, body, actions] = popup.children[0].children;
  assert.equal(title.textContent, 'Update available');
  assert.ok(body.textContent.length > 0);
  const [later, now] = actions.children;
  later.listeners.click();
  assert.equal(storage.getItem('jyotisha.update-dismissed.v1'), '11');

  // Dismissed: the same version does not pop up again on the next start.
  const again = boot({ storage, capacitor: { Plugins: { AppUpdate }, isNativePlatform: () => true } });
  await settle();
  await new Promise(resolve => setTimeout(resolve, 3000)); await settle();
  assert.ok(!again.context.document.body.children.some(item => item.className === 'update-popup'));

  // A further update (a higher availableVersionCode) is asked about again, and "Update now" opens the store.
  const Newer = { ...AppUpdate, getAppUpdateInfo: async () => ({ updateAvailability: 2, currentVersionCode: '10', availableVersionCode: '12' }) };
  const fresh = boot({ storage, capacitor: { Plugins: { AppUpdate: Newer }, isNativePlatform: () => true } });
  await settle();
  await new Promise(resolve => setTimeout(resolve, 3000)); await settle();
  popup = fresh.context.document.body.children.find(item => item.className === 'update-popup');
  assert.ok(popup, 'a newer availableVersionCode pops up again even though an earlier one was dismissed');
  popup.children[0].children[2].children[1].listeners.click();
  assert.deepEqual(opened, ['store']);
});

class Element {
  constructor(tag = 'div') {
    this.tag = tag; this.hidden = false; this.disabled = false; this.value = ''; this.textContent = ''; this.className = '';
    this.dataset = {}; this.children = []; this.listeners = {}; this.attributes = {}; this.style = {};
    this.classList = { add() {}, remove() {}, toggle() {} };
  }
  append(...items) { this.children.push(...items); }
  appendChild(item) { this.children.push(item); return item; }
  replaceChildren(...items) { this.children = items; }
  removeChild(item) { this.children = this.children.filter(child => child !== item); return item; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  setAttribute(name, value) { this.attributes[name] = value; }
  getAttribute(name) { return this.attributes[name] || ''; }
  removeAttribute(name) { delete this.attributes[name]; }
  insertAdjacentElement() {}
  cloneNode(deep) {
    const copy = new Element(this.tag);
    Object.assign(copy, { hidden: this.hidden, value: this.value, textContent: this.textContent, className: this.className, id: this.id });
    copy.attributes = { ...this.attributes }; copy.dataset = { ...this.dataset };
    if (deep) copy.children = this.children.map(child => (child && child.cloneNode ? child.cloneNode(true) : child));
    return copy;
  }
  remove() {}
  querySelectorAll() { return []; }
  scrollIntoView() {}
  focus() {}
}

function boot(setup = {}) {
  const elements = new Map();
  const element = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
  const requests = [];
  const document = {
    body: new Element('body'), documentElement: new Element('html'), getElementById: element,
    createElement: tag => new Element(tag), createElementNS: (_ns, tag) => new Element(tag), createTextNode: text => ({ textContent: text }),
    querySelectorAll: () => [],
  };
  const fetch = async (url, options) => {
    requests.push({ url, body: options && options.body ? JSON.parse(options.body) : null });
    const reply = body => ({ ok: true, json: async () => body });
    if (url === '/api/birth-readiness') return reply({ can_calculate: true, assistant_available: setup.assistant === true, app_ads: setup.appAds || null, teasers: setup.teasers || null, payments: setup.payments || null, other_chat_reminders: setup.otherChatReminders || null, welcome_month_offer: setup.welcomeMonthOffer || null, daily_spotlight: setup.dailySpotlight || null, morning_push: setup.morningPush === true });
    // A small copy of the server's per-phone AI question count (chat_quota.py): 5 free, then paid ones kept until used.
    const quota = setup.serverQuota || (setup.serverQuota = { rows: {} });
    const quotaRow = id => quota.rows[id] || (quota.rows[id] = { free: 0, credits: 0, carried: false, grants: [] });
    const quotaLeft = row => ({ free_left: Math.max(0, 5 - row.free), paid_left: row.credits, per_payment: 7, free_per_day: 5 });
    const quotaGrant = (body, ref) => {
      if (body.product_id !== 'ai_questions_5' || !body.device_id) return undefined;
      const row = quotaRow(body.device_id);
      if (!row.grants.includes(ref)) { row.grants.push(ref); row.credits += 7; }
      return quotaLeft(row);
    };
    if (url === '/api/chat-quota') {
      const body = JSON.parse(options.body), row = quotaRow(body.device_id);
      if (!row.carried && Number.isInteger(body.carry_over)) { row.credits += Math.min(7, Math.max(0, body.carry_over)); row.carried = true; }
      return reply(quotaLeft(row));
    }
    if (url === '/api/ask') {
      const body = JSON.parse(options.body);
      // The same limits as the real server (assistant.py): a longer question or fact is refused.
      if (typeof body.question !== 'string' || body.question.length > 300 || !Array.isArray(body.facts) || body.facts.some(fact => fact.length > 700)) return { ok: false, status: 400, json: async () => ({ error: 'question must be 1..300 characters' }) };
      if (!body.device_id) return reply({ answer: 'AI answer' });
      const row = quotaRow(body.device_id);
      if (body.paid_access) { /* covered by that purchase */ }
      else if (row.free < 5) row.free += 1;
      else if (row.credits > 0) row.credits -= 1;
      else return reply({ status: 'limit', questions: quotaLeft(row) });
      return reply({ answer: 'AI answer', questions: quotaLeft(row) });
    }
    if (url === '/api/nudges') return reply(setup.nudges || { status: 'off', batches: {} });
    if (url === '/api/popup-teasers') return reply(setup.popupTeasers || { status: 'off', teasers: null });
    if (url === '/api/rashiphal-teasers') return reply(setup.rashiTeasers || { status: 'off', teasers: null });
    if (url === '/api/rashiphal') return reply(setup.rashiphal || { status: 'off', readings: null, lucky: null });
    if (url === '/api/life-guide-text') return reply(setup.lifeGuideText ? { status: 'ok', variants: setup.lifeGuideText } : { status: 'off', variants: null });
    if (url === '/api/life-guide') { setup.lifeGuideCalls = (setup.lifeGuideCalls || 0) + 1; return reply(setup.lifeGuide ? { status: 'ok', reading: setup.lifeGuide, ...(setup.lifeGuidePersonal && JSON.parse(options.body).personal ? { personal: setup.lifeGuidePersonal } : {}) } : { status: 'ok' }); }
    if (url === '/api/moon-sign') return reply(setup.moonSign || { status: 'off', readings: null });
    if (url === '/api/tarot') return reply(setup.tarot || { status: 'off', reading: null });
    if (url === '/api/paid-report') { (setup.paidReports || (setup.paidReports = [])).push(JSON.parse(options.body)); return reply(setup.paidReport || { status: 'off', report: null }); }
    if (url === '/api/palm-lines') return reply(setup.palmLines || { status: 'off', image: null });
    if (url === '/api/palm') { if (setup.palmDelay) await new Promise(resolve => setTimeout(resolve, setup.palmDelay)); return reply(setup.palm || { status: 'off', reading: null }); }
    if (url === '/api/partner-portrait') { (setup.partnerPortraitRequests || (setup.partnerPortraitRequests = [])).push(JSON.parse(options.body)); return reply(setup.partnerPortrait || { status: 'off', image: null }); }
    if (url === '/api/payment/create-order') { (setup.paymentOrders || (setup.paymentOrders = [])).push(JSON.parse(options.body)); return reply(setup.paymentOrder || { status: 'ok', order_id: 'order_test', amount: 900, currency: 'INR', key_id: 'rzp_test_abc' }); }
    if (url === '/api/payment/verify') { const body = JSON.parse(options.body); (setup.paymentVerifies || (setup.paymentVerifies = [])).push(body); return reply(setup.paymentVerify || { status: 'ok', feature: body.feature, product_id: body.product_id, questions: quotaGrant(body, body.order_id) }); }
    if (url === '/api/play-purchase/verify') { const body = JSON.parse(options.body); (setup.playVerifies || (setup.playVerifies = [])).push(body); return reply(setup.playVerify || { status: 'ok', product_id: body.product_id, questions: quotaGrant(body, body.purchase_token) }); }
    if (url === '/api/month-calendar') return reply(setup.month || month);
    if (url === '/api/day-panchang') return reply({ day: { ...day, ...(setup.dayExtra || {}), date: JSON.parse(options.body).date } });
    if (url === '/api/birth-chart') return reply(setup.birth || {});
    if (url === '/api/chakra-forecast') return reply(setup.chakraForecast || { status: 'unavailable' });
    if (url === '/api/nearby-place') return reply({ status: 'candidate', candidate: { value: setup.nearby || 'Mysuru, IN' } });
    return reply({ suggestions: [] });
  };
  const context = {
    document, fetch, Intl, Date: setup.Date || Date, console, setTimeout, clearTimeout, navigator: setup.navigator || {}, FormData: class {}, crypto: webcrypto, TextEncoder,
    window: { JyotishaCalendar: calendar, JyotishaPanchangNames: names, JyotishaSpecial: specialCopy, JyotishaTools: toolsLib, JyotishaPujaGuides: pujaGuides, JyotishaChart: chart, matchUI: match, JyotishaNudges: nudges, JyotishaArt: art, JyotishaNumerology: numerologyTool, scrollTo() {}, history: setup.history, addEventListener: setup.windowEvents ? (name, fn) => { setup.windowEvents[name] = fn; } : undefined, localStorage: setup.storage, Capacitor: setup.capacitor, confirm: setup.confirm, matchMedia: () => ({ matches: false }), Razorpay: setup.razorpay },
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), context);
  context.document.documentElement.style.setProperty = (name, value) => { (context.cssVars = context.cssVars || {})[name] = value; };
  return { element, requests, context, setup };
}
const settle = () => new Promise(resolve => setTimeout(resolve, 30));

async function enter(app, language) {
  app.element('language-choice').value = language;
  app.element('welcome-next').listeners.click();
  app.element('language-next').listeners.click();
  app.element('welcome-city').value = 'Bengaluru, IN';
  app.element('welcome-form').listeners.submit({ preventDefault() {} });   // city -> the name and birth-date step
  app.element('profile-skip').listeners.click();
  await settle(); await settle();
}

test('after onboarding Home shows the month calendar and the full day Panchang in the chosen language', async () => {
  const app = boot();
  await enter(app, 'te');
  const page = name => app.element('top').children.find(item => item.id === `page-${name}`);
  assert.equal(page('home').hidden, false);
  assert.equal(page('kundli').hidden, true);
  assert.equal(page('chat').hidden, true);
  assert.ok(app.requests.some(r => r.url === '/api/month-calendar' && r.body.place === 'Bengaluru, IN'));
  assert.ok(app.requests.some(r => r.url === '/api/day-panchang'));
  // seven Panchang sections, four key chips, four sun/moon tiles
  assert.equal(app.element('dp-tables').children.length, 7);
  assert.equal(app.element('dp-key').children.length, 4);
  assert.equal(app.element('dp-sun-strip').children.length, 4);
  assert.match(app.element('dp-subtitle').textContent, /కృష్ణ పక్షం, కృష్ణ పంచమి/);
  assert.match(app.element('dp-date-title').textContent, /శుక్రవారం|శనివారం/);
  // the calendar: seven weekday labels, blanks, thirty-one days, each with its sunrise Tithi
  const cells = app.element('month-calendar').children;
  const days = cells.filter(cell => cell.dataset && cell.dataset.date);
  assert.equal(days.length, 31);
  assert.equal(cells.filter(cell => cell.className === 'calendar-weekday').length, 7);
  const marked = Object.fromEntries(days.filter(cell => cell.dataset.imp).map(cell => [cell.dataset.date, cell.dataset.imp]));
  // Ekadashi (E), Amavasya (A) and Purnima (P) are marked from the sunrise Tithi alone
  assert.deepEqual(marked, { '2026-10-06': 'E', '2026-10-10': 'A', '2026-10-22': 'E', '2026-10-26': 'P' });
});

test('tapping a calendar day loads that day with all its Panchang details', async () => {
  const app = boot();
  await enter(app, 'en');
  const before = app.requests.filter(r => r.url === '/api/day-panchang').length;
  const target = app.element('month-calendar').children.find(cell => cell.dataset && cell.dataset.date === '2026-10-26');
  target.listeners.click();
  await settle();
  const requests = app.requests.filter(r => r.url === '/api/day-panchang');
  assert.equal(requests.length, before + 1);
  assert.equal(requests.at(-1).body.date, '2026-10-26');
  assert.equal(app.element('dp-date').value, '2026-10-26');
  assert.equal(app.element('dp-tables').children.length, 7);
  app.element('dp-next').listeners.click();
  await settle();
  assert.equal(app.requests.filter(r => r.url === '/api/day-panchang').at(-1).body.date, '2026-10-27');
});

test('the header language selector changes language in place without leaving the page', async () => {
  const app = boot();
  await enter(app, 'en');
  assert.match(app.element('dp-subtitle').textContent, /Krishna Paksha, Krishna Panchami/);
  app.element('language-switch').listeners.change({ target: { value: 'hi' } });
  const home = app.element('top').children.find(item => item.id === 'page-home');
  assert.equal(home.hidden, false);
  assert.equal(app.element('welcome-screen').hidden, true);
  assert.match(app.element('dp-subtitle').textContent, /कृष्ण पक्ष, कृष्ण पंचमी/);
  app.element('language-switch').listeners.change({ target: { value: 'ur' } });
  assert.match(app.element('dp-subtitle').textContent, /کرشن پکش/);
  assert.equal(app.element('language-switch').value, 'ur');
});

test('every Tithi, Nakshatra, Yoga and Karana row carries its end time', async () => {
  const app = boot();
  await enter(app, 'en');
  const sections = app.element('dp-tables').children;
  const panchang = sections[1];
  const valueOf = (box, rowIndex) => box.children[rowIndex].children[1].children;
  for (const rowIndex of [1, 2, 3, 4]) {
    const lines = valueOf(panchang, rowIndex);
    assert.ok(lines.length >= 1);
    for (const line of lines) assert.match(line.children[1].textContent, /upto \S*\d/, `row ${rowIndex} is missing its end time`);
  }
  // the last Tithi runs past the next sunrise and says on which day it ends
  assert.match(valueOf(panchang, 1).at(-1).children[1].textContent, /31 Oct/);
});

test('festivals and holidays are marked on the calendar, listed under it, and shown on the selected day', async () => {
  const withEvents = JSON.parse(JSON.stringify(month));
  withEvents.events = [
    { date: '2026-10-20', key: 'vijayadashami', holiday: true },
    { date: '2026-10-20', key: 'maha_navami', holiday: false },
    { date: '2026-10-25', key: 'sharad_purnima', holiday: false },
  ];
  const original = JSON.stringify(month);
  Object.assign(month, withEvents);
  try {
    const app = boot();
    await enter(app, 'en');
    const cells = app.element('month-calendar').children.filter(cell => cell.dataset && cell.dataset.date);
    const marked = Object.fromEntries(cells.filter(cell => cell.dataset.fest).map(cell => [cell.dataset.date, cell.dataset.holiday ? 'holiday' : 'festival']));
    assert.deepEqual(marked, { '2026-10-20': 'holiday', '2026-10-25': 'festival' });
    const list = app.element('month-events').children;
    const rows = list.filter(item => item.className && item.className.startsWith('event-row'));
    assert.equal(rows.length, 3);
    assert.match(rows[0].children[1].textContent, /Vijayadashami \(Dussehra\)/);
    assert.equal(rows[0].children.length, 3);            // the holiday carries a "Public holiday" tag
    assert.equal(rows[1].children.length, 2);
    assert.ok(list.some(item => /simple rules/.test(item.textContent)), 'the accuracy note is shown');
    // opening a festival row loads that day, whose hero card names its festivals
    const before = app.requests.filter(r => r.url === '/api/day-panchang').length;
    rows[0].listeners.click();
    await settle();
    assert.equal(app.requests.filter(r => r.url === '/api/day-panchang').length, before + 1);
    assert.deepEqual(app.element('dp-events').children.map(chip => chip.textContent), ['Vijayadashami (Dussehra)', 'Maha Navami']);
    assert.match(app.element('dp-events').children[0].className, /holiday/);
    // festival names follow the chosen language
    app.element('language-switch').listeners.change({ target: { value: 'ta' } });
    assert.deepEqual(app.element('dp-events').children.map(chip => chip.textContent), ['விஜயதசமி (தசரா)', 'மகா நவமி']);
  } finally {
    for (const key of Object.keys(month)) delete month[key];
    Object.assign(month, JSON.parse(original));
  }
});


function memoryStorage(initial) {
  const data = new Map(initial ? [['jyotisha.settings.v1', JSON.stringify(initial)]] : []);
  return { getItem: key => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)), removeItem: key => data.delete(key), read: () => JSON.parse(data.get('jyotisha.settings.v1') || 'null') };
}
const geolocation = () => ({ calls: 0, getCurrentPosition(ok) { this.calls += 1; ok({ coords: { latitude: 12.97, longitude: 77.59 } }); } });
const dayRequests = app => app.requests.filter(r => r.url === '/api/day-panchang');

test('a fresh install shows onboarding, defaults to English, and remembers the language and city afterwards', async () => {
  const storage = memoryStorage();
  const app = boot({ storage });
  assert.equal(app.element('language-switch').value, 'en');
  assert.equal(app.element('welcome-screen').hidden, false);
  assert.equal(storage.read(), null);
  await enter(app, 'te');
  assert.deepEqual(storage.read(), { lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  app.element('language-switch').listeners.change({ target: { value: 'hi' } });
  assert.equal(storage.read().lang, 'hi');
});

test('a returning user goes straight to Home in the saved language and city, with no onboarding', async () => {
  const storage = memoryStorage({ lang: 'te', city: 'Chennai, IN', useLocation: false });
  const app = boot({ storage });
  await settle();
  assert.equal(app.element('welcome-screen').hidden, true);
  assert.equal(app.element('language-switch').value, 'te');
  assert.equal(dayRequests(app)[0].body.place, 'Chennai, IN');
  assert.match(app.element('dp-subtitle').textContent, /కృష్ణ పక్షం/);
  assert.equal(app.element('dp-tables').children.length, 7);
});

test('unreadable or incomplete saved settings behave like a first visit', async () => {
  for (const bad of [{ lang: 'te' }, { city: '' }, { city: 42 }]) {
    const app = boot({ storage: memoryStorage(bad) });
    await settle();
    assert.equal(app.element('welcome-screen').hidden, false);
    assert.equal(dayRequests(app).length, 0);
  }
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const app = boot({ storage: broken });
  await enter(app, 'en');   // saving fails silently and the app still works
  assert.equal(app.element('dp-tables').children.length, 7);
});

test('the city can be changed in place on Home without repeating onboarding', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: true });
  const app = boot({ storage });
  await settle();
  app.element('city-panel').hidden = true;   // the real page marks the panel hidden in its markup
  app.element('dp-city').listeners.click();
  assert.equal(app.element('city-panel').hidden, false);
  assert.equal(app.element('city-input').value, 'Bengaluru, IN');
  app.element('city-input').value = 'Hubballi, IN';
  app.element('city-save').listeners.click();
  await settle();
  assert.equal(app.element('city-panel').hidden, true);
  assert.equal(app.element('welcome-screen').hidden, true);
  assert.equal(dayRequests(app).at(-1).body.place, 'Hubballi, IN');
  assert.deepEqual(storage.read(), { lang: 'en', city: 'Hubballi, IN', useLocation: false });  // a typed city turns location-following off
});

test('location is read only on request or when the browser already granted it, and never re-prompted', async () => {
  // fresh install: the Allow button reads the location once and the choice is remembered
  const place = geolocation();
  const storage = memoryStorage();
  const app = boot({ storage, navigator: { geolocation: place } });
  app.element('welcome-next').listeners.click();
  app.element('language-next').listeners.click();
  app.element('allow-location').listeners.click();
  await settle();
  assert.equal(place.calls, 1);
  assert.equal(app.element('welcome-city').value, 'Mysuru, IN');
  await new Promise(resolve => setTimeout(resolve, 800));                 // the city came from the location: it goes on by itself
  assert.equal(app.element('step-profile').hidden, false);                // to the name and birth-date step
  app.element('profile-skip').listeners.click();
  await settle(); await settle();
  assert.deepEqual(storage.read(), { lang: 'en', city: 'Mysuru, IN', useLocation: true });
  assert.equal(app.element('welcome-screen').hidden, true);

  // later visit with permission already granted: the city follows the current location, silently
  const granted = geolocation();
  const next = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: true }), nearby: 'Pune, IN',
    navigator: { geolocation: granted, permissions: { query: async () => ({ state: 'granted' }) } } });
  await settle();
  assert.equal(granted.calls, 1);
  assert.deepEqual([...new Set(dayRequests(next).map(r => r.body.place))], ['Bengaluru, IN', 'Pune, IN']);

  // permission not granted (prompt or denied): the app must not trigger a prompt by itself
  for (const state of ['prompt', 'denied']) {
    const quiet = geolocation();
    const again = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: true }),
      navigator: { geolocation: quiet, permissions: { query: async () => ({ state }) } } });
    await settle();
    assert.equal(quiet.calls, 0, `${state}: no location request`);
    assert.deepEqual([...new Set(dayRequests(again).map(r => r.body.place))], ['Bengaluru, IN']);
  }
  // a user who never allowed location keeps their saved city and is never asked
  const manual = geolocation();
  const typed = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }),
    navigator: { geolocation: manual, permissions: { query: async () => ({ state: 'granted' }) } } });
  await settle();
  assert.equal(manual.calls, 0);
  assert.deepEqual([...new Set(dayRequests(typed).map(r => r.body.place))], ['Bengaluru, IN']);
});


const syntheticBirth = {
  chart: {
    input: { birth_datetime: '1995-08-15T06:30:00+05:30' },
    ascendant: { rashi_index: 5, sidereal_longitude: 124.3 },
    positions: Object.fromEntries(['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].map((name, n) => [name, { rashi_index: n + 1, sidereal_longitude: 10 + n * 30, tropical_longitude: 34 + n * 30, whole_sign_bhava: (n + 1 - 5 + 12) % 12 + 1 }])),
    panchanga_at_birth: { tithi_index: 3, nakshatra_index: 17, nakshatra_pada: 2, yoga_index: 4, karana_half_tithi_index: 5 },
    vimshottari: { starting_lord: 'Saturn', balance_years_at_birth: 13.6 }
  },
  details: null, resolved_birth: null
};
// Home's illustrated cards, in section order: Jathakam, Rashiphal | Kundli matching, Doshas | Festivals, Dasha.
const homeCards = app => app.element('tool-grid').children.flatMap(section => section.children[1].children);
const homeCard = (app, title) => homeCards(app).find(card => card.children[1].textContent === title);
const birthRequests = app => app.requests.filter(r => r.url === '/api/birth-chart');

test('saved birth details restore the chart on the next visit, so the chat does not ask again', async () => {
  const profile = { dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify(profile));
  const app = boot({ storage, birth: syntheticBirth });
  await settle();
  assert.deepEqual(birthRequests(app)[0].body, profile);
  assert.equal(app.element('chart').hidden, false);
  assert.equal(app.element('chat-log').children.at(-1).textContent, calendar.tr('en', 'chartReady'));
});

test('Rashiphal opens on the user\'s own Moon sign once there is a Kundli, even if another sign was picked before', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  storage.setItem('jyotisha.rashi.v1', '9');                                       // looked at Dhanu earlier
  const app = boot({ storage, birth: syntheticBirth });
  await settle(); await settle();
  assert.equal(storage.getItem('jyotisha.rashi.v1'), '2');                          // the chart's Moon is in Vrishabha
  const tiles = app.element('rashi-picker').children;
  assert.equal(tiles[1].className, 'rashi-tile on');
  assert.match(tiles[1].children[2].textContent, /Yours/);
});

test('Rashiphal before a sign is picked shows only the symbol grid and a hint, not the old list of 12 cards', async () => {
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  assert.equal(app.element('rashi-picker').children.length, 12);
  assert.match(app.element('rashi-picker').children[0].children[0].textContent, /🐏/);
  assert.equal(app.element('rashi-list').children.length, 0);
  assert.equal(app.element('rashi-reading').children[0].className, 'rashi-hint');
});

// A pretend camera: the file input, FileReader, Image and canvas the palm page uses to shrink the photo.
function fakeCamera(app) {
  const created = [];
  const make = app.context.document.createElement;
  app.context.document.createElement = tag => {
    const node = make(tag);
    if (tag === 'input') { node.click = () => {}; created.push(node); }
    if (tag === 'canvas') { node.getContext = () => ({ drawImage() {} }); node.toDataURL = type => `data:${type};base64,SMALLPHOTO`; }
    return node;
  };
  app.context.FileReader = class { readAsDataURL() { this.result = 'data:image/jpeg;base64,BIGPHOTO'; setTimeout(() => this.onload(), 0); } };
  app.context.Image = class { set src(_value) { this.width = 3000; this.height = 4000; setTimeout(() => this.onload(), 0); } };
  return created;
}

test('Palm reading: pick a hand, tips, Scan opens the camera, the photo is shrunk and read, the lines are shown', async () => {
  const reading = { heart: 'Heart text.', head: 'Head text.', life: 'Life text.', fate: 'Fate text.', summary: 'Summary text.' };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, palm: { status: 'ok', reading } });
  await settle();
  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  assert.equal(app.element('top').children.find(item => item.id === 'page-palm').hidden, false);
  let page = app.element('palmread').children;
  assert.equal(page[1].textContent, 'Step 1 · Pick a hand');
  const hands = page[2].children;
  assert.deepEqual(hands.map(h => h.children[1].textContent), ['Left palm', 'Right palm']);
  hands[0].listeners.click();                                                      // left
  page = app.element('palmread').children;
  assert.match(page[3].textContent || page[3].children.map(c => c.textContent).join(' '), /Tips for a clear scan/);
  page.find(item => item.className === 'palm-scan').listeners.click();
  assert.equal(inputs.length, 1); assert.equal(inputs[0].accept, 'image/*'); assert.equal(inputs[0].getAttribute('capture'), 'environment');
  inputs[0].files = [{ name: 'palm.jpg' }];
  await inputs[0].listeners.change();
  await settle(); await settle();
  const request = app.requests.find(r => r.url === '/api/palm');
  assert.equal(request.body.hand, 'left'); assert.equal(request.body.language, 'en');
  assert.equal(request.body.image, 'data:image/jpeg;base64,SMALLPHOTO');            // shrunk on the phone before sending
  // The result has tabs: Palm (life line + overview), Love (heart line), Career (head and fate lines); the Palm tab shows first.
  const result = app.element('palmread').children;
  const tabs = result.find(item => item.className === 'tabs-line');
  assert.equal(JSON.stringify(tabs.children.map(tab => tab.textContent)), '["Palm","Love","Career"]');
  const panels = result.filter(item => item.className === 'palm-panel');
  assert.equal(JSON.stringify(panels.map(panel => panel.hidden)), '[false,true,true]');
  const secs = panels.flatMap(panel => panel.children);
  assert.deepEqual(secs.map(sec => sec.children[0].textContent), ['🌱 Life line', '✨ Your palm says', '❤️ Heart line', '🧠 Head line', '⭐ Fate line']);
  assert.equal(secs[1].children[1].textContent, 'Summary text.');
  tabs.children[1].listeners.click();                                              // Love
  assert.equal(JSON.stringify(panels.map(panel => panel.hidden)), '[true,false,true]');
  assert.equal(tabs.children[1].className, 'on');
  const photoBox = result.find(item => item.className === 'palm-photo');
  assert.ok(photoBox && photoBox.children.some(item => item.className === 'palm-preview'));   // the user's own photo, from memory
  assert.ok(!result.some(item => item.className === 'rekha-legend'), 'no overlay legend: this reading has no line points');
  assert.deepEqual(JSON.parse(storage.getItem('jyotisha.rating.v1')), { completed: 1, lastFeature: 'palm' });
});

test('Palm Ask AI uses the completed scan without asking for DOB and keeps it for follow-up questions', async () => {
  const reading = { heart: 'Warm but careful.', head: 'Practical thinker.', life: 'Steady energy.', fate: 'Self-directed path.', summary: 'Balanced and determined.' };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, palm: { status: 'ok', reading }, assistant: true });
  await settle();
  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  app.element('palmread').children.find(item => item.className === 'palm-scan').listeners.click();
  inputs[0].files = [{ name: 'palm.jpg' }];
  await inputs[0].listeners.change(); await settle(); await settle();
  app.element('palmread').children.find(item => item.className === 'tarot-actions').children[0].listeners.click();
  await settle(); await settle();
  const first = app.requests.filter(request => request.url === '/api/ask').at(-1);
  assert.ok(first, 'the palm question reaches the assistant without birth intake');
  assert.ok(first.body.facts.includes('Reading source: completed palm scan'));
  assert.ok(first.body.facts.includes('Palm overview: Balanced and determined.'));
  assert.ok(!app.element('chat-log').children.at(-1).textContent.includes('date of birth'));

  await typeInChat(app, 'What should I focus on in my career?');
  await settle(); await settle();
  const followUp = app.requests.filter(request => request.url === '/api/ask').at(-1);
  assert.equal(followUp.body.question, 'What should I focus on in my career?');
  assert.ok(followUp.body.facts.includes('Head line reading: Practical thinker.'));
});

test('Palm reading: the lines come from Black Forest Labs but never its picture of the hand; without the merge, the user’s own photo', async () => {
  const reading = { heart: 'Heart text.', head: 'Head text.', life: 'Life text.', fate: 'Fate text.', summary: 'Summary text.' };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), palm: { status: 'ok', reading },
    palmLines: { status: 'ok', image: 'data:image/jpeg;base64,TElORVM=' } });
  await settle();
  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  app.element('palmread').children.find(item => item.className === 'palm-scan').listeners.click();
  inputs[0].files = [{ name: 'palm.jpg' }];
  await inputs[0].listeners.change();
  await settle(); await settle();
  const lineRequest = app.requests.find(r => r.url === '/api/palm-lines');
  assert.ok(lineRequest && lineRequest.body.image.startsWith('data:image/'), 'the photo goes to the line drawing at the same time as the reading');
  // The hand must never change: only the line strokes are copied onto the user's own photo (on a canvas). Where
  // that cannot be done (here: no canvas in the test page), the user's own photo shows unchanged, never Flux's picture.
  const result = app.element('palmread').children;
  const photo = result.find(item => /palm-photo/.test(item.className || ''));
  assert.notEqual(photo.children[0].src, 'data:image/jpeg;base64,TElORVM=', 'the edited picture is never shown as it is');
  assert.ok(photo.children[0].src.startsWith('data:image/'), 'the user’s own photo instead');
});

test('Palm reading: a photo without a clear palm asks for another one', async () => {
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), palm: { status: 'not_palm', reading: null } });
  await settle();
  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  app.element('palmread').children.find(item => item.className === 'palm-scan').listeners.click();
  inputs[0].files = [{ name: 'sky.jpg' }];
  await inputs[0].listeners.change();
  await settle(); await settle();
  assert.match(app.element('palmread').children[1].textContent, /could not see a palm clearly/);
});

test('Tarot: pick a topic, pick 3 of 12 face-down cards, then past / present / future with the AI reading', async () => {
  const reading = { past: 'Past text.', present: 'Present text.', future: 'Future text.', advice: 'Advice text.' };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, tarot: { status: 'ok', reading } });
  await settle();
  homeCard(app, 'Tarot').listeners.click();
  assert.equal(app.element('top').children.find(item => item.id === 'page-tarot').hidden, false);
  let page = app.element('tarot').children;
  assert.equal(page[1].textContent, 'What do you want to ask the cards?');
  const topics = page[2].children;
  assert.deepEqual(topics.map(tile => tile.children[1].textContent), ['Love', 'Career', 'Money', 'Health', 'Luck', 'Family']);
  topics[1].listeners.click();                                                    // Career
  page = app.element('tarot').children;
  const spread = page.find(item => item.className === 'tarot-spread').children;
  assert.equal(spread.length, 12);
  assert.ok(spread[0].innerHTML.startsWith('<svg'));                              // card backs
  spread[2].listeners.click(); spread[2].listeners.click();                         // tapping the same card twice counts once
  assert.match(app.element('tarot').children.find(item => item.className === 'tarot-count').textContent, /1 of 3/);
  app.element('tarot').children.find(item => item.className === 'tarot-spread').children[5].listeners.click();
  app.element('tarot').children.find(item => item.className === 'tarot-spread').children[9].listeners.click();
  await settle();
  const request = app.requests.find(r => r.url === '/api/tarot');
  assert.equal(request.body.topic, 'career'); assert.equal(request.body.language, 'en');
  assert.equal(request.body.cards.length, 3); assert.equal(new Set(request.body.cards.map(c => c.id)).size, 3);
  assert.ok(request.body.cards.every(c => Number.isInteger(c.id) && c.id >= 0 && c.id < 22 && typeof c.reversed === 'boolean'));
  page = app.element('tarot').children;
  const faces = page.find(item => item.className === 'tarot-row').children;
  assert.deepEqual(faces.map(face => face.children[0].textContent), ['Past', 'Present', 'Future']);
  const secs = page.filter(item => /^tarot-sec/.test(item.className));
  assert.deepEqual(secs.map(sec => sec.children[1].textContent), ['Past text.', 'Present text.', 'Future text.', 'Advice text.']);
  assert.deepEqual(JSON.parse(storage.getItem('jyotisha.rating.v1')), { completed: 1, lastFeature: 'tarot' });
  page.find(item => item.className === 'tarot-actions').children[0].listeners.click();   // ask the AI about this draw
  await settle();
  assert.equal(app.element('top').children.find(item => item.id === 'page-chat').hidden, false);
  assert.ok(app.element('chat-log').children.some(item => /career tarot reading/i.test(item.textContent) || /Career tarot reading/.test(item.textContent)));
});

test('Tarot with the AI off shows the traditional meaning of each card', async () => {
  const app = boot({ storage: memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  homeCard(app, 'టారో').listeners.click();
  app.element('tarot').children[2].children[0].listeners.click();                  // ప్రేమ (Love)
  for (const n of [0, 1, 2]) app.element('tarot').children.find(item => item.className === 'tarot-spread').children[n].listeners.click();
  await settle();
  const secs = app.element('tarot').children.filter(item => /^tarot-sec/.test(item.className));
  assert.equal(secs.length, 4);
  assert.ok(secs.slice(0, 3).every(sec => /: .+\.$/.test(sec.children[1].textContent)));   // card name: meaning.
  assert.match(secs[0].children[0].textContent, /^గతం · /);
});

test('Moon Sign page: your Vedic Moon sign and nakshatra, five AI sections, share, and any sign to explore', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const sections = { emotional: 'Calm and steady feelings.', love: 'Loyal in love.', career: 'Patient at work.', wellbeing: 'A morning walk.', remedy: 'Light a lamp on Fridays.' };
  const app = boot({ storage, birth: syntheticBirth, moonSign: { status: 'ok', readings: sections } });
  await settle(); await settle();
  const card = homeCard(app, 'Moon sign');
  assert.match(card.children[2].textContent, /^Taurus · /);                  // the chart's Moon is in Vrishabha
  card.listeners.click();
  await settle(); await settle();
  assert.equal(app.element('top').children.find(item => item.id === 'page-moon').hidden, false);
  const page = app.element('moonsign').children;
  assert.equal(page[0].className, 'page-head');                                // back, title, home, share
  assert.equal(page[0].children[1].textContent, 'Moon Sign');
  assert.ok(page[1].innerHTML.startsWith('<svg'));                             // the big moon
  assert.equal(page[2].textContent, '✦ Taurus ✦');
  assert.match(page[3].textContent, /^Nakshatra: /);
  const secs = page.filter(item => item.className === 'moon-sec');
  assert.deepEqual(secs.map(sec => sec.children[1].textContent), ['Emotional nature', 'Love & family', 'Work & money', 'Wellbeing', 'Simple remedy']);
  assert.equal(secs[4].children[2].textContent, 'Light a lamp on Fridays.');
  assert.ok(app.requests.some(r => r.url === '/api/moon-sign' && r.body.sign === 2 && r.body.language === 'en'));
  const pick = page.find(item => item.className === 'moon-pick').children;
  assert.equal(pick.length, 12); assert.match(pick[1].children[2].textContent, /Yours/);
  pick[5].listeners.click();                                                  // explore Virgo
  await settle();
  assert.equal(app.element('moonsign').children[2].textContent, '✦ Virgo ✦');
  assert.ok(app.requests.some(r => r.url === '/api/moon-sign' && r.body.sign === 6));
});

test('Moon Sign without a Kundli: only a birth date gives an approximate sign; nothing gives a prompt; AI off shows the built-in line', async () => {
  const none = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  homeCard(none, 'Moon sign').listeners.click();
  await settle();
  assert.match(none.element('moonsign').children[2].textContent, /Add your date of birth/);
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false, dob: '1995-08-15' }), birth: syntheticBirth });
  await settle();
  homeCard(app, 'Moon sign').listeners.click();
  await settle(); await settle();
  const page = app.element('moonsign').children;
  assert.equal(page[2].textContent, '✦ Taurus ✦');
  assert.match(page.find(item => item.className === 'moon-approx').textContent, /Approximate/);
  assert.ok(app.requests.some(r => r.url === '/api/birth-chart' && r.body.tob === '12:00' && r.body.dob === '1995-08-15'));
  const secs = page.filter(item => item.className === 'moon-sec');
  assert.equal(secs.length, 1);                                               // AI off: just the built-in description
  assert.match(secs[0].children[2].textContent, /Steady and loyal/);
});

test('without saved details nothing is calculated, and corrupt saved details are ignored', async () => {
  for (const raw of [null, '{"dob":"15-08-1995","pob":"x","tob":"6:30"}', 'not json']) {
    const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
    if (raw) storage.setItem('jyotisha.profile.v1', raw);
    const app = boot({ storage, birth: syntheticBirth });
    await settle();
    assert.equal(birthRequests(app).length, 0);
    assert.equal(app.element('chat-log').children.at(-1).textContent, calendar.tr('en', 'chatAskDob'));
  }
});

test('the forget button removes the saved birth details and the chart', async () => {
  const profile = { dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify(profile));
  const app = boot({ storage, birth: syntheticBirth });
  await settle();
  app.element('forget-profile').listeners.click();
  assert.equal(storage.getItem('jyotisha.profile.v1'), null);
  assert.equal(app.element('chart').hidden, true);
  assert.equal(app.element('chat-log').children.at(-1).textContent, calendar.tr('en', 'chatAskDob'));
});

test('chat reads another person’s chart without replacing the saved profile', async () => {
  const profile = { dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify(profile));
  const app = boot({ storage, birth: syntheticBirth, assistant: true });
  await settle();
  const send = async value => {
    app.element('chat-question').value = value;
    app.element('chat-form').listeners.submit({ preventDefault() {} });
    await settle();
  };
  app.element('chat-other-person').listeners.click();
  await send('15-08-1998');
  await send('Bengaluru, IN');
  await send('08:30');
  assert.deepEqual(birthRequests(app).at(-1).body, { dob: '1998-08-15', pob: 'Bengaluru, IN', tob: '08:30' });
  await send('How can my brother stop gambling? Which mantra should he chant?');
  const request = app.requests.filter(r => r.url === '/api/ask').at(-1);
  assert.ok(request.body.facts.some(fact => fact.includes('Reading subject: another person')));
  assert.deepEqual(JSON.parse(storage.getItem('jyotisha.profile.v1')), profile);
  app.element('chat-other-person').listeners.click();
  assert.match(app.element('chat-other-person').textContent, /someone else/);
});

test('Kundli matching can compare two other people, without needing your own chart', async () => {
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), birth: syntheticBirth });
  await settle();
  app.element('love-options').children[0].listeners.click();
  assert.equal(app.element('first-block').hidden, true);
  const who = app.element('match-who').children;
  who[1].listeners.click();                                       // Two other people
  assert.equal(app.element('first-block').hidden, false);
  assert.equal(app.element('role-row').hidden, true);
  assert.equal(app.element('relationship-status').textContent, '');   // no "create your own Kundli first"
  app.element('partner-dob').value = '1998-10-23'; app.element('partner-pob').value = 'Bengaluru, IN'; app.element('partner-tob').value = '12:35';
  await app.element('relationship-form').listeners.submit({ preventDefault() {} });
  assert.match(app.element('relationship-status').textContent, /both/i);   // the boy's details are missing
  app.element('first-dob').value = '1996-05-02'; app.element('first-pob').value = 'Hyderabad, IN'; app.element('first-tob').value = '06:10';
  await app.element('relationship-form').listeners.submit({ preventDefault() {} });
  const sent = birthRequests(app).map(item => item.body);
  assert.deepEqual(sent.at(-2), { dob: '1996-05-02', pob: 'Hyderabad, IN', tob: '06:10' });
  assert.deepEqual(sent.at(-1), { dob: '1998-10-23', pob: 'Bengaluru, IN', tob: '12:35' });
  assert.match(app.element('relationship-result').children[0].children[1].textContent, /^\d+ \/ 36$/);
});

test('Love page offers three choices, then shows Guna Milan out of 36 without saving partner birth details', async () => {
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth });
  await settle();
  assert.match(app.element('relationship-title').textContent, /ప్రేమ/);
  // Nothing is shown until the user picks one of the three options.
  const options = app.element('love-options').children;
  assert.equal(options.length, 3);
  assert.equal(app.element('love-match').hidden, true);
  assert.equal(app.element('love-reading').hidden, true);
  assert.equal(app.element('love-traits').hidden, true);
  app.element('love-options').children[1].listeners.click();
  assert.equal(app.element('love-reading').hidden, false);
  assert.ok(app.element('relationship-reading-result').children.length > 0);
  app.element('love-options').children[0].listeners.click();
  assert.equal(app.element('love-match').hidden, false);
  assert.equal(app.element('love-reading').hidden, true);
  app.element('partner-dob').value = '1998-10-23';
  app.element('partner-pob').value = 'Bengaluru, IN';
  app.element('partner-tob').value = '12:35';
  await app.element('relationship-form').listeners.submit({ preventDefault() {} });
  assert.deepEqual(birthRequests(app).at(-1).body, { dob: '1998-10-23', pob: 'Bengaluru, IN', tob: '12:35' });
  // The synthetic partner chart has the same Moon: all kootas but Nadi match, 28 of 36.
  const score = app.element('relationship-result').children[0];
  assert.equal(score.children[1].textContent, '28 / 36');
  assert.equal(score.children[2].value, 28);
  assert.match(score.children[3].textContent, /మంచి పొంతన/);
  assert.ok(app.element('relationship-result').children.some(item => /నాడీ దోషం/.test(item.textContent)));
  const kootas = app.element('relationship-result').children.at(-1).children[1].children;
  assert.equal(kootas.length, 8);
  assert.equal(storage.getItem('jyotisha.partner.v1'), null);
  app.element('forget-profile').listeners.click();
  assert.equal(app.element('relationship-result').children.length, 0);
});

test('Love page: "Your ideal partner" reads relationship style from the 7th house and Venus, from your own chart alone', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth });
  await settle();
  const options = app.element('love-options').children;
  assert.equal(options[2].children[1].textContent, 'Your ideal partner');
  options[2].listeners.click();
  assert.equal(app.element('love-traits').hidden, false);
  assert.equal(app.element('love-match').hidden, true);
  const lines = app.element('relationship-traits-result').children;
  assert.match(lines[0].textContent, /not a prediction/);
  assert.equal(lines[1].textContent, 'Your 7th house of partnerships falls in Aquarius (lord: Saturn), so you’re often drawn to someone independent, original and friendly.');
  assert.equal(lines[2].textContent, 'Venus, the planet of love in your chart, sits in Virgo — affection tends to feel thoughtful, practical and detail-minded for you.');
  // No chart yet: a prompt to make one first, same as the other two modes.
  const empty = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  empty.element('love-options').children[2].listeners.click();
  assert.match(empty.element('relationship-traits-result').children[0].textContent, /Create your own Kundli first/);
});

test('"Your ideal partner": the illustration button sends only the two sign numbers and a gender, never free text', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const setup = { storage, birth: syntheticBirth, partnerPortrait: { status: 'ok', image: { mime: 'image/png', data: 'ZmFrZQ==' } } };
  const app = boot(setup);
  await settle();
  app.element('love-options').children[2].listeners.click();
  const btn = app.element('relationship-traits-result').children.find(item => item.tag === 'button');
  assert.equal(btn.textContent, '✨ See an illustrated impression');
  assert.ok(!/reward-btn/.test(btn.className));                 // no AdMob configured: free, no ad
  btn.listeners.click();
  await settle();
  assert.deepEqual(setup.partnerPortraitRequests, [{ house7_rashi: 11, venus_rashi: 6, gender: 'woman' }]);   // default role is groom -> illustrate a woman
  const result = app.element('relationship-traits-result');
  const imgIndex = result.children.findIndex(item => item.className === 'traits-portrait');
  const img = result.children[imgIndex];
  assert.equal(img.src, 'data:image/png;base64,ZmFrZQ==');
  assert.ok(!result.children.slice(imgIndex + 1).some(item => item.tag === 'p'));   // no disclaimer paragraph after the image
  const againBtn = result.children.find(item => item.tag === 'button');
  assert.equal(againBtn.textContent, '🔄 Generate again');   // can regenerate without leaving the card
});

test('"Your ideal partner": with no chart yet, fields right here (or a chat button) collect birth details instead of pointing at Kundli', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, birth: syntheticBirth });
  await settle();
  app.element('love-options').children[2].listeners.click();
  const result = app.element('relationship-traits-result');
  assert.match(result.children[0].textContent, /Create your own Kundli first/);
  const form = result.children.find(item => item.tag === 'form');
  const [dobInput, pobInput, tobInput, submitBtn] = form.children; // (a status <p> follows, left for the submit handler)
  assert.equal(submitBtn.textContent, '✨ Make my Kundli');
  dobInput.value = '1995-08-15'; pobInput.value = 'Hyderabad, IN'; tobInput.value = '06:30';
  await form.listeners.submit({ preventDefault() {} });
  await settle();
  assert.ok(birthRequests(app).some(item => item.body.dob === '1995-08-15' && item.body.pob === 'Hyderabad, IN' && item.body.tob === '06:30'));
  assert.equal(app.element('chart').hidden, false);                 // the chart was actually calculated, in place
  assert.deepEqual(JSON.parse(storage.getItem('jyotisha.profile.v1')), { dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' });
});

test('"Your ideal partner": with no chart yet, the chat button is offered alongside the fields', async () => {
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  app.element('love-options').children[2].listeners.click();
  const chatBtn = app.element('relationship-traits-result').children.find(item => item.tag === 'button');
  assert.equal(chatBtn.textContent, '💬 Tell me your birth details in chat');
});

test('"Your ideal partner" in chat: typing a new birth date with a chart already on hand recalculates instead of asking the AI about that date', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth, assistant: true });
  await settle(); await settle();
  await typeInChat(app, '22-07-2004');
  assert.match(app.element('chat-log').children.at(-1).textContent, new RegExp(calendar.tr('en', 'chatAskPob').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));   // recalculating, not answered by the AI
  assert.ok(!app.requests.some(r => r.url === '/api/ask'));
  await typeInChat(app, 'Bengaluru, IN'); await typeInChat(app, '10:00 am');
  await settle();
  assert.equal(birthRequests(app).at(-1).body.dob, '2004-07-22');
  assert.ok(!app.requests.some(r => r.url === '/api/ask'));   // recalculated locally throughout, never asked the AI about the typed date
});

test('"Your ideal partner": a failed generation says so plainly, not that the Kundli itself is incomplete', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth, partnerPortrait: { status: 'unavailable', image: null } });
  await settle();
  app.element('love-options').children[2].listeners.click();
  app.element('relationship-traits-result').children.find(item => item.tag === 'button').listeners.click();
  await settle();
  const note = app.element('relationship-traits-result').children.find(item => item.className === 'muted-note' && /Could not create/.test(item.textContent));
  assert.ok(note, 'a distinct message, not the "chart data is incomplete" one');
});

test('"Your ideal partner" asked straight in chat: birth details are collected there if missing, then the illustration shows up in the chat log', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const setup = { storage, birth: syntheticBirth, partnerPortrait: { status: 'ok', image: { mime: 'image/png', data: 'ZmFrZQ==' } } };
  const app = boot(setup);
  await settle();
  await typeInChat(app, 'What will my ideal partner look like?');
  assert.equal(app.element('chat-log').children.at(-1).textContent, calendar.tr('en', 'chatAskDob'));
  await typeInChat(app, '15-08-1995'); await typeInChat(app, 'Hyderabad, IN'); await typeInChat(app, '6:30 am');
  await settle();
  assert.deepEqual(setup.partnerPortraitRequests, [{ house7_rashi: 11, venus_rashi: 6, gender: 'woman' }]);
  const img = app.element('chat-log').children.at(-1).children.find(item => item.className === 'traits-portrait');
  assert.equal(img.src, 'data:image/png;base64,ZmFrZQ==');
});

test('"Your ideal partner" asked in chat with a chart already on hand: generates right away, with no AI assistant round trip', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const setup = { storage, birth: syntheticBirth, assistant: true, partnerPortrait: { status: 'ok', image: { mime: 'image/png', data: 'ZmFrZQ==' } } };
  const app = boot(setup);
  await settle();
  await typeInChat(app, 'show me my future husband');
  await settle();
  assert.deepEqual(setup.partnerPortraitRequests, [{ house7_rashi: 11, venus_rashi: 6, gender: 'woman' }]);
  assert.ok(!app.requests.some(r => r.url === '/api/ask'));   // not sent to the general AI assistant
  const img = app.element('chat-log').children.at(-1).children.find(item => item.className === 'traits-portrait');
  assert.equal(img.src, 'data:image/png;base64,ZmFrZQ==');
});

test('Numerology asked straight in chat: Moolank and Bhagyank show up there, not only on the Numerology page', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth, assistant: true });
  await settle();
  await typeInChat(app, 'what is my numerology moolank and bhagyank');
  await settle();
  assert.ok(!app.requests.some(r => r.url === '/api/ask'));   // not sent to the general AI assistant
  const expected = numerologyTool.report('1995-08-15', '', 'en', new Date().getFullYear());
  const last = app.element('chat-log').children.at(-1);
  assert.match(last.children[0].textContent, /🔢/);
  assert.match(last.children.map(item => item.textContent).join(' '), new RegExp(String(expected.moolank.number)));
});

test('Life Guide asked straight in chat: today\'s balance for your own Moon sign, as a compact message', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const lifeGuide = { today: Object.fromEntries(['love', 'family', 'marriage', 'career', 'wealth', 'health'].map(area => [area, { score: 7, support: [] }])) };
  const app = boot({ storage, birth: syntheticBirth, lifeGuide, assistant: true });
  await settle();
  await typeInChat(app, 'show me my life guide balance for today');
  await settle();
  assert.ok(!app.requests.some(r => r.url === '/api/ask'));
  const last = app.element('chat-log').children.at(-1);
  assert.match(last.children[0].textContent, /⚖️/);
  assert.equal(last.children.length, 7);   // the heading plus all six areas
});

test('Tarot asked straight in chat: with a named area, draws three cards and shows the reading right there', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const reading = { past: 'Past text.', present: 'Present text.', future: 'Future text.', advice: 'Advice text.' };
  const app = boot({ storage, birth: syntheticBirth, tarot: { status: 'ok', reading }, assistant: true });
  await settle();
  await typeInChat(app, 'give me a tarot reading about my career');
  await settle();
  assert.ok(!app.requests.some(r => r.url === '/api/ask'));
  const last = app.element('chat-log').children.at(-1);
  assert.match(last.children[0].textContent, /🃏/);
  assert.match(last.children.map(item => item.textContent).join(' '), /Past text\./);
});

test('Tarot asked straight in chat: with no area named, asks which one first', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const reading = { past: 'Past text.', present: 'Present text.', future: 'Future text.', advice: 'Advice text.' };
  const app = boot({ storage, birth: syntheticBirth, tarot: { status: 'ok', reading } });
  await settle();
  await typeInChat(app, 'please give me a tarot reading');
  assert.match(app.element('chat-log').children.at(-1).textContent, /love|career|money|health|luck|family/i);
  await typeInChat(app, 'money please');
  await settle();
  const last = app.element('chat-log').children.at(-1);
  assert.match(last.children.map(item => item.textContent).join(' '), /Past text\./);
});

test('"Read my palm" asked straight in chat: jumps to the Palm page and opens the camera right away', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const stream = { getTracks: () => [{ stop() {} }] };
  const navigator = { mediaDevices: { getUserMedia: async () => stream } };
  const app = boot({ storage, birth: syntheticBirth, navigator });
  await settle();
  await typeInChat(app, 'read my palm please');
  await settle();
  assert.equal(app.element('top').children.find(item => item.id === 'page-palm').hidden, false);
  assert.ok(app.context.document.body.children.some(item => item.className === 'cam'), 'the camera opened directly');
});

test('"Your ideal partner": a Woman/Man toggle on the page itself picks the gender, with no need to visit Kundli matching first', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const setup = { storage, birth: syntheticBirth, partnerPortrait: { status: 'ok', image: { mime: 'image/png', data: 'ZmFrZQ==' } } };
  const app = boot(setup);
  await settle();
  app.element('love-options').children[2].listeners.click();
  const result = () => app.element('relationship-traits-result');
  const genderRow = () => result().children.find(item => item.className === 'seg');
  assert.deepEqual(genderRow().children.map(button => button.textContent), ['Woman', 'Man']);
  assert.equal(genderRow().children[0].className, 'on');   // Woman is pre-selected (default role is groom)
  genderRow().children[1].listeners.click();                // switch to Man
  assert.equal(genderRow().children[1].className, 'on');   // re-render makes new nodes; re-query instead of reusing the old one
  result().children.find(item => item.tag === 'button').listeners.click();
  await settle();
  assert.deepEqual(setup.partnerPortraitRequests, [{ house7_rashi: 11, venus_rashi: 6, gender: 'man' }]);
});

test('"Your ideal partner" illustration: off by default shows a plain note; a rewarded ad is asked for when switched on', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const off = boot({ storage, birth: syntheticBirth });
  await settle();
  off.element('love-options').children[2].listeners.click();
  off.element('relationship-traits-result').children.find(item => item.tag === 'button').listeners.click();
  await settle();
  assert.ok(off.element('relationship-traits-result').children.some(item => item.className === 'muted-note' && /not been turned on/.test(item.textContent)));

  const ad = fakeRewardedAdMob();
  const onStorage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  onStorage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const on = boot({ storage: onStorage, capacitor: { Plugins: { AdMob: ad.plugin } },
    birth: syntheticBirth, appAds: { ...resultsConfig, rewarded: { ...resultsConfig.rewarded, partner: true } },
    partnerPortrait: { status: 'ok', image: { mime: 'image/png', data: 'ZmFrZQ==' } } });
  await settle(); await settle();
  on.element('love-options').children[2].listeners.click();
  const btn = on.element('relationship-traits-result').children.find(item => item.tag === 'button');
  assert.match(btn.className, /reward-btn/);
  btn.listeners.click();
  await earnReward(ad);
  assert.ok(on.element('relationship-traits-result').children.some(item => item.className === 'traits-portrait'));
});

test('Home offers tool cards and the Kundli shows one view at a time, including doshas', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const doshas = { kuja: { present: true, from_lagna: true, from_moon: false, house_from_lagna: 7, house_from_moon: 3, reduced: false },
    saturn: { sade_sati: { active: true, phase: 2, current: { start: '2025-04', end: '2032-05' }, next: null },
      ashtama_shani: { active: false, current: null, next: null }, ardhashtama_shani: { active: false, current: null, next: null } },
    kaal_sarp: { present: true, partial: false, type: 'takshak', rahu_house: 7, direction: 'rahu_to_ketu' },
    pitra: { present: true, reasons: ['rahu_in_9th'] }, shrapit: { present: false, house: 3 },
    grahan: { present: false, reasons: [] }, guru_chandal: { present: true, with: ['rahu'], house: 9 } };
  const birth = { ...syntheticBirth, details: { ...(syntheticBirth.details || {}), doshas } };
  const app = boot({ storage, birth });
  await settle();
  assert.equal(app.element('tool-grid').children.length, 3);                  // three short groups of tiles
  assert.deepEqual(app.element('tool-grid').children.map(section => section.children[0].textContent), ['For you today', 'Palm, tarot & fun', 'Marriage & Kundli']);
  assert.deepEqual(homeCards(app).map(card => card.children[1].textContent), ['Rashiphal', 'Complete Month Guide', 'Free astrology reports', 'Daily Mantra', 'Today’s Panchang', 'Festivals', 'Life Guide', 'Moon sign', 'Numerology', 'Puja & Tools', 'Palm reading', 'Tarot', 'Sign match', 'Kundli matching', 'Doshas', 'Dasha periods']);
  assert.ok(homeCards(app)[0].children[0].innerHTML.startsWith('<svg'));       // an illustration on each card
  assert.equal(homeCard(app, 'Rashiphal').children[3].textContent, 'Daily');
  // Cards show something about the user: the Doshas card says Sade Sati is running; with a chart there is no Kundli nudge.
  assert.equal(homeCard(app, 'Doshas').children[2].textContent, 'Sade Sati: phase 2 of 3 running');
  assert.equal(app.element('my-jathakam').children.length, 3);          // heading, Lagna/Rashi/Nakshatra/Dasha, View full Kundli
  // Typing a question on Home opens the chat and asks it.
  app.element('home-question').value = 'Will I get a job this year?';
  app.element('home-ask').listeners.submit({ preventDefault() {} });
  await settle();
  const pageOf = name => app.element('top').children.find(item => item.id === `page-${name}`);
  assert.equal(pageOf('chat').hidden, false);
  assert.ok(app.element('chat-log').children.some(item => item.textContent === 'Will I get a job this year?'));
  assert.equal(app.element('kundli-views').children.length, 8);   // includes Sudarshana and birth-star timing
  // Upcoming festivals read this month and the next two, and the list shows a row or a "none" line.
  assert.ok(app.requests.filter(r => r.url === '/api/month-calendar').length >= 3);
  assert.ok(app.element('festival-list').children.length > 0);
  assert.equal(app.element('festivals-title').textContent, 'Upcoming festivals');
  homeCard(app, 'Doshas').listeners.click();                  // Doshas card opens the Kundli on the Doshas view
  const page = name => app.element('top').children.find(item => item.id === `page-${name}`);
  assert.equal(page('kundli').hidden, false);
  const cards = app.element('dosha-body').children;
  assert.match(cards[0].children[0].children[1].textContent, /Present/);
  assert.match(cards[0].children[1].textContent, /house 7 from the Lagna/);
  assert.match(cards[1].children[0].children[1].textContent, /phase 2 of 3/);
  assert.match(cards[1].children[1].textContent, /2025.*2032/);
  const contents = node => [node.textContent || '', ...(node.children || []).map(contents)].join(' ');
  const text = cards.map(card => contents(card)).join(' | ');
  assert.match(text, /Kaal Sarp dosha.*Present.*Takshak Kaal Sarp \(Rahu in house 7\).*Naga Panchami/);
  assert.match(text, /Pitra dosha.*Rahu is in the 9th house.*Amavasya/);
  assert.match(text, /Shrapit dosha.*Not present/);
  assert.match(text, /Guru Chandal dosha.*sits with Rahu/);
});

test('Rashiphal life areas: a plain word always goes with the colour, and an older reader gets a flowing paragraph instead of a bullet list', async () => {
  const planetRashis = { Sun: 7, Mars: 4, Mercury: 7, Jupiter: 4, Venus: 7, Saturn: 12, Rahu: 11, Ketu: 5 };
  const young = { ...syntheticBirth, chart: { ...syntheticBirth.chart, input: { birth_datetime: '1995-08-15T06:30:00+05:30' } } };
  const storageYoung = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storageYoung.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const appYoung = boot({ storage: storageYoung, birth: young, dayExtra: { planet_rashis: planetRashis } });
  await settle();
  homeCard(appYoung, 'Rashiphal').listeners.click();
  await settle();
  seeToday(appYoung); await settle();
  appYoung.element('rashi-reading').children.find(item => /rashi-planets-btn/.test(item.className || '')).listeners.click();
  const mineCard = app => app.element('rashi-list').children.find(item => /\bmine\b/.test(item.className));
  const areasOf = card => card.children.find(item => item.className === 'rashi-areas');
  const young1 = areasOf(mineCard(appYoung));
  assert.ok(young1.children.length > 1, 'one line per area for a younger reader');
  assert.match(young1.children[0].children[0].textContent, /\((?:Favorable|Mixed|Needs care)\):/, 'a plain word, not only a colour');

  const old = { ...syntheticBirth, chart: { ...syntheticBirth.chart, input: { birth_datetime: '1960-01-01T06:00:00+05:30' } } };
  const storageOld = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storageOld.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1960-01-01', pob: 'Hyderabad, IN', tob: '06:00' }));
  const appOld = boot({ storage: storageOld, birth: old, dayExtra: { planet_rashis: planetRashis } });
  await settle();
  homeCard(appOld, 'Rashiphal').listeners.click();
  await settle();
  seeToday(appOld); await settle();
  appOld.element('rashi-reading').children.find(item => /rashi-planets-btn/.test(item.className || '')).listeners.click();
  const old1 = areasOf(mineCard(appOld));
  assert.equal(old1.children.length, 1, 'one flowing paragraph for an older reader, not a bullet list');
  assert.match(old1.children[0].textContent, / — (?:Favorable|Mixed|Needs care)\. /);
});

test('with Play Billing on, Home cards for every paid add-on carry a quiet ✨ cue, even before the user opens them', async () => {
  const payments = { provider: 'google_play', products: {
    rashiphal_forecast_7d: { price_rs: 9 }, palm_detailed: { price_rs: 5 }, tarot_detailed: { price_rs: 5 },
    partner_portrait: { price_rs: 3 }, sign_match_full: { price_rs: 3 }, dosha_remedies: { price_rs: 9 }, kundli_complete: { price_rs: 9 },
  } };
  const play = { getProducts: async () => ({ products: [] }), restorePurchases: async () => ({ purchases: [] }) };
  const hasPremiumBadge = card => card.children.some(child => child.className === 'premium-badge');

  const withoutChart = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), payments, capacitor: { Plugins: { PlayBilling: play } } });
  await settle(); await settle();
  for (const title of ['Rashiphal', 'Palm reading', 'Tarot', 'Kundli matching', 'Sign match']) assert.ok(hasPremiumBadge(homeCard(withoutChart, title)), `${title} should hint at its paid add-on`);
  assert.ok(!hasPremiumBadge(homeCard(withoutChart, 'Moon sign')), 'a card with no paid add-on stays plain');
  assert.ok(!hasPremiumBadge(homeCard(withoutChart, 'Doshas')), 'without a Kundli yet, the free Kundli nudge is the only call to action, not a premium cue');

  const chartStorage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  chartStorage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const withChart = boot({ storage: chartStorage, payments, capacitor: { Plugins: { PlayBilling: play } }, birth: syntheticBirth });
  await settle(); await settle();
  assert.ok(hasPremiumBadge(homeCard(withChart, 'Doshas')), 'once a Kundli exists, its paid add-on gets the same cue');
  assert.ok(hasPremiumBadge(homeCard(withChart, 'Dasha periods')));

  const billingOff = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  assert.ok(!hasPremiumBadge(homeCard(billingOff, 'Palm reading')), 'with Play Billing off, no payment cue is shown at all');
});

const seeToday = app => app.element('rashi-reading').children.find(item => /rashi-see-today/.test(item.className || '')).listeners.click();
const rashiPayments = () => ({ provider: 'google_play', products: {
  rashiphal_forecast_7d: { title: 'Personalized 7-day forecast', price_rs: 9 }, rashiphal_forecast_month: { title: 'Personalized monthly forecast', price_rs: 19 } } });
const rashiPlay = (extra = {}) => ({ getProducts: async () => ({ products: [{ productId: 'rashiphal_forecast_7d', formattedPrice: '₹9.00' }, { productId: 'rashiphal_forecast_month', formattedPrice: '₹19.00' }] }),
  restorePurchases: async () => ({ purchases: [] }), ...extra });

test('the complete month guide is free for valued customers with every day and PDF, even under stale payment config', async () => {
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.rashi.v1', '1');
  const monthDay = { date: '2026-12-01', moon_rashi_index: day.moon_rashi[0].index, planet_rashis: { Sun: 8, Mars: 4, Mercury: 7, Jupiter: 4, Venus: 7, Saturn: 12, Rahu: 11, Ketu: 5 },
    tithi_index: day.tithi[0].index, nakshatra_index: day.nakshatra[0].index, timings: day.timings };
  const guideMonth = { ...month, year: 2026, month: 12, today_local_date: '2026-12-01', days: [monthDay, { ...monthDay, date: '2026-12-02' }, { ...monthDay, date: '2026-12-05' }] };
  const payments = { provider: 'google_play', products: { monthly_complete_guide: { price_rs: 70, title: 'Complete Month Guide' } } };
  const app = boot({ storage, month: guideMonth, dayExtra: { today_local_date: '2026-12-01' }, payments, capacitor: { Plugins: { PlayBilling: rashiPlay() } } });
  await settle(); await settle();
  homeCard(app, 'సంపూర్ణ నెలవారీ మార్గదర్శిని').listeners.click(); await settle();
  const report = app.element('top').children.find(item => item.id === 'page-report');
  const contents = node => [node.textContent || '', ...(node.children || []).map(contents)].join(' ');
  assert.equal(report.hidden, false);
  assert.match(contents(report), /₹70/);
  assert.match(contents(report), /విలువైన కస్టమర్/);
  assert.match(contents(report), /ఉచితంగా/);
  assert.match(contents(report), /రాహు/);
  assert.match(contents(report), /మంత్రం/);
  assert.match(contents(report), /పరిహారాలు/);
  assert.doesNotMatch(contents(report), /ఇష్టమైతే/);
  assert.ok(contents(report).includes('PDF'));
  assert.ok(!report.children[0].children.some(item => /guide-unlock|paid-context-ask/.test(item.className || '')), 'no checkout or paid AI promise');
  assert.match(contents(homeCard(app, 'సంపూర్ణ నెలవారీ మార్గదర్శిని')), /₹70 → ఉచితం/);
  const guide = report.children[0].children.find(item => item.className === 'month-guide-days');
  const forecast = guide.children.find(item => item.className === 'month-guide-forecast');
  assert.match(contents(forecast), /ఈ నెల రాశిఫలం/);
  assert.ok(forecast.children.some(item => item.className === 'month-strip'), 'the selected sign gets its monthly day-by-day outlook');
  assert.ok(forecast.children.some(item => item.className === 'rashi-areas'), 'life-area Rashiphal is included in the PDF-ready guide');
  const dailyCards = guide.children.filter(item => /^month-guide-day /.test(item.className || ''));
  assert.equal(dailyCards.length, 3);
  assert.equal(dailyCards[0].open, true, 'today opens immediately');
  const dates = forecast.children.find(item => item.className === 'month-strip').children;
  assert.equal(dates[1].type, 'button');
  assert.match(dates[1].getAttribute('aria-label'), /రోజువారీ వివరాలు/);
  assert.notEqual(dailyCards[1].open, true);
  dates[1].listeners.click();
  assert.equal(dailyCards[1].open, true, 'tapping a month date opens its matching daily details');
  assert.notEqual(contents(dailyCards[0].children[1].children.at(-1)), contents(dailyCards[1].children[1].children.at(-1)), 'the daily action and mantra change with the day');
  assert.match(contents(dailyCards[0]), /ఆంజనేయస్వామి రోజు. గుడికి వెళ్లి 11 ప్రదక్షిణలు/);
  assert.match(contents(dailyCards[1]), /వినాయకుడిని దర్శించుకోండి/);
  assert.match(contents(dailyCards[1]), /వెళ్లలేకపోతే/, 'an at-home alternative appears in the PDF-ready day card');
  assert.match(contents(dailyCards[0]), /ఈ రోజు శాకాహారం తినండి, కోపం తగ్గించుకోండి/);
  assert.match(contents(dailyCards[1]), /నోట్‌బుక్ గానీ పెన్నులు గానీ ఇవ్వండి/);
  assert.match(contents(dailyCards[2]), /నువ్వుల నూనె దీపం పెట్టి/);
  assert.match(contents(dailyCards[2]), /శనైశ్చరాయ నమః 108/);
});

test('free monthly Panchangam popup uses an AI line once per month and opens the guide without checkout', async () => {
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  const line = 'ఈ నెల పంచాంగం ఉచితంగా చూడాలనుకుంటున్నారా? మీ రోజువారీ మంచి సమయాలు, మంత్రాలు, పరిహారాలు చూడండి.';
  const app = boot({ storage, popupTeasers: { status: 'ok', teasers: { monthly_complete_guide_free: [line] } } });
  await settle();
  const openChat = () => { app.element('menu-btn').listeners.click(); app.element('side-list').children[4].listeners.click(); };
  openChat(); await settle();
  assert.ok(app.requests.some(r => r.url === '/api/popup-teasers'), 'AI lines load even when payments are off');
  await new Promise(resolve => setTimeout(resolve, 4100));
  const confirm = () => app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  assert.equal(confirm().children[0].children[1].textContent, line);
  const monthKey = `jyotisha.month-guide-prompt.v2:${dayRequests(app).at(-1).body.date.slice(0, 7)}`;
  assert.equal(storage.getItem(monthKey), '1');
  confirm().children[0].children[2].children[1].listeners.click();
  const report = app.element('top').children.find(item => item.id === 'page-report');
  assert.equal(report.hidden, false);
  assert.match(report.children[0].children.find(item => item.className === 'month-guide-offer').textContent, /ఉచితంగా/);
  openChat(); await settle(); await new Promise(resolve => setTimeout(resolve, 4100));
  assert.ok(!confirm(), 'the same monthly guide does not interrupt again');
});

test('the free monthly Panchangam popup has a Telugu fallback when AI lines are unavailable', async () => {
  const app = boot({ storage: memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  app.element('menu-btn').listeners.click(); app.element('side-list').children[4].listeners.click();
  await new Promise(resolve => setTimeout(resolve, 4100));
  const popup = app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  assert.match(popup.children[0].children[1].textContent, /ఈ నెల పంచాంగం ఉచితంగా/);
});

test('Rashiphal opens on the sign grid with your sign chosen and one "see today" button; today has week and month buttons that lead to the pay screen', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.rashi.v1', '1');
  const app = boot({ storage, payments: rashiPayments(), capacitor: { Plugins: { PlayBilling: rashiPlay() } } });
  await settle(); await settle();
  homeCard(app, 'Rashiphal').listeners.click();
  await settle();
  assert.equal(app.element('rashi-picker').hidden, false);
  assert.equal(app.element('rashi-picker').children[0].className, 'rashi-tile on');
  assert.equal(app.element('rashi-list').children.length, 0, 'the grid screen shows no readings yet');
  assert.equal(app.element('rashi-mode').hidden, true, 'no Day / Week / Month tabs any more');
  seeToday(app);
  await settle();
  assert.equal(app.element('rashi-picker').hidden, true, 'today’s screen replaces the grid');
  assert.equal(app.element('rashi-back').hidden, false);
  assert.match(app.element('rashi-reading').children[0].textContent, /🐏 Aries/);
  const more = app.element('rashi-list').children.at(-1);
  assert.equal(more.className, 'rashi-more');
  assert.equal(more.children[0].textContent, '✨ Want to see further ahead?');
  assert.deepEqual(more.children[1].children.map(b => b.textContent), ['📅 This week · ₹9.00', '🗓️ This month · ₹19.00']);
  more.children[1].children[1].listeners.click();
  await settle();
  const monthCard = app.element('rashi-reading').children[0];
  assert.match(monthCard.className, /rashi-unlock/);
  assert.match(monthCard.children[2].textContent, /this month’s Rashiphal for Aries, pay ₹19.00/);
  assert.match(monthCard.children[3].textContent, /until this month ends/, 'the payment promise matches the monthly access window');
  assert.equal(app.context.window.__jyotishaBack(), true, 'Back steps from the pay screen to today');
  assert.equal(app.element('rashi-list').children.at(-1).className, 'rashi-more');
  app.element('rashi-list').children.at(-1).children[1].children[0].listeners.click();
  await settle();
  const weekCard = app.element('rashi-reading').children[0];
  assert.match(weekCard.children[2].textContent, /this week’s Rashiphal for Aries, pay ₹9.00/);
  assert.match(weekCard.children[3].textContent, /until this week ends/, 'the payment promise matches the weekly access window');
  app.context.window.__jyotishaBack(); app.context.window.__jyotishaBack();
  assert.equal(app.element('rashi-picker').hidden, false, 'and from today back to the grid');
  assert.deepEqual(JSON.parse(storage.getItem('jyotisha.rating.v1')), { completed: 1, lastFeature: 'rashiphal' }, 'finishing today’s reading counts toward the rating prompt');
});

test('turning off a named add-on removes its checkout while other paid products stay available', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.rashi.v1', '1');
  const app = boot({ storage, payments: { provider: 'google_play', products: {
    tarot_detailed: { price_rs: 5, title: 'Detailed Tarot' },
  } }, capacitor: { Plugins: { PlayBilling: rashiPlay() } } });
  await settle(); await settle();
  homeCard(app, 'Rashiphal').listeners.click(); await settle(); seeToday(app); await settle();
  app.element('rashi-list').children.at(-1).children[1].children[0].listeners.click(); await settle();
  assert.ok(!app.element('rashi-reading').children.some(item => /rashi-unlock/.test(item.className || '')), 'weekly reading opens without a payment prompt');
  assert.ok(!app.requests.some(item => item.url === '/api/payment/create-order'));
});

test('an admin-disabled detailed Kundli uses a rewarded ad instead of a payment', async () => {
  const ad = fakeRewardedAdMob();
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth, appAds: rewardedConfig,
    payments: { provider: 'google_play', products: { tarot_detailed: { price_rs: 5 } } },
    capacitor: { Plugins: { AdMob: ad.plugin, PlayBilling: rashiPlay() } } });
  await settle(); await settle();
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'Jathakam').listeners.click();
  app.element('kundli-menu').children[7].listeners.click();
  const offer = app.element('kundli-report').children.find(item => item.className === 'premium-offer');
  assert.ok(offer && offer.children[0].textContent.includes('ad'));
  offer.children[0].listeners.click();
  await earnReward(ad);
  assert.ok(!app.element('kundli-report').children.some(item => item.className === 'premium-offer'), 'the ad opens the report without a payment offer');
  assert.ok(app.element('kundli-report').children.length >= 4);
  assert.ok(!app.requests.some(item => item.url === '/api/payment/create-order'));
});

test('weekly and monthly Rashiphal payments stay open only for their calendar content window', async () => {
  const weeklyStorage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  weeklyStorage.setItem('jyotisha.rashi.v1', '1');
  const weekly = boot({ storage: weeklyStorage, payments: rashiPayments(), capacitor: { Plugins: { PlayBilling: rashiPlay() } } });
  await settle(); await settle();
  const selectedDate = weekly.requests.filter(request => request.url === '/api/day-panchang').at(-1).body.date;
  const monday = new Date(`${selectedDate}T12:00:00Z`); monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const weekStart = monday.toISOString().slice(0, 10);
  // Old releases saved the selected date. It must migrate into this Monday-Sunday edition without charging again.
  weeklyStorage.setItem(`jyotisha.play.v1:rashiphal_forecast_7d:${selectedDate}-1`, '1');
  homeCard(weekly, 'Rashiphal').listeners.click(); await settle(); seeToday(weekly); await settle();
  weekly.element('rashi-list').children.at(-1).children[1].children[0].listeners.click(); await settle();
  assert.ok(!weekly.element('rashi-reading').children.some(item => /rashi-unlock/.test(item.className || '')), 'the paid week opens on every day in the same edition');
  assert.equal(weeklyStorage.getItem(`jyotisha.play.v1:rashiphal_forecast_7d:${weekStart}-1`), '1', 'the old day key is migrated to the Monday key');
  weekly.element('rashi-next').listeners.click(); await settle(); await settle();
  assert.ok(weekly.element('rashi-reading').children.some(item => /rashi-unlock/.test(item.className || '')), 'the next Monday-Sunday edition asks for a new payment');
  weekly.element('rashi-prev').listeners.click(); await settle(); await settle();
  assert.ok(!weekly.element('rashi-reading').children.some(item => /rashi-unlock/.test(item.className || '')), 'going back to the paid week remains open');

  const monthlyStorage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  monthlyStorage.setItem('jyotisha.rashi.v1', '1');
  const monthly = boot({ storage: monthlyStorage, payments: rashiPayments(), capacitor: { Plugins: { PlayBilling: rashiPlay() } } });
  await settle(); await settle();
  const selectedMonth = monthly.requests.filter(request => request.url === '/api/day-panchang').at(-1).body.date.slice(0, 7);
  monthlyStorage.setItem(`jyotisha.play.v1:rashiphal_forecast_month:${selectedMonth}-1`, '1');
  homeCard(monthly, 'Rashiphal').listeners.click(); await settle(); seeToday(monthly); await settle();
  monthly.element('rashi-list').children.at(-1).children[1].children[1].listeners.click(); await settle();
  assert.ok(!monthly.element('rashi-reading').children.some(item => /rashi-unlock/.test(item.className || '')), 'the paid calendar month opens without asking again');
  monthly.element('rashi-next').listeners.click(); await settle(); await settle();
  assert.ok(monthly.element('rashi-reading').children.some(item => /rashi-unlock/.test(item.className || '')), 'the next calendar month asks for a new payment');
  monthly.element('rashi-prev').listeners.click(); await settle(); await settle();
  assert.ok(!monthly.element('rashi-reading').children.some(item => /rashi-unlock/.test(item.className || '')), 'going back to the paid month remains open');
});

test('the weekly Rashiphal pop-up appears once per edition; dismissing it leaves the weekly button available', async () => {
  const bought = [];
  const play = rashiPlay({ purchase: async input => { bought.push(input.productId); return { purchaseToken: 'tok-week-flow', products: [input.productId] }; }, completePurchase: async input => input });
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.rashi.v1', '1');
  const app = boot({ storage, payments: rashiPayments(), capacitor: { Plugins: { PlayBilling: play } }, playVerify: { status: 'ok' } });
  await settle(); await settle();
  homeCard(app, 'Rashiphal').listeners.click();
  await settle();
  const confirm = () => app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  await new Promise(resolve => setTimeout(resolve, 4100));
  assert.ok(!confirm(), 'the grid alone never pops up');
  seeToday(app); await settle();
  assert.ok(!confirm(), 'not instantly');
  await new Promise(resolve => setTimeout(resolve, 4100));
  let popup = confirm();
  assert.ok(popup, 'after four seconds on today’s reading');
  const [, text, actions] = popup.children[0].children;
  assert.match(text.textContent, /Aries/);
  assert.ok(app.requests.some(r => r.url === '/api/rashiphal-teasers'));
  assert.deepEqual(actions.children.map(b => b.textContent), ['No', 'Yes']);
  actions.children[0].listeners.click();
  assert.ok(!confirm(), 'No just closes it');
  assert.equal(app.element('rashi-list').children.at(-1).className, 'rashi-more', 'and stays on today');
  const shownDate = new Date(`${dayRequests(app).at(-1).body.date}T12:00:00Z`);
  shownDate.setUTCDate(shownDate.getUTCDate() - ((shownDate.getUTCDay() + 6) % 7));
  assert.equal(storage.getItem(`jyotisha.rashi-popup.v1:week:${shownDate.toISOString().slice(0, 10)}-1`), '1', 'the edition is remembered across app launches');
  app.context.window.__jyotishaBack(); seeToday(app); await settle();
  await new Promise(resolve => setTimeout(resolve, 4100));
  assert.ok(!confirm(), 'does not ask again on the next visit');
  app.element('rashi-list').children.at(-1).children[1].children[0].listeners.click();
  await settle();
  const pay = app.element('rashi-reading').children[0].children.find(item => /rashi-pay/.test(item.className));
  assert.equal(pay.textContent, 'Pay ₹9.00');
  pay.listeners.click();
  for (let n = 0; n < 6; n += 1) await settle();
  assert.deepEqual(bought, ['rashiphal_forecast_7d']);
  assert.ok(!app.element('rashi-reading').children.some(item => /rashi-unlock/.test(item.className || '')), 'once paid the pay screen is gone and the week opens');
});

test('the one weekly pop-up uses today’s AI-written line for the sign', async () => {
  const lines = ['🌟 Aries, your week hides two golden days. Want to know which?', '🪔 A remedy could make this week glow, Aries. Curious?', '💫 Aries, love and luck line up this week. Peek inside?'];
  const teasers = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i + 1), i === 0 ? lines : ['Other sign line, long enough to pass.']]));
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.rashi.v1', '1');
  const app = boot({ storage, payments: rashiPayments(), capacitor: { Plugins: { PlayBilling: rashiPlay() } }, rashiTeasers: { status: 'ok', teasers } });
  await settle(); await settle();
  homeCard(app, 'Rashiphal').listeners.click();
  await settle();
  const confirm = () => app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  seeToday(app); await settle();
  await new Promise(resolve => setTimeout(resolve, 4100));
  const popup = confirm();
  assert.ok(popup);
  assert.ok(lines.includes(popup.children[0].children[1].textContent), 'the line comes from the AI batch for Aries');
});

test('the monthly Rashiphal prompt also appears only once for its sign and calendar month', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.rashi.v1', '1');
  const app = boot({ storage, payments: rashiPayments(), capacitor: { Plugins: { PlayBilling: rashiPlay() } } });
  await settle(); await settle();
  const selected = new Date(`${dayRequests(app).at(-1).body.date}T12:00:00Z`);
  selected.setUTCDate(selected.getUTCDate() - ((selected.getUTCDay() + 6) % 7));
  storage.setItem(`jyotisha.play.v1:rashiphal_forecast_7d:${selected.toISOString().slice(0, 10)}-1`, '1');
  homeCard(app, 'Rashiphal').listeners.click(); await settle(); seeToday(app); await settle();
  const confirm = () => app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  await new Promise(resolve => setTimeout(resolve, 4100));
  assert.ok(confirm(), 'the month can be offered after the week is open');
  assert.equal(storage.getItem(`jyotisha.rashi-popup.v1:month:${dayRequests(app).at(-1).body.date.slice(0, 7)}-1`), '1');
  confirm().children[0].children[2].children[0].listeners.click();
  app.context.window.__jyotishaBack(); seeToday(app); await settle();
  await new Promise(resolve => setTimeout(resolve, 4100));
  assert.ok(!confirm(), 'the same month is not prompted again');
});

test('Palm: free shows 2-3 lines per section and a locked Remedies tab; paid shows the detailed text plus mounts and remedies', async () => {
  const short = { heart: 'Short heart.', head: 'Short head.', life: 'Short life.', fate: 'Short fate.', summary: 'Short summary.' };
  const reading = { heart: 'Detailed heart.', head: 'Detailed head.', life: 'Detailed life.', fate: 'Detailed fate.', summary: 'Detailed summary.', short,
    mounts: 'Your Venus mount is full.', remedies: ['Light a lamp on Mondays.', 'Give water to birds each morning.'] };
  const payments = { provider: 'google_play', products: { palm_detailed: { title: 'Detailed palm guidance', price_rs: 5 } } };
  const play = { getProducts: async () => ({ products: [{ productId: 'palm_detailed', formattedPrice: '₹5.00' }] }), purchase: async () => ({ purchaseToken: 'token-palm-tabs' }), completePurchase: async () => true };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), payments, capacitor: { Plugins: { PlayBilling: play } }, palm: { status: 'ok', reading } });
  await settle(); await settle();
  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  app.element('palmread').children.find(item => item.className === 'palm-scan').listeners.click();
  inputs[0].files = [{ name: 'palm.jpg' }];
  await inputs[0].listeners.change(); await settle(); await settle();
  const tabs = () => app.element('palmread').children.find(item => item.className === 'tabs-line').children;
  const panels = () => app.element('palmread').children.filter(item => item.className === 'palm-panel');
  assert.deepEqual(tabs().map(tab => tab.textContent), ['Palm', 'Love', 'Career', 'Remedies']);
  assert.deepEqual(tabs().map(tab => tab.className), ['on', '', '', 'locked'], 'free: every section, only Remedies locked');
  assert.equal(panels()[1].children[0].children[1].textContent, 'Short heart.', 'free: the 2-3 sentence version');
  tabs()[3].listeners.click();                                                     // the locked tab takes you to the offer
  const offer = app.element('palmread').children.find(item => item.className === 'premium-offer');
  offer.children[offer.children.length - 1].listeners.click();
  await settle(); await settle();
  assert.deepEqual(tabs().map(tab => tab.className).slice(1), ['', '', ''], 'paid: all four open');
  assert.equal(panels()[1].children[0].children[1].textContent, 'Detailed heart.', 'paid: the detailed version');
  const last = panels()[3].children;
  assert.match(last[0].children[0].textContent, /Mounts of your palm/);
  assert.match(last[1].children[0].textContent, /Remedies for you/);
  assert.equal(last[1].children[1].tag, 'ol', 'detailed palm guidance is shown as numbered steps');
  assert.deepEqual(last[1].children[1].children.map(item => item.textContent), ['Light a lamp on Mondays.', 'Give water to birds each morning.']);
});

test('a paid detailed result covers its own Ask AI question, while an unrelated Chat question still uses the 10-question quota', async () => {
  const reading = { heart: 'Detailed heart.', head: 'Detailed head.', life: 'Detailed life.', fate: 'Detailed fate.', summary: 'Detailed summary.',
    mounts: 'Your Venus mount is full.', remedies: ['Keep a calm morning routine.'] };
  const bought = [];
  const payments = { provider: 'google_play', products: {
    palm_detailed: { title: 'Detailed palm guidance', price_rs: 5 },
    ai_questions_5: { title: '10 additional AI questions', price_rs: 9 },
  } };
  const play = {
    getProducts: async () => ({ products: [{ productId: 'palm_detailed', formattedPrice: '₹5.00' }, { productId: 'ai_questions_5', formattedPrice: '₹9.00' }] }),
    purchase: async input => { bought.push(input.productId); return { purchaseToken: `token-${input.productId}-${bought.length}`, products: [input.productId] }; },
    completePurchase: async () => true,
    restorePurchases: async () => ({ purchases: [] }),
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, payments, capacitor: { Plugins: { PlayBilling: play } }, assistant: true, palm: { status: 'ok', reading }, playVerify: { status: 'ok' } });
  await settle(); await settle();
  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  app.element('palmread').children.find(item => item.className === 'palm-scan').listeners.click();
  inputs[0].files = [{ name: 'palm.jpg' }];
  await inputs[0].listeners.change(); await settle(); await settle();
  const offer = app.element('palmread').children.find(item => item.className === 'premium-offer');
  offer.children[offer.children.length - 1].listeners.click();
  await settle(); await settle();
  assert.deepEqual(bought, ['palm_detailed']);

  const today = new Date(), todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  storage.setItem('jyotisha.chatquota.v1', JSON.stringify({ date: todayIso, used: 13, bonus: 10 }));
  { const id = storage.getItem('jyotisha.device.v1') || 'phone-under-test-0001'; storage.setItem('jyotisha.device.v1', id);
    app.setup.serverQuota = { rows: { [id]: { free: 5, credits: 0, carried: true, grants: [] } } }; }   // the server: none left today
  const actions = app.element('palmread').children.find(item => item.className === 'tarot-actions');
  actions.children.find(item => /rashi-ask/.test(item.className || '')).listeners.click();
  await settle(); await settle();
  assert.deepEqual(bought, ['palm_detailed'], 'Ask AI about the purchased palm result does not buy or consume another question pack');
  assert.ok(app.requests.some(request => request.url === '/api/ask' && request.body.facts.some(fact => /completed palm scan/i.test(fact))), 'the answer uses the purchased palm result');

  await typeInChat(app, 'What does my fate line say?'); await settle(); await settle();
  assert.deepEqual(bought, ['palm_detailed'], 'a follow-up specifically about the paid palm result remains covered');
  assert.match(app.requests.filter(request => request.url === '/api/ask').at(-1).body.question, /fate line/i);

  await typeInChat(app, 'What should I cook for dinner?'); await settle(); await settle();
  assert.deepEqual(bought, ['palm_detailed'], 'a different general topic needs questions: the offer is shown, nothing bought by itself');
  await unlockQuestionsInChat(app);
  assert.deepEqual(bought, ['palm_detailed', 'ai_questions_5'], 'tapping Unlock buys the normal ten-question pack');
});

test('the same engagement pop-up pattern nudges toward the paid detailed Palm reading while someone is reading their result', async () => {
  const reading = { heart: 'H.', head: 'He.', life: 'L.', fate: 'F.', summary: 'S.' };
  const payments = { provider: 'google_play', products: { palm_detailed: { title: 'Detailed palm guidance', price_rs: 5 } } };
  const play = { getProducts: async () => ({ products: [{ productId: 'palm_detailed', formattedPrice: '₹5.00' }] }), purchase: async () => ({ purchaseToken: 'token-palm-tease' }), completePurchase: async () => true };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, payments, capacitor: { Plugins: { PlayBilling: play } }, palm: { status: 'ok', reading } });
  await settle(); await settle();
  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  app.element('palmread').children.find(item => item.className === 'palm-scan').listeners.click();
  inputs[0].files = [{ name: 'palm.jpg' }];
  await inputs[0].listeners.change(); await settle(); await settle();
  assert.ok(app.element('palmread').children.some(item => item.className === 'premium-offer'), 'the static offer is there, same as before');
  assert.ok(!app.context.document.body.children.some(item => /engagement-confirm/.test(item.className || '')), 'not yet: the dwell time has not passed');
  await new Promise(resolve => setTimeout(resolve, 4100));
  const popup = app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  assert.ok(popup, 'after a few seconds of reading the palm result, the pop-up appears');
  assert.match(popup.children[0].children[1].textContent, /lines|palm/i);   // one of the rotating lines for this add-on
  popup.children[0].children[2].children[1].listeners.click();   // Yes: to the offer, no money talk in the pop-up
  { const offer = app.element('palmread').children.find(item => item.className === 'premium-offer'); assert.ok(offer, 'Yes brought the user to the offer'); offer.children[offer.children.length - 1].listeners.click(); }   // the price and Pay are there
  await settle(); await settle();
  assert.ok(app.requests.some(r => r.url === '/api/play-purchase/verify' && r.body.product_id === 'palm_detailed'));
  assert.ok(!app.element('palmread').children.some(item => item.className === 'premium-offer'), 'bought: the offer is gone and the full reading shows');
});

test('the engagement pop-up also nudges toward the detailed Tarot reading while someone is looking at their draw', async () => {
  const reading = { past: 'Past text.', present: 'Present text.', future: 'Future text.', advice: 'Advice text.' };
  const payments = { provider: 'google_play', products: { tarot_detailed: { title: 'Detailed Tarot interpretation', price_rs: 5 } } };
  const play = { getProducts: async () => ({ products: [{ productId: 'tarot_detailed', formattedPrice: '₹5.00' }] }), purchase: async () => ({ purchaseToken: 'token-tarot-tease' }), completePurchase: async () => true };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, payments, capacitor: { Plugins: { PlayBilling: play } }, tarot: { status: 'ok', reading } });
  await settle(); await settle();
  homeCard(app, 'Tarot').listeners.click();
  app.element('tarot').children[2].children[1].listeners.click();   // Career
  for (const n of [2, 5, 9]) app.element('tarot').children.find(item => item.className === 'tarot-spread').children[n].listeners.click();
  await settle();
  assert.ok(app.element('tarot').children.some(item => item.className === 'premium-offer'), 'the static offer is there, same as before');
  assert.ok(!app.context.document.body.children.some(item => /engagement-confirm/.test(item.className || '')), 'not yet: the dwell time has not passed');
  await new Promise(resolve => setTimeout(resolve, 4100));
  const popup = app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  assert.ok(popup, 'after a few seconds of looking at the draw, the pop-up appears');
  assert.match(popup.children[0].children[1].textContent, /cards|spread/i);   // one of the rotating lines for this add-on
  popup.children[0].children[2].children[1].listeners.click();   // Yes
  { const offer = app.element('tarot').children.find(item => item.className === 'premium-offer'); assert.ok(offer, 'Yes brought the user to the offer'); offer.children[offer.children.length - 1].listeners.click(); }   // the price and Pay are there
  await settle(); await settle();
  assert.ok(app.requests.some(r => r.url === '/api/play-purchase/verify' && r.body.product_id === 'tarot_detailed'));
  assert.ok(!app.element('tarot').children.some(item => item.className === 'premium-offer'), 'bought: the offer is gone and the full reading shows');
});

test('a payment made earlier today, before day passes existed, opens that card for the rest of today', async () => {
  const reading = { past: 'Past text.', present: 'Present text.', future: 'Future text.', advice: 'Advice text.' };
  const payments = { provider: 'google_play', products: { tarot_detailed: { title: 'Detailed Tarot interpretation', price_rs: 5 } } };
  let charged = 0;
  const play = { getProducts: async () => ({ products: [] }), purchase: async () => { charged += 1; return { purchaseToken: 't' }; }, completePurchase: async () => true };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  storage.setItem(`jyotisha.play.v1:tarot_detailed:${today}-love-3u-7r-9u`, '1');   // bought this morning, the old way
  const keys = () => ['jyotisha.settings.v1', `jyotisha.play.v1:tarot_detailed:${today}-love-3u-7r-9u`];
  Object.assign(storage, { get length() { return keys().length; }, key: i => keys()[i] });
  const app = boot({ storage, payments, capacitor: { Plugins: { PlayBilling: play } }, tarot: { status: 'ok', reading } });
  await settle(); await settle();
  homeCard(app, 'Tarot').listeners.click();
  app.element('tarot').children[2].children[1].listeners.click();
  for (const n of [2, 5, 9]) app.element('tarot').children.find(item => item.className === 'tarot-spread').children[n].listeners.click();
  await settle(); await settle();
  assert.ok(!app.element('tarot').children.some(item => item.className === 'premium-offer'), 'a new draw is open');
  assert.equal(storage.getItem('jyotisha.daypass.v1:tarot_detailed'), today);
  assert.equal(charged, 0);
});

test('on the day day passes arrived, an older undated purchase (a sign match) also opens its card for that day', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.play.v1:sign_match_full:1-5', '1');
  const keys = () => ['jyotisha.settings.v1', 'jyotisha.play.v1:sign_match_full:1-5'];
  Object.assign(storage, { get length() { return keys().length; }, key: i => keys()[i] });
  const RealDate = Date;
  class LaunchDate extends RealDate { constructor(...args) { super(...(args.length ? args : [2026, 11, 1, 18, 0])); } static now() { return new RealDate(2026, 11, 1, 18, 0).getTime(); } }
  global.Date = LaunchDate;
  try {
    const app = boot({ storage, payments: { provider: 'google_play', products: { sign_match_full: { price_rs: 3 } } }, capacitor: { Plugins: { PlayBilling: { getProducts: async () => ({ products: [] }) } } } });
    void app;
  } finally { global.Date = RealDate; }
  assert.equal(storage.getItem('jyotisha.daypass.v1:sign_match_full'), '2026-12-01');
});

test('one payment opens a card for the whole day: a second Tarot draw the same day is open without paying again', async () => {
  const reading = { past: 'Past text.', present: 'Present text.', future: 'Future text.', advice: 'Advice text.' };
  const payments = { provider: 'google_play', products: { tarot_detailed: { title: 'Detailed Tarot interpretation', price_rs: 5 } } };
  let charged = 0;
  const play = { getProducts: async () => ({ products: [{ productId: 'tarot_detailed', formattedPrice: '₹5.00' }] }), purchase: async () => { charged += 1; return { purchaseToken: `token-day-${charged}` }; }, completePurchase: async () => true };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, payments, capacitor: { Plugins: { PlayBilling: play } }, tarot: { status: 'ok', reading } });
  await settle(); await settle();
  const draw = async (topic, picks) => {
    homeCard(app, 'Tarot').listeners.click();
    app.element('tarot').children[2].children[topic].listeners.click();
    for (const n of picks) app.element('tarot').children.find(item => item.className === 'tarot-spread').children[n].listeners.click();
    await settle(); await settle();
  };
  await draw(1, [2, 5, 9]);
  const offer = app.element('tarot').children.find(item => item.className === 'premium-offer');
  assert.match(offer.children[1].textContent, /all day today/, 'the offer says it opens for the whole day');
  offer.children[offer.children.length - 1].listeners.click();
  for (let n = 0; n < 4; n += 1) await settle();
  assert.equal(charged, 1);
  assert.ok(!app.element('tarot').children.some(item => item.className === 'premium-offer'), 'bought: open');
  const again = app.element('tarot').children.find(item => /again/i.test(item.className || '') || (item.className === 'tarot-actions'));
  again.children[again.children.length - 1].listeners.click();   // ↻ draw again
  await draw(0, [1, 4, 7]);
  assert.ok(!app.element('tarot').children.some(item => item.className === 'premium-offer'), 'a new draw the same day: no offer, the full reading is open');
  assert.ok(app.element('tarot').children.some(item => /advice/.test(item.className || '')), 'with the detailed guidance');
  assert.equal(charged, 1, 'and nothing charged again');
});

test('paid add-ons are clearly more than the free view: Sign match free shows the scores, paid adds the AI explanation and remedies', async () => {
  const payments = { provider: 'google_play', products: { sign_match_full: { title: 'Full sign compatibility explanation', price_rs: 3 } } };
  const play = { getProducts: async () => ({ products: [{ productId: 'sign_match_full', formattedPrice: '₹3.00' }] }), purchase: async () => ({ purchaseToken: 'token-signmatch-report' }), completePurchase: async () => true };
  const paidReport = { status: 'ok', report: { sections: [{ title: 'Overall match', text: 'A warm pairing.' }, { title: 'Communication', text: 'Talk often.', remedy: 'Share one meal a day without phones.' }, { title: 'Family life', text: 'Shared values.' }], remedies: ['Light a lamp together on Fridays.'] } };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const setup = { storage, payments, capacitor: { Plugins: { PlayBilling: play } }, paidReport };
  const app = boot(setup);
  await settle(); await settle();
  homeCard(app, 'Sign match').listeners.click();
  const page = () => app.element('signmatch').children;
  const tiles = () => page().find(item => item.className === 'moon-pick').children;
  tiles()[0].listeners.click(); tiles()[7].listeners.click();
  page().find(item => /palm-scan/.test(item.className)).listeners.click();
  await settle();
  const result = () => page().find(item => item.className === 'sm-result').children;
  assert.ok(result().filter(item => item.className === 'sm-row').length === 2, 'free: verdict plus both scores (at least three lines)');
  assert.ok(!result().some(item => item.className === 'paid-report'), 'free: no explanation yet');
  const offer = page().find(item => item.className === 'premium-offer');
  offer.children[offer.children.length - 1].listeners.click();
  for (let n = 0; n < 4; n += 1) await settle();
  const report = result().find(item => item.className === 'paid-report');
  assert.ok(report, 'paid: the detailed explanation');
  const texts = report.children.map(item => item.textContent);
  for (const part of ['Overall match', 'A warm pairing.', 'Communication', 'Family life', '🪔 Remedies for you']) assert.ok(texts.includes(part), part);
  assert.equal(report.children[texts.indexOf('Talk often.') + 1].textContent, '🪔 Share one meal a day without phones.', 'a section’s own remedy or tip sits right under it');
  const remedies = report.children.find(item => item.className === 'palm-remedies');
  assert.equal(remedies.children[0].textContent, 'Light a lamp together on Fridays.');
  const download = report.children.find(item => /paid-download/.test(item.className || ''));
  assert.equal(download.textContent, '📄 Download PDF', 'bought: the explanation can be downloaded as a PDF');
  assert.match(download.className, /cute-btn/);
  assert.ok(report.children.some(item => /paid-context-ask/.test(item.className || '')), 'bought: the detailed result can be discussed with AI without another question-pack charge');
  download.listeners.click();
  const sheet = app.context.document.body.children.find(item => item.id === 'print-root');
  assert.ok(sheet, 'Download PDF opens the print sheet');
  assert.match(sheet.children[0].children[0].textContent, /^💞 .+ \+ .+$/, 'titled with the two signs');
  assert.ok(sheet.children[0].children[1].children.length > 0, 'with the result in it');
  assert.match(sheet.children[0].className, /paper/, 'printed on white paper');
  assert.ok(app.requests.some(r => r.url === '/api/paid-report' && r.body.kind === 'sign_match_full' && r.body.facts.some(fact => /Aries/.test(fact))));
});

test('the engagement pop-up also nudges toward the full Sign match while someone is looking at their result', async () => {
  const payments = { provider: 'google_play', products: { sign_match_full: { title: 'Full sign compatibility explanation', price_rs: 3 } } };
  const play = { getProducts: async () => ({ products: [{ productId: 'sign_match_full', formattedPrice: '₹3.00' }] }), purchase: async () => ({ purchaseToken: 'token-signmatch-tease' }), completePurchase: async () => true };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, payments, capacitor: { Plugins: { PlayBilling: play } } });
  await settle(); await settle();
  homeCard(app, 'Sign match').listeners.click();
  const page = () => app.element('signmatch').children;
  const tiles = () => page().find(item => item.className === 'moon-pick').children;
  tiles()[0].listeners.click(); tiles()[7].listeners.click();
  page().find(item => /palm-scan/.test(item.className)).listeners.click();
  await settle();
  assert.ok(page().some(item => item.className === 'sm-result'));
  assert.ok(page().some(item => item.className === 'premium-offer'), 'the static offer is there, same as before');
  assert.ok(!app.context.document.body.children.some(item => /engagement-confirm/.test(item.className || '')), 'not yet: the dwell time has not passed');
  await new Promise(resolve => setTimeout(resolve, 4100));
  const popup = app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  assert.ok(popup, 'after a few seconds of looking at the result, the pop-up appears');
  assert.match(popup.children[0].children[1].textContent, /signs|pair/i);   // one of the rotating lines for this add-on
  popup.children[0].children[2].children[1].listeners.click();   // Yes
  { const offer = page().find(item => item.className === 'premium-offer'); assert.ok(offer, 'Yes brought the user to the offer'); offer.children[offer.children.length - 1].listeners.click(); }   // the price and Pay are there
  await settle(); await settle();
  assert.ok(app.requests.some(r => r.url === '/api/play-purchase/verify' && r.body.product_id === 'sign_match_full'));
  assert.ok(!page().some(item => item.className === 'premium-offer'), 'bought: the offer is gone and the full score shows');
});

test('the engagement pop-up also nudges toward detailed dosha remedies while someone is on that Kundli tab', async () => {
  const doshas = { kuja: { present: true, from_lagna: true, from_moon: false, house_from_lagna: 7, house_from_moon: 3, reduced: false },
    saturn: { sade_sati: { active: false, phase: null, current: null, next: null }, ashtama_shani: { active: false, current: null, next: null }, ardhashtama_shani: { active: false, current: null, next: null } } };
  const birth = { ...syntheticBirth, details: { ...(syntheticBirth.details || {}), doshas } };
  const payments = { provider: 'google_play', products: { dosha_remedies: { title: 'Doshas & detailed remedies', price_rs: 9 } } };
  const play = { getProducts: async () => ({ products: [{ productId: 'dosha_remedies', formattedPrice: '₹9.00' }] }), purchase: async () => ({ purchaseToken: 'token-dosha-tease' }), completePurchase: async () => true };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, payments, capacitor: { Plugins: { PlayBilling: play } }, birth });
  await settle(); await settle();
  homeCard(app, 'Doshas').listeners.click();
  await settle();
  const remediesOffer = () => app.element('dosha-body').children.find(item => item.className === 'premium-offer' && /detailed remedies/.test(item.children[0].textContent));
  assert.ok(remediesOffer(), 'the static offer is there, same as before');
  assert.ok(!app.context.document.body.children.some(item => /engagement-confirm/.test(item.className || '')), 'not yet: the dwell time has not passed');
  await new Promise(resolve => setTimeout(resolve, 4100));
  const popup = app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  assert.ok(popup, 'after a few seconds on the Doshas tab, the pop-up appears');
  assert.match(popup.children[0].children[1].textContent, /dosha/i);   // one of the rotating lines for this add-on
  popup.children[0].children[2].children[1].listeners.click();   // Yes
  { const offer = remediesOffer(); assert.ok(offer, 'Yes brought the user to the offer'); offer.children[offer.children.length - 1].listeners.click(); }   // the price and Pay are there
  await settle(); await settle();
  assert.ok(app.requests.some(r => r.url === '/api/play-purchase/verify' && r.body.product_id === 'dosha_remedies'));
  assert.ok(!remediesOffer(), 'bought: the remedies offer is gone');
});

test('paid AI questions are kept until used: questions bought yesterday still answer today, without a payment', async () => {
  let charged = 0;
  const payments = { provider: 'google_play', products: { ai_questions_5: { title: '10 additional AI questions', price_rs: 9 } } };
  const play = { getProducts: async () => ({ products: [] }), purchase: async input => { charged += 1; return { purchaseToken: `tok-${charged}`, products: [input.productId] }; }, completePurchase: async () => true, restorePurchases: async () => ({ purchases: [] }) };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  storage.setItem('jyotisha.chatquota.v1', JSON.stringify({ date: '2020-01-01', used: 9, bonus: 10 }));   // older phone count: 6 paid questions still left
  const app = boot({ storage, payments, capacitor: { Plugins: { PlayBilling: play } }, assistant: true, birth: syntheticBirth });
  await settle(); await settle();
  for (const q of ['How is my week?', 'Money?', 'Health?', 'Work?', 'Family?']) { await typeInChat(app, q); await settle(); }   // today's 5 free
  const note = app.element('chat-log').children.filter(item => /questions-left/.test(item.className || '')).at(-1);
  assert.equal(note.textContent, '💬 6 questions left', 'each answer says what is left');
  for (let n = 0; n < 6; n += 1) { await typeInChat(app, `Paid ${n}?`); await settle(); }   // yesterday's 6 paid ones
  assert.equal(charged, 0, 'no payment while paid questions remain');
  assert.equal(app.requests.filter(r => r.url === '/api/ask').length, 11);
  await typeInChat(app, 'Another?'); await settle();
  assert.equal(charged, 0, 'out of questions: the offer is shown, payment does not open by itself');
  assert.equal(app.requests.filter(r => r.url === '/api/ask').length, 12, 'the server said none are left');
  assert.match(app.element('chat-log').children.filter(item => /assistant/.test(item.className || '')).at(-1).textContent, /used today’s 5 free questions/, 'no unrelated offline answer instead');
  assert.ok(app.element('chat-log').children.some(item => /premium-offer/.test(item.className || '')));
});

test('AI chat has one price only: a 7-day plan uses a question (no separate payment), 5 free a day, one payment gives 7 questions', async () => {
  let charged = 0;
  const payments = { provider: 'google_play', products: { ai_questions_5: { title: '10 additional AI questions', price_rs: 9 }, ai_action_plan_7d: { title: 'Personalized 7-day action plan', price_rs: 9 } } };
  const play = { getProducts: async () => ({ products: [] }), purchase: async input => { charged += 1; return { purchaseToken: `tok-q-${charged}`, products: [input.productId] }; }, completePurchase: async () => true, restorePurchases: async () => ({ purchases: [] }) };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, payments, capacitor: { Plugins: { PlayBilling: play } }, assistant: true, birth: syntheticBirth });
  await settle(); await settle();
  await typeInChat(app, 'How is my week?'); await settle();
  const log = () => app.element('chat-log').children;
  assert.ok(!log().some(item => /premium-offer/.test(item.className || '')), 'no separate paid offer for a plan in chat');
  const planRow = log().filter(item => item.className === 'chat-plan-row').at(-1);
  assert.equal(planRow.children[0].textContent, '🗓️ Make a 7-day plan');
  await planRow.children[0].listeners.click(); await settle(); await settle();
  assert.equal(charged, 0, 'the plan just used a free question');
  assert.ok(log().some(item => item.children && item.children[0] && item.children[0].children && item.children[0].children[0] && item.children[0].children[0].textContent === '✨ 7-day action plan'), 'the plan is shown');
  for (const q of ['And money?', 'And work?', 'And family?']) { await typeInChat(app, q); await settle(); }   // free 3, 4 and 5
  assert.equal(charged, 0);
  await typeInChat(app, 'And health?'); await settle(); await settle(); // 6th: no payment opens by itself
  assert.equal(charged, 0, 'out of free questions: not sent to payment on its own');
  assert.match(log().filter(item => /assistant/.test(item.className || '')).at(-1).textContent, /used today’s 5 free questions/);
  await unlockQuestionsInChat(app);                                     // taps Unlock: pays once, gets 7, this one answered
  assert.equal(charged, 1);
  assert.match(app.requests.filter(r => r.url === '/api/ask').at(-1).body.question, /And health/);
  for (let n = 0; n < 6; n += 1) { await typeInChat(app, `More ${n}?`); await settle(); }
  assert.equal(charged, 1, 'all seven paid questions used without paying again');
  await typeInChat(app, 'One more?'); await settle(); await settle();
  assert.equal(charged, 1);
  await unlockQuestionsInChat(app);
  assert.equal(charged, 2, 'after the seven, the next payment');
  assert.ok(!app.requests.some(r => r.url === '/api/play-purchase/verify' && r.body.product_id === 'ai_action_plan_7d'), 'the plan was never sold in chat');
});

test('whenever Kundli is opened, even straight into the chart, a curious pop-up comes after a few seconds', async () => {
  const lines = ['🔮 Curious what your chart says about the years ahead?'];
  const payments = { provider: 'google_play', products: { kundli_complete: { title: 'Detailed Kundli report (PDF)', price_rs: 9 } } };
  const play = { getProducts: async () => ({ products: [{ productId: 'kundli_complete', formattedPrice: '₹9.00' }] }), restorePurchases: async () => ({ purchases: [] }) };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth, payments, capacitor: { Plugins: { PlayBilling: play } }, popupTeasers: { status: 'ok', teasers: { kundli_complete: lines } } });
  await settle(); await settle();
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'Jathakam').listeners.click();
  await settle();
  app.element('kundli-menu').children[0].listeners.click();                       // straight into the chart
  await new Promise(resolve => setTimeout(resolve, 4100));
  const popup = app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  assert.ok(popup, 'the pop-up still comes while looking at the chart');
  assert.equal(popup.children[0].children[1].textContent, lines[0]);
  popup.children[0].children[2].children[1].listeners.click();                    // Yes: to the report screen's offer
  assert.equal(app.element('top').children.find(item => item.id === 'page-kundli').getAttribute('data-kscreen'), 'view');
  assert.ok(app.element('kundli-report').children.some(item => item.className === 'premium-offer'));
});

test('every paid add-on gets the centred Yes / No pop-up with today’s AI line: the complete Kundli report on My Kundli', async () => {
  const lines = ['📜 Your chart has a whole story about career and love. Read the complete report?', '✨ Ready for the full picture of your Kundli? It is waiting for you.'];
  const payments = { provider: 'google_play', products: { kundli_complete: { title: 'Detailed Kundli report (PDF)', price_rs: 9 } } };
  const play = { getProducts: async () => ({ products: [{ productId: 'kundli_complete', formattedPrice: '₹9.00' }] }), restorePurchases: async () => ({ purchases: [] }),
    purchase: async input => ({ purchaseToken: 'tok-kundli-complete', products: [input.productId] }), completePurchase: async input => input };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const doshas = { kuja: { present: false, from_lagna: false, from_moon: false, house_from_lagna: 2, house_from_moon: 5, reduced: false },
    saturn: { sade_sati: { active: false, phase: 0, current: null, next: null }, ashtama_shani: { active: false, current: null, next: null }, ardhashtama_shani: { active: false, current: null, next: null } } };
  const birth = { ...syntheticBirth, details: { ...(syntheticBirth.details || {}), doshas } };
  const app = boot({ storage, birth, payments, capacitor: { Plugins: { PlayBilling: play } },
    popupTeasers: { status: 'ok', teasers: { kundli_complete: lines } },
    paidReport: { status: 'ok', report: { sections: [{ title: 'Your nature', text: 'Calm and steady.' }, { title: 'Where you stand now', text: 'Rahu period until 2028.' }, { title: 'From 2028: Jupiter', text: 'Growth in work.' }], remedies: ['Light a lamp on Thursdays.'] } } });
  await settle(); await settle();
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'Jathakam').listeners.click();
  await settle();
  assert.ok(app.requests.some(r => r.url === '/api/popup-teasers'), 'today’s AI lines are fetched while the pop-up waits');
  await new Promise(resolve => setTimeout(resolve, 4100));
  const popup = app.context.document.body.children.find(item => /engagement-confirm/.test(item.className || ''));
  assert.ok(popup, 'four seconds on My Kundli: the report pop-up');
  const [, text, actions] = popup.children[0].children;
  assert.ok(lines.includes(text.textContent), 'the line is one of today’s AI lines for this add-on');
  assert.deepEqual(actions.children.map(b => b.textContent), ['No', 'Yes']);
  actions.children[1].listeners.click();                                           // Yes: to the Detailed Kundli PDF screen
  assert.equal(app.element('top').children.find(item => item.id === 'page-kundli').getAttribute('data-kscreen'), 'view');
  assert.ok(!app.requests.some(r => r.url === '/api/play-purchase/verify'), 'no payment just from the pop-up');
  const report = () => app.element('kundli-report').children;
  assert.match(report()[0].textContent, /Detailed Kundli PDF/);
  assert.match(report()[1].textContent, /birth chart, planet positions, dasha periods/);   // what the PDF has, before paying
  const offer = report().find(item => item.className === 'premium-offer');
  offer.children[offer.children.length - 1].listeners.click();                     // Pay on the offer itself
  for (let n = 0; n < 5; n += 1) await settle();
  assert.ok(app.requests.some(r => r.url === '/api/play-purchase/verify' && r.body.product_id === 'kundli_complete'));
  assert.ok(app.requests.some(r => r.url === '/api/paid-report' && r.body.kind === 'kundli_complete'), 'bought: the AI report is written');
  assert.ok(report().some(item => /cute-btn/.test(item.className || '') && item.textContent === '📄 Download PDF'), 'and a Download PDF button');
  const sent = app.requests.find(r => r.url === '/api/paid-report').body.facts;
  assert.ok(sent.some(fact => /^Today's date: /.test(fact)), 'the timeline starts today');
  for (let n = 0; n < 3; n += 1) await settle();
  assert.ok(report().some(item => item.className === 'paid-report'), 'the Phalitam shows on screen');
});

test('Panchang tab: today’s summary and four buttons first; each part opens on its own screen and Back returns', async () => {
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle(); await settle();
  app.element('today-strip').listeners.click();                                     // into the Panchang tab
  const page = app.element('top').children.find(item => item.id === 'page-calendar');
  assert.equal(page.getAttribute('data-pscreen'), 'main');
  assert.equal(app.element('panchang-back').hidden, true);
  const tiles = app.element('panchang-menu').children;
  assert.deepEqual(tiles.map(tile => tile.children[1].textContent), ['Good & bad times', 'Timings & muhurtas', 'Upcoming festivals', 'Month calendar']);
  tiles[1].listeners.click();
  assert.equal(page.getAttribute('data-pscreen'), 'details');
  assert.equal(app.element('detail-title').textContent, 'Timings & muhurtas');
  assert.ok(app.element('day-cards').children.filter(card => /panchang|events/.test(card.className)).every(card => card.className.endsWith('panchang') || card.className.endsWith('events')),
    'on its own screen the timings are open, not folded');
  assert.equal(app.element('panchang-back').hidden, false);
  assert.equal(app.element('panchang-back').textContent, '‹ Today’s Panchang');
  assert.equal(app.context.window.__jyotishaBack(), true);                          // Back: to the first screen, not off the tab
  assert.equal(page.getAttribute('data-pscreen'), 'main');
  app.element('panchang-menu').children[3].listeners.click();
  assert.equal(page.getAttribute('data-pscreen'), 'month');
  app.element('panchang-back').onclick();
  assert.equal(page.getAttribute('data-pscreen'), 'main');
});

test('Kundli tab: the form until there is a chart, then the chart’s summary and buttons; each part on its own screen', async () => {
  const fresh = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  fresh.element('menu-btn').listeners.click();
  fresh.element('side-list').children.find(item => item.children[1].textContent === 'Jathakam').listeners.click();
  const freshPage = fresh.element('top').children.find(item => item.id === 'page-kundli');
  assert.equal(freshPage.getAttribute('data-kscreen'), 'form');
  assert.equal(fresh.element('kundli-back').hidden, true);

  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth });
  await settle(); await settle();
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'Jathakam').listeners.click();
  const page = app.element('top').children.find(item => item.id === 'page-kundli');
  assert.equal(page.getAttribute('data-kscreen'), 'home');
  const tiles = app.element('kundli-menu').children;
  assert.deepEqual(tiles.map(tile => tile.children[1].textContent), ['Birth chart', 'Planet details', 'Dasha periods', 'Doshas', 'Panchang at birth', 'Sudarshana · 10 years', 'Chakra timing · 10 years', 'Detailed Kundli PDF', 'Change birth details']);
  tiles[2].listeners.click();                                                       // Dasha on its own screen
  assert.equal(page.getAttribute('data-kscreen'), 'view');
  assert.equal(app.element('kundli-back').textContent, '‹ My Kundli');
  assert.equal(app.context.window.__jyotishaBack(), true);
  assert.equal(page.getAttribute('data-kscreen'), 'home');
  app.element('kundli-menu').children[8].listeners.click();                         // change birth details: the form
  assert.equal(page.getAttribute('data-kscreen'), 'form');
  assert.equal(app.element('kundli-back').hidden, false);
  app.element('kundli-back').onclick();
  assert.equal(page.getAttribute('data-kscreen'), 'home');
  homeCard(app, 'Doshas').listeners.click();                                        // a Home tile goes straight to that part
  assert.equal(page.getAttribute('data-kscreen'), 'view');
});

test('Kundli Chakra views show ten birthday periods and share one chart-based request', async () => {
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', tob: '06:30', pob: 'Hyderabad, IN' }));
  const periods = Array.from({ length: 10 }, (_, n) => ({ start: `${2026 + n}-08-15`, end: `${2027 + n}-08-15`, house: n % 12 + 1,
    rings: ['Lagna', 'Moon', 'Sun'].map(anchor => ({ anchor, sign: 2, occupants: [], aspects: [], lord: 'Venus', lord_sign: 3 })),
    dasha_lord: 'Saturn', slow_transits: [{ planet: 'Saturn', sign: 4, house_from_moon: 3, traditional_support: true }] }));
  const app = boot({ storage, birth: syntheticBirth, chakraForecast: { status: 'ok', sudarshana: periods, birth_star: 9,
    today_moon_star: 11, tara: { index: 3, name: 'Vipat' }, conventions: { sudarshana: 'Birthday year' } } });
  await settle(); await settle();
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'జాతకం').listeners.click();
  app.element('kundli-menu').children[5].listeners.click();
  await settle(); await settle();
  assert.equal(app.element('sudarshana-forecast').children[2].children.length, 10);
  assert.equal(app.element('sudarshana-forecast').children[2].children[0].children.length, 7);
  app.element('kundli-back').onclick();
  app.element('kundli-menu').children[6].listeners.click();
  await settle();
  assert.equal(app.element('chakra-forecast').children[5].children.length, 10);
  assert.equal(app.requests.filter(req => req.url === '/api/chakra-forecast').length, 1);
});

test('free report library shows featured topics, filters, matching, and a personal printable reading', async () => {
  const printed = [];
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', tob: '06:30', pob: 'Hyderabad, IN' }));
  const app = boot({ storage, birth: syntheticBirth, capacitor: { isNativePlatform: () => true, Plugins: { PdfPrint: { print: async options => printed.push(options) } } } });
  await settle(); await settle();
  homeCard(app, 'ఉచిత జాతక నివేదికలు').listeners.click();
  const page = app.element('top').children.find(item => item.id === 'page-reports');
  assert.equal(page.hidden, false);
  const host = page.children[0];
  assert.equal(host.children[3].className, 'report-featured');
  assert.equal(host.children[3].children[1].children.length, 3);
  assert.equal(host.children[4].className, 'report-filters');
  const groups = host.children.slice(5);
  assert.equal(groups.length, 5);
  assert.equal(groups.flatMap(group => group.children[1].children).length, 16);
  assert.ok(groups.flatMap(group => group.children[1].children).every(tile => tile.children[2].textContent === 'ఉచితం'));
  groups[1].children[1].children[2].listeners.click();
  assert.match(host.children[2].textContent, /జాతక పొంతన/);
  host.children[1].listeners.click();
  host.children[4].children[2].listeners.click();
  assert.equal(host.children.filter(item => item.className === 'report-group').length, 1);
  host.children[4].children[1].listeners.click();
  const allGroups = host.children.slice(5);
  allGroups[2].children[1].children[0].listeners.click(); // career
  assert.match(host.children[2].textContent, /వృత్తి/);
  assert.equal(host.children[4].children.length, 4); // evidence, timing, steps, scope
  assert.match(host.children[4].children[0].children[1].textContent, /భావం 10/);
  assert.match(host.children[5].textContent, /PDF/);
  host.children[5].listeners.click();
  await new Promise(resolve => setTimeout(resolve, 500));
  assert.equal(printed.length, 1);
  assert.match(printed[0].title, /వృత్తి/);
  assert.ok(!app.requests.some(req => req.url.startsWith('/api/payment/')));
});

test('Home report card shows one interstitial before opening; menu and quick return do not show another', async () => {
  const calls = [], listeners = {};
  const AdMob = {
    initialize: async () => {}, requestConsentInfo: async () => ({ status: 'NOT_REQUIRED' }), showBanner: async () => {},
    addListener: async (name, handler) => { (listeners[name] ||= []).push(handler); return { remove: async () => { listeners[name] = (listeners[name] || []).filter(fn => fn !== handler); } }; },
    prepareInterstitial: async options => calls.push(['prepare', options.adId]),
    showInterstitial: async () => { calls.push('show'); setTimeout(() => (listeners.interstitialAdDismissed || []).forEach(fn => fn()), 10); },
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const config = { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', reports_interstitial_id: 'ca-app-pub-3940256099942544/1033173712', testing: true };
  const app = boot({ storage, appAds: config, capacitor: { Plugins: { AdMob } } });
  await settle(); await settle();
  const reports = app.element('top').children.find(item => item.id === 'page-reports');
  homeCard(app, 'Free astrology reports').listeners.click();
  assert.equal(reports.hidden, true, 'the ad is shown before entering');
  await settle(); await settle();
  assert.equal(reports.hidden, false);
  assert.deepEqual(calls, [['prepare', config.reports_interstitial_id], 'show']);
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'Home').listeners.click();
  homeCard(app, 'Free astrology reports').listeners.click();
  assert.equal(reports.hidden, false, 'reopening during cooldown is immediate');
  assert.equal(calls.filter(call => call === 'show').length, 1);
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'Home').listeners.click();
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'Free astrology reports').listeners.click();
  assert.equal(reports.hidden, false);
  assert.equal(calls.filter(call => call === 'show').length, 1, 'menu shortcut does not play an ad');
});

test('Home has a Today’s Rashiphal card for your sign that opens today’s reading in one tap', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.rashi.v1', '5');
  const app = boot({ storage });
  await settle(); await settle();
  const card = app.element('home-rashi');
  assert.equal(card.hidden, false);
  assert.deepEqual(card.children.map(item => item.textContent), ['🦁', '', 'Read ›']);
  assert.deepEqual(card.children[1].children.map(item => item.textContent), ['Today’s Rashiphal', 'Leo']);
  card.onclick();
  await settle();
  assert.equal(app.element('top').children.find(item => item.id === 'page-rashi').hidden, false);
  assert.equal(app.element('rashi-picker').hidden, true, 'straight to today’s reading, not the sign grid');
  const fresh = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  assert.deepEqual(fresh.element('home-rashi').children[1].children.map(item => item.textContent), ['Today’s Rashiphal', 'Choose your rashi to see today’s reading']);
});

test('without a Kundli, Home nudges the user to make one and the personal cards ask for it', async () => {
  const app = boot();
  await enter(app, 'en');
  const jathakam = app.element('my-jathakam').children;
  assert.equal(jathakam.length, 2);                                       // invitation and the Create my Kundli button
  assert.match(jathakam[0].children[1].children[0].textContent, /Want to know your Jathakam/);
  assert.match(jathakam[1].textContent, /Create my Kundli/);
  // The Panchang tab holds today's full Panchang, then the festivals and the month calendar.
  const calendarPage = app.element('top').children.find(item => item.id === 'page-calendar');
  assert.deepEqual(calendarPage.children, ['panchang-block', 'festcal-title', 'festivals', 'month-card'].map(id => app.element(id)));
  assert.equal(homeCard(app, 'Doshas').children[2].textContent, 'Create your Kundli to see');
  assert.equal(app.element('greet-name').textContent, 'Namaste 🙏');            // no name given: a greeting instead
  assert.equal(app.element('home-today').hidden, true);
});

test('appearance: the mystic plum look by default; light/dark and an accent colour can be chosen and are remembered', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage });
  await settle();
  const root = app.context.document.documentElement;
  assert.equal(root.getAttribute('data-skin'), 'mystic');               // the default for everyone
  assert.equal(root.getAttribute('data-mode'), 'dark');
  app.element('theme-panel').hidden = true;           // as in the page markup
  app.element('theme-btn').listeners.click();
  const panel = app.element('theme-panel');
  assert.equal(panel.hidden, false);
  const [title, sizeLabel, sizes, , modes] = panel.children;
  assert.match(title.textContent, /Appearance/);
  assert.equal(sizeLabel.textContent, 'Text size');
  assert.deepEqual(sizes.children.map(b => b.textContent), ['A Normal', 'A+ Large']);
  assert.equal(root.getAttribute('data-text'), 'normal');
  sizes.children[1].listeners.click();                 // Large text for readers who want it bigger
  assert.equal(root.getAttribute('data-text'), 'large');
  assert.equal(JSON.parse(storage.getItem('jyotisha.appearance.v2')).text, 'large');
  app.element('theme-panel').children[2].children[0].listeners.click();   // back to Normal
  assert.deepEqual(modes.children.map(b => b.textContent), ['🔮 Mystic', '☀️ Light', '🌙 Dark', '📱 Auto']);
  app.element('theme-panel').children[4].children[2].listeners.click();   // Dark
  assert.equal(root.getAttribute('data-mode'), 'dark'); assert.equal(root.getAttribute('data-skin'), 'plain');
  app.element('theme-panel').children[6].children[2].listeners.click();   // Rose (colours show outside the mystic look)
  assert.equal(root.getAttribute('data-accent'), 'rose');
  assert.deepEqual(JSON.parse(storage.getItem('jyotisha.appearance.v2')), { mode: 'dark', accent: 'rose', text: 'normal' });
  app.element('theme-panel').children[4].children[1].listeners.click();   // Light
  assert.equal(root.getAttribute('data-mode'), 'light');
});

test('daily notifications: the Android app asks for permission at the start, once, then schedules a week of morning notifications', async () => {
  const calls = { schedule: [], requested: 0, cancelled: [] };
  const LocalNotifications = {
    checkPermissions: async () => ({ display: calls.requested ? 'granted' : 'prompt' }),     // like a phone: granted once allowed
    requestPermissions: async () => { calls.requested += 1; return { display: 'granted' }; },
    getPending: async () => ({ notifications: [{ id: 7101 }] }),
    cancel: async ({ notifications }) => { calls.cancelled.push(...notifications.map(item => item.id)); },
    schedule: async ({ notifications }) => { calls.schedule.push(notifications); },
    addListener: (name, fn) => { if (name === 'localNotificationActionPerformed') LocalNotifications.tap = fn; },
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' } });
  app.context.__tap = event => LocalNotifications.tap(event);
  await settle();
  await settle(); await settle();
  assert.equal(app.element('notify-card').hidden, true);              // no extra card: the phone's own prompt
  assert.equal(calls.requested, 1);                                   // asked straight away
  assert.ok(calls.cancelled.includes(7101));                          // old ones replaced
  const scheduled = calls.schedule.at(-1);
  const morning = scheduled.filter(item => item.id >= 7100 && item.id < 7107), evening = scheduled.filter(item => item.id >= 7120 && item.id < 7127);
  assert.ok(morning.length >= 6 && morning.length <= 7);              // the coming mornings
  assert.ok(morning.every(item => /Rahu Kalam/.test(item.body) && item.schedule.allowWhileIdle));
  const afterWeek = scheduled.find(item => item.id === 7107);
  assert.match(afterWeek.title, /week ahead/);
  assert.equal(afterWeek.schedule.repeats, true);                 // daily even if the app stays closed beyond seven days
  assert.equal(afterWeek.schedule.at.getHours(), 7);
  assert.ok(evening.length >= 6 && new Set(evening.map(item => item.title)).size === evening.length);   // a different question each evening
  assert.ok(evening.every(item => item.schedule.at.getHours() === 19 && item.schedule.at.getMinutes() === 30));
  assert.deepEqual(JSON.parse(storage.getItem('jyotisha.notify.v1')), { on: true, asked: true, time: '07:00', evening: true, muhurta: true, shortcuts: true, teasers: true, eveningTime: '19:30' });
  // Tapping an evening question opens Jyotirmaya AstroChat and asks it.
  const question = evening.find(item => item.extra.ask);
  app.context.__tap({ notification: { extra: question.extra } });
  await settle();
  assert.equal(app.element('top').children.find(item => item.id === 'page-chat').hidden, false);
  assert.ok(app.element('chat-log').children.some(item => item.textContent === question.extra.ask));
  assert.equal(app.element('notify-card').hidden, true);
  boot({ storage, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' } });   // the next start
  await settle(); await settle();
  assert.equal(calls.requested, 1);                                   // not asked again
});

test('three weekly other-person reminders open AI chat and receive a reply without a saved chart', async () => {
  const scheduled = [];
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), getPending: async () => ({ notifications: [] }),
    cancel: async () => {}, schedule: async ({ notifications }) => { scheduled.push(notifications); },
    addListener: (name, fn) => { if (name === 'localNotificationActionPerformed') LocalNotifications.tap = fn; },
  };
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true }));
  const app = boot({ storage, assistant: true, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' } });
  await settle(); await settle(); await settle();
  const reminders = scheduled.at(-1).filter(item => item.id >= 7700 && item.id < 7703);
  assert.equal(reminders.length, 3);
  assert.equal(reminders.map(item => item.schedule.at.getDay()).join(','), '1,3,5');
  assert.ok(reminders.every(item => item.schedule.every === 'week' && item.extra.guide === 'other_person'));
  LocalNotifications.tap({ notification: { extra: reminders[0].extra } });
  await settle(); await settle();
  assert.equal(app.element('top').children.find(item => item.id === 'page-chat').hidden, false);
  assert.ok(app.element('chat-log').children.some(item => item.textContent === 'AI answer'));
  assert.ok(app.requests.some(item => item.url === '/api/ask' && item.body.facts.some(fact => /general feature guidance/.test(fact))));
  assert.equal(storage.getItem('jyotisha.profile.v1'), null);
});

test('admin can switch other-person AI reminders off or to daily and change their message', async () => {
  const schedule = [];
  const plugin = { checkPermissions: async () => ({ display: 'granted' }), getPending: async () => ({ notifications: [] }),
    cancel: async () => {}, schedule: async ({ notifications }) => { schedule.push(notifications); }, addListener: () => {} };
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true }));
  const make = otherChatReminders => boot({ storage, assistant: true, otherChatReminders,
    capacitor: { Plugins: { LocalNotifications: plugin }, getPlatform: () => 'android' } });
  make({ mode: 'off', hour: 10, minute: 30, copy: {} });
  await settle(); await settle(); await settle();
  assert.equal(schedule.at(-1).filter(item => item.id >= 7700 && item.id < 7703).length, 0);
  make({ mode: 'daily', hour: 10, minute: 30, copy: { te: { title: 'మీ AI జాతకం', body: 'వారి వివరాలు ఇవ్వండి', question: 'వారి జాతకం ఎలా అడగాలి?' } } });
  await settle(); await settle(); await settle();
  const notifications = schedule.at(-1).filter(item => item.id >= 7700 && item.id < 7703);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].schedule.every, 'day');
  assert.equal(notifications[0].schedule.at.getHours(), 10);
  assert.equal(notifications[0].schedule.at.getMinutes(), 30);
  assert.equal(notifications[0].title, 'మీ AI జాతకం');
  assert.equal(notifications[0].extra.ask, 'వారి జాతకం ఎలా అడగాలి?');
});

test('new install gets one free month guide offer after 30 minutes; existing users do not', async () => {
  const scheduled = [];
  const plugin = { checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {},
    schedule: async ({ notifications }) => { scheduled.push(notifications); },
    addListener: (name, fn) => { if (name === 'localNotificationActionPerformed') plugin.tap = fn; } };
  const storage = memoryStorage();
  const firstOpen = Date.now();
  const app = boot({ storage, capacitor: { Plugins: { LocalNotifications: plugin }, getPlatform: () => 'android' } });
  await enter(app, 'te'); await settle();
  const offer = scheduled.at(-1).filter(item => item.id === 7710);
  assert.equal(offer.length, 1);
  assert.ok(Math.abs(offer[0].schedule.at.getTime() - firstOpen - 30 * 60000) < 1000);
  assert.match(offer[0].body, /ఉచితంగా/);
  plugin.tap({ notification: { extra: offer[0].extra } });
  assert.equal(app.element('top').children.find(item => item.id === 'page-report').hidden, false);
  const storedFirstOpen = JSON.parse(storage.getItem('jyotisha.welcome-month-offer.v1')).firstOpen;
  const next = boot({ storage, capacitor: { Plugins: { LocalNotifications: plugin }, getPlatform: () => 'android' } });
  await settle(); await settle();
  assert.equal(JSON.parse(storage.getItem('jyotisha.welcome-month-offer.v1')).firstOpen, storedFirstOpen);
  assert.ok(next.element('top').children);
  const existing = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const before = scheduled.length;
  boot({ storage: existing, capacitor: { Plugins: { LocalNotifications: plugin }, getPlatform: () => 'android' } });
  await settle(); await settle();
  assert.equal(JSON.parse(existing.getItem('jyotisha.welcome-month-offer.v1')).excluded, true);
  assert.ok(scheduled.slice(before).every(batch => !batch.some(item => item.id === 7710)));
});

test('admin can disable or customize the one-time welcome guide notification', async () => {
  const batches = [], plugin = { checkPermissions: async () => ({ display: 'granted' }), getPending: async () => ({ notifications: [] }),
    cancel: async () => {}, schedule: async ({ notifications }) => { batches.push(notifications); }, addListener: () => {} };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true }));
  const firstOpen = Date.now();
  storage.setItem('jyotisha.welcome-month-offer.v1', JSON.stringify({ firstOpen }));
  const make = welcomeMonthOffer => boot({ storage, welcomeMonthOffer, capacitor: { Plugins: { LocalNotifications: plugin }, getPlatform: () => 'android' } });
  make({ on: false, minutes: 30, copy: {} });
  await settle(); await settle();
  assert.ok(batches.at(-1).every(item => item.id !== 7710));
  make({ on: true, minutes: 45, copy: { en: { title: 'Free guide', body: 'Open your monthly report' } } });
  await settle(); await settle();
  const offer = batches.at(-1).find(item => item.id === 7710);
  assert.equal(offer.title, 'Free guide');
  assert.equal(offer.body, 'Open your monthly report');
  assert.ok(Math.abs(offer.schedule.at.getTime() - firstOpen - 45 * 60000) < 1000);
});

test('daily notifications are not offered in a browser (no Android plugin)', async () => {
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  assert.equal(app.element('notify-card').hidden, true);
});

test('admin-panel messages: the app subscribes to "all" and its language, and a tap opens the chosen screen', async () => {
  const topics = [], listeners = {};
  const FirebaseMessaging = {
    subscribeToTopic: async ({ topic }) => { topics.push(['+', topic]); },
    unsubscribeFromTopic: async ({ topic }) => { topics.push(['-', topic]); },
    addListener: (name, fn) => { listeners[name] = fn; },
  };
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, capacitor: { Plugins: { FirebaseMessaging }, getPlatform: () => 'android' } });
  await settle();
  assert.deepEqual(topics, [['+', 'all'], ['+', 'lang-te']]);
  assert.equal(storage.getItem('jyotisha.push.v1'), 'lang-te');
  listeners.notificationActionPerformed({ notification: { data: { page: 'calendar' } } });
  const page = name => app.element('top').children.find(item => item.id === `page-${name}`);
  assert.equal(page('calendar').hidden, false);
  // Changing the language moves the phone to the new language's topic.
  app.element('language-switch').value = 'hi';
  app.element('language-switch').listeners.change({ target: app.element('language-switch') });
  await settle();
  assert.deepEqual(topics.slice(2), [['+', 'all'], ['-', 'lang-te'], ['+', 'lang-hi']]);
});

test('a special-day admin message opens that day’s guide; a message for today opens today’s guide', async () => {
  const time = new Date(2026, 11, 19, 19).getTime();
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [time])); } static now() { return time; } }
  const listeners = {};
  const FirebaseMessaging = { subscribeToTopic: async () => {}, unsubscribeFromTopic: async () => {}, addListener: (name, fn) => { listeners[name] = fn; } };
  const app = boot({ Date: Clock, storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }),
    capacitor: { Plugins: { FirebaseMessaging }, getPlatform: () => 'android' },
    dayExtra: { today_local_date: '2026-12-19', daily_special: { key: 'vaikunta_ekadashi', is_special: true, name_key: 'mokshada', deity: 'vishnu', mantra_index: 4,
      chant_count: 108, timing_key: 'brahma_muhurta', timing: null, action_keys: ['uttara_dwara'], offer_keys: ['tulsi'], avoid_keys: ['avoid_rice'], source: 'calculated_panchang' } } });
  await settle(); await settle();
  listeners.notificationActionPerformed({ notification: { data: { page: 'mantra', guide: 'special', date: '2026-12-20' } } });
  await settle(); await settle();
  const card = () => app.element('daily-mantra').children.find(item => item.className === 'mantra-card');
  const nav = () => card().children.find(item => item.className === 'special-date-nav');
  assert.equal(nav().children[1].value, '2026-12-20');
  assert.match(card().children.find(item => item.className === 'daily-special major').children[1].textContent, /Vaikunta/);
  listeners.notificationActionPerformed({ notification: { data: { page: 'mantra', guide: 'special', date: '2026-12-19' } } });
  assert.equal(nav().children[1].value, '2026-12-19');
  assert.ok(card().children.some(item => item.className === 'mantra-counter'));
});

test('special-day notification words: today/tomorrow titles fit and the body keeps whole sentences', () => {
  const guide = specialCopy.translatedSpecial({ key: 'ekadashi', name_key: 'utpanna', is_special: true }, 'te');
  const tomorrow = specialCopy.notificationFor(guide, 'te', 'tomorrow');
  assert.equal(tomorrow.title, '🔱 రేపు: ఉత్పన్న ఏకాదశి 🙏');
  assert.ok(tomorrow.body.length <= 240 && /ఏం చేయాలి/.test(tomorrow.body));
  const today = specialCopy.notificationFor(specialCopy.translatedSpecial({ key: 'vaikunta_ekadashi', name_key: 'mokshada', is_special: true }, 'en'), 'en', 'today');
  assert.equal(today.title, '🔱 Today: Vaikunta (Mukkoti) Ekadashi 🙏');
  assert.ok(today.body.length <= 240 && today.body.split('\n')[0].endsWith('.'));
  const festival = specialCopy.specialFor({ date: '2026-11-24', daily_special: { key: 'purnima', is_special: true } }, [{ date: '2026-11-24', key: 'karthika_purnima' }], 'hi', calendar.festivalName);
  assert.match(specialCopy.notificationFor(festival, 'hi', 'today').title, /^🔱 आज: /);
});

test('notifications: a broken message never stops the rest, and settings do not list what is scheduled', async () => {
  const runs = [], pending = [];
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: pending.slice() }), cancel: async () => { pending.length = 0; }, addListener: () => {},
    schedule: async ({ notifications }) => { runs.push(notifications); pending.push(...notifications); },
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true, time: '07:00' }));
  const days = [0, 1, 2, 3, 4, 5, 6].map(n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  // A malformed AI batch: its muhurta lines are broken, which used to throw and drop the whole schedule.
  const batches = Object.fromEntries(days.map(iso => [iso, { questions: [], dasha: [], sign: [], good: [null], bad: [null] }]));
  const app = boot({ storage, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' }, nudges: { status: 'ok', batches } });
  await settle(); await settle(); await settle();
  const scheduled = runs.at(-1);
  assert.ok(scheduled.filter(item => item.id >= 7101 && item.id < 7107).length >= 5);      // the mornings are still there
  assert.ok(scheduled.some(item => item.id >= 7120 && item.id < 7127));                     // and the evenings
  app.element('theme-panel').hidden = true;
  app.element('theme-btn').listeners.click();
  assert.ok(!app.element('theme-panel').children.some(item => item.className === 'notify-settings'));   // nothing about what is scheduled
});

test('the pinned Shortcuts notification: shown in the user\'s language when notifications are on, buttons open the screens, and it can be switched off', async () => {
  const calls = [];
  let tap = null;
  const Shortcuts = {
    show: async options => { calls.push(['show', options]); return { shown: true }; },
    hide: async () => { calls.push(['hide']); },
    addListener: (name, fn) => { if (name === 'shortcut') tap = fn; },
  };
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {}, addListener: () => {}, schedule: async () => {},
  };
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true, time: '07:00' }));
  const app = boot({ storage, capacitor: { Plugins: { LocalNotifications, Shortcuts }, getPlatform: () => 'android' } });
  await settle(); await settle(); await settle();
  const shown = calls.filter(c => c[0] === 'show').at(-1)[1];
  assert.equal(shown.title, 'మీ నక్షత్రాలు, ఒక్క టచ్‌లో');
  assert.equal(JSON.stringify(shown.labels), JSON.stringify(['అరచేయి', 'రాశిఫలం', 'టారో', 'పొంతన']));   // (arrays from the app's sandbox)
  assert.equal(JSON.stringify(shown.pages), JSON.stringify(['palm', 'rashi', 'tarot', 'match']));
  const page = name => app.element('top').children.find(item => item.id === `page-${name}`);
  tap({ page: 'tarot' });
  await new Promise(resolve => setTimeout(resolve, 350));
  assert.equal(page('tarot').hidden, false);
  tap({ page: 'match' });
  await new Promise(resolve => setTimeout(resolve, 350));
  assert.equal(page('relationship').hidden, false);
  // The Appearance panel does not show notification settings.
  app.element('theme-panel').hidden = true;
  app.element('theme-btn').listeners.click();
  assert.ok(!app.element('theme-panel').children.some(item => item.className === 'notify-settings'));
});

test('evening notifications are unique: a week has no repeats, reopening keeps the plan, recent ones are skipped', async () => {
  const runs = [];
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {}, addListener: () => {},
    schedule: async ({ notifications }) => { runs.push(notifications.filter(item => item.id >= 7120 && item.id < 7127)); },
  };
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true, time: '07:00' }));
  // Pretend every life question was shown in the last few days: they must not come back yet.
  const recent = {};
  for (let back = 1; back <= 22; back += 1) {
    const d = new Date(); d.setDate(d.getDate() - back);
    recent[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] = `q-${back - 1}`;
  }
  storage.setItem('jyotisha.nudges.v1', JSON.stringify(recent));
  const capacitor = { Plugins: { LocalNotifications }, getPlatform: () => 'android' };
  boot({ storage, capacitor });
  await settle(); await settle(); await settle();
  const first = runs.at(-1);
  assert.ok(first.length >= 6);
  assert.equal(new Set(first.map(item => item.title)).size, first.length);              // no repeats within the week
  const history = JSON.parse(storage.getItem('jyotisha.nudges.v1'));
  const planned = Object.entries(history).filter(([date]) => !recent[date]);
  assert.equal(planned.length, first.length);
  const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
  for (const [date, key] of planned) {   // nothing comes back within 21 days of when it was last shown
    for (const [usedOn, usedKey] of Object.entries(history)) {
      if (usedKey === key && usedOn < date) assert.ok(daysBetween(usedOn, date) > 21, `${key} on ${date} was used on ${usedOn}`);
    }
  }
  // Opening the app again the same day plans the same messages (no churn).
  boot({ storage, capacitor });
  await settle(); await settle(); await settle();
  assert.equal(JSON.stringify(runs.at(-1).map(item => item.title)), JSON.stringify(first.map(item => item.title)));
});

test('AI-written copy: evenings use the day\'s fresh lines (with the user\'s dasha filled in) and muhurta alerts use the AI wording', async () => {
  const runs = [];
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {}, addListener: () => {},
    schedule: async ({ notifications }) => { runs.push(notifications); },
  };
  const iso = offset => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const batches = {};
  for (let offset = 0; offset < 8; offset += 1) {
    batches[iso(offset)] = {
      questions: [{ t: `🆕 Fresh question ${offset}`, b: 'Tap to find out 👀', ask: `Fresh ask ${offset}?` }],
      dasha: [{ t: '👀 {dasha} has news', b: 'Tap 🤫', ask: 'What does my {dasha} period bring?' }],
      sign: [], good: [{ t: '⏰ AI golden hour', b: 'Until {end}' }], bad: [{ t: '🚦 AI red signal', b: 'Wait till {end}' }],
    };
  }
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true, time: '07:00' }));
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const details = { dasha: { current_mahadasha: 'Rahu', antardasha: [{ lord: 'Sun', current: true }] } };
  const app = boot({ storage, birth: { ...syntheticBirth, details }, nudges: { status: 'ok', batches },
    capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' } });
  await settle(); await settle(); await settle();
  assert.ok(app.requests.some(r => r.url === '/api/nudges' && r.body.language === 'en' && r.body.days === 7));
  const evening = runs.at(-1).filter(item => item.id >= 7120 && item.id < 7127);
  assert.ok(evening.length >= 6);
  assert.ok(evening.every(item => /^(🆕 Fresh question|👀 Rahu – Sun has news)/.test(item.title)), evening.map(item => item.title).join(' | '));
  assert.ok(evening.some(item => item.extra.ask === 'What does my Rahu – Sun period bring?'));
  assert.ok(evening.every(item => !/[{}]/.test(item.title + item.body + item.extra.ask)));
  const muhurta = runs.at(-1).filter(item => item.id >= 7130 && item.id < 7150);
  assert.ok(muhurta.every(item => /^(⏰ AI golden hour|🚦 AI red signal)/.test(item.title)));
});

test('tapping a notification that opens the app asks its question once the Kundli is loaded, and shows the AI reply', async () => {
  let tap = null;
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {}, schedule: async () => {},
    addListener: (name, fn) => { if (name === 'localNotificationActionPerformed') tap = fn; },
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth, assistant: true, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' } });
  // Android delivers the tap right away, before the saved Kundli has been restored.
  tap({ notification: { extra: { page: 'chat', ask: 'Will my plans work out?' } } });
  await settle(); await settle(); await settle();
  const page = name => app.element('top').children.find(item => item.id === `page-${name}`);
  assert.equal(page('chat').hidden, false);
  const texts = app.element('chat-log').children.map(item => item.textContent);
  assert.ok(texts.includes('Will my plans work out?'), texts.join(' | '));
  assert.equal(texts.filter(text => text === 'AI answer').length, 1);              // the AI's reply, not the offline answer
  assert.equal(app.element('chat-log').children.at(-1).className, 'chat-chips');   // with the chips under it
  const asked = app.requests.filter(r => r.url === '/api/ask');
  assert.equal(asked.length, 1);
  assert.equal(asked[0].body.question, 'Will my plans work out?');
  assert.ok(!texts.some(text => /date of birth/i.test(text)));                    // it did not start asking for birth details
});

test('day cards: good times, Panchang, muhurtas and bad times, with a WhatsApp share of the day', async () => {
  const dayExtra = {
    amrita_kalam: [{ nakshatra_index: 19, starts_at: '2026-10-30T10:06', ends_at: '2026-10-30T11:54' }],
    durmuhurtam: [['2026-10-30T08:36', '2026-10-30T09:21'], ['2026-10-30T12:23', '2026-10-30T13:08']],
    lunar_month: 8, adhika_month: false, samvatsara_index: 40,
    event_muhurtas: { marriage: [], gruhapravesam: [], vehicle: [] },
  };
  const app = boot({ dayExtra });
  let opened = '';
  app.context.window.open = url => { opened = url; };
  await enter(app, 'te');
  const cards = app.element('day-cards').children;
  assert.equal(cards.length, 4);
  const titles = cards.map(card => card.children[0].children[0].textContent);
  assert.deepEqual(titles, ['శుభ సమయాలు', 'అశుభ సమయాలు', 'పంచాంగం', 'శుభ ముహూర్తాలు']);   // good and bad times first
  assert.deepEqual(cards.map(card => card.className), ['day-card good', 'day-card bad', 'day-card panchang fold-card', 'day-card events fold-card']);   // stacked; the long two folded
  assert.ok(cards[2].children.some(item => item.className === 'lunar' && /పరాభవ/.test(item.textContent) && /కార్తీకం/.test(item.textContent)));
  assert.ok(cards[3].children.some(item => item.className === 'empty' && /శుభ ముహూర్తాలు లేవు/.test(item.textContent)));
  const badRows = cards[1].children[1].children.map(row => row.children[0].textContent);
  assert.ok(badRows.includes('దుర్ముహూర్తం: '));
  assert.equal(app.element('share-day').hidden, false);
  app.element('share-day').onclick();
  assert.match(opened, /^https:\/\/wa\.me\/\?text=/);
  const text = decodeURIComponent(opened.split('text=')[1]);
  assert.match(text, /పరాభవ/); assert.match(text, /అమృత కాలం/); assert.match(text, /దుర్ముహూర్తం/); assert.match(text, /Jyotirmaya AstroChat/);
  assert.ok(!/[\u2066-\u2069]/.test(text));
});

test('Rashiphal: pick a sign to see its AI paragraph, lucky colour, numbers and direction, and share or ask about it', async () => {
  const readings = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i + 1), `Paragraph for sign ${i + 1}. `.repeat(20)]));
  const lucky = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i + 1), { planet: 'Venus', lord: 'Mercury', numbers: [6, 5], sign_planet: i === 5 ? 'Mercury' : 'Venus' }]));
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, rashiphal: { status: 'ok', readings, lucky },
    dayExtra: { planet_rashis: { Sun: 7, Mars: 5, Mercury: 7, Jupiter: 5, Venus: 6, Saturn: 12, Rahu: 11, Ketu: 5 } } });
  let opened = '';
  app.context.window.open = url => { opened = url; };
  await settle();
  assert.equal(app.element('rashi-picker').children.length, 12);
  assert.match(app.element('rashi-reading').children[0].textContent, /రాశిని ఎంచుకోండి/);   // nothing chosen yet: a hint
  app.element('rashi-picker').children[5].listeners.click();                    // Kanya
  await settle();
  seeToday(app);
  await settle(); await settle();
  assert.equal(storage.getItem('jyotisha.rashi.v1'), '6');
  assert.equal(storage.getItem('jyotisha.rating.v1'), null, 'no rating prompt while today’s reading is open');
  const reading = app.element('rashi-reading').children;
  assert.match(reading[0].textContent, /రాశి ఫలితాలు/);
  const jumps = reading[1].children;                                             // quick links at the top
  assert.deepEqual(jumps.map(b => b.textContent), ['🪐 గ్రహ సంచారం', '🙏 పరిహారాలు', '📜 పూర్తి జాతకం', '✨ AIని అడగండి']);
  assert.match(reading[2].textContent, /Paragraph for sign 6/);
  const luckyBox = reading.find(item => item.className === 'rashi-lucky');
  assert.match(luckyBox.children[1].textContent, /రంగు, దిక్కు: ఈరోజు అన్ని రాశులకు ఒకటే · సంఖ్యలు: మీ రాశికి/);
  const chips = luckyBox.children[2].children.map(chip => chip.children[1].textContent);
  assert.deepEqual(chips, ['తెలుపు, గులాబీ', '6, 5', 'ఆగ్నేయం']);
  const special = luckyBox.children[3].children.map(item => item.textContent);  // and Kanya's own (Mercury: green, north)
  assert.match(special[0], /మీ రాశికి ప్రత్యేకం/); assert.match(special[1], /ఆకుపచ్చ.*ఉత్తరం/);
  assert.ok(app.requests.some(r => r.url === '/api/rashiphal' && r.body.language === 'te'));
  // Today's screen is short: no long planet card under the reading, just a button to it and the week / month buttons.
  assert.equal(app.element('rashi-list').children.length, 1);
  assert.equal(app.element('rashi-list').children[0].className, 'rashi-more');
  const planetsBtn = reading.find(item => /rashi-planets-btn/.test(item.className || ''));
  assert.equal(planetsBtn.textContent, '🪐 మీ గ్రహ స్థితులు చూడండి ›');
  const actions = reading.find(item => item.className === 'rashi-actions').children;
  actions[1].listeners.click();                                                  // WhatsApp
  const text = decodeURIComponent(opened.split('text=')[1]);
  assert.match(text, /Paragraph for sign 6/); assert.match(text, /అదృష్ట సూచక అంశాలు/); assert.match(text, /ఆగ్నేయం/); assert.match(text, /మీ రాశికి ప్రత్యేకం/);
  planetsBtn.listeners.click();                                                  // its own screen, card already open
  const card = app.element('rashi-list').children[0];
  assert.match(card.className, /rashi-card/);
  assert.equal(card.open, true);
  assert.equal(app.element('rashi-reading').children.length, 0, 'the planet screen shows only the planets');
  assert.equal(app.element('rashi-list').children.at(-1).className, 'rashi-more');
  const transits = card.children.find(item => item.className === 'transit-grid').children;   // planet cards, favourable first
  assert.equal(transits.length, 8);
  assert.equal(transits[0].className, 'transit-card ok');
  const first = transits[0].children[0].children;                                 // symbol, name and house, tag
  assert.match(first[0].textContent, /[☉♂☿♃♀♄☊☋]/); assert.match(first[2].textContent, /అనుకూలం/);
  assert.match(transits[transits.length - 1].children[0].children[2].textContent, /జాగ్రత్త/);
  app.element('rashi-back').onclick();                                            // the back link returns to today
  const back = app.element('rashi-reading').children;
  back[1].children[1].listeners.click();                                          // remedies chip: straight to the planet screen
  assert.equal(app.element('rashi-list').children[0].open, true);
  app.element('rashi-back').onclick();
  app.element('rashi-reading').children.find(item => item.className === 'rashi-actions').children[0].listeners.click();   // ask the AI about my day
  await settle();
  assert.equal(app.element('top').children.find(item => item.id === 'page-chat').hidden, false);
  app.element('rashi-reading').children[1].children[2].listeners.click();         // full Jathakam chip
  assert.equal(app.element('top').children.find(item => item.id === 'page-kundli').hidden, false);
  const practice = reading.find(item => item.className === 'rashi-practice');
  assert.ok(practice, 'today’s Rashiphal gives one relevant planet practice');
  const steps = practice.children[1].children;
  assert.equal(steps.length, 3, 'one reason, one practical act and one optional chant');
  assert.match(steps[0].children[1].textContent, /సంచారంలో జాగ్రత్త/);
  assert.match(steps[1].children[1].textContent, /శనివారం.*సహాయం/);
  assert.match(steps[2].children[1].textContent, /^ఓం/);
  steps[2].children[2].listeners.click();
  assert.equal(app.element('top').children.find(item => item.id === 'page-mantra').hidden, false);
  const mantra = app.element('daily-mantra').children.find(item => item.className === 'mantra-card');
  assert.ok(mantra.children[0].children.some(button => button.textContent === 'మీ రాశి ఫలితం ప్రకారం'));
  assert.match(mantra.children[3].textContent, /ఐచ్ఛిక సంప్రదాయ ఆచారం/);
  mantra.children[6].children[0].listeners.click();
  assert.equal(mantra.children[6].children[1].textContent, '1');
});

function fakeAdMob() {
  const calls = [];
  return { calls, plugin: {
    initialize: async options => calls.push(['initialize', options]),
    requestConsentInfo: async () => ({ isConsentFormAvailable: true, status: 'REQUIRED' }),
    showConsentForm: async () => calls.push(['showConsentForm']),
    addListener: (name, handler) => { calls.push(['listener', name]); calls.handler = handler; },
    showBanner: async options => calls.push(['showBanner', options]),
  } };
}

test('first run like Palm AI: loading screen, a full-screen ad, language, city, name + birth date, another ad, then Home', async () => {
  const calls = [];
  const listeners = {};
  const AdMob = {
    initialize: async () => calls.push('initialize'), requestConsentInfo: async () => ({}), showConsentForm: async () => {},
    addListener: async (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); return { remove: async () => { listeners[name] = (listeners[name] || []).filter(f => f !== fn); } }; },
    prepareInterstitial: async options => calls.push(['prepare', options.adId]),
    showInterstitial: async () => { calls.push('showInterstitial'); setTimeout(() => (listeners.interstitialAdDismissed || []).forEach(fn => fn()), 5); },
    showBanner: async () => calls.push('showBanner'),
  };
  const storage = memoryStorage();
  const app = boot({ storage, capacitor: { Plugins: { AdMob } },
    appAds: { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', onboarding_interstitial_id: 'ca-app-pub-3940256099942544/1033173712', testing: true } });
  assert.equal(app.element('step-welcome').hidden, false);                 // the loading screen
  await new Promise(resolve => setTimeout(resolve, 3800));                 // it fills up (about 3.5 s) and goes on by itself
  await settle();
  assert.equal(calls.filter(c => c === 'showInterstitial').length, 1);     // ad no. 1
  assert.equal(app.element('step-language').hidden, false);
  app.element('language-next').listeners.click();
  app.element('welcome-city').value = 'Hyderabad, IN';
  app.element('welcome-form').listeners.submit({ preventDefault() {} });
  assert.equal(app.element('step-profile').hidden, false);
  app.element('welcome-name').value = 'Samanvitha';
  app.element('welcome-dob').value = '1994-03-18';
  app.element('welcome-tob').value = '07:45';
  app.element('profile-next').listeners.click();
  await settle();
  const building = app.context.document.body.children.find(item => item.className === 'chart-build');
  assert.ok(building, 'the chart-building animation shows once date, time and place are in');
  assert.equal(building.children[0].children[0].textContent, 'Placing your lights…');
  await new Promise(resolve => setTimeout(resolve, 3500)); await settle();
  assert.equal(calls.filter(c => c === 'showInterstitial').length, 2);     // ad no. 2
  assert.equal(app.element('welcome-screen').hidden, true);                // Home
  assert.ok(calls.includes('showBanner'));
  assert.equal(storage.read().name, 'Samanvitha'); assert.equal(storage.read().dob, '1994-03-18');
  assert.equal(app.element('greet-name').textContent, 'Samanvitha');        // Home greets by name
  assert.match(app.element('chat-log').children[0].textContent, /^Namaste Samanvitha! 🙏 I am Jyotirmaya, your astrologer/);   // and so does the astrologer
  assert.match(app.element('greet-time').textContent, /^Good (morning|afternoon|evening|night)$/);
  assert.deepEqual(JSON.parse(storage.getItem('jyotisha.profile.v1')), { dob: '1994-03-18', pob: 'Hyderabad, IN', tob: '07:45' });
  assert.ok(app.requests.some(r => r.url === '/api/birth-chart'));          // with a time, the Kundli is made right away
});

test('onboarding: once birth date, time and place are in, the chart-building animation places each planet and ends on the real Sun sign', async () => {
  const birth = {
    chart: {
      input: { birth_datetime: '2004-09-14T11:25:00+05:30' },
      ascendant: { rashi_index: 3, sidereal_longitude: 70.1 },
      positions: Object.fromEntries(['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']
        .map((name, n) => { const rashi = ((n + 7) % 12) + 1; return [name, { rashi_index: rashi, sidereal_longitude: 10 + n * 20, tropical_longitude: 34 + n * 20, whole_sign_bhava: (rashi - 3 + 12) % 12 + 1 }]; })),
      panchanga_at_birth: { tithi_index: 3, nakshatra_index: 17, nakshatra_pada: 2, yoga_index: 4, karana_half_tithi_index: 5 },
      vimshottari: { starting_lord: 'Saturn', balance_years_at_birth: 13.6 },
    },
    details: null, resolved_birth: null,
  };
  const app = boot({ storage: memoryStorage(), birth });
  await settle();
  app.element('welcome-next').listeners.click();
  app.element('language-next').listeners.click();
  app.element('welcome-city').value = 'Hyderabad, IN';
  app.element('welcome-form').listeners.submit({ preventDefault() {} });
  app.element('welcome-name').value = 'Krish';
  app.element('welcome-dob').value = '2004-09-14';
  app.element('welcome-tob').value = '11:25';
  app.element('profile-next').listeners.click();
  await settle();
  const body = () => app.context.document.body.children.find(item => item.className === 'chart-build');
  let overlay = body();
  assert.ok(overlay, 'the wheel shows while the real chart is being calculated');
  const [title, svg, recap, hint] = overlay.children[0].children;
  assert.equal(title.textContent, 'Placing your lights…');
  assert.equal(recap.textContent, '2004-09-14 · 11:25 · Hyderabad, IN');
  assert.ok(hint.textContent.length > 0);
  assert.equal(svg.children.filter(node => node.attributes.class === 'chart-build-sign').length, 12);   // all 12 signs on the wheel from the start
  await new Promise(resolve => setTimeout(resolve, 1500)); await settle();
  overlay = body();
  assert.ok(overlay, 'still on screen while the planets settle one by one');
  assert.ok(svg.children.some(node => node.attributes.class === 'chart-build-dot'), 'at least one planet has been placed by now');
  await new Promise(resolve => setTimeout(resolve, 2500)); await settle();
  assert.equal(svg.children.filter(node => node.attributes.class === 'chart-build-dot').length, 9);   // all nine planets placed
  assert.match(title.textContent, / Sun$/);   // the reveal: "<Sign> Sun"
  assert.equal(overlay.children[0].children.includes(hint), false, 'the loading hint is gone once the sign is revealed');
  await new Promise(resolve => setTimeout(resolve, 1000)); await settle();
  assert.equal(app.element('welcome-screen').hidden, true);   // onward to Home once the reveal has held for a moment
});

test('no ad on the welcome screens: the banner starts only after the first-run steps are done', async () => {
  const ads = fakeAdMob();
  const app = boot({ storage: memoryStorage(), capacitor: { Plugins: { AdMob: ads.plugin } },
    appAds: { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', testing: true } });
  await settle();
  assert.ok(!ads.calls.some(call => call[0] === 'showBanner'));                   // still on the welcome screens
  app.element('welcome-next').listeners.click();
  app.element('language-next').listeners.click();
  app.element('welcome-city').value = 'Hyderabad, IN';
  app.element('welcome-form').listeners.submit({ preventDefault() {} });
  app.element('profile-skip').listeners.click();
  await settle(); await settle();
  assert.ok(ads.calls.some(call => call[0] === 'showBanner'));                    // then the app shows it
});

test('the native app shows an AdMob banner only when the server switches ads on, and the page makes room for it', async () => {
  const on = fakeAdMob();
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { AdMob: on.plugin } },
    appAds: { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', testing: true } });
  await settle();
  const names = on.calls.map(call => call[0]);
  assert.deepEqual(names.filter(name => name !== 'listener'), ['initialize', 'showConsentForm', 'showBanner']);
  const banner = on.calls.find(call => call[0] === 'showBanner')[1];
  assert.equal(banner.position, 'BOTTOM_CENTER'); assert.equal(banner.isTesting, true); assert.equal(banner.adId, 'ca-app-pub-3940256099942544/6300978111');
  on.calls.handler({ width: 360, height: 50 });
  assert.equal(app.context.cssVars['--ad-height'], '50px');

  const off = fakeAdMob();
  boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { AdMob: off.plugin } }, appAds: null });
  await settle();
  assert.deepEqual(off.calls, []);                                       // switched off on the server: nothing is shown or even initialised

  const web = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), appAds: { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', testing: true } });
  await settle();                                                        // an ordinary browser has no AdMob plugin and simply shows no banner
  assert.equal(web.context.cssVars, undefined);
});


function fakeRewardedAdMob() {
  const calls = [], handlers = {};
  return { calls, handlers, plugin: {
    initialize: async () => {}, requestConsentInfo: async () => ({ status: 'NOT_REQUIRED' }), showBanner: async () => {},
    addListener: (name, handler) => { handlers[name] = handler; return { remove() { delete handlers[name]; } }; },
    prepareRewardVideoAd: async options => { calls.push(['prepareRewardVideoAd', options]); },
    showRewardVideoAd: async () => { calls.push(['showRewardVideoAd']); },
    prepareInterstitial: async options => { calls.push(['prepareInterstitial', options]); },
    showInterstitial: async () => { calls.push(['showInterstitial']); },
  } };
}
const rewardedConfig = { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', testing: true, rewarded_id: 'ca-app-pub-3940256099942544/5224354917', rewarded_kundli: true, rewarded_free_minutes: 10 };
// Out of questions: the chat shows the "10 more questions" offer; tapping its Unlock buys and answers the question.
async function unlockQuestionsInChat(app) {
  const offer = app.element('chat-log').children.filter(item => /premium-offer/.test(item.className || '')).at(-1);
  assert.ok(offer, 'the more-questions offer is shown in chat');
  offer.children[offer.children.length - 1].listeners.click();
  for (let n = 0; n < 4; n += 1) await settle();
}
async function typeInChat(app, text) {
  app.element('chat-question').value = text;
  app.element('chat-form').listeners.submit({ preventDefault() {} });
  await settle();
}

const resultsConfig = { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', testing: true, rewarded_id: 'ca-app-pub-3940256099942544/5224354917',
  rewarded: { tarot: true, palm: true, rashiphal: true } };
const earnReward = async ad => { await settle(); ad.handlers.onRewardedVideoAdReward({}); ad.handlers.onRewardedVideoAdDismissed(); await settle(); await settle(); };

test('"▶ See my reading": Tarot asks for a rewarded ad after the third card, with no extra prompt, and an early close keeps the cards hidden', async () => {
  const ad = fakeRewardedAdMob();
  const reading = { past: 'Past text.', present: 'Present text.', future: 'Future text.', advice: 'Advice text.' };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { AdMob: ad.plugin } },
    appAds: resultsConfig, tarot: { status: 'ok', reading }, confirm: () => { throw new Error('no confirm dialog expected'); } });
  await settle(); await settle();
  homeCard(app, 'Tarot').listeners.click();
  app.element('tarot').children[2].children[0].listeners.click();
  for (const n of [0, 1, 2]) app.element('tarot').children.find(item => item.className === 'tarot-spread').children[n].listeners.click();
  let see = app.element('tarot').children.find(item => /reward-btn/.test(item.className));
  assert.equal(see.textContent, '▶ See my reading');
  assert.ok(!app.requests.some(r => r.url === '/api/tarot'));                // nothing is read (or paid for) before the ad
  see.listeners.click();
  await settle();
  ad.handlers.onRewardedVideoAdDismissed();                                    // closed early, no reward
  await settle();
  assert.ok(app.element('tarot').children.some(item => /reward-btn/.test(item.className)));
  see = app.element('tarot').children.find(item => /reward-btn/.test(item.className));
  see.listeners.click();
  await earnReward(ad);
  assert.ok(app.requests.some(r => r.url === '/api/tarot'));
  assert.ok(app.element('tarot').children.some(item => item.className === 'tarot-sec advice'));
  assert.deepEqual(ad.calls.filter(c => c[0] === 'showRewardVideoAd').length, 2);
});

function fakeRazorpay(outcome) {
  const calls = [];
  function Razorpay(options) { calls.push(options); this.options = options; }
  Razorpay.prototype.open = function () {
    if (outcome === 'success') Promise.resolve().then(() => this.options.handler({ razorpay_order_id: 'order_test', razorpay_payment_id: 'pay_test', razorpay_signature: 'sig_test' }));
    else Promise.resolve().then(() => this.options.modal.ondismiss());
  };
  return { Razorpay, calls };
}

test('Razorpay Checkout asks for the UPI app list only inside the Android app, where the WebView needs it', async () => {
  const open = async native => {
    const ad = fakeRewardedAdMob(), rz = fakeRazorpay('success');
    const payments = { key_id: 'rzp_test_abc', chat_bonus_rs: 9, unlock_rs: 9 };
    const capacitor = { Plugins: { AdMob: ad.plugin } };
    const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor,
      appAds: resultsConfig, payments, razorpay: rz.Razorpay, tarot: { status: 'ok', reading: { past: 'P.', present: 'Pr.', future: 'F.', advice: 'A.' } } });
    await settle(); await settle();
    homeCard(app, 'Tarot').listeners.click();
    app.element('tarot').children[2].children[0].listeners.click();
    for (const n of [0, 1, 2]) app.element('tarot').children.find(item => item.className === 'tarot-spread').children[n].listeners.click();
    app.element('tarot').children.find(item => /reward-btn/.test(item.className)).listeners.click();
    await settle();
    if (native) capacitor.isNativePlatform = () => true;   // the flag is read when checkout opens
    app.context.document.body.children.find(item => item.className === 'update-popup').children[0].children[1].children[0].listeners.click();   // Pay instead
    await settle(); await settle();
    return rz.calls[0];
  };
  assert.equal((await open(true)).webview_intent, true, 'in the Android app: show GPay, PhonePe, Paytm and other UPI apps');
  assert.equal((await open(false)).webview_intent, undefined, 'in a normal browser Razorpay handles UPI by itself');
  const shown = (await open(false)).config.display;                                // one plain list, no "Recommended" picks
  assert.equal(shown.preferences.show_default_blocks, false);
  assert.equal(JSON.stringify(shown.blocks.all.instruments.map(item => item.method)), JSON.stringify(['upi', 'card', 'netbanking', 'wallet']));
});

test('"▶ See my reading": once payments are configured, a chooser offers "pay instead" alongside the free ad, and a real order is verified before unlocking', async () => {
  const ad = fakeRewardedAdMob();
  const rz = fakeRazorpay('success');
  const reading = { past: 'Past text.', present: 'Present text.', future: 'Future text.', advice: 'Advice text.' };
  const payments = { key_id: 'rzp_test_abc', chat_bonus_rs: 9, unlock_rs: 9 };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { AdMob: ad.plugin } },
    appAds: resultsConfig, payments, razorpay: rz.Razorpay, tarot: { status: 'ok', reading } });
  await settle(); await settle();
  homeCard(app, 'Tarot').listeners.click();
  app.element('tarot').children[2].children[0].listeners.click();
  for (const n of [0, 1, 2]) app.element('tarot').children.find(item => item.className === 'tarot-spread').children[n].listeners.click();
  const see = app.element('tarot').children.find(item => /reward-btn/.test(item.className));
  see.listeners.click();
  await settle();
  const chooser = app.context.document.body.children.find(item => item.className === 'update-popup');
  assert.ok(chooser, 'a chooser appears instead of jumping straight to the ad');
  const [payBtn, adBtn] = chooser.children[0].children[1].children;
  assert.equal(adBtn.textContent, '▶ Watch a free ad');
  assert.equal(payBtn.textContent, '💳 Pay ₹9 instead');
  assert.ok(!app.requests.some(r => r.url === '/api/payment/create-order'));
  payBtn.listeners.click();
  await settle(); await settle();
  assert.deepEqual(app.requests.find(r => r.url === '/api/payment/create-order').body, { feature: 'unlock' });
  assert.deepEqual(app.requests.find(r => r.url === '/api/payment/verify').body, { order_id: 'order_test', payment_id: 'pay_test', signature: 'sig_test', feature: 'unlock' });
  assert.ok(app.requests.some(r => r.url === '/api/tarot'));                 // unlocked by paying, no ad was shown
  assert.equal(ad.calls.filter(c => c[0] === 'showRewardVideoAd').length, 0);
  assert.ok(app.element('tarot').children.some(item => item.className === 'tarot-sec advice'));
});

test('"▶ See my reading": choosing the free ad from the chooser still plays a real rewarded ad', async () => {
  const ad = fakeRewardedAdMob();
  const reading = { past: 'Past text.', present: 'Present text.', future: 'Future text.', advice: 'Advice text.' };
  const payments = { key_id: 'rzp_test_abc', chat_bonus_rs: 9, unlock_rs: 9 };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { AdMob: ad.plugin } },
    appAds: resultsConfig, payments, tarot: { status: 'ok', reading } });
  await settle(); await settle();
  homeCard(app, 'Tarot').listeners.click();
  app.element('tarot').children[2].children[0].listeners.click();
  for (const n of [0, 1, 2]) app.element('tarot').children.find(item => item.className === 'tarot-spread').children[n].listeners.click();
  app.element('tarot').children.find(item => /reward-btn/.test(item.className)).listeners.click();
  await settle();
  const chooser = app.context.document.body.children.find(item => item.className === 'update-popup');
  const adBtn = chooser.children[0].children[1].children[1];
  adBtn.listeners.click();
  await earnReward(ad);
  assert.ok(app.requests.some(r => r.url === '/api/tarot'));
  assert.ok(!app.requests.some(r => r.url === '/api/payment/create-order'));
  assert.equal(ad.calls.filter(c => c[0] === 'showRewardVideoAd').length, 1);
});

test('"▶ See my reading": Palm waits for the ad after the photo; Rashiphal needs one ad a day', async () => {
  const ad = fakeRewardedAdMob();
  const reading = { heart: 'H.', head: 'He.', life: 'L.', fate: 'F.', summary: 'S.' };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage, capacitor: { Plugins: { AdMob: ad.plugin } }, appAds: resultsConfig, palm: { status: 'ok', reading } });
  await settle(); await settle();
  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  app.element('palmread').children.find(item => item.className === 'palm-scan').listeners.click();   // the camera opens first
  inputs[0].files = [{ name: 'palm.jpg' }];
  await inputs[0].listeners.change(); await settle();
  assert.ok(!app.requests.some(r => r.url === '/api/palm'));
  app.element('palmread').children.find(item => /reward-btn/.test(item.className)).listeners.click();
  await earnReward(ad);
  assert.ok(app.requests.some(r => r.url === '/api/palm' && r.body.image === 'data:image/jpeg;base64,SMALLPHOTO'));
  // Rashiphal: locked until one ad today, then open for the rest of the day
  homeCard(app, 'Rashiphal').listeners.click();
  app.element('rashi-picker').children[4].listeners.click();                  // Simha
  const lock = app.element('rashi-reading').children;
  assert.match(lock[1].textContent, /one short ad/);
  lock[2].listeners.click();
  await earnReward(ad);
  const today = new Date(); const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  assert.equal(storage.getItem('jyotisha.rashi-unlock.v1'), iso);
  assert.ok(!app.element('rashi-reading').children.some(item => /reward-btn/.test(item.className || '')));
  assert.equal(app.element('rashi-picker').hidden, true, 'the ad opened today’s screen');
  app.context.window.__jyotishaBack();
  app.element('rashi-picker').children[5].listeners.click();                  // another sign: no second ad today
  assert.ok(!app.element('rashi-reading').children.some(item => /reward-btn/.test(item.className || '')));
});

test('generating a Kundli asks the user to watch a rewarded ad first, and only calculates after the reward', async () => {
  const ad = fakeRewardedAdMob();
  const prompts = [];
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { AdMob: ad.plugin } },
    appAds: rewardedConfig, birth: syntheticBirth, confirm: message => { prompts.push(message); return true; } });
  await settle();
  await typeInChat(app, '15-08-1995'); await typeInChat(app, 'Hyderabad, IN'); await typeInChat(app, '6:30 am');
  assert.deepEqual(prompts, [calendar.tr('en', 'watchAdPrompt')]);
  assert.deepEqual(ad.calls.map(call => call[0]), ['prepareRewardVideoAd', 'showRewardVideoAd']);
  assert.equal(ad.calls[0][1].adId, rewardedConfig.rewarded_id); assert.equal(ad.calls[0][1].isTesting, true);
  assert.equal(birthRequests(app).length, 0);                         // nothing is calculated until the ad has been watched
  ad.handlers.onRewardedVideoAdReward({ type: 'coin', amount: 1 });
  ad.handlers.onRewardedVideoAdDismissed();
  await settle();
  assert.equal(birthRequests(app).length, 1);
  // a second Kundli within the free window needs no second ad
  await typeInChat(app, 'forget');   // (any chat text) keeps the app alive; the gate itself is what we assert next
  assert.equal(prompts.length, 1);
});

test('declining the ad does not calculate, and an ad that cannot load never blocks the user', async () => {
  const declined = fakeRewardedAdMob();
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { AdMob: declined.plugin } },
    appAds: rewardedConfig, birth: syntheticBirth, confirm: () => false });
  await settle();
  await typeInChat(app, '15-08-1995'); await typeInChat(app, 'Hyderabad, IN'); await typeInChat(app, '6:30 am');
  assert.deepEqual(declined.calls, []);
  assert.equal(birthRequests(app).length, 0);
  assert.equal(app.element('chat-log').children.at(-1).textContent, calendar.tr('en', 'chatAskTob'));

  const broken = fakeRewardedAdMob();
  const second = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { AdMob: broken.plugin } },
    appAds: rewardedConfig, birth: syntheticBirth, confirm: () => true });
  await settle();
  await typeInChat(second, '15-08-1995'); await typeInChat(second, 'Hyderabad, IN'); await typeInChat(second, '6:30 am');
  broken.handlers.onRewardedVideoAdFailedToLoad();
  await settle();
  assert.equal(birthRequests(second).length, 1);
});

test('without the rewarded switch (or outside the app) nothing is asked and the Kundli is calculated straight away', async () => {
  const ad = fakeRewardedAdMob();
  const plain = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { AdMob: ad.plugin } },
    appAds: { enabled: true, banner_id: rewardedConfig.banner_id, testing: true }, birth: syntheticBirth, confirm: () => { throw new Error('must not ask'); } });
  await settle();
  await typeInChat(plain, '15-08-1995'); await typeInChat(plain, 'Hyderabad, IN'); await typeInChat(plain, '6:30 am');
  assert.equal(birthRequests(plain).length, 1);
  const web = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), appAds: rewardedConfig, birth: syntheticBirth, confirm: () => { throw new Error('must not ask'); } });
  await settle();
  await typeInChat(web, '15-08-1995'); await typeInChat(web, 'Hyderabad, IN'); await typeInChat(web, '6:30 am');
  assert.equal(birthRequests(web).length, 1);
});


test('after the free AI questions of the day, a rewarded ad buys more; declining falls back to the free rule-based answer', async () => {
  const ad = fakeRewardedAdMob();
  const prompts = [];
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  let accept = true;
  const config = { enabled: true, banner_id: rewardedConfig.banner_id, testing: true, rewarded_id: rewardedConfig.rewarded_id, chat_free_questions: 2, chat_bonus_questions: 3 };
  const app = boot({ storage, capacitor: { Plugins: { AdMob: ad.plugin } }, appAds: config, assistant: true, birth: syntheticBirth, confirm: message => { prompts.push(message); return accept; } });
  await settle();
  const aiRequests = () => app.requests.filter(r => r.url === '/api/ask').length;
  await typeInChat(app, 'will my business grow'); await typeInChat(app, 'and my health');
  assert.equal(aiRequests(), 2); assert.equal(prompts.length, 0);                       // two free AI questions: no ad
  accept = false;
  await typeInChat(app, 'what about money');
  assert.equal(prompts.length, 1); assert.match(prompts[0], /2 free AI questions .* 3 more/);
  assert.equal(aiRequests(), 2);                                                         // declined: no AI call (the rule-based reading answers instead)
  assert.ok(app.element('chat-log').children.length >= 4);
  accept = true;
  await typeInChat(app, 'what about money');
  ad.handlers.onRewardedVideoAdReward({}); ad.handlers.onRewardedVideoAdDismissed();
  await settle();
  assert.equal(aiRequests(), 3);                                                         // the ad was watched: this question reaches the AI
  await typeInChat(app, 'one more'); await typeInChat(app, 'and another');
  assert.equal(aiRequests(), 5); assert.equal(prompts.length, 2);                       // 3 bonus questions: 1 used by the one above, 2 more with no new ad
  const saved = JSON.parse(storage.getItem('jyotisha.chatquota.v1'));
  assert.deepEqual([saved.used, saved.bonus], [5, 3]);
});

test('after the free AI questions, paying instead of watching an ad also buys more, once payments are configured', async () => {
  const ad = fakeRewardedAdMob();
  const rz = fakeRazorpay('success');
  const disabledPlay = { purchase: async () => { throw new Error('Google Play must stay off for Razorpay config'); } };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const config = { enabled: true, banner_id: rewardedConfig.banner_id, testing: true, rewarded_id: rewardedConfig.rewarded_id, chat_free_questions: 1, chat_bonus_questions: 3 };
  const payments = { key_id: 'rzp_test_abc', chat_bonus_rs: 9, unlock_rs: 9 };
  const app = boot({ storage, capacitor: { Plugins: { AdMob: ad.plugin, PlayBilling: disabledPlay } }, appAds: config, payments, razorpay: rz.Razorpay, assistant: true, birth: syntheticBirth });
  await settle();
  const aiRequests = () => app.requests.filter(r => r.url === '/api/ask').length;
  await typeInChat(app, 'will my business grow');
  assert.equal(aiRequests(), 1);                                  // the one free question
  await typeInChat(app, 'what about money');
  await settle();
  const chooser = app.context.document.body.children.find(item => item.className === 'update-popup');
  assert.ok(chooser, 'the chooser appears instead of a plain window.confirm');
  assert.match(chooser.children[0].children[0].textContent, /1 free AI questions .* 3 more/);
  chooser.children[0].children[1].children[0].listeners.click();   // pay instead
  await settle(); await settle();
  assert.deepEqual(app.requests.find(r => r.url === '/api/payment/create-order').body, { feature: 'chat_bonus' });
  assert.equal(aiRequests(), 2);
  assert.equal(ad.calls.filter(c => c[0] === 'showRewardVideoAd').length, 0);
});

test('Google Play can buy the five-question pack while Razorpay code remains available', async () => {
  const calls = [];
  const ad = fakeRewardedAdMob();
  const play = {
    getProducts: async ({ productIds }) => { calls.push(['getProducts', productIds]); return { products: [{ productId: 'ai_questions_5', formattedPrice: '₹9.00' }] }; },
    restorePurchases: async () => ({ purchases: [] }),
    purchase: async input => { calls.push(['purchase', input.productId]); return { purchaseToken: 'play-token-abcdefghijklmnopqrstuvwxyz', products: [input.productId] }; },
    completePurchase: async input => { calls.push(['complete', input.purchaseToken]); return input; },
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const config = { enabled: true, banner_id: rewardedConfig.banner_id, testing: true, rewarded_id: rewardedConfig.rewarded_id, chat_free_questions: 1, chat_bonus_questions: 5 };
  const payments = { provider: 'google_play', products: { ai_questions_5: { title: '5 additional AI questions', price_rs: 9 } }, key_id: 'rzp_test_still_available', chat_bonus_rs: 9, unlock_rs: 9 };
  const app = boot({ storage, capacitor: { Plugins: { PlayBilling: play, AdMob: ad.plugin } }, appAds: config, payments, assistant: true, birth: syntheticBirth });
  await settle(); await settle();
  await typeInChat(app, 'will my business grow');
  await typeInChat(app, 'what about money');
  await typeInChat(app, 'what about health');
  await typeInChat(app, 'what about family');
  await typeInChat(app, 'what about work');
  await typeInChat(app, 'what is my next step');
  await settle();
  await unlockQuestionsInChat(app);
  assert.equal(app.requests.filter(r => r.url === '/api/ask' && r.body.device_id).length, 7, 'asked 6, the 6th refused once, then answered after paying');
  const verification = app.requests.find(r => r.url === '/api/play-purchase/verify');
  assert.ok(verification, JSON.stringify({ calls, requests: app.requests.map(request => request.url) }));
  assert.deepEqual(verification.body, {
    product_id: 'ai_questions_5', purchase_token: 'play-token-abcdefghijklmnopqrstuvwxyz', context_id: verification.body.context_id, device_id: verification.body.device_id,
  });
  assert.match(verification.body.device_id, /^[0-9a-f]{36}$/, 'the payment is added to this phone’s anonymous id on the server');
  assert.ok(verification.body.context_id.startsWith(new Date().toLocaleDateString('en-CA')));
  assert.ok(calls.some(call => call[0] === 'purchase' && call[1] === 'ai_questions_5'));
  assert.ok(calls.some(call => call[0] === 'complete'));
  assert.ok(!app.requests.some(r => r.url === '/api/payment/create-order'));
  assert.equal(app.setup.serverQuota.rows[verification.body.device_id].credits, 6, 'the server gave this phone seven more questions (one used for this answer)');
});

test('Google Play restores a paid palm result after Android recreates the app during checkout', async () => {
  const calls = [];
  const token = 'play-token-restored-after-activity-recreation';
  const contextId = `${new Date().toLocaleDateString('en-CA')}-right`;
  const reading = { life: 'Steady life-line guidance.', summary: 'Balanced overall reading.', heart: 'Warm heart-line guidance.', head: 'Focused head-line guidance.', fate: 'Patient fate-line guidance.' };
  const play = {
    getProducts: async () => ({ products: [{ productId: 'palm_detailed', formattedPrice: '₹5.00' }] }),
    restorePurchases: async () => ({ purchases: [{ purchaseToken: token, products: ['palm_detailed'] }] }),
    completePurchase: async input => { calls.push(input); return input; },
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.play.pending.v1:palm_detailed', contextId);
  storage.setItem('jyotisha.play.resume.v1:palm_detailed', JSON.stringify({
    contextId, createdAt: Date.now(), page: 'palm', palm: { hand: 'right', reading, status: 'ok' },
  }));
  const payments = { provider: 'google_play', products: { palm_detailed: { title: 'Detailed palm guidance', price_rs: 5 } } };
  const app = boot({ storage, capacitor: { Plugins: { PlayBilling: play } }, payments });
  await settle(); await settle();
  assert.equal(storage.getItem(`jyotisha.play.v1:palm_detailed:${contextId}`), '1');
  assert.equal(storage.getItem('jyotisha.play.pending.v1:palm_detailed'), null);
  assert.equal(storage.getItem('jyotisha.play.resume.v1:palm_detailed'), null);
  assert.equal(app.element('top').children.find(item => item.id === 'page-palm').hidden, false);
  assert.ok(calls.some(call => call.purchaseToken === token));
  assert.ok(app.requests.some(request => request.url === '/api/play-purchase/verify'));
});

test('a paid Play purchase whose screen was lost becomes a credit, is consumed, and unlocks the next use without charging again', async () => {
  const token = 'play-token-orphaned-after-reinstall';
  const consumed = [], bought = [];
  const reading = { heart: 'H.', head: 'He.', life: 'L.', fate: 'F.', summary: 'S.' };
  const play = {
    getProducts: async () => ({ products: [{ productId: 'palm_detailed', formattedPrice: '₹5.00' }] }),
    restorePurchases: async () => ({ purchases: [{ purchaseToken: token, products: ['palm_detailed'] }] }),
    completePurchase: async input => { consumed.push(input.purchaseToken); return input; },
    purchase: async input => { bought.push(input); return { purchaseToken: 'should-not-be-needed' }; },
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });   // no pending context: reinstall
  const payments = { provider: 'google_play', products: { palm_detailed: { title: 'Detailed palm guidance', price_rs: 5 } } };
  const app = boot({ storage, capacitor: { Plugins: { PlayBilling: play } }, payments, palm: { status: 'ok', reading } });
  await settle(); await settle();
  const verify = app.requests.find(r => r.url === '/api/play-purchase/verify');
  assert.ok(verify && verify.body.context_id.startsWith('credit-'), 'the orphaned purchase is verified with the server instead of skipped');
  assert.deepEqual(consumed, [token], 'and consumed, so Google Play stops saying "already owned"');
  assert.equal(JSON.parse(storage.getItem('jyotisha.play.credits.v1')).palm_detailed.length, 1);

  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  app.element('palmread').children.find(item => item.className === 'palm-scan').listeners.click();
  inputs[0].files = [{ name: 'palm.jpg' }];
  await inputs[0].listeners.change(); await settle(); await settle();
  const offer = app.element('palmread').children.find(item => item.className === 'premium-offer');
  assert.match(offer.children[2].textContent, /already paid/);
  offer.children[2].listeners.click();
  await settle(); await settle();
  assert.deepEqual(bought, [], 'no second Google Play charge');
  assert.ok(!app.element('palmread').children.some(item => item.className === 'premium-offer'), 'the full reading is unlocked');
  assert.equal(JSON.parse(storage.getItem('jyotisha.play.credits.v1')).palm_detailed.length, 0, 'the credit is used up');
});

test('the paid weekly Rashiphal never asks for an ad first, even when the daily readings are behind an ad', async () => {
  const ad = fakeRewardedAdMob();
  const selectedDate = new Date().toLocaleDateString('en-CA');
  const contextId = `${selectedDate}-4`;
  const play = {
    getProducts: async () => ({ products: [{ productId: 'rashiphal_forecast_7d', formattedPrice: '₹9.00' }] }),
    restorePurchases: async () => ({ purchases: [{ purchaseToken: 'play-token-week-no-ad', products: ['rashiphal_forecast_7d'] }] }),
    completePurchase: async input => input,
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.play.pending.v1:rashiphal_forecast_7d', contextId);
  storage.setItem('jyotisha.play.resume.v1:rashiphal_forecast_7d', JSON.stringify({ contextId, createdAt: Date.now(), page: 'rashi', rashi: { selectedDate, rashiPick: 4 } }));
  const payments = { provider: 'google_play', products: { rashiphal_forecast_7d: { title: 'Personalized 7-day forecast', price_rs: 9 } } };
  const app = boot({ storage, capacitor: { Plugins: { PlayBilling: play, AdMob: ad.plugin } }, appAds: resultsConfig, payments });
  await settle(); await settle(); await settle();
  assert.equal(app.element('top').children.find(item => item.id === 'page-rashi').hidden, false);
  assert.ok(!app.element('rashi-reading').children.some(item => /reward-btn/.test(item.className || '')), 'no "watch an ad" gate in front of the paid week');
  assert.equal(storage.getItem('jyotisha.rashi-unlock.v1'), null, 'and no ad was needed to get there');
});

test('Google Play returns to the paid weekly Rashiphal after Android recreates the app', async () => {
  const token = 'play-token-restored-weekly-forecast';
  const selectedDate = new Date().toLocaleDateString('en-CA');
  const contextId = `${selectedDate}-4`;
  const play = {
    getProducts: async () => ({ products: [{ productId: 'rashiphal_forecast_7d', formattedPrice: '₹9.00' }] }),
    restorePurchases: async () => ({ purchases: [{ purchaseToken: token, products: ['rashiphal_forecast_7d'] }] }),
    completePurchase: async input => input,
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.play.pending.v1:rashiphal_forecast_7d', contextId);
  storage.setItem('jyotisha.play.resume.v1:rashiphal_forecast_7d', JSON.stringify({
    contextId, createdAt: Date.now(), page: 'rashi', rashi: { selectedDate, rashiPick: 4 },
  }));
  const payments = { provider: 'google_play', products: { rashiphal_forecast_7d: { title: 'Personalized 7-day forecast', price_rs: 9 } } };
  const app = boot({ storage, capacitor: { Plugins: { PlayBilling: play } }, payments });
  await settle(); await settle(); await settle();
  assert.equal(storage.getItem(`jyotisha.play.v1:rashiphal_forecast_7d:${contextId}`), '1');
  assert.equal(storage.getItem('jyotisha.play.pending.v1:rashiphal_forecast_7d'), null);
  assert.equal(app.element('top').children.find(item => item.id === 'page-rashi').hidden, false);
  assert.ok(app.requests.some(request => request.url === '/api/day-panchang' && request.body.date === selectedDate));
});

test('Google Play restores a paid Tarot reading after Android recreates the app during checkout', async () => {
  const token = 'play-token-restored-tarot';
  const today = new Date().toLocaleDateString('en-CA');
  const spread = Array.from({ length: 12 }, (_unused, n) => ({ id: n, reversed: false }));
  const chosen = [2, 5, 9];
  const contextId = `${today}-career-${chosen.map(n => `${spread[n].id}u`).join('-')}`;
  const reading = { past: 'Past text.', present: 'Present text.', future: 'Future text.', advice: 'Advice text.' };
  const play = {
    getProducts: async () => ({ products: [{ productId: 'tarot_detailed', formattedPrice: '₹5.00' }] }),
    restorePurchases: async () => ({ purchases: [{ purchaseToken: token, products: ['tarot_detailed'] }] }),
    completePurchase: async input => input,
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.play.pending.v1:tarot_detailed', contextId);
  storage.setItem('jyotisha.play.resume.v1:tarot_detailed', JSON.stringify({
    contextId, createdAt: Date.now(), page: 'tarot', tarot: { topic: 'career', spread, chosen, reading },
  }));
  const payments = { provider: 'google_play', products: { tarot_detailed: { title: 'Detailed Tarot interpretation', price_rs: 5 } } };
  const app = boot({ storage, capacitor: { Plugins: { PlayBilling: play } }, payments });
  await settle(); await settle();
  assert.equal(storage.getItem(`jyotisha.play.v1:tarot_detailed:${contextId}`), '1');
  assert.equal(storage.getItem('jyotisha.play.pending.v1:tarot_detailed'), null);
  assert.equal(storage.getItem('jyotisha.play.resume.v1:tarot_detailed'), null);
  assert.equal(app.element('top').children.find(item => item.id === 'page-tarot').hidden, false);
  const secs = app.element('tarot').children.filter(item => /^tarot-sec/.test(item.className));
  assert.deepEqual(secs.map(sec => sec.children[1].textContent), ['Past text.', 'Present text.', 'Future text.', 'Advice text.']);
  assert.ok(app.requests.some(request => request.url === '/api/play-purchase/verify'));
});

test('Google Play restores a paid Sign match after Android recreates the app during checkout', async () => {
  const token = 'play-token-restored-signmatch';
  const contextId = '1-8';   // Aries + Scorpio
  const play = {
    getProducts: async () => ({ products: [{ productId: 'sign_match_full', formattedPrice: '₹3.00' }] }),
    restorePurchases: async () => ({ purchases: [{ purchaseToken: token, products: ['sign_match_full'] }] }),
    completePurchase: async input => input,
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.play.pending.v1:sign_match_full', contextId);
  storage.setItem('jyotisha.play.resume.v1:sign_match_full', JSON.stringify({
    contextId, createdAt: Date.now(), page: 'signmatch', signmatch: { first: 1, second: 8 },
  }));
  const payments = { provider: 'google_play', products: { sign_match_full: { title: 'Full sign compatibility explanation', price_rs: 3 } } };
  const app = boot({ storage, capacitor: { Plugins: { PlayBilling: play } }, payments });
  await settle(); await settle();
  assert.equal(storage.getItem(`jyotisha.play.v1:sign_match_full:${contextId}`), '1');
  assert.equal(storage.getItem('jyotisha.play.pending.v1:sign_match_full'), null);
  assert.equal(app.element('top').children.find(item => item.id === 'page-signmatch').hidden, false);
  assert.ok(app.element('signmatch').children.some(item => item.className === 'sm-result'));
  assert.ok(!app.element('signmatch').children.some(item => item.className === 'premium-offer'), 'the full, paid score shows, not the offer');
  assert.ok(app.requests.some(request => request.url === '/api/play-purchase/verify'));
});

test('a verified Play purchase unlocks its result even when consumption must retry later', async () => {
  const token = 'play-token-consume-retry-after-verification';
  const contextId = `${new Date().toLocaleDateString('en-CA')}-right`;
  const reading = { life: 'Steady life-line guidance.', summary: 'Balanced overall reading.', heart: 'Warm heart-line guidance.', head: 'Focused head-line guidance.', fate: 'Patient fate-line guidance.' };
  const play = {
    getProducts: async () => ({ products: [{ productId: 'palm_detailed', formattedPrice: '₹5.00' }] }),
    restorePurchases: async () => ({ purchases: [{ purchaseToken: token, products: ['palm_detailed'] }] }),
    completePurchase: async () => { throw new Error('temporary consume failure'); },
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.play.pending.v1:palm_detailed', contextId);
  storage.setItem('jyotisha.play.resume.v1:palm_detailed', JSON.stringify({
    contextId, createdAt: Date.now(), page: 'palm', palm: { hand: 'right', reading, status: 'ok' },
  }));
  const payments = { provider: 'google_play', products: { palm_detailed: { title: 'Detailed palm guidance', price_rs: 5 } } };
  const app = boot({ storage, capacitor: { Plugins: { PlayBilling: play } }, payments });
  await settle(); await settle();
  assert.equal(storage.getItem(`jyotisha.play.v1:palm_detailed:${contextId}`), '1');
  assert.equal(storage.getItem('jyotisha.play.pending.v1:palm_detailed'), contextId, 'pending token context stays for a later consume retry');
  assert.equal(app.element('top').children.find(item => item.id === 'page-palm').hidden, false);
});

test('the AI chat has no daily limit in a browser or when the chat switch is off', async () => {
  const ad = fakeRewardedAdMob();
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const off = boot({ storage, capacitor: { Plugins: { AdMob: ad.plugin } }, appAds: { enabled: true, banner_id: rewardedConfig.banner_id, testing: true }, assistant: true, birth: syntheticBirth, confirm: () => { throw new Error('must not ask'); } });
  await settle();
  for (let n = 0; n < 12; n += 1) await typeInChat(off, `question ${n}`);
  assert.equal(off.requests.filter(r => r.url === '/api/ask').length, 12);
});

function fakeShare() {
  const calls = [];
  return { calls, plugin: { share: async options => { calls.push(options); } } };
}

test('Export / Share sends the Rashiphalalu, the Kundli and the AI chat as plain text through the native share sheet', async () => {
  const share = fakeShare();
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, capacitor: { Plugins: { Share: share.plugin } }, birth: syntheticBirth });
  await settle();
  seeToday(app); await settle();

  app.element('export-rashi').listeners.click(); await settle();
  assert.equal(share.calls.length, 1);
  assert.match(share.calls[0].title, /Rashiphal/);
  // With a Kundli, the Rashiphal tab shows (and shares) your own sign only: Taurus for this synthetic chart.
  assert.match(share.calls[0].text, /Taurus/); assert.ok(!/Aries/.test(share.calls[0].text)); assert.match(share.calls[0].text, /Moon is the .* from this sign/);
  assert.match(share.calls[0].text, /— Jyotirmaya AstroChat/);                         // a short sign-off, so a forwarded message says where it came from

  app.element('export-kundli').listeners.click(); await settle();
  assert.equal(share.calls.length, 2);
  assert.match(share.calls[1].text, /Ascendant Leo/);                              // label and value stay apart (not "LagnaLeo")

  await typeInChat(app, 'how is my money');
  app.element('export-chat').listeners.click(); await settle();
  assert.equal(share.calls.length, 3);
  assert.match(share.calls[2].text, /Q: how is my money/); assert.match(share.calls[2].text, /A: /);
});

test('outside the app Export / Share uses the browser share sheet, and never breaks when sharing is cancelled or missing', async () => {
  const shared = [];
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.rashi.v1', '1');                                      // Aries picked
  const app = boot({ storage, navigator: { share: async options => { shared.push(options); } } });
  await settle();
  seeToday(app); await settle();
  app.element('export-rashi').listeners.click(); await settle();
  assert.equal(shared.length, 1); assert.match(shared[0].text, /Aries/);

  const cancelled = boot({ storage, navigator: { share: async () => { const error = new Error('cancel'); error.name = 'AbortError'; throw error; } } });
  await settle();
  cancelled.element('export-rashi').listeners.click(); await settle();      // a cancelled share is not an error

  const none = boot({ storage });
  await settle();
  none.element('export-rashi').listeners.click(); await settle();           // no share support: falls back to a file download without throwing
});


test('with no share sheet available, Export / Share copies the text and says so, instead of silently doing nothing', async () => {
  const copied = [];
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.rashi.v1', '1');                                      // Aries picked
  const app = boot({ storage, navigator: { clipboard: { writeText: async text => { copied.push(text); } } } });
  await settle();
  seeToday(app); await settle();
  app.element('export-rashi').listeners.click(); await settle();
  assert.equal(copied.length, 1); assert.match(copied[0], /Aries/); assert.match(copied[0], /— Jyotirmaya AstroChat/);
  const toast = app.context.document.body.children.at(-1);
  assert.equal(toast.textContent, calendar.tr('en', 'exportCopied'));

  // a native share that fails (for example an older app without the plugin) also falls back to copying
  const failing = [];
  const second = boot({ storage, capacitor: { Plugins: { Share: { share: async () => { throw new Error('not implemented'); } } } },
    navigator: { clipboard: { writeText: async text => { failing.push(text); } } } });
  await settle();
  second.element('export-rashi').listeners.click(); await settle();
  assert.equal(failing.length, 1);
});


test('the PDF button shows only the text to print and opens the print dialog (native plugin in the app, window.print in a browser)', async () => {
  const printed = [];
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.rashi.v1', '1');                                      // Aries picked
  const app = boot({ storage, capacitor: { isNativePlatform: () => true, Plugins: { PdfPrint: { print: async options => { printed.push(options); } } } } });
  await settle();
  seeToday(app); await settle();
  app.element('pdf-rashi').listeners.click();
  await new Promise(resolve => setTimeout(resolve, 600));
  assert.equal(printed.length, 1); assert.match(printed[0].title, /Rashiphal/);
  const root = app.context.document.body.children.at(-1);
  assert.equal(root.id, 'print-root');
  const sheet = root.children[0];
  assert.match(sheet.children[0].textContent, /Rashiphal/);                   // heading
  const printedPage = JSON.stringify(sheet.children[1], (key, value) => (key === 'listeners' ? undefined : value));
  assert.match(printedPage, /Aries/);                                              // the page to print is a copy of the real Rashiphalalu cards
  assert.match(sheet.children[2].textContent, /Jyotirmaya AstroChat/);

  const shared = [];
  const older = boot({ storage, capacitor: { isNativePlatform: () => true, Plugins: { Share: { share: async o => { shared.push(o); } } } } });
  await settle();
  older.element('pdf-rashi').listeners.click(); await settle();             // an app without the PDF plugin shares the text instead
  assert.equal(shared.length, 1);

  let browserPrints = 0;
  const web = boot({ storage });
  web.context.window.print = () => { browserPrints += 1; };
  await settle();
  web.element('pdf-rashi').listeners.click();
  await new Promise(resolve => setTimeout(resolve, 500));
  assert.equal(browserPrints, 1);
});

test('the phone Back button returns to the previous screen instead of closing the app', async () => {
  const stack = [];
  const history = { pushState(state) { stack.push(state); }, replaceState(state) { stack[Math.max(stack.length - 1, 0)] = state; } };
  const windowEvents = {};
  const app = boot({ history, windowEvents });
  await enter(app, 'en');
  const page = name => app.element('top').children.find(item => item.id === `page-${name}`);
  assert.equal(stack.length, 1);
  assert.equal(stack[0].page, 'home');
  homeCard(app, 'Tarot').listeners.click();
  assert.equal(page('tarot').hidden, false);
  assert.equal(stack.at(-1).page, 'tarot');
  const pushed = stack.length;
  windowEvents.popstate({ state: { page: 'home' } });       // the phone's Back button
  assert.equal(page('home').hidden, false);
  assert.equal(page('tarot').hidden, true);
  assert.equal(stack.length, pushed);                         // going back does not add a new step
});

test('numerology works out Moolank, Bhagyank, name number and personal year on the phone', () => {
  const N = require(path.join(root, 'numerology.js'));
  assert.equal(N.moolank('1995-08-15'), 6);                       // 15 -> 1+5
  assert.equal(N.bhagyank('1995-08-15'), 2);                      // 1+9+9+5+0+8+1+5 = 38 -> 11 -> 2
  assert.equal(N.moolank('2000-01-29'), 2);                       // 29 -> 11 -> 2
  assert.deepEqual(N.nameNumber('Samanvitha'), { compound: 31, number: 4 });   // Chaldean values
  assert.equal(N.nameNumber('సమన్విత'), null);                     // the name number needs English letters
  assert.equal(N.personalYear('1995-08-15', 2026), 6);            // 1+5 + 8 + 2+0+2+6 = 24 -> 6
  assert.equal(N.parse('2023-02-30'), null);
  const report = N.report('1995-08-15', 'Samanvitha', 'te', 2026);
  assert.equal(report.moolank.planet, 'Venus');
  assert.equal(report.moolank.title, 'ప్రేమమూర్తి');
  assert.equal(report.harmony, true);                              // 4 is friendly to 6
  assert.equal(JSON.stringify(report.lucky.numbers), JSON.stringify([6, 2, 4, 5]));
  assert.equal(N.report('1995-08-15', '', 'ta', 2026).moolank.title, 'The Nurturer');   // other languages: English
  for (const lang of Object.keys(N.TEXT)) for (let n = 1; n <= 9; n += 1) {
    const item = N.TEXT[lang].numbers[n];
    assert.ok(item.title && item.nature && item.strengths && item.care && N.TEXT[lang].years[n], `${lang} ${n}`);
  }
});

test('the numerology page uses the saved birth date, shows the numbers, and can be changed', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false, name: 'Samanvitha', dob: '1995-08-15' });
  const app = boot({ storage });
  await settle();
  assert.equal(homeCard(app, 'Numerology').children[2].textContent, 'Moolank 6 · Bhagyank 2');
  homeCard(app, 'Numerology').listeners.click();
  const page = name => app.element('top').children.find(item => item.id === `page-${name}`);
  assert.equal(page('numbers').hidden, false);
  const box = app.element('numerology');
  const tiles = box.children.find(item => item.className === 'num-tiles');
  assert.equal(JSON.stringify(tiles.children.map(tile => tile.children[0].textContent)), '["6","2","4"]');
  assert.ok(box.children.some(item => item.className === 'num-sec' && item.children[0].textContent === 'Moolank 6 · The Nurturer'));
  assert.ok(box.children.some(item => item.className === 'num-lucky'));
  // "Change" shows the form; a wrong date is refused, a new one gives new numbers.
  box.children.find(item => item.className === 'num-who').children[1].listeners.click();
  const form = () => box.children.find(item => item.className === 'num-form');
  const input = id => form().children.map(field => field.children[1]).find(item => item && item.id === id);
  input('num-dob').value = 'nope';
  form().listeners.submit({ preventDefault() {} });
  assert.equal(form().children.at(-1).textContent, 'Please enter a valid date of birth.');
  input('num-dob').value = '2000-01-29'; input('num-name').value = '';
  form().listeners.submit({ preventDefault() {} });
  assert.equal(JSON.stringify(box.children.find(item => item.className === 'num-tiles').children.map(tile => tile.children[0].textContent)), '["2","5"]');
  assert.ok(box.children.some(item => item.className === 'num-note' && /English letters/.test(item.textContent)));
});

test('the side menu lists every feature, opens one, and Back closes the menu first', async () => {
  const stack = [];
  const history = { pushState(state) { stack.push(state); }, replaceState(state) { stack[Math.max(stack.length - 1, 0)] = state; }, back() { stack.pop(); } };
  const windowEvents = {};
  const app = boot({ history, windowEvents });
  await enter(app, 'en');
  const page = name => app.element('top').children.find(item => item.id === `page-${name}`);
  const items = () => app.element('side-list').children;
  app.element('menu-btn').listeners.click();
  assert.equal(app.element('side-menu').hidden, false);
  assert.equal(stack.length, 2);                                        // home + the open menu
  const labels = items().map(item => item.children[1].textContent);
  assert.deepEqual(labels, ['Home', 'Panchang & festivals', 'Rashiphal', 'Daily Mantra', 'Ask AI', 'Jathakam', 'Kundli matching', 'Palm reading', 'Tarot', 'Free astrology reports', 'Puja & Tools',
    'Appearance', 'Share app', 'Rate app', 'Privacy and terms']);                // short: the rest are tiles on Home
  assert.equal(items()[11].className, 'side-item minor');               // app settings are the smaller group
  assert.equal(items()[0].className, 'side-item on');                  // Home is the current page
  items().find(item => item.children[1].textContent === 'Tarot').listeners.click();
  assert.equal(app.element('side-menu').hidden, true);
  assert.equal(page('tarot').hidden, false);
  assert.equal(JSON.stringify(stack.map(item => item.page)), JSON.stringify(['home', 'tarot']));   // the menu step became Tarot
  // Open the menu again and press the phone's Back: only the menu closes.
  app.element('menu-btn').listeners.click();
  stack.pop(); windowEvents.popstate({ state: { page: 'tarot' } });   // what the browser does on Back
  assert.equal(app.element('side-menu').hidden, true);
  assert.equal(page('tarot').hidden, false);
  // Tapping outside closes it too and removes its history step.
  app.element('menu-btn').listeners.click();
  app.element('side-scrim').listeners.click();
  assert.equal(app.element('side-menu').hidden, true);
  assert.equal(stack.length, 2);
});

test('Daily Mantra shows only the local weekday, keeps its 108-tap count, resets manually and when the day changes', async () => {
  let time = new Date(2026, 11, 1, 10).getTime(); // Tuesday in the device's local time
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [time])); }
    static now() { return time; }
  }
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const events = {};
  const app = boot({ storage, Date: Clock, windowEvents: events });
  await settle();
  const shortcut = app.element('home-mantra');
  assert.deepEqual(shortcut.children[1].children.map(item => item.textContent), ['Today’s Mantra', 'Hanuman']);
  assert.equal(shortcut.children[2].textContent, 'Read ›');
  shortcut.onclick();
  assert.equal(app.element('top').children.find(item => item.id === 'page-mantra').hidden, false, 'the Home shortcut opens the mantra directly');
  const card = () => app.element('daily-mantra').children.find(item => item.className === 'mantra-card');
  const counter = () => card().children.find(item => item.className === 'mantra-counter');
  assert.match(card().children[1].textContent, /Tuesday · Hanuman \/ Mars/);
  assert.equal(card().children[4].children[0].textContent, 'ॐ हं हनुमते नमः');
  assert.equal(counter().children[1].textContent, '0');
  for (let n = 0; n < 108; n += 1) counter().children[0].listeners.click();
  assert.equal(counter().children[1].textContent, '108');
  assert.equal(counter().children[2].textContent, '108 of 108');
  assert.match(counter().children[4].textContent, /completed/);
  const reopened = boot({ storage, Date: Clock });
  await settle();
  homeCard(reopened, 'Daily Mantra').listeners.click();
  const reopenCount = () => reopened.element('daily-mantra').children.find(item => item.className === 'mantra-card').children.find(item => item.className === 'mantra-counter');
  assert.equal(reopenCount().children[1].textContent, '108', 'today’s counter survives an app restart');
  reopenCount().children[5].listeners.click();
  assert.equal(reopenCount().children[1].textContent, '0');
  assert.equal(JSON.parse(storage.getItem('jyotisha.daily-mantra.v2')).counts['weekday:2'], 0);
  counter().children[0].listeners.click();
  time = new Date(2026, 11, 2, 0, 1).getTime();
  events.focus(); // the app was left open overnight
  assert.match(card().children[1].textContent, /Wednesday · Ganesha \/ Mercury/);
  assert.equal(card().children[4].children[0].textContent, 'ॐ गं गणपतये नमः');
  assert.equal(counter().children[1].textContent, '0', 'a new local date starts at zero');
  counter().children[0].listeners.click();
  assert.equal(JSON.parse(storage.getItem('jyotisha.daily-mantra.v2')).date, '2026-12-02');
  assert.equal(counter().children[1].textContent, '1');
  app.element('language-switch').listeners.change({ target: { value: 'te' } });
  assert.match(card().children[1].textContent, /బుధవారం · గణేశుడు/);
  assert.equal(card().children[4].children[0].textContent, 'ఓం గం గణపతయే నమః');
  assert.deepEqual(shortcut.children[1].children.map(item => item.textContent), ['నేటి మంత్రం', 'గణేశుడు']);
  assert.equal(shortcut.children[2].textContent, 'చదవండి ›');
  assert.equal(counter().children[1].textContent, '1', 'changing language keeps today’s count');
});

test('Today special shows the calculated Karthika Monday + Masik Shivaratri guide, actions and Shiva counter', async () => {
  const time = new Date(2026, 11, 7, 9).getTime();
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [time])); } static now() { return time; } }
  const special = { key: 'karthika_last_monday_masik_shivaratri', is_special: true, deity: 'shiva', mantra_index: 1, chant_count: 108,
    timing_key: 'nishita_muhurta', timing: ['2026-12-07T23:46', '2026-12-08T00:36'],
    action_keys: ['water_abhishekam', 'light_lamp', 'chant_108', 'sattvic_or_fast', 'night_meditation'], source: 'calculated_panchang' };
  const app = boot({ Date: Clock, storage: memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false }),
    dayExtra: { today_local_date: '2026-12-07', daily_special: special } });
  await settle(); await settle();
  const shortcut = app.element('home-special');
  assert.equal(shortcut.hidden, false);
  assert.deepEqual(shortcut.children[1].children.map(item => item.textContent), ['ఈరోజు ప్రత్యేకత', 'కార్తీక చివరి సోమవారం + మాస శివరాత్రి 🔱']);
  shortcut.onclick();
  const card = app.element('daily-mantra').children.find(item => item.className === 'mantra-card');
  const guide = card.children.find(item => item.className === 'daily-special major');
  assert.match(guide.children[1].textContent, /కార్తీక చివరి సోమవారం/);
  assert.equal(guide.children.find(item => item.className === 'special-actions').children.length, 5);
  assert.match(guide.children.find(item => item.className === 'special-timing').textContent, /నిశీథ కాలం/);
  assert.equal(card.children.find(item => item.className === 'mantra-verse').children[0].textContent, 'ఓం నమః శివాయ');
  const counter = card.children.find(item => item.className === 'mantra-counter');
  counter.children[0].listeners.click();
  assert.equal(counter.children[1].textContent, '1');
  assert.equal(JSON.parse(app.setup.storage.getItem('jyotisha.daily-mantra.v2')).counts['special:1'], 1);
});

test('Today special also turns every calculated calendar festival into a localized guide', async () => {
  const time = new Date(2026, 9, 20, 9).getTime();
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [time])); } static now() { return time; } }
  const app = boot({ Date: Clock, storage: memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false }),
    dayExtra: { today_local_date: '2026-10-20', daily_special: { key: 'tuesday_hanuman', is_special: false, deity: 'hanuman', mantra_index: 2,
      chant_count: 108, timing_key: 'brahma_muhurta', timing: day.timings.brahma_muhurta, action_keys: ['light_lamp', 'chant_108', 'kind_action'], source: 'calculated_panchang' } } });
  await settle(); await settle();
  const shortcut = app.element('home-special');
  assert.equal(shortcut.hidden, false);
  assert.match(shortcut.children[1].children[1].textContent, /మహార్నవమి/);
  shortcut.onclick();
  const card = app.element('daily-mantra').children.find(item => item.className === 'mantra-card');
  const guide = card.children.find(item => item.className === 'daily-special major');
  assert.match(guide.children[2].textContent, /అమ్మవారి ఆరాధన/);
  assert.equal(guide.children.find(item => item.className === 'special-actions').children.length, 3);
  assert.equal(card.children.find(item => item.className === 'mantra-verse').children[0].textContent, 'ఓం శ్రీం హ్రీం శ్రీం మహాలక్ష్మ్యై నమః');
  // Maha Navami shares the Navaratri puja guide, opened from the festival guide.
  const toggle = guide.children.find(item => /puja-guide-toggle/.test(item.className || ''));
  assert.equal(toggle.textContent, '📖 పూర్తి పూజా విధానం');
  const holder = guide.children.find(item => item.className === 'puja-guide-holder');
  assert.equal(holder.children.length, 0);
  toggle.listeners.click();
  const contents = node => [node.textContent || '', ...(node.children || []).map(contents)].join(' ');
  assert.match(contents(holder), /సామగ్రి/);
  assert.match(contents(holder), /మహిషాసురుడిని/);
  assert.match(contents(holder), /కలశ స్థాపన/);
  assert.equal(toggle.textContent, 'పూజా విధానం దాచు');
  toggle.listeners.click();
  assert.equal(holder.children.length, 0);
});

test('festival puja guides: every festival has full samagri, vidhi, katha, do’s and don’ts in en/te/hi, and a hub tool', async () => {
  const guides = require(path.join(root, 'puja-guides.js'));
  const hindu = Object.keys(specialCopy.FESTIVAL_SPECIALS).filter(key => !['mahavir_jayanti', 'buddha_purnima', 'mesha_sankranti', 'good_friday', 'easter', 'christmas', 'republic_day', 'independence_day', 'gandhi_jayanti'].includes(key));
  for (const key of hindu) {
    assert.ok(guides.hasGuide(key), `${key} has a puja guide`);
    for (const lang of ['en', 'te', 'hi']) {
      const guide = guides.GUIDES[guides.guideKey(key)][lang];
      for (const field of ['donts', 'dos', 'katha', 'samagri', 'vidhi']) assert.ok(field in guide, `${key} ${lang} ${field}`);
      for (const field of ['samagri', 'vidhi', 'dos', 'donts']) assert.ok(guide[field].length >= 2 && guide[field].every(item => typeof item === 'string' && item.trim().length > 1), `${key} ${lang} ${field}`);
      assert.ok(guide.katha.length > 60, `${key} ${lang} katha`);
    }
  }
  assert.equal(guides.guideFor('holi', 'ta'), guides.GUIDES.holika_dahan.en, 'other languages read English');
  // The hub lists the guides with upcoming festivals first and remembers the choice.
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage });
  await settle();
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'Puja & Tools').listeners.click();
  const hub = app.element('top').children.find(item => item.id === 'page-tools').children[0];
  hub.children.filter(item => item.className === 'tool-group').flatMap(group => group.children[1].children).find(tile => tile.dataset.tool === 'festivals').listeners.click();
  const panel = () => hub.children[1];
  const chips = () => panel().children.find(item => item.className === 'puja-chips').children;
  assert.equal(chips().length, guides.keys().length);
  chips().find(chip => chip.dataset.festival === 'maha_shivaratri').listeners.click();
  const contents = node => [node.textContent || '', ...(node.children || []).map(contents)].join(' ');
  assert.match(contents(panel()), /bilva leaves/);
  assert.match(contents(panel()), /hunter/);
  assert.match(JSON.parse(storage.getItem('jyotisha.tools.v1')).festival, /maha_shivaratri/);
});

test('the special-day guide can be read for any other date from Home and from the guide itself', async () => {
  const time = new Date(2026, 11, 6, 9).getTime();
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [time])); } static now() { return time; } }
  const special = { key: 'masik_shivaratri', is_special: true, deity: 'shiva', mantra_index: 1, chant_count: 108,
    timing_key: 'nishita_muhurta', timing: ['2026-12-07T23:46', '2026-12-08T00:36'],
    action_keys: ['water_abhishekam', 'light_lamp', 'chant_108'], source: 'calculated_panchang' };
  const app = boot({ Date: Clock, storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }),
    dayExtra: { today_local_date: '2026-12-06', daily_special: special } });
  await settle(); await settle();
  // Home: move to tomorrow and the shortcut follows that date.
  app.element('dp-next').listeners.click();
  await settle(); await settle();
  const shortcut = app.element('home-special');
  assert.equal(shortcut.hidden, false);
  assert.match(shortcut.children[1].children[0].textContent, /^Spiritual significance · /);
  assert.match(shortcut.children[1].children[1].textContent, /Masik Shivaratri/);
  shortcut.onclick();
  await settle(); await settle();
  const card = () => app.element('daily-mantra').children.find(item => item.className === 'mantra-card');
  const nav = () => card().children.find(item => item.className === 'special-date-nav');
  assert.equal(nav().children[1].value, '2026-12-07');
  const guide = card().children.find(item => item.className === 'daily-special major');
  assert.match(guide.children[0].textContent, /^Spiritual significance · /);
  assert.equal(guide.children.find(item => item.className === 'special-actions-title').textContent, 'What you can do on this day');
  assert.ok(!card().children.some(item => item.className === 'mantra-counter'), 'the counter stays with today');
  // Another date from the picker loads its own Panchang.
  nav().children[1].listeners.change({ target: { value: '2027-01-14' } });
  await settle(); await settle();
  assert.equal(nav().children[1].value, '2027-01-14');
  assert.ok(app.requests.some(r => r.url === '/api/day-panchang' && r.body.date === '2027-01-14'));
  assert.ok(app.requests.some(r => r.url === '/api/month-calendar' && r.body.year === 2027 && r.body.month === 1));
  // "Today" returns to today's guide with the counter.
  nav().children.find(item => item.className === 'special-today').listeners.click();
  assert.equal(nav().children[1].value, '2026-12-06');
  assert.ok(card().children.some(item => item.className === 'mantra-counter'));
  // And › from today's guide opens tomorrow.
  nav().children[2].listeners.click();
  await settle();
  assert.equal(nav().children[1].value, '2026-12-07');
});

test('a named Ekadashi shows what to offer, what to avoid and the other observances of the day', async () => {
  const time = new Date(2026, 11, 4, 9).getTime();
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [time])); } static now() { return time; } }
  const special = { key: 'ekadashi', is_special: true, name_key: 'utpanna', also_keys: ['pradosham'], deity: 'vishnu', mantra_index: 4, chant_count: 108,
    timing_key: 'brahma_muhurta', timing: day.timings.brahma_muhurta, action_keys: ['chant_108', 'sattvic_or_fast', 'vishnu_sahasranama', 'charity'],
    offer_keys: ['tulsi', 'fruits'], avoid_keys: ['avoid_rice', 'avoid_nonveg', 'avoid_quarrel'], source: 'calculated_panchang' };
  const app = boot({ Date: Clock, storage: memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false }),
    dayExtra: { today_local_date: '2026-12-04', daily_special: special } });
  await settle(); await settle();
  const shortcut = app.element('home-special');
  assert.equal(shortcut.children[1].children[1].textContent, 'ఉత్పన్న ఏకాదశి 🙏');
  shortcut.onclick();
  const card = app.element('daily-mantra').children.find(item => item.className === 'mantra-card');
  const guide = card.children.find(item => item.className === 'daily-special major');
  assert.match(guide.children.find(item => item.className === 'special-importance').textContent, /ఏకాదశి దేవి/);
  const offers = guide.children.find(item => item.className === 'special-actions special-offers');
  assert.deepEqual(offers.children.map(item => item.textContent), ['తులసి దళాలు', 'పండ్లు, పూలు']);
  const avoid = guide.children.find(item => item.className === 'special-actions special-avoid');
  assert.equal(avoid.children.length, 3);
  assert.match(avoid.children[0].textContent, /అన్నం/);
  assert.match(guide.children.find(item => item.className === 'special-also').textContent, /ప్రదోషం/);
});

test('a started mantra gets two-hour reminders until evening, completion and reset cancel them, and tapping opens mantra', async () => {
  let time = new Date(2026, 11, 1, 10).getTime();
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [time])); } static now() { return time; } }
  const pending = new Map(); let listener;
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), getPending: async () => ({ notifications: [...pending.values()] }),
    cancel: async ({ notifications }) => notifications.forEach(item => pending.delete(item.id)),
    schedule: async ({ notifications }) => notifications.forEach(item => pending.set(item.id, item)),
    registerActionTypes: async () => {}, addListener: (_name, callback) => { listener = callback; },
  };
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true }));
  const app = boot({ storage, Date: Clock, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' } });
  await settle(); app.element('home-mantra').onclick();
  const counter = () => app.element('daily-mantra').children.find(item => item.className === 'mantra-card').children.find(item => item.className === 'mantra-counter');
  counter().children[0].listeners.click();
  await new Promise(resolve => setTimeout(resolve, 180)); await settle();
  assert.match(pending.get(7600).body, /ఇంకా 107/);
  assert.equal(pending.get(7600).extra.page, 'mantra');
  assert.deepEqual([...pending.values()].filter(item => item.id >= 7600 && item.id < 7612).map(item => item.schedule.at.getHours()), [12, 14, 16, 18, 20]);
  listener({ notification: { extra: { page: 'report' } } });
  assert.equal(app.element('top').children.find(item => item.id === 'page-report').hidden, false, 'the monthly push destination opens the guide');
  listener({ notification: { extra: { page: 'mantra' } } });
  assert.equal(app.element('top').children.find(item => item.id === 'page-mantra').hidden, false);
  for (let n = 1; n < 108; n += 1) counter().children[0].listeners.click();
  await new Promise(resolve => setTimeout(resolve, 180)); await settle();
  assert.equal([...pending.keys()].filter(id => id >= 7600 && id < 7612).length, 0);
  counter().children[5].listeners.click(); counter().children[0].listeners.click();
  await new Promise(resolve => setTimeout(resolve, 180)); await settle();
  assert.equal([...pending.keys()].filter(id => id >= 7600 && id < 7612).length, 5);
  counter().children[5].listeners.click();
  await new Promise(resolve => setTimeout(resolve, 180)); await settle();
  assert.equal([...pending.keys()].filter(id => id >= 7600 && id < 7612).length, 0);
  time = new Date(2026, 11, 2, 10).getTime();
});

test('Daily Mantra selects a birth-based chant, explains the source, and keeps counts with the selected mantra', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false, dob: '1995-08-15' });
  const approximate = boot({ storage, birth: syntheticBirth });
  await settle(); await settle();
  const shortcut = approximate.element('home-mantra');
  assert.equal(shortcut.children[1].children[1].textContent, 'Lakshmi', 'birth-date Moon in Taurus uses Venus rather than the weekday');
  shortcut.onclick();
  const card = () => approximate.element('daily-mantra').children.find(item => item.className === 'mantra-card');
  assert.deepEqual(card().children[0].children.map(button => button.textContent), ['For your birth chart', 'Today’s weekday']);
  assert.match(card().children[3].textContent, /estimated at noon/);
  assert.match(card().children[3].textContent, /Taurus/);
  assert.equal(card().children[5].children[0].textContent, 'ॐ श्रीं ह्रीं श्रीं महालक्ष्म्यै नमः');
  card().children[6].children[0].listeners.click();
  assert.equal(card().children[6].children[1].textContent, '1');
  card().children[0].children[1].listeners.click();
  assert.match(card().children[3].textContent, /traditionally associated/);
  assert.equal(card().children[5].children[0].textContent, ['ॐ सूर्याय नमः', 'ॐ नमः शिवाय', 'ॐ हं हनुमते नमः', 'ॐ गं गणपतये नमः', 'ॐ नमो भगवते वासुदेवाय', 'ॐ श्रीं ह्रीं श्रीं महालक्ष्म्यै नमः', 'ॐ शं शनैश्चराय नमः'][new Date().getDay()]);
  assert.equal(card().children[6].children[1].textContent, '0', 'weekday chant has its own counter');
  card().children[6].children[0].listeners.click();
  card().children[0].children[0].listeners.click();
  assert.equal(card().children[6].children[1].textContent, '1', 'personal count returns when switching back');
  assert.equal(Object.values(JSON.parse(storage.getItem('jyotisha.daily-mantra.v2')).counts).reduce((a, b) => a + b, 0), 2);

  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const rashiOnly = boot({ storage, birth: syntheticBirth });
  await settle(); await settle();
  rashiOnly.element('home-mantra').onclick();
  assert.match(rashiOnly.element('daily-mantra').children.find(item => item.className === 'mantra-card').children[3].textContent, /Moon rashi is Taurus/);
  const birth = { ...syntheticBirth, details: { dasha: { current_mahadasha: 'Saturn' } } };
  const exact = boot({ storage, birth });
  await settle(); await settle();
  exact.element('home-mantra').onclick();
  const exactCard = exact.element('daily-mantra').children.find(item => item.className === 'mantra-card');
  assert.match(exactCard.children[3].textContent, /current Saturn Mahadasha/);
  assert.equal(exactCard.children[5].children[0].textContent, 'ॐ शं शनैश्चराय नमः');
  assert.equal(exactCard.children[6].children[1].textContent, '0', 'a changed mantra starts a separate count');
  const teluguStorage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false, dob: '1995-08-15' });
  const telugu = boot({ storage: teluguStorage, birth: syntheticBirth });
  await settle(); await settle();
  telugu.element('home-mantra').onclick();
  const teluguCard = telugu.element('daily-mantra').children.find(item => item.className === 'mantra-card');
  assert.match(teluguCard.children[3].textContent, /వృషభ.*శుక్రుడు/);
  teluguCard.children[0].children[1].listeners.click();
  assert.equal(telugu.element('daily-mantra').children.find(item => item.className === 'mantra-card').children[0].children[1].textContent, 'నేటి వారం ప్రకారం');
});

test('Home starts with today: date, weekday, year, tithi and nakshatra, and a tap opens the full Panchang', async () => {
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle(); await settle();
  const strip = app.element('today-strip');
  assert.equal(strip.hidden, false);
  assert.equal(strip.children[0].textContent, '30 Oct | Daily Panchang · Friday, 2026');   // date | name · weekday, year
  assert.match(strip.children[1].textContent, / · .* ›$/);                        // tithi · nakshatra ›
  strip.listeners.click();                                                         // opens the Panchang tab
  assert.equal(app.element('top').children.find(item => item.id === 'page-calendar').hidden, false);
});

test('when switched on, each later opening of the app shows the loading screen, one full-screen ad, then Home', async () => {
  const calls = [], listeners = {};
  const AdMob = {
    initialize: async () => calls.push('initialize'), requestConsentInfo: async () => ({}), showConsentForm: async () => {},
    addListener: async (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); return { remove: async () => { listeners[name] = (listeners[name] || []).filter(f => f !== fn); } }; },
    prepareInterstitial: async options => calls.push(['prepare', options.adId]),
    showInterstitial: async () => { calls.push('showInterstitial'); setTimeout(() => (listeners.interstitialAdDismissed || []).forEach(fn => fn()), 5); },
    showBanner: async () => calls.push('showBanner'),
  };
  const appAds = { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', launch_interstitial_id: 'ca-app-pub-3940256099942544/1033173712', testing: true };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.launch-ad.v1', '1');                                 // remembered from the last start
  const app = boot({ storage, capacitor: { Plugins: { AdMob }, isNativePlatform: () => true }, appAds });
  await settle();
  assert.equal(app.element('welcome-screen').hidden, false);                     // the loading screen
  assert.ok(!calls.includes('showBanner'));
  await new Promise(resolve => setTimeout(resolve, 2900)); await settle();
  assert.equal(calls.filter(c => c === 'showInterstitial').length, 1);
  assert.ok(calls.some(c => Array.isArray(c) && c[1] === 'ca-app-pub-3940256099942544/1033173712'));
  assert.equal(app.element('welcome-screen').hidden, true);                      // then Home, with the banner
  assert.ok(calls.includes('showBanner'));

  // Switched off on the server: the next start goes straight to Home.
  const later = boot({ storage, capacitor: { Plugins: { AdMob }, isNativePlatform: () => true }, appAds: { ...appAds, launch_interstitial_id: undefined } });
  await new Promise(resolve => setTimeout(resolve, 900)); await settle();
  assert.equal(storage.getItem('jyotisha.launch-ad.v1'), '0');
  const shown = calls.filter(c => c === 'showInterstitial').length;
  const fresh = boot({ storage, capacitor: { Plugins: { AdMob }, isNativePlatform: () => true }, appAds });
  await new Promise(resolve => setTimeout(resolve, 900)); await settle();
  await new Promise(resolve => setTimeout(resolve, 2900)); await settle();
  assert.equal(fresh.element('welcome-screen').hidden, true);                    // the current admin setting takes effect on this launch
  assert.equal(calls.filter(c => c === 'showInterstitial').length, shown + 1);
  assert.ok(later);
});

test('daily spotlight rotates features, deep-links, and suppresses hourly promos', async () => {
  const calls = [];
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {},
    schedule: async ({ notifications }) => { calls.push(notifications); },
    addListener: (name, fn) => { if (name === 'localNotificationActionPerformed') LocalNotifications.tap = fn; },
  };
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true }));
  const app = boot({ storage, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' },
    teasers: { every_hours: 1, from: 9, to: 21 }, dailySpotlight: { on: true, hour: 12, minute: 30 } });
  for (let i = 0; i < 6; i += 1) await settle();
  const all = calls.at(-1);
  const spotlights = all.filter(item => item.id >= 7800 && item.id < 7814);
  assert.equal(spotlights.length, 14);
  assert.equal(new Set(spotlights.map(item => item.extra.page)).size, 14);
  assert.ok(spotlights.every(item => item.schedule.every === 'two-weeks' && item.schedule.at.getHours() === 12 && item.schedule.at.getMinutes() === 30));
  assert.ok(spotlights.some(item => /నెల/.test(item.title)));
  assert.ok(!all.some(item => item.id >= 7300 && item.id < 7490));
  const mantra = spotlights.find(item => item.extra.page === 'mantra');
  LocalNotifications.tap({ notification: { extra: mantra.extra } });
  await settle();
  assert.equal(app.element('top').children.find(item => item.id === 'page-mantra').hidden, false);
});

test('reading reminders: every hour in the day, a different true teaser each time, and a tap opens that feature', async () => {
  const calls = { schedule: [] };
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {},
    schedule: async ({ notifications }) => { calls.schedule.push(notifications); },
    addListener: (name, fn) => { if (name === 'localNotificationActionPerformed') LocalNotifications.tap = fn; },
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true }));
  const app = boot({ storage, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' }, teasers: { every_hours: 1, from: 9, to: 21 }, dailySpotlight: { on: false, hour: 12, minute: 30 } });
  for (let i = 0; i < 6; i += 1) await settle();
  const teasers = calls.schedule.at(-1).filter(item => item.id >= 7300 && item.id < 7490);
  assert.ok(teasers.length >= 78 && teasers.length <= 91, String(teasers.length));      // 13 a day (9 to 21) for a week
  assert.ok(teasers.every(item => item.schedule.at.getMinutes() === 0 && item.schedule.at.getHours() >= 9 && item.schedule.at.getHours() <= 21));
  assert.ok(teasers.every((item, i) => i === 0 || item.title !== teasers[i - 1].title));  // never the same one twice in a row
  assert.ok(teasers.some(item => item.title === '📜 Your Jathakam is 30 seconds away'));  // no chart yet: it does not say "ready"
  assert.ok(!teasers.some(item => item.title === '📜 Your Jathakam is ready'));
  const palm = teasers.find(item => item.extra.page === 'palm');
  LocalNotifications.tap({ notification: { extra: palm.extra } });
  assert.equal(app.element('top').children.find(item => item.id === 'page-palm').hidden, false);
  // Switched off in the app: none are scheduled.
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true, teasers: false }));
  calls.schedule.length = 0;
  boot({ storage, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' }, teasers: { every_hours: 1, from: 9, to: 21 }, dailySpotlight: { on: false, hour: 12, minute: 30 } });
  for (let i = 0; i < 6; i += 1) await settle();
  assert.ok(calls.schedule.length && !calls.schedule.at(-1).some(item => item.id >= 7300 && item.id < 7490));
});

test('reading reminders use the AI-written lines of each day when there are some, mixed with the built-in ones', async () => {
  const calls = { schedule: [] };
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {},
    schedule: async ({ notifications }) => { calls.schedule.push(notifications); }, addListener: () => {},
  };
  const iso = offset => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const batches = {};
  for (let offset = 0; offset < 7; offset += 1) {
    batches[iso(offset)] = { questions: [], dasha: [], sign: [], good: [], bad: [], teasers: {
      palm: [{ t: '✋ Your palm has a secret', b: 'One tap to find out 🤫' }],
      tarot: [{ t: '🃏 Dare to pick three?', b: 'The cards know something about love.' }],
      kundli: [{ t: '📜 Your chart has news', b: 'This one is about your dasha.' }] } };
  }
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true }));
  boot({ storage, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' },
    teasers: { every_hours: 1, from: 9, to: 21 }, dailySpotlight: { on: false, hour: 12, minute: 30 }, nudges: { status: 'ok', batches } });
  for (let i = 0; i < 6; i += 1) await settle();
  const teasers = calls.schedule.at(-1).filter(item => item.id >= 7300 && item.id < 7490);
  const titles = teasers.map(item => item.title);
  assert.ok(titles.includes('✋ Your palm has a secret') && titles.includes('✋ Your palm is waiting to be read'));   // AI and built-in mixed
  assert.ok(titles.includes('🃏 Dare to pick three?'));
  assert.ok(!titles.includes('📜 Your chart has news'));        // no chart yet: the AI's Jathakam line is not used
});

test('timing alerts: Vijaya starts, Rahu Kalam is over, Yamagandam and Varjyam start, and the user’s own rashi good time / Ashtama Chandra, 5 AM to 9 PM', async () => {
  const calls = { schedule: [] };
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {},
    schedule: async ({ notifications }) => { calls.schedule.push(notifications); },
    addListener: (name, fn) => { if (name === 'localNotificationActionPerformed') LocalNotifications.tap = fn; },
  };
  const d = new Date(); d.setDate(d.getDate() + 1);
  const T = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const mine = syntheticBirth.chart.positions.Moon.rashi_index, other = (mine % 12) + 1;
  const dayExtra = {
    timings: { abhijit: [`${T}T11:40`, `${T}T12:27`], rahu_kalam: [`${T}T10:30`, `${T}T12:00`], yamaganda: [`${T}T15:00`, `${T}T16:30`],
      vijaya_muhurta: [`${T}T14:00`, `${T}T14:48`], brahma_muhurta: [`${T}T04:30`, `${T}T05:18`] },
    varjyam: [{ nakshatra_index: 1, starts_at: `${T}T18:00`, ends_at: `${T}T19:30` }, { nakshatra_index: 2, starts_at: `${T}T22:00`, ends_at: `${T}T23:30` }],
    moon_rashi: [
      { index: 1, starts_at: `${T}T00:00`, ends_at: `${T}T03:00`, good_chandrabalam_rashis: [other], ashtama_chandra_rashi: other },
      { index: 2, starts_at: `${T}T03:00`, ends_at: `${T}T13:00`, good_chandrabalam_rashis: [mine], ashtama_chandra_rashi: other },   // starts at night
      { index: 3, starts_at: `${T}T13:00`, ends_at: `${T}T23:59`, good_chandrabalam_rashis: [other], ashtama_chandra_rashi: mine } ],
  };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true }));
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  boot({ storage, birth: syntheticBirth, dayExtra, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' }, teasers: { every_hours: 1, from: 5, to: 21 }, dailySpotlight: { on: false, hour: 12, minute: 30 } });
  for (let i = 0; i < 8; i += 1) await settle();
  const all = calls.schedule.at(-1);
  const alerts = all.filter(item => item.id >= 7200 && item.id < 7300);
  const at = title => alerts.filter(item => item.title === title).map(item => `${item.schedule.at.getHours()}:${String(item.schedule.at.getMinutes()).padStart(2, '0')}`);
  assert.deepEqual([...at('🏆 Vijaya muhurta has started')], ['14:00']);
  assert.deepEqual([...at('✅ Rahu Kalam is over')], ['12:00']);
  assert.deepEqual([...at('⚠️ Yamagandam has started')], ['15:00']);
  assert.deepEqual([...at('⛔ Varjyam has started')], ['18:00']);                       // the 22:00 one is after 9 PM
  const good = alerts.filter(item => /your good time starts now/.test(item.title));
  assert.equal(good.length, 1);
  assert.equal(good[0].schedule.at.getHours(), 5);                                       // began at 3 AM: told at 5 AM
  assert.match(good[0].body, /Chandrabalam is strong for you till/);
  const care = alerts.filter(item => /go slow till/.test(item.title));
  assert.equal(care.length, 1); assert.equal(care[0].schedule.at.getHours(), 13); assert.equal(care[0].extra.page, 'rashi');
  assert.ok(alerts.every(item => item.schedule.at.getHours() >= 5 && item.schedule.at.getHours() * 60 + item.schedule.at.getMinutes() <= 21 * 60));
  // The hourly reminders do not pause for them: every hour from 5 AM to 9 PM tomorrow has one.
  const teasers = all.filter(item => item.id >= 7300 && item.id < 7490 && item.schedule.at.getDate() === d.getDate());
  assert.equal(JSON.stringify(teasers.map(item => item.schedule.at.getHours())), JSON.stringify([5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]));
  // A tap on a timing alert opens today's Panchang.
  LocalNotifications.tap({ notification: { extra: { page: 'panchang' } } });
});

test('opening the app: the loading screen stays until today’s Panchang is ready, and a saved one shows at once', async () => {
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const native = { Plugins: {}, isNativePlatform: () => true };
  const app = boot({ storage, capacitor: native });
  await settle();
  // the fake server answers at once, so the screen fills up and goes away quickly
  await new Promise(resolve => setTimeout(resolve, 800)); await settle();
  assert.equal(app.element('welcome-screen').hidden, true);
  assert.equal(app.element('dp-tables').children.length, 7);                       // the Panchang is there when Home shows
  // Today's Panchang saved on the phone: the next opening shows it straight away, without the loading screen.
  const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  storage.setItem('jyotisha.today.v1', JSON.stringify({ city: 'Bengaluru, IN', day: { ...day, date: today, today_local_date: today } }));
  const again = boot({ storage, capacitor: native });
  assert.equal(again.element('dp-date').value, today);                            // before any network reply
  assert.equal(again.element('dp-tables').children.length, 7);
  await settle();
  assert.equal(again.element('welcome-screen').hidden, true);
  // A saved Panchang for another city is not used.
  storage.setItem('jyotisha.today.v1', JSON.stringify({ city: 'Mysuru, IN', day: { ...day, date: today, today_local_date: today } }));
  const other = boot({ storage, capacitor: native });
  assert.notEqual(other.element('dp-date').value, today);
});

test('first start: language cards with a tick, birth-date wheels that only count once turned, and an ad box on those steps', async () => {
  const calls = [];
  const AdMob = {
    initialize: async () => calls.push('initialize'), requestConsentInfo: async () => ({}), showConsentForm: async () => {},
    addListener: async () => ({ remove: async () => {} }),
    showBanner: async options => calls.push(['showBanner', options.adSize]), removeBanner: async () => calls.push('removeBanner'),
    prepareInterstitial: async () => {}, showInterstitial: async () => {},
  };
  const storage = memoryStorage();
  const app = boot({ storage, capacitor: { Plugins: { AdMob } },
    appAds: { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', onboarding_banner: true, testing: true } });
  await settle();
  app.element('welcome-next').listeners.click();
  await settle(); await settle();
  // Language: a card per language; tapping one selects it and switches the screen's language.
  const cards = app.element('language-list').children;
  assert.ok(cards.length >= 3);
  assert.equal(cards[0].children[1].children[0].textContent, 'English');
  const telugu = cards.find(card => card.children[1].children[1].textContent === 'Telugu');
  telugu.listeners.click();
  assert.equal(app.element('language-choice').value, 'te');
  const again = app.element('language-list').children.find(card => card.children[1].children[1].textContent === 'Telugu');
  assert.equal(again.getAttribute('aria-checked'), 'true'); assert.equal(again.children[2].textContent, '✓');
  assert.ok(calls.some(c => Array.isArray(c) && c[1] === 'MEDIUM_RECTANGLE'));      // the ad box under the list
  app.element('language-next').listeners.click();
  app.element('welcome-city').value = 'Hyderabad, IN';
  app.element('welcome-form').listeners.submit({ preventDefault() {} });
  await settle();
  // Birth date: untouched wheels give no date; turning them fills it in.
  const dob = app.element('dob-wheels').children, tob = app.element('tob-wheels').children;
  assert.equal(dob.length, 3); assert.equal(tob.length, 3);                       // day, month, year · hour : minute
  assert.ok(!app.element('welcome-dob').value);
  const pick = (wheelBox, text) => wheelBox.children[0].children.find(item => item.textContent === text).listeners.click();
  pick(dob[0], '15'); pick(dob[2], '1995');
  assert.equal(app.element('welcome-dob').value, '1995-01-15');
  assert.ok(!app.element('welcome-tob').value);                                    // birth time stays optional
  pick(tob[0], '06'); pick(tob[2], '30');
  assert.equal(app.element('welcome-tob').value, '06:30');
  app.element('profile-next').listeners.click();
  await new Promise(resolve => setTimeout(resolve, 3500)); await settle(); await settle();
  const removed = calls.indexOf('removeBanner'), adaptive = calls.findIndex(c => Array.isArray(c) && c[1] === 'ADAPTIVE_BANNER');
  assert.ok(removed >= 0 && adaptive > removed);                                    // the ad box goes before the usual banner
  assert.equal(storage.read().dob, '1995-01-15');
});

test('notifications that open a screen get a button that opens it too', async () => {
  const calls = { schedule: [], types: null };
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {},
    registerActionTypes: async ({ types }) => { calls.types = types; },
    schedule: async ({ notifications }) => { calls.schedule.push(notifications); }, addListener: () => {},
  };
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true }));
  boot({ storage, capacitor: { Plugins: { LocalNotifications }, getPlatform: () => 'android' }, teasers: { every_hours: 1, from: 5, to: 21 }, dailySpotlight: { on: false, hour: 12, minute: 30 } });
  for (let i = 0; i < 6; i += 1) await settle();
  assert.equal(calls.types[0].id, 'JYOTI_OPEN');
  assert.equal(calls.types[0].actions[0].title, 'ఇప్పుడే చూడండి');
  const teasers = calls.schedule.at(-1).filter(item => item.id >= 7300 && item.id < 7490);
  assert.ok(teasers.length && teasers.every(item => item.actionTypeId === 'JYOTI_OPEN'));
});

test('the phone’s status and navigation bars follow the app’s look in the Android app', async () => {
  const calls = [];
  const SystemBars = { set: async options => { calls.push(options); } };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { SystemBars } } });
  await settle();
  assert.deepEqual({ ...calls.at(-1) }, { color: '#1a0b24', light: false });          // the mystic plum, light icons
  app.element('theme-btn').listeners.click();
  app.element('theme-panel').children[4].children[1].listeners.click();               // Light
  assert.deepEqual({ ...calls.at(-1) }, { color: '#fff7e8', light: true });           // cream, dark icons
  app.element('theme-panel').children[4].children[2].listeners.click();               // Dark
  assert.deepEqual({ ...calls.at(-1) }, { color: '#1c1f25', light: false });
});

test('feature pages get a header (back, title, home, share once there is a reading); the loader shows % and a fun fact; the menu can share and rate the app', async () => {
  const reading = { heart: 'Heart text.', head: 'Head text.', life: 'Life text.', fate: 'Fate text.', summary: 'Summary text.' };
  const history = { stack: ['home'], length: 2, pushState() {}, replaceState() {}, back() { this.went = true; } };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), palm: { status: 'ok', reading }, palmDelay: 60, history });
  await settle();
  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  let head = app.element('palmread').children[0];
  assert.equal(head.className, 'page-head');
  assert.equal(head.children[1].textContent, 'Palm Analysis');
  assert.equal(head.children[2].children.length, 1);                                // only the home icon: nothing to share yet
  head.children[0].listeners.click();                                              // back = the phone's back
  assert.equal(history.went, true);
  app.element('palmread').children.find(item => item.className === 'palm-hands').children[0].listeners.click();
  app.element('palmread').children.find(item => item.className === 'palm-scan').listeners.click();
  inputs[0].files = [{ name: 'palm.jpg' }];
  const reading1 = inputs[0].listeners.change();
  await new Promise(resolve => setTimeout(resolve, 25));
  const loading = app.element('palmread').children.find(item => item.className === 'loader');   // while the AI reads
  assert.ok(loading);
  assert.equal(loading.children[2].children[1].textContent.slice(-1), '%');          // the % next to the bar
  assert.ok(loading.children[3].children[1].textContent.length > 20);                 // a fun fact
  await reading1; await settle(); await settle();
  head = app.element('palmread').children[0];
  assert.equal(head.children[2].children.length, 2);                                // home + share, now there is a reading
  // the menu has Share app and Rate app
  app.element('menu-btn').listeners.click();
  const labels = app.element('side-list').children.map(item => item.children[1].textContent);
  assert.ok(labels.includes('Share app') && labels.includes('Rate app'));
});

test('the bottom banner is hidden on the Ask page and comes back on the other screens', async () => {
  const calls = [];
  const AdMob = {
    initialize: async () => {}, requestConsentInfo: async () => ({}), showConsentForm: async () => {},
    addListener: () => {}, showBanner: async () => calls.push('show'), hideBanner: async () => calls.push('hide'), resumeBanner: async () => calls.push('resume'),
  };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), capacitor: { Plugins: { AdMob } },
    appAds: { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', testing: true } });
  await settle();
  assert.deepEqual(calls, ['show']);
  const link = href => app.context.document.querySelectorAll('.bottom-nav a').find(a => a.getAttribute('href') === href);
  void link;                                                                       // the fake DOM has no nav links: use the menu
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'Ask AI').listeners.click();
  assert.deepEqual(calls, ['show', 'hide']);
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'Home').listeners.click();
  assert.deepEqual(calls, ['show', 'hide', 'resume']);
});

test('Life Guide: tabs, six balance bars and the by-area list from the server’s scores, for your Moon sign or any sign', async () => {
  const period = scores => Object.fromEntries(['love', 'family', 'marriage', 'career', 'wealth', 'health'].map((area, i) => [area, { score: scores[i], support: i === 0 ? ['Venus', 'Moon'] : [] }]));
  const lifeGuide = { yesterday: period([5, 5, 5, 5, 5, 5]), today: period([8, 6, 4, 7, 5, 3]), tomorrow: period([6, 6, 6, 6, 6, 6]), month: period([4, 4, 4, 4, 4, 4]), year: period([9, 9, 9, 9, 9, 9]) };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), birth: syntheticBirth, lifeGuide });
  await settle();
  assert.equal(homeCard(app, 'Life Guide').children[1].textContent, 'Life Guide');
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const own = boot({ storage, birth: syntheticBirth, lifeGuide });
  await settle(); await settle();
  homeCard(own, 'Life Guide').listeners.click();
  await settle(); await settle();
  const page = () => own.element('lifeguide').children;
  assert.equal(page()[0].className, 'page-head');
  assert.match(page().find(item => item.className === 'lg-sign').children[0].textContent, /Your sign: Taurus/);   // the chart's Moon is in Vrishabha
  const tabs = page().find(item => item.className === 'tabs-line');
  assert.equal(JSON.stringify(tabs.children.map(tab => tab.textContent)), '["Yesterday","Today","Tomorrow","This month","This year"]');
  assert.equal(tabs.children[1].className, 'on');                                  // Today
  const bars = () => page().find(item => item.className === 'lg-bars').children;
  assert.equal(JSON.stringify(bars().map(col => col.children[0].textContent)), '["8/10","6/10","4/10","7/10","5/10","3/10"]');
  assert.equal(JSON.stringify(bars().map(col => col.children[2].textContent)), '["Love","Family","Marriage","Career","Wealth","Health"]');
  assert.equal(bars()[0].children[1].children[0].style.height, '80%');             // the bar is 8 tenths full
  const aspects = page().filter(item => /^lg-aspect/.test(item.className));
  assert.equal(aspects.length, 6);
  assert.equal(aspects[0].children[1].textContent, 'Warmth comes easily. A good time to share your feelings.');   // 8: high band
  assert.equal(aspects[2].children[1].textContent, 'Patience helps. Postpone big decisions and avoid arguments.');   // 4: low band
  assert.equal(aspects[0].children[2].textContent, 'Supported by Venus, Moon');
  assert.equal(own.requests.filter(r => r.url === '/api/life-guide').length, 1);
  assert.equal(own.requests.find(r => r.url === '/api/life-guide').body.sign, 2);
  tabs.children[4].listeners.click();                                              // This year
  assert.equal(page().find(item => item.className === 'lg-bars').children[0].children[0].textContent, '9/10');
  assert.equal(own.requests.filter(r => r.url === '/api/life-guide').length, 1);   // all tabs came with one request
  // Another sign: the tiles under the page
  page().find(item => item.className === 'lg-sign').children[1].listeners.click();   // Change
  const tiles = page().find(item => item.className === 'moon-pick').children;
  assert.equal(tiles.length, 12);
  tiles[5].listeners.click();                                                      // Virgo
  await settle();
  assert.equal(own.requests.filter(r => r.url === '/api/life-guide').at(-1).body.sign, 6);
  // Without a chart or a birth date: pick a sign first, nothing is requested
  const none = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), lifeGuide });
  await settle();
  homeCard(none, 'Life Guide').listeners.click();
  await settle();
  assert.match(none.element('lifeguide').children.find(item => item.className === 'tarot-ask').textContent, /Pick your sign/);
  assert.equal(none.requests.filter(r => r.url === '/api/life-guide').length, 0);
});

test('Sign match: two circles, a sign grid, the button stays grey until both signs are chosen, then the 12-point result', async () => {
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }) });
  await settle();
  homeCard(app, 'Sign match').listeners.click();
  const page = () => app.element('signmatch').children;
  assert.equal(page()[0].className, 'page-head');
  const circles = () => page().find(item => item.className === 'sm-slots').children;
  assert.equal(circles()[0].children[1].textContent, 'Choose a sign');
  const see = () => page().find(item => /palm-scan/.test(item.className));
  assert.equal(see().disabled, true); assert.match(see().className, /is-off/);               // grey: nothing chosen
  const tiles = () => page().find(item => item.className === 'moon-pick').children;
  tiles()[0].listeners.click();                                                                // Aries as "You"
  assert.equal(circles()[0].children[1].textContent, 'Aries');
  assert.match(circles()[2].className, /on/);                                                  // on to the partner circle
  assert.equal(see().disabled, true);
  tiles()[7].listeners.click();                                                                // Scorpio as the partner
  assert.equal(see().disabled, false);
  see().listeners.click();
  await settle();
  const result = page().find(item => item.className === 'sm-result');
  assert.equal(result.children[0].textContent, '42%');                                         // Mars lords both (5/5), but 6/8 apart (0/7)
  assert.equal(result.children[1].textContent, 'Average match');
  assert.equal(result.children[3].children[1].textContent, '5 / 5');
  assert.equal(result.children[4].children[1].textContent, '0 / 7');
  assert.match(result.children[5].textContent, /Bhakoot dosha/);
  page().find(item => /chip-btn/.test(item.className) && /36-point/.test(item.textContent)).listeners.click();
  assert.equal(app.element('top').children.find(item => item.id === 'page-relationship').hidden, false);
});

test('Palm camera inside the app: a hand outline, a shutter, one warning when too dark, then the photo is read; gallery and close work', async () => {
  const reading = { heart: 'Heart text.', head: 'Head text.', life: 'Life text.', fate: 'Fate text.', summary: 'Summary text.' };
  let stopped = 0, brightness = 200;
  const stream = { getTracks: () => [{ stop() { stopped += 1; } }] };
  const navigator = { mediaDevices: { getUserMedia: async constraints => { navigator.asked = constraints; return stream; } } };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), palm: { status: 'ok', reading }, navigator });
  await settle();
  const realCreate = app.context.document.createElement;
  app.context.document.createElement = tag => {
    const node = realCreate(tag);
    if (tag === 'canvas') {
      node.getContext = () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(32 * 32 * 4).fill(brightness) }) });
      node.toDataURL = () => 'data:image/jpeg;base64,CAMPHOTO';
    }
    return node;
  };
  homeCard(app, 'Palm reading').listeners.click();
  const scan = () => app.element('palmread').children.find(item => /palm-scan/.test(item.className));
  await scan().listeners.click();
  await settle();
  assert.equal(navigator.asked.video.facingMode.ideal, 'environment'); assert.equal(navigator.asked.audio, false);
  const overlay = app.context.document.body.children.find(item => item.className === 'cam');
  assert.ok(overlay);
  const [video, outline, hint, close, bar] = overlay.children;
  assert.equal(hint.textContent, 'Place your open palm inside the outline');
  assert.equal(outline.tag, 'svg');
  assert.equal(video.muted, true);
  // too dark: one warning, the overlay stays; the second press goes ahead
  brightness = 10;
  await bar.children[1].listeners.click();
  assert.match(hint.textContent, /Too dark/); assert.equal(stopped, 0);
  await bar.children[1].listeners.click();
  await settle(); await settle();
  assert.equal(stopped, 1);                                                          // the camera is released
  const request = app.requests.find(r => r.url === '/api/palm');
  assert.equal(request.body.image, 'data:image/jpeg;base64,CAMPHOTO'); assert.equal(request.body.hand, 'right');
  const photoBox2 = app.element('palmread').children.find(item => item.className === 'palm-photo');
  assert.ok(photoBox2 && photoBox2.children.some(item => item.className === 'palm-preview'));
  // closing releases the camera without reading anything
  app.requests.length = 0;
  homeCard(app, 'Palm reading').listeners.click();
  await scan().listeners.click(); await settle();
  const second = app.context.document.body.children.filter(item => item.className === 'cam').at(-1);
  second.children[3].listeners.click();
  assert.equal(stopped, 2); assert.ok(!app.requests.some(r => r.url === '/api/palm'));
  // no camera permission: the phone's camera app is used instead
  navigator.mediaDevices.getUserMedia = async () => { throw new Error('denied'); };
  const inputs = fakeCamera(app);
  homeCard(app, 'Palm reading').listeners.click();
  await scan().listeners.click(); await settle();
  assert.equal(inputs.length, 1); assert.equal(inputs[0].getAttribute('capture'), 'environment');
});

test('chat answers get a read-aloud button and a row of chips into the other features, replaced by each new answer', async () => {
  const spoken = [];
  class Utterance { constructor(text) { this.text = text; } }
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth, assistant: true });
  app.context.window.speechSynthesis = { speaking: false, speak(item) { spoken.push(item); }, cancel() { spoken.push('cancel'); } };
  app.context.window.SpeechSynthesisUtterance = Utterance;
  await settle();
  app.element('home-question').value = 'Will my plans work out?';
  app.element('home-ask').listeners.submit({ preventDefault() {} });
  await settle(); await settle();
  const log = () => app.element('chat-log').children;
  const answer = log().find(item => item.className === 'chat-message assistant' && /AI answer/.test(item.textContent));
  assert.ok(answer);
  const listen = answer.children.find(item => item.className === 'ai-bar').children.find(item => item.className === 'ai-listen');
  listen.listeners.click();
  assert.equal(spoken[0].text, 'AI answer'); assert.equal(spoken[0].lang, 'te-IN');   // in the language of the app
  const chips = log().at(-1);
  assert.equal(chips.className, 'chat-chips');
  assert.equal(chips.children.length, 4);
  assert.equal(chips.children[0].textContent, '✋ నా అరచేతి రేఖలు');
  chips.children[0].listeners.click();                                                // opens the palm page
  assert.equal(app.element('top').children.find(item => item.id === 'page-palm').hidden, false);
  // A new question removes the old chips; the next answer gets a different set.
  app.element('chat-question').value = 'And my health?';
  app.element('chat-form').listeners.submit({ preventDefault() {} });
  await settle(); await settle();
  assert.equal(log().filter(item => item.className === 'chat-chips').length, 1);
  assert.notEqual(log().at(-1).children[0].textContent, chips.children[0].textContent);
});

test('Life Guide: Today is free; the other tabs carry a video icon and open after one rewarded ad for that sign for the day', async () => {
  const ad = fakeRewardedAdMob();
  const period = scores => Object.fromEntries(['love', 'family', 'marriage', 'career', 'wealth', 'health'].map((area, i) => [area, { score: scores[i], support: [] }]));
  const lifeGuide = { yesterday: period([5, 5, 5, 5, 5, 5]), today: period([8, 6, 4, 7, 5, 3]), tomorrow: period([6, 6, 6, 6, 6, 6]), month: period([4, 4, 4, 4, 4, 4]), year: period([9, 9, 9, 9, 9, 9]) };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth, lifeGuide, capacitor: { Plugins: { AdMob: ad.plugin } }, appAds: { ...resultsConfig, rewarded: { lifeguide: true } } });
  await settle(); await settle();
  homeCard(app, 'Life Guide').listeners.click();
  await settle(); await settle();
  const page = () => app.element('lifeguide').children;
  let tabs = page().find(item => item.className === 'tabs-line');
  assert.equal(JSON.stringify(tabs.children.map(tab => tab.className)), '["locked","on","locked","locked","locked"]');   // Today free, the others carry the video icon
  assert.ok(page().some(item => item.className === 'lg-unlock-note'));
  tabs.children[4].listeners.click();                                              // This year: an ad first
  await settle();
  assert.equal(ad.calls.filter(c => c[0] === 'showRewardVideoAd').length, 1);
  assert.equal(page().find(item => item.className === 'tabs-line').children[1].className, 'on');   // still Today until the ad is earned
  await earnReward(ad);
  tabs = page().find(item => item.className === 'tabs-line');
  assert.equal(tabs.children[4].className, 'on');                                  // the year tab is open now
  assert.ok(tabs.children.every(tab => !/locked/.test(tab.className)));           // and so are the others (one ad per sign per day)
  assert.ok(!page().some(item => item.className === 'lg-unlock-note'));
  tabs.children[0].listeners.click();                                              // Yesterday: no second ad
  await settle();
  assert.equal(ad.calls.filter(c => c[0] === 'showRewardVideoAd').length, 1);
  assert.ok(JSON.parse(storage.getItem('jyotisha.lg-unlock.v1')).signs.includes(2));   // remembered for the day
  // Another sign is locked again.
  page().find(item => item.className === 'lg-sign').children[1].listeners.click();
  page().find(item => item.className === 'moon-pick').children[5].listeners.click();
  await settle();
  assert.match(page().find(item => item.className === 'tabs-line').children[3].className, /locked/);
});

test('Sign match, Moon sign and Numerology: rewarded ads when switched on; your own Moon sign stays free', async () => {
  const ad = fakeRewardedAdMob();
  const config = { ...resultsConfig, rewarded: { signmatch: true, moon: true, numbers: true } };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false, name: 'Sam', dob: '1995-08-15' });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth, capacitor: { Plugins: { AdMob: ad.plugin } }, appAds: config, moonSign: { status: 'ok', readings: {} } });
  await settle(); await settle();
  const shown = () => ad.calls.filter(c => c[0] === 'showRewardVideoAd').length;
  // Sign match: the button plays an ad first (and carries the video icon)
  homeCard(app, 'Sign match').listeners.click();
  const tiles = () => app.element('signmatch').children.find(item => item.className === 'moon-pick').children;
  tiles()[0].listeners.click(); tiles()[7].listeners.click();
  const see = () => app.element('signmatch').children.find(item => /palm-scan/.test(item.className));
  assert.match(see().className, /reward-btn/);
  see().listeners.click(); await settle();
  assert.equal(shown(), 1);
  assert.ok(!app.element('signmatch').children.some(item => item.className === 'sm-result'));   // not yet
  await earnReward(ad);
  assert.ok(app.element('signmatch').children.some(item => item.className === 'sm-result'));
  // Moon sign: another sign asks for an ad, your own does not
  homeCard(app, 'Moon sign').listeners.click();
  await settle(); await settle();
  const moonTiles = () => app.element('moonsign').children.find(item => item.className === 'moon-pick').children;
  moonTiles()[1].listeners.click(); await settle();                                // Taurus is the chart's own Moon sign: free
  assert.equal(shown(), 1);
  moonTiles()[5].listeners.click(); await settle();                                // Virgo: an ad
  assert.equal(shown(), 2);
  await earnReward(ad);
  // Numerology: the form asks for an ad, the saved date of birth does not
  homeCard(app, 'Numerology').listeners.click();
  assert.ok(app.element('numerology').children.some(item => item.className === 'num-tiles'));   // shown from the saved date, no ad
  assert.equal(shown(), 2);
  app.element('numerology').children.find(item => item.className === 'num-who').children[1].listeners.click();   // Change
  const form = app.element('numerology').children.find(item => item.className === 'num-form');
  form.children[0].children[1].value = '2000-01-29';
  assert.match(form.children[2].className, /reward-btn/);
  form.listeners.submit({ preventDefault() {} }); await settle();
  assert.equal(shown(), 3);
});

test('the banner is also hidden while the palm camera is open (it would cover the shutter) and comes back when it closes', async () => {
  const hidden = [];
  const AdMob = { initialize: async () => {}, requestConsentInfo: async () => ({}), showConsentForm: async () => {}, addListener: () => {},
    showBanner: async () => {}, hideBanner: async () => hidden.push('hide'), resumeBanner: async () => hidden.push('resume') };
  const stream = { getTracks: () => [{ stop() {} }] };
  const navigator = { mediaDevices: { getUserMedia: async () => stream } };
  const app = boot({ storage: memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false }), navigator, capacitor: { Plugins: { AdMob } }, appAds: { enabled: true, banner_id: 'ca-app-pub-3940256099942544/6300978111', testing: true } });
  await settle();
  homeCard(app, 'Palm reading').listeners.click();
  await app.element('palmread').children.find(item => /palm-scan/.test(item.className)).listeners.click();
  await settle();
  assert.deepEqual(hidden, ['hide']);                                                // the shutter is not covered by the banner
  app.context.document.body.children.find(item => item.className === 'cam').children[3].listeners.click();   // close
  assert.deepEqual(hidden, ['hide', 'resume']);
});

test('the AI gets the whole chart to reason from: every house with its lord, the Navamsa and the dated dasha timeline', async () => {
  const planets = Object.fromEntries(['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'].map((name, n) => [name, { rashi_index: n + 1, whole_sign_bhava: (n + 1 - 5 + 12) % 12 + 1 }]));
  const dasha = { current_mahadasha: 'Venus', mahadasha: [{ lord: 'Venus', start: '2020-01-01', end: '2040-01-01', current: true }, { lord: 'Sun', start: '2040-01-01', end: '2046-01-01' }],
    antardasha: [{ lord: 'Moon', start: '2025-01-01', end: '2026-01-01', current: false }, { lord: 'Mars', start: '2026-01-01', end: '2027-06-01', current: true }] };
  const birth = { ...syntheticBirth, details: { planets, dasha, navamsa: { lagna_rashi_index: 3, positions: { Venus: 7, Jupiter: 9, Moon: 1, Saturn: 4, Mars: 2 } } } };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth, assistant: true });
  await settle(); await settle();
  await typeInChat(app, 'when will I get married');
  const sent = app.requests.filter(r => r.url === '/api/ask').at(-1).body.facts;
  assert.equal(sent.filter(fact => /^House \d+ \(/.test(fact)).length, 12, sent.join('\n'));
  assert.ok(sent.some(fact => /^House 7 \(\w+\): lord \w+ sits in house \d+ \(\w+\)/.test(fact)));
  assert.ok(sent.some(fact => /^Navamsa \(D9\): Lagna Gemini, Venus Libra/.test(fact)));
  assert.ok(sent.some(fact => /^Mahadasha timeline.*Venus 2020-01-01 to 2040-01-01; Sun 2040/.test(fact)));
  assert.ok(sent.some(fact => /^Antardashas in the current Mahadasha: .*Mars 2026-01-01 to 2027-06-01/.test(fact)));
  assert.ok(sent.every(fact => fact.length <= 700) && sent.length <= 100);
});

test('Life Guide is personal to your own chart (birth star and running dasha), and general for any other sign', async () => {
  const period = scores => Object.fromEntries(['love', 'family', 'marriage', 'career', 'wealth', 'health'].map((area, i) => [area, { score: scores[i], support: [] }]));
  const lifeGuide = { yesterday: period([5, 5, 5, 5, 5, 5]), today: period([8, 6, 4, 7, 5, 3]), tomorrow: period([6, 6, 6, 6, 6, 6]), month: period([4, 4, 4, 4, 4, 4]), year: period([9, 9, 9, 9, 9, 9]) };
  const planets = Object.fromEntries(['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'].map((name, n) => [name, { whole_sign_bhava: n + 1 }]));
  const birth = { ...syntheticBirth, details: { dasha: { current_mahadasha: 'Venus', antardasha: [{ lord: 'Moon', current: false }, { lord: 'Saturn', current: true }] }, planets } };
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth, lifeGuide, lifeGuidePersonal: { tara: 2, shift: 1 } });
  await settle(); await settle();
  homeCard(app, 'Life Guide').listeners.click();
  await settle(); await settle();
  const sent = app.requests.filter(r => r.url === '/api/life-guide').at(-1).body;
  assert.equal(sent.sign, 2);
  assert.equal(JSON.stringify(sent.personal), JSON.stringify({ nakshatra: 17, dasha: [{ lord: 'Venus', house: 6 }, { lord: 'Saturn', house: 7 }] }));   // only chart numbers
  assert.ok(!JSON.stringify(sent).includes('1995') && !JSON.stringify(sent).includes('Hyderabad'));                                                    // never the birth details
  const lines = () => app.element('lifeguide').children.filter(item => /^lg-personal/.test(item.className)).map(item => item.textContent);
  assert.equal(lines()[0], '✨ Personal to your chart: birth star Anuradha · dasha Venus – Saturn');
  assert.equal(lines()[1], 'Your star today: Sampat: supportive');
  // Another sign is general: nothing personal is sent, and the page says so
  const page = () => app.element('lifeguide').children;
  page().find(item => item.className === 'lg-sign').children[1].listeners.click();
  page().find(item => item.className === 'moon-pick').children[5].listeners.click();
  await settle();
  assert.equal(app.requests.filter(r => r.url === '/api/life-guide').at(-1).body.personal, undefined);
  assert.match(lines()[0], /^General for this sign/);
  // Back to your own sign: the personal answer was kept, no new request
  const before = app.requests.filter(r => r.url === '/api/life-guide').length;
  page().find(item => item.className === 'lg-sign').children[1].listeners.click();
  page().find(item => item.className === 'moon-pick').children[1].listeners.click();
  await settle();
  assert.equal(app.requests.filter(r => r.url === '/api/life-guide').length, before);
  assert.match(lines()[0], /^✨ Personal to your chart/);
});

test('Life Guide wording: the AI’s sentences of the day are used (varying by area, tab and your star), the built-in ones until then or when the AI is off', async () => {
  const period = scores => Object.fromEntries(['love', 'family', 'marriage', 'career', 'wealth', 'health'].map((area, i) => [area, { score: scores[i], support: [] }]));
  const lifeGuide = { yesterday: period([8, 8, 8, 8, 8, 8]), today: period([8, 8, 8, 8, 8, 8]), tomorrow: period([8, 8, 8, 8, 8, 8]), month: period([8, 8, 8, 8, 8, 8]), year: period([8, 8, 8, 8, 8, 8]) };
  const lifeGuideText = Object.fromEntries(['love', 'family', 'marriage', 'career', 'wealth', 'health'].map(area => [area, { low: ['L1', 'L2'], mid: ['M1', 'M2'], high: [`${area} high one`, `${area} high two`, `${area} high three`] }]));
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.profile.v1', JSON.stringify({ dob: '1995-08-15', pob: 'Hyderabad, IN', tob: '06:30' }));
  const app = boot({ storage, birth: syntheticBirth, lifeGuide, lifeGuideText });
  await settle(); await settle();
  homeCard(app, 'Life Guide').listeners.click();
  await settle(); await settle(); await settle();
  const lines = () => app.element('lifeguide').children.filter(item => /^lg-aspect/.test(item.className)).map(item => item.children[1].textContent);
  assert.ok(lines().every(line => /high (one|two|three)$/.test(line)), lines().join(' | '));          // the AI's sentences, all from the "high" band
  assert.equal(new Set(lines()).size > 1, true);                                                          // the areas do not all read alike
  const today = lines();
  app.element('lifeguide').children.find(item => item.className === 'tabs-line').children[3].listeners.click();   // This month
  assert.notEqual(lines().join('|'), today.join('|'));                                                    // another tab reads differently
  assert.equal(app.requests.filter(r => r.url === '/api/life-guide-text').length, 1);                     // fetched once for the day
  // The AI is off: the built-in sentences
  const plain = boot({ storage, birth: syntheticBirth, lifeGuide });
  await settle(); await settle();
  homeCard(plain, 'Life Guide').listeners.click();
  await settle(); await settle();
  const builtIn = plain.element('lifeguide').children.filter(item => /^lg-aspect/.test(item.className)).map(item => item.children[1].textContent);
  assert.equal(builtIn[0], 'Warmth comes easily. A good time to share your feelings.');
});

test('day panchang adds Choghadiya, Hora, Lagna and 7-day timings sections', () => {
  const tools = require(path.join(root, 'tools.js'));
  const made = [];
  const ctx = { lang: 'te', clock: iso => iso.slice(11), signName: i => `S${i}`, bodyName: n => n, nowIso: '2026-12-06T08:00',
    section: (title, rows, kind) => { made.push({ title, rows, kind }); return title; },
    weekRows: [6, 7, 8].map(d => ({ date: `2026-12-0${d}`, timings: { rahu_kalam: ['2026-12-06T16:00', '2026-12-06T17:30'], abhijit: ['2026-12-06T11:50', '2026-12-06T12:35'] } })) };
  const day = { date: '2026-12-06',
    choghadiya: [{ name: 'char', quality: 'neutral', night: false, starts_at: '2026-12-06T07:56', ends_at: '2026-12-06T09:20' }, { name: 'shubh', quality: 'good', night: true, starts_at: '2026-12-06T17:41', ends_at: '2026-12-06T19:18' }],
    hora: [{ planet: 'Venus', night: false, starts_at: '2026-12-06T07:29', ends_at: '2026-12-06T08:24' }],
    lagna: [{ rashi_index: 9, starts_at: '2026-12-06T07:23', ends_at: '2026-12-06T09:29' }] };
  const out = tools.daySections(day, ctx);
  assert.equal(out.length, 4);
  assert.match(made[0].title, /చౌఘడియ/);
  assert.match(made[0].rows[0][1][0].text, /చర · 07:56 – 09:20/);
  assert.match(made[0].rows[0][1][0].note, /ఇప్పుడు/, 'the running Choghadiya is marked');
  assert.match(made[1].rows[0][1][0].note, /కొనుగోళ్లు/);
  assert.equal(made[2].rows[0][0], 'S9');
  assert.equal(made[3].rows.length, 4, 'three days plus the note');
  // Regional calendars from the solar month days and the lunar month.
  const regional = { ...day, paksha: 'krishna', lunar_month: 9, adhika_month: false,
    solar_months: { tamil: { sign: 8, day: 20 }, malayalam: { sign: 8, day: 20 }, bengali: { sign: 8, day: 20 } } };
  const dates = tools.regionalDates(regional);
  assert.deepEqual(dates.tamil, { sign: 8, day: 20, cycle: 40 });
  assert.equal(dates.malayalam.year, 1202); assert.equal(dates.bengali.year, 1433);
  assert.deepEqual(dates.lunar, { amanta: 9, purnimanta: 10, paksha: 'krishna', adhika: false, shaka: 1948, vikram: 2083, gujarati: 2083 });
  assert.equal(tools.regionalDates({ ...regional, date: '2027-01-20', lunar_month: 10, paksha: 'shukla', solar_months: { tamil: { sign: 10, day: 6 }, malayalam: { sign: 10, day: 6 }, bengali: { sign: 10, day: 6 } } }).malayalam.year, 1202);
  assert.equal(tools.regionalDates({ ...regional, date: '2026-08-17', solar_months: { tamil: { sign: 5, day: 1 }, malayalam: { sign: 5, day: 1 }, bengali: { sign: 4, day: 32 } } }).malayalam.year, 1202);
  assert.equal(tools.regionalDates({ ...regional, date: '2026-08-16', solar_months: { tamil: { sign: 4, day: 32 }, malayalam: { sign: 4, day: 32 }, bengali: { sign: 4, day: 31 } } }).malayalam.year, 1201);
  made.length = 0;
  tools.daySections(regional, { ...ctx, lang: 'en', names, weekRows: [] });
  const cal = made.find(item => item.title === 'Regional calendars');
  assert.equal(cal.rows[0][1][0].text, 'கார்த்திகை 20, Parabhava year');
  assert.equal(cal.rows[0][1][0].note, 'Karthigai 20');
  assert.match(cal.rows[1][1][0].text, /^വൃശ്ചികം 20, ME 1202$/);
  assert.match(cal.rows[2][1][0].text, /^অগ্রহায়ণ 20, 1433 Bangabda$/);
  assert.match(cal.rows[3][1][0].text, /Krishna paksha/);
  assert.deepEqual(tools.daySections(null, ctx), []);
});

test('Puja & Tools hub: sankalp fills today’s Panchang, beej counter, Ram Shalaka and chart tools', async () => {
  const tools = require(path.join(root, 'tools.js'));
  const day = { date: '2026-12-06', place: 'Hyderabad', weekday_index_sunday_first: 1, sun_rashi_index: 8, lunar_month: 9, samvatsara_index: 40,
    tithi: [{ index: 27, starts_at: null, ends_at: '2026-12-06T10:00' }, { index: 28, starts_at: '2026-12-06T10:00', ends_at: null }],
    nakshatra: [{ index: 14, starts_at: null, ends_at: '2026-12-06T20:00' }] };
  const te = tools.sankalpText(day, { script: 'te', time: '09:00', gotra: 'భారద్వాజ', name: 'రామ', deity: 'venkateswara', wife: true, place: 'Hyderabad' }, names);
  assert.match(te.text, /పరాభవ నామ సంవత్సరే, దక్షిణాయనే, హేమంత ఋతౌ, మార్గశిర మాసే, కృష్ణ పక్షే, ద్వాదశి తిథౌ, భాను వాసరే, చిత్రా నక్షత్రే/);
  assert.match(te.text, /శ్రీమాన్ భారద్వాజ గోత్రః రామ నామధేయః ధర్మపత్నీ సమేతః మమ/);
  assert.match(te.text, /శ్రీ వేంకటేశ్వర స్వామి ప్రీత్యర్థం/);
  const later = tools.sankalpText(day, { script: 'sa', time: '11:00', deity: 'ganesha' }, names);
  assert.match(later.text, /त्रयोदशी तिथौ/, 'the tithi running at the puja time is used');
  assert.match(later.text, /\(गोत्र\) गोत्रः \(नाम\) नामधेयः मम/);
  const en = tools.sankalpText({ ...day, lunar_month: null, sun_rashi_index: 1 }, { script: 'en', time: '09:00', deity: 'shiva' }, names);
  assert.match(en.text, /Uttarayane, Vasanta ritau, Krishna pakshe/);
  // Ishta Devata: Atmakaraka = highest degree; 12th from its Navamsa sign.
  const details = { planets: { Sun: { degree_in_sign: 3, navamsa_rashi_index: 1 }, Moon: { degree_in_sign: 28.5, navamsa_rashi_index: 4 }, Mars: { degree_in_sign: 10, navamsa_rashi_index: 2 },
    Mercury: { degree_in_sign: 2, navamsa_rashi_index: 3 }, Jupiter: { degree_in_sign: 5, navamsa_rashi_index: 3 }, Venus: { degree_in_sign: 9, navamsa_rashi_index: 6 }, Saturn: { degree_in_sign: 1, navamsa_rashi_index: 9 } },
    navamsa: { positions: { Sun: 1, Moon: 4, Mars: 2, Mercury: 3, Jupiter: 3, Venus: 6, Saturn: 9, Rahu: 5, Ketu: 11 } } };
  assert.deepEqual(tools.ishtaDevata(details), { atmakaraka: 'Moon', karakamsha: 4, twelfth: 3, planet: 'Jupiter', byOccupant: true });
  details.navamsa.positions.Jupiter = 7; details.navamsa.positions.Mercury = 8;
  assert.equal(tools.ishtaDevata(details).planet, 'Mercury', 'no planet there: the lord of Gemini');
  assert.deepEqual(tools.weakPlanets({ planets: { Sun: { dignity: 'debilitated', rashi_index: 7, whole_sign_bhava: 1 }, Moon: { whole_sign_bhava: 8 }, Mars: { whole_sign_bhava: 6, dignity: 'own' }, Rahu: { whole_sign_bhava: 12 } } }).map(item => item.planet), ['Sun', 'Moon']);
  assert.equal(tools.SHALAKA_GRID.length, 225);
  for (let k = 0; k < 9; k += 1) {
    let text = ''; for (let i = k; i < 225; i += 9) text += tools.SHALAKA_GRID[i];
    assert.equal(text, tools.CHAUPAIS[k].replace(/[\s।॥]/g, ''), `square ${k + 1} spells chaupai ${k + 1}`);
  }

  // In the app: the menu opens the hub; tiles open each tool.
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage });
  await settle();
  app.element('menu-btn').listeners.click();
  app.element('side-list').children.find(item => item.children[1].textContent === 'పూజ & ఉపకరణాలు').listeners.click();
  const page = app.element('top').children.find(item => item.id === 'page-tools');
  assert.equal(page.hidden, false);
  const hub = page.children[0];
  const tiles = hub.children.filter(item => item.className === 'tool-group').flatMap(group => group.children[1].children);
  assert.ok(['sankalp', 'beej', 'remedies', 'rudraksha', 'ishta', 'shalaka'].every(key => tiles.some(tile => tile.dataset.tool === key)));
  tiles.find(tile => tile.dataset.tool === 'shalaka').listeners.click();
  const panel = hub.children[1];
  const grid = panel.children.find(item => item.className === 'shalaka-grid');
  grid.children[8].listeners.click();
  const contents = node => [node.textContent || '', ...(node.children || []).map(contents)].join(' ');
  assert.match(contents(panel), /సుఫల మనోరథ|సుఫల|मनोरथ/);
  assert.match(contents(panel), /మీ కోరిక నెరవేరుతుంది/);
  hub.children[0].listeners.click();   // back to all tools
  hub.children.filter(item => item.className === 'tool-group').flatMap(group => group.children[1].children).find(tile => tile.dataset.tool === 'sankalp').listeners.click();
  await settle();
  assert.match(contents(hub.children[1]), /సంకల్పం ఎలా చెప్పుకోవాలి/);
  assert.match(contents(hub.children[1]), /మమోపాత్త/);
});

test('numerology extras: Lo Shu, Kua, soul urge, house number, destiny matrix and angel numbers', async () => {
  const tools = require(path.join(root, 'tools.js'));
  const grid = tools.loShu('1990-08-15');
  assert.deepEqual(grid.missing, [2, 3, 4, 7]);
  assert.deepEqual(grid.planes, ['practical', 'will']);
  assert.equal(grid.counts[6], 2, 'Moolank 6 and Bhagyank 6 are added');
  assert.deepEqual(tools.kuaNumber('1990-08-15', 'male'), { kua: 1, group: 'east', year: 1990 });
  assert.equal(tools.kuaNumber('1990-08-15', 'female').kua, 8);
  assert.equal(tools.kuaNumber('2001-01-10', 'male').year, 2000, 'before 4 February the previous year is used');
  assert.equal(tools.kuaNumber('1977-06-01', 'male').kua, 2, 'kua 5 becomes 2 for men');
  assert.deepEqual(tools.nameNumbers('Rama Krishna'), { soul: 3, personality: 11, expression: 5 });
  assert.equal(tools.houseNumber('12B'), 5);
  assert.deepEqual(tools.destinyMatrix('1990-08-15'), { personality: 15, talent: 8, money: 19, karma: 6, comfort: 12 });
  assert.equal(tools.angelNumber('1111').special, '1111');
  assert.equal(tools.angelNumber('777').base, 7);
  // In the app, the hub opens the Lo Shu grid with the saved birth date.
  const storage = memoryStorage({ lang: 'en', city: 'Bengaluru, IN', useLocation: false });
  const app = boot({ storage });
  await settle();
  homeCard(app, 'Puja & Tools').listeners.click();
  const hub = app.element('top').children.find(item => item.id === 'page-tools').children[0];
  const tile = key => hub.children.filter(item => item.className === 'tool-group').flatMap(group => group.children[1].children).find(item => item.dataset.tool === key);
  tile('loshu').listeners.click();
  const panel = hub.children[1], form = panel.children.find(item => item.className === 'tool-form');
  form.children[0].children[1].value = '1990-08-15';
  form.children.at(-1).listeners.click();
  const contents = node => [node.textContent || '', ...(node.children || []).map(contents)].join(' ');
  assert.match(contents(panel), /Practical plane.*Will plane/);
  assert.match(contents(panel), /2: sensitivity and patience/);
  hub.children[0].listeners.click();
  tile('numerology').listeners.click();
  assert.equal(app.element('top').children.find(item => item.id === 'page-numbers').hidden, false, 'shortcut tiles open the existing page');
});

test('fun tools: name letters by star pada, Chinese zodiac, Venus & Mars signs and Saturn return', () => {
  assert.deepEqual(funTools.namakshar(1, 4, 'en'), { all: ['Chu', 'Che', 'Cho', 'La'], pada: 'La' });
  assert.equal(funTools.namakshar(4, 2, 'te').pada, 'వ');
  assert.equal(funTools.namakshar(22, 1, 'hi').pada, 'खी');
  assert.equal(funTools.namakshar(28, 1), null);
  assert.deepEqual(funTools.starFromName('Bhavya'), { nakshatra: 19, pada: 3, sound: 'Bha' });
  assert.equal(funTools.starFromName('Krishna').nakshatra, 5);
  assert.deepEqual([funTools.starFromName('సీత').nakshatra, funTools.starFromName('సీత').pada], [funTools.starFromName('सिया').nakshatra, funTools.starFromName('सिया').pada]);
  assert.equal(funTools.starFromName('రామ').nakshatra, 14);
  assert.equal(funTools.starFromName('Ravi').nakshatra, 14);
  assert.equal(funTools.starFromName(''), null);
  assert.deepEqual(funTools.chineseZodiac('1990-06-15'), { year: 1990, animal: 'horse', element: 'metal', cusp: null });
  assert.equal(funTools.chineseZodiac('2024-01-10').animal, 'rabbit', 'before Chinese New Year: last year');
  const cusp = funTools.chineseZodiac('2024-02-05');
  assert.equal(cusp.animal, 'dragon'); assert.equal(cusp.cusp.animal, 'rabbit'); assert.equal(cusp.element, 'wood');
  // Render each tool with a minimal context.
  const el = (tag, cls, text) => { const node = { tag, className: cls || '', textContent: text || '', children: [], dataset: {}, listeners: {}, value: '',
    append(...kids) { node.children.push(...kids); }, appendChild(kid) { node.children.push(kid); }, replaceChildren(...kids) { node.children = kids; },
    addEventListener(name, fn) { node.listeners[name] = fn; } }; return node; };
  const contents = node => [node.textContent || '', ...(node.children || []).map(contents)].join(' ');
  const store = {};
  const ctx = { lang: 'en', el, todayIso: '2021-05-01', signName: i => `Sign${i}`, bodyName: n => n, names, copy: { makeKundli: 'Make', needKundli: 'Need' },
    load: key => store[key], save: (key, value) => { store[key] = value; }, formatMonth: m => m, userDob: '1990-06-15',
    details: { planets: { Moon: { nakshatra_index: 1, nakshatra_pada: 4 }, Venus: { rashi_index: 2, retrograde: false }, Mars: { rashi_index: 8, retrograde: true }, Saturn: { rashi_index: 10 } },
      saturn_return: [{ number: 1, start: '2020-01', end: '2023-01', age_start: 29.6, age_end: 32.6 }, { number: 2, start: '2049-03', end: '2052-02', age_start: 58.7, age_end: 61.7 }] } };
  const render = key => { const host = el('section'); toolsLib.TOOL_LIST.find(def => def.key === key).render(host, ctx); return host; };
  assert.match(contents(render('namakshar')), /Your name letter: La/);
  assert.match(contents(render('chinese')), /Metal Horse · 1990/);
  const vm = contents(render('venusmars'));
  assert.match(vm, /Venus in Sign2/); assert.match(vm, /Mars in Sign8/); assert.match(vm, /retrograde/);
  const sr = contents(render('saturnreturn'));
  assert.match(sr, /First return: 2020-01 to 2023-01 \(age 29–33\) · You are in it now\./);
  assert.match(sr, /Second return: 2049-03 .* Coming up/);
  const none = el('section'); toolsLib.TOOL_LIST.find(def => def.key === 'venusmars').render(none, { ...ctx, details: null });
  assert.match(contents(none), /Need/);
  assert.ok(['namakshar', 'chinese', 'venusmars', 'saturnreturn', 'twitch', 'moles', 'market'].every(key => toolsLib.TOOL_LIST.some(def => def.key === key)));
  assert.equal(funTools.twitchMeaning('right', 'man'), 'good'); assert.equal(funTools.twitchMeaning('right', 'woman'), 'careful'); assert.equal(funTools.twitchMeaning('left', 'woman'), 'good');
  assert.match(contents(render('twitch')), /good sign/);
  assert.match(contents(render('moles')), /Name and respect/);
  for (const lang of ['te', 'hi']) assert.ok(funTools.MOLE_PLACES.every(key => funTools.MOLES[lang].meaning[key] && funTools.MOLES[lang].places[key]));
  assert.deepEqual(funTools.marketMood(5), { lord: 'Mars', mood: 'jumpy' });
  assert.deepEqual(funTools.marketMood(16), { lord: 'Jupiter', mood: 'calm' });
});

test('market mood tool reads today’s Moon star and always shows the not-advice warning', async () => {
  const el = (tag, cls, text) => { const node = { tag, className: cls || '', textContent: text || '', children: [], append(...kids) { node.children.push(...kids); }, appendChild(kid) { node.children.push(kid); }, replaceChildren(...kids) { node.children = kids; }, addEventListener() {} }; return node; };
  const contents = node => [node.textContent || '', ...(node.children || []).map(contents)].join(' ');
  const host = el('section');
  toolsLib.TOOL_LIST.find(def => def.key === 'market').render(host, { lang: 'en', el, todayIso: '2026-12-06', names, bodyName: n => n, fetchDay: async () => ({ nakshatra: [{ index: 7 }] }) });
  assert.match(contents(host), /NOT investment advice/);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(contents(host), /Punarvasu \(ruled by Jupiter\)/);
  assert.match(contents(host), /calm, hopeful/);
});

test('chart tools: name matching, KP lords, planet strength, Varshphal and Prashna', async () => {
  const match = require(path.join(root, 'match-ui.js'));
  const out = chartTools.nameMatch('Ravi', 'Sita', match);
  assert.equal(out.boy.nakshatra, 14); assert.equal(out.girl.nakshatra, 24);
  assert.ok(out.result.total >= 0 && out.result.total <= 36 && out.result.kootas.length === 8);
  assert.equal(chartTools.nameMatch('Ravi', '', match).result, null);
  // KP: 0° Aries = Ashwini, Ketu star, Ketu sub; 1° Aries is still Ketu sub (Ketu's share is 7/120 of 13°20' = 0.78°), so Venus sub.
  assert.deepEqual(chartTools.kpLords(0.01), { sign: 'Mars', star: 'Ketu', sub: 'Ketu', subSub: 'Ketu' });
  assert.equal(chartTools.kpLords(0.1).subSub, 'Venus');
  assert.equal(chartTools.kpLords(1).sub, 'Venus');
  assert.equal(chartTools.kpLords(359.99).star, 'Mercury');
  const planets = {};
  ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].forEach((name, i) => { planets[name] = { sidereal_longitude: i * 40 + 5, retrograde: name === 'Saturn' }; });
  planets.Sun.sidereal_longitude = 10;   // deep exaltation
  const strength = chartTools.planetStrength({ planets, lagna: { sidereal_longitude: 100 } });
  assert.equal(strength.length, 7); assert.equal(strength[0].percent, 100);
  assert.ok(strength.find(r => r.planet === 'Sun').parts.uchcha > 59);
  const chart = { lagna: { rashi_index: 1, lord: 'Mars' }, moon: { tithi_index: 4 },
    planets: { Mars: { whole_sign_bhava: 10 }, Venus: { whole_sign_bhava: 7 }, Moon: { whole_sign_bhava: 8 }, Jupiter: { whole_sign_bhava: 7 }, Saturn: { whole_sign_bhava: 3 } } };
  const reading = chartTools.prashnaReading(chart, 'marriage');
  assert.deepEqual(reading.reasons.map(r => r.key), ['lagnaLordGood', 'topicLordGood', 'moonBad', 'beneficHelps', 'riktaTithi']);
  assert.equal(reading.verdict, 'effort');
  // Varshphal tool posts the saved birth details with the year.
  const el = (tag, cls, text) => { const node = { tag, className: cls || '', textContent: text || '', children: [], listeners: {}, value: '', append(...k) { node.children.push(...k); }, appendChild(k) { node.children.push(k); }, replaceChildren(...k) { node.children = k; }, addEventListener(n, f) { node.listeners[n] = f; } }; return node; };
  const contents = node => [node.textContent || '', ...(node.children || []).map(contents)].join(' ');
  const posts = [];
  const ctx = { lang: 'en', el, todayIso: '2026-12-06', signName: i => `Sign${i}`, bodyName: n => n, names, copy: { makeKundli: 'Make', needKundli: 'Need' },
    profile: { dob: '1990-06-15', tob: '10:30', pob: 'Hyderabad, IN' },
    post: async (url, body) => { posts.push({ url, body }); return { ok: true, body: { status: 'ok', varshphal: { moment_local: '2026-06-15T15:59', lagna: { rashi_index: 7, lord: 'Venus' }, muntha: { rashi_index: 5, house: 11, lord: 'Sun' }, planets: { Sun: { whole_sign_bhava: 9 } } } } }; } };
  const host = el('section');
  toolsLib.TOOL_LIST.find(def => def.key === 'varshphal').render(host, ctx);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(posts[0], { url: '/api/varshphal', body: { dob: '1990-06-15', tob: '10:30', pob: 'Hyderabad, IN', year: 2026 } });
  assert.match(contents(host), /Varsha Lagna: Sign7/); assert.match(contents(host), /Muntha in the 11th/);
  assert.ok(['namematch', 'kp', 'shadbala', 'varshphal', 'prashna'].every(key => toolsLib.TOOL_LIST.some(def => def.key === key)));
});

test('more tools: yearly horoscope from slow-planet transits, Vastu compass and methodology', async () => {
  assert.equal(moreTools.houseFrom(10, 12), 3); assert.equal(moreTools.houseFrom(1, 1), 1);
  assert.equal(moreTools.quality('Jupiter', 11), 'good'); assert.equal(moreTools.quality('Saturn', 8), 'hard'); assert.equal(moreTools.quality('Jupiter', 1), 'mixed');
  const transits = { Jupiter: [{ sign: 4, start: '2027-01-25', end: '2027-06-25' }, { sign: 5, start: '2027-06-26', end: '2027-12-31' }], Saturn: [{ sign: 12, start: '2027-01-01', end: '2027-12-31' }], Rahu: [{ sign: 10, start: '2027-01-01', end: '2027-12-31' }] };
  const scores = moreTools.yearScores(transits, 1, 2027);   // Aries Moon: Jupiter 4th then 5th, Saturn 12th, Rahu 10th
  assert.equal(scores[0].score, -1, 'January: Jupiter not yet in a listed sign, Saturn in the 12th');
  assert.equal(scores[2].score, -2, 'March: Jupiter 4th and Saturn 12th');
  assert.equal(scores[7].score, 0, 'August: Jupiter 5th balances Saturn 12th');
  assert.equal(moreTools.directionOf(0), 'N'); assert.equal(moreTools.directionOf(44), 'NE'); assert.equal(moreTools.directionOf(350), 'N'); assert.equal(moreTools.directionOf(225), 'SW');
  assert.equal(moreTools.headingFrom({ webkitCompassHeading: 90 }), 90);
  assert.equal(moreTools.headingFrom({ absolute: true, alpha: 90 }), 270);
  assert.equal(moreTools.headingFrom({ absolute: false, alpha: 90 }), null);
  for (const lang of ['en', 'te', 'hi']) {
    const y = moreTools.YEARLY[lang];
    assert.ok(['jupiter', 'saturn', 'rahu'].every(key => y[key].length === 12), `${lang} yearly texts`);
    const v = moreTools.VASTU[lang];
    assert.ok(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].every(key => v.good[key] && v.avoid[key] && v.dirs[key] && v.lord[key]), `${lang} vastu`);
    assert.equal(moreTools.METHOD[lang].sections.length, 7);
  }
  // The yearly tool posts the year and writes each transit with its house from the chosen Moon sign.
  const el = (tag, cls, text) => { const node = { tag, className: cls || '', textContent: text || '', children: [], listeners: {}, value: '', append(...k) { node.children.push(...k); }, appendChild(k) { node.children.push(k); }, replaceChildren(...k) { node.children = k; }, addEventListener(n, f) { node.listeners[n] = f; } }; return node; };
  const contents = node => [node.textContent || '', ...(node.children || []).map(contents)].join(' ');
  const posts = [];
  const host = el('section');
  toolsLib.TOOL_LIST.find(def => def.key === 'yearly').render(host, { lang: 'en', el, todayIso: '2027-01-10', moonSign: 1, signName: i => `Sign${i}`, monthName: m => `M${m}`,
    post: async (url, body) => { posts.push({ url, body }); return { ok: true, body: { status: 'ok', year: 2027, transits } }; } });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(posts[0], { url: '/api/year-transits', body: { year: 2027 } });
  const text = contents(host);
  assert.match(text, /Jupiter in Sign5 \(your house 5\)/);
  assert.match(text, /Saturn on your Moon|Sade Sati begins/);
  assert.match(text, /Go carefully in: M2, M3, M4, M5, M6 /);
  assert.ok(['yearly', 'vastu', 'method'].every(key => toolsLib.TOOL_LIST.some(def => def.key === key && def.group === 'more')));
});

test('home-screen widget gets the city and Panchang names in the user’s language', async () => {
  const calls = [];
  const PanchangWidget = { configure: async options => { calls.push(options); return { changed: true }; } };
  boot({ storage: memoryStorage({ lang: 'te', city: 'Hyderabad, IN', useLocation: false }), capacitor: { Plugins: { PanchangWidget } } });
  await settle(); await settle();
  assert.ok(calls.length >= 1, 'the widget is configured on start-up');
  const config = calls.at(-1);
  assert.equal(config.place, 'Hyderabad, IN');
  assert.equal(config.lang, 'te');
  assert.equal(config.weekdays.length, 7);
  assert.equal(config.tithis.length, 30);
  assert.equal(config.nakshatras.length, 27);
  assert.ok(config.tithis.every(Boolean) && config.nakshatras.every(Boolean) && config.weekdays.every(Boolean));
  assert.match(config.nakshatras[0], /[ఀ-౿]/, 'names are in Telugu');
  assert.match(config.labels.rahu, /[ఀ-౿]/);
  assert.ok(config.labels.until && config.offline);
  assert.ok(Object.keys(config.specials.titles).length >= 5, 'special-day titles for the widget');
  assert.match(config.specials.titles.ekadashi, /[\u0C00-\u0C7F]/);
  assert.ok(Object.values(config.specials.ekadashi).every(title => /[\u0C00-\u0C7F]/.test(title)));
});

test('server morning notification: the phone joins its language/time topic and does not schedule its own morning copy', async () => {
  const calls = { schedule: [] }, topics = [];
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }), cancel: async () => {},
    schedule: async ({ notifications }) => { calls.schedule.push(notifications); }, addListener: () => {},
  };
  const FirebaseMessaging = {
    subscribeToTopic: async ({ topic }) => { topics.push(['+', topic]); },
    unsubscribeFromTopic: async ({ topic }) => { topics.push(['-', topic]); }, addListener: () => {},
  };
  const storage = memoryStorage({ lang: 'te', city: 'Bengaluru, IN', useLocation: false });
  storage.setItem('jyotisha.notify.v1', JSON.stringify({ on: true, asked: true, time: '06:45' }));
  boot({ storage, morningPush: true, capacitor: { Plugins: { LocalNotifications, FirebaseMessaging }, getPlatform: () => 'android' } });
  for (let i = 0; i < 6; i += 1) await settle();
  assert.ok(topics.some(([sign, topic]) => sign === '+' && topic === 'morning-te-0630'));
  assert.equal(storage.getItem('jyotisha.push.morning.v1'), 'morning-te-0630');
  const scheduled = calls.schedule.at(-1) || [];
  assert.equal(scheduled.filter(item => item.id >= 7100 && item.id <= 7107).length, 0, 'no phone morning copy while the server sends it');
});

test('rich day guides: why, stories, day plan, mantras in en/te/hi; Ekadashi Parana and Sankashti moonrise on the card', async () => {
  const guides = require(path.join(root, 'puja-guides.js'));
  const rich = ['vaikunta_ekadashi', 'ekadashi', 'pradosham', 'masik_shivaratri', 'sankashti_chaturthi', 'purnima', 'amavasya', 'datta_jayanti',
    'makar_sankranti', 'vasant_panchami', 'ratha_saptami', 'maha_shivaratri'];
  for (const key of rich) for (const lang of ['en', 'te', 'hi']) {
    const guide = guides.guideFor(key, lang);
    for (const field of ['why', 'day', 'mantras']) assert.ok(Array.isArray(guide[field]) && guide[field].length >= 2, `${key} ${lang} ${field}`);
    if (lang !== 'en') assert.equal(guide.day.length, guides.guideFor(key, 'en').day.length, `${key} ${lang} day steps match English`);
  }
  assert.equal(guides.guideKey('karthika_last_monday_masik_shivaratri'), 'masik_shivaratri');
  assert.match(guides.summary('vaikunta_ekadashi', 'te', 'mokshada'), /గీతా జయంతి/);
  assert.doesNotMatch(guides.summary('vaikunta_ekadashi', 'te', 'utpanna'), /గీతా జయంతి/);
});
