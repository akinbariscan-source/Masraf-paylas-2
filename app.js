// Masraf Paylaş-2 — paylaşılan seyahatler (Firebase Firestore + anonim oturum)
(() => {
  'use strict';

  // ---------- Sabitler ----------
  const CURRENCIES = {
    TRY: { label: 'Türk Lirası', symbol: '₺', decimals: 2 },
    EUR: { label: 'Euro', symbol: '€', decimals: 2 },
    USD: { label: 'ABD Doları', symbol: '$', decimals: 2 },
    GBP: { label: 'İngiliz Sterlini', symbol: '£', decimals: 2 },
    JPY: { label: 'Japon Yeni', symbol: '¥', decimals: 0 },
    OTHER: { label: 'Diğer', symbol: '', decimals: 2 },
  };
  // Katanya listesi (57 masraf): [ödeyen, kuruş, açıklama, kimin için]
  const KATANYA = [["BA",900,"Sigara",["AB"]],["AB",4000,"Taksi",["BA","SÇ","AB"]],["BA",6800,"İlk Akşam yemek",["BA","SÇ","AB"]],["BA",1050,"Vermut",["BA","SÇ","AB"]],["BA",5000,"Yürüyüş Turu",["BA","SÇ","AB"]],["BA",5250,"Kızarmış Balık",["BA","SÇ","AB","MY","DYY"]],["BA",1250,"Yemek",["BA","SÇ","AB","MY","DYY"]],["BA",1100,null,["AB"]],["BA",7312,"Bialetti",["AB"]],["BA",1710,"Nespresso",["BA"]],["BA",2000,"Pesto",["AB"]],["BA",4000,"Vermut",["BA","SÇ","AB","MY","DYY"]],["BA",727,"Market",["BA","SÇ"]],["BA",4553,"Veteriner",["BA","SÇ"]],["BA",18050,"Şarap Tadımı",["BA","SÇ","AB","MY","DYY"]],["BA",8250,"Tadım Sonrası İçim",["BA","SÇ","AB","MY","DYY"]],["BA",1750,"Sandviç",["BA","SÇ","AB","MY","DYY"]],["BA",460,null,["BA","SÇ"]],["BA",1500,null,["SÇ"]],["BA",1200,"We Are together  Kruvasan",["BA","SÇ","AB","MY","DYY"]],["AB",800,"KÜPE",["SÇ"]],["BA",600,"Papirüs",["SÇ","BA"]],["BA",600,"Magnet",["SÇ","BA"]],["BA",1300,"Kurabiye",["SÇ","BA"]],["DYY",12700,"Sirakuza Öğle Yemek",["BA","SÇ","AB","MY","DYY"]],["BA",800,"Kilise",["BA","SÇ","AB","DYY"]],["BA",2550,"Taormina Otobüs",["BA","SÇ","AB","MY","DYY"]],["BA",4800,"Sirakuza Otobüs",["BA","SÇ","AB","MY","DYY"]],["BA",3500,"Havaalanı Otobüs",["BA","SÇ","AB","MY","DYY"]],["BA",2320,"Sirakuza Aperol",["BA","SÇ","AB","MY","DYY"]],["DYY",9800,"Akşam Yemek",["BA","SÇ","AB","MY","DYY"]],["BA",2350,"Soğan",["SÇ","BA"]],["BA",1050,"Vermut",["AB","DYY","BA"]],["BA",950,"Sabah",["SÇ","BA"]],["BA",2700,"Tax",["BA","SÇ","AB"]],["BA",3000,"Teleferik",["BA","SÇ"]],["BA",14000,"Pizzacı",["BA","SÇ","AB","MY","DYY"]],["BA",7600,"Sefora",["SÇ"]],["BA",400,null,["SÇ","BA"]],["AB",4600,"İçki",["BA","SÇ","AB","MY","DYY"]],["AB",12210,"Yemek 3/5",["BA","AB","SÇ"]],["BA",2150,"Kahvaltı",["BA","SÇ"]],["BA",16500,"Şarap Tadımı",["BA","SÇ"]],["BA",3700,"Duvar",["BA","SÇ"]],["AB",23600,"Son Akşam Yemek",["BA","SÇ","AB","MY","DYY"]],["BA",1300,"Bambar",["BA","SÇ"]],["BA",2000,"Market",["BA","SÇ"]],["BA",12800,"Market",["BA","SÇ"]],["BA",1200,"Vergi",["BA","SÇ"]],["BA",1600,"Vergi",["BA","SÇ"]],["DYY",14700,"Son Öğlen Pizza",["BA","SÇ","AB","MY","DYY"]],["BA",23637,"OTEL",["AB"]],["BA",23637,"OTEL",["BA","SÇ"]],["BA",21855,"OTEL",["AB"]],["BA",21855,"OTEL",["BA","SÇ"]],["DYY",46565,"Etna Turu",["BA","SÇ","AB"]],["BA",2200,"Çıkış harcı",["SÇ"]]];
  const LS_KEY = 'masraf-paylas-trips-v1';

  const ICON = {
    plus: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>',
    arrow: '<svg class="arrow" viewBox="0 0 24 24" fill="currentColor"><path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>',
    pdf: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/></svg>',
  };

  // ---------- Yardımcılar ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const symbolOf = (t) => t.currency === 'OTHER' ? ((t.customCurrency || '').trim() || '¤') : CURRENCIES[t.currency].symbol;
  const decimalsOf = (t) => (CURRENCIES[t.currency] || CURRENCIES.EUR).decimals;
  const currencyLabel = (t) => t.currency === 'OTHER' ? `${symbolOf(t)} (Diğer)` : `${CURRENCIES[t.currency].symbol} ${CURRENCIES[t.currency].label}`;
  const totalOf = (t) => t.expenses.reduce((a, e) => a + e.cents, 0);

  function money(t) { return makeMoney(symbolOf(t), decimalsOf(t)); }
  // Masrafın girildiği para birimi ('' = seyahatin kendi para birimi)
  function curMoney(t, code) {
    if (!code) return money(t);
    const c = CURRENCIES[code] || CURRENCIES.EUR;
    return makeMoney(c.symbol, c.decimals);
  }
  const CUR_CODES = ['TRY', 'EUR', 'USD', 'GBP', 'JPY'];
  function parseRate(s) {
    s = String(s || '').replace(/\s/g, '').replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    const v = parseFloat(s);
    return v > 0 ? v : null;
  }
  const rateText = (v) => String(v).replace('.', ',');
  // Formdaki tutarın seyahat para birimindeki karşılığı (kuruş); geçersizse null
  function formCents(t) {
    const f = S.f;
    const om = curMoney(t, f.cur);
    const orig = om.parse(f.amount);
    if (orig == null) return null;
    if (!f.cur) return orig;
    const rate = parseRate(f.rate);
    if (rate == null) return null;
    const unit = decimalsOf(t) >= 2 ? 1 : 100;
    const c = Math.round(orig * rate / unit) * unit;
    return c > 0 ? c : null;
  }
  function makeMoney(sym, dec) {
    const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const fmt = (c) => nf.format(c / 100) + ' ' + sym;
    return {
      dec, sym,
      fmt,
      signed: (c) => c > 0 ? '+' + fmt(c) : c < 0 ? '−' + fmt(-c) : fmt(0),
      parse(text) {
        let s = String(text).replace(/\s/g, '');
        if (!s) return null;
        if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
        else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
        if (!/^\d+(\.\d+)?$/.test(s)) return null;
        const f = 10 ** dec;
        const v = Math.round(parseFloat(s) * f + 1e-9) / f;
        if (!(v > 0)) return null;
        return Math.round(v * 100);
      },
      toInput: (c) => (c / 100).toFixed(dec).replace('.', ','),
    };
  }

  // Tarih: iki rakamdan sonra otomatik nokta → GG.AA.YYYY
  function formatDateTyping(raw, deleting) {
    const d = raw.replace(/\D/g, '').slice(0, 8);
    let out = d.slice(0, 2);
    if (d.length > 2 || (d.length === 2 && !deleting)) out += '.' + d.slice(2, 4);
    if (d.length > 4 || (d.length === 4 && !deleting)) out += '.' + d.slice(4, 8);
    return out;
  }
  function validDate(s) {
    const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s);
    if (!m) return false;
    const dd = +m[1], mm = +m[2], yy = +m[3];
    const dt = new Date(yy, mm - 1, dd);
    return dt.getFullYear() === yy && dt.getMonth() === mm - 1 && dt.getDate() === dd;
  }
  function today() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear();
  }

  // ---------- Hesaplama (Android / iOS sürümüyle aynı) ----------
  function calculate(people, expenses, decimals) {
    const unit = decimals >= 2 ? 1 : decimals === 1 ? 10 : 100;
    const r = (x) => Math.round(x / unit) * unit;
    const names = [];
    const add = (n) => { if (!names.includes(n)) names.push(n); };
    people.forEach(add);
    expenses.forEach((e) => { add(e.payer); e.for.forEach(add); });
    const idx = new Map(names.map((n, i) => [n, i]));
    const n = names.length;
    const gross = Array.from({ length: n }, () => new Array(n).fill(0));
    const paid = new Array(n).fill(0), share = new Array(n).fill(0);
    let total = 0, count = 0;
    for (const e of expenses) {
      const bens = [...new Set(e.for)];
      if (!bens.length || !(e.cents > 0)) continue;
      count++; total += e.cents;
      const p = idx.get(e.payer);
      paid[p] += e.cents;
      const per = e.cents / bens.length;
      for (const b of bens) {
        const bi = idx.get(b);
        share[bi] += per;
        if (bi !== p) gross[bi][p] += per;
      }
    }
    const net = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const diff = gross[i][j] - gross[j][i];
      const c = r(Math.abs(diff));
      if (!c) continue;
      net.push(diff > 0 ? { from: names[i], to: names[j], cents: c } : { from: names[j], to: names[i], cents: c });
    }
    net.sort((a, b) => idx.get(a.from) - idx.get(b.from) || b.cents - a.cents);
    const bal = new Array(n).fill(0);
    for (const d of net) { bal[idx.get(d.from)] -= d.cents; bal[idx.get(d.to)] += d.cents; }
    const summaries = names.map((name, i) => ({ name, paid: paid[i], share: r(share[i]), balance: bal[i] }));
    const grossList = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const c = r(gross[i][j]);
      if (i !== j && c > 0) grossList.push({ from: names[i], to: names[j], cents: c });
    }
    const debtors = names.map((nm, i) => ({ nm, c: -bal[i] })).filter((x) => x.c > 0).sort((a, b) => b.c - a.c);
    const creditors = names.map((nm, i) => ({ nm, c: bal[i] })).filter((x) => x.c > 0).sort((a, b) => b.c - a.c);
    const minT = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const m = Math.min(debtors[i].c, creditors[j].c);
      minT.push({ from: debtors[i].nm, to: creditors[j].nm, cents: m });
      debtors[i].c -= m; creditors[j].c -= m;
      if (!debtors[i].c) i++;
      if (!creditors[j].c) j++;
    }
    return { total, count, net, summaries, gross: grossList, minT };
  }


  ICON.share = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5C15 14.17 10.33 13 8 13zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>';
  ICON.send = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg>';
  ICON.join = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>';

  const LS = {
    get(k, d) { try { const v = localStorage.getItem('mp2-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mp2-' + k, JSON.stringify(v)); } catch (e) { /* depolama kapalı */ } },
  };

  // ---------- Firebase ----------
  const CFG = window.FIREBASE_CONFIG || null;
  const configured = !!(CFG && CFG.apiKey && CFG.projectId && !/BURAYA|YOUR_/i.test(CFG.apiKey + CFG.projectId));
  let db = null, auth = null, FV = null;
  const cloud = { uid: null, ready: false, error: null, userLoaded: false };
  const me = { name: LS.get('name', ''), trips: [] };
  const live = new Map(); // tripId → { state, meta, members, expenses, pending, unsubs }

  function initFirebase() {
    if (!configured) { cloud.error = 'config'; render(); return; }
    if (!window.firebase) { cloud.error = 'sdk'; render(); return; }
    firebase.initializeApp(CFG);
    auth = firebase.auth();
    db = firebase.firestore();
    FV = firebase.firestore.FieldValue;
    try { db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) { /* eski tarayıcı */ }
    auth.onAuthStateChanged((u) => {
      if (u) { cloud.uid = u.uid; cloud.error = null; onSignedIn(); return; }
      auth.signInAnonymously().catch(() => {
        cloud.error = navigator.onLine ? 'auth' : 'offline';
        render();
      });
    });
  }

  let userUnsub = null;
  function onSignedIn() {
    if (userUnsub) userUnsub();
    userUnsub = db.collection('users').doc(cloud.uid).onSnapshot((s) => {
      const d = s.exists ? s.data() : {};
      if (d.name) { me.name = d.name; LS.set('name', d.name); }
      me.trips = Array.isArray(d.trips) ? d.trips.slice() : [];
      cloud.ready = true; cloud.userLoaded = true;
      if (me.name && !s.exists) {
        // Ad bu cihazda var ama sunucuda yok: kaydet
        db.collection('users').doc(cloud.uid).set({ name: me.name }, { merge: true }).catch(() => {});
      }
      syncSubscriptions();
      maybeHandleJoin();
      scheduleRender();
    }, () => { cloud.error = 'denied'; render(); });
  }

  function syncSubscriptions() {
    const want = new Set(me.trips);
    for (const [id, L] of live) if (!want.has(id)) { L.unsubs.forEach((u) => u()); clearTimeout(L.timer); live.delete(id); }
    for (const id of want) if (!live.has(id)) subscribeTrip(id);
  }

  function subscribeTrip(id) {
    const L = { state: 'loading', meta: null, members: [], expenses: [], pending: false, unsubs: [], attempts: 0, timer: null };
    live.set(id, L);
    attach(id, L);
  }
  // Yeni oluşturulan ya da yeni katılınan seyahatte sunucu yazmayı dinlemeden önce görebilir;
  // izin hatası gelirse birkaç kez yeniden denenir.
  function attach(id, L) {
    L.unsubs.forEach((u) => u()); L.unsubs = [];
    const tref = db.collection('trips').doc(id);
    const fail = () => {
      L.unsubs.forEach((u) => u()); L.unsubs = [];
      if (live.get(id) !== L) return;
      if (L.attempts < 4) {
        L.attempts++;
        clearTimeout(L.timer);
        L.timer = setTimeout(() => { if (live.get(id) === L) attach(id, L); }, 1200 * L.attempts);
      } else { L.state = 'denied'; scheduleRender(); }
    };
    L.unsubs.push(tref.onSnapshot({ includeMetadataChanges: true }, (s) => {
      if (!s.exists) { L.state = s.metadata.fromCache ? (L.meta ? L.state : 'loading') : 'missing'; if (!s.metadata.fromCache) L.meta = null; }
      else { L.state = 'ok'; L.meta = s.data(); L.metaPending = s.metadata.hasPendingWrites; L.attempts = 0; }
      scheduleRender();
    }, fail));
    L.unsubs.push(tref.collection('members').onSnapshot((q) => {
      L.members = q.docs.map((d) => Object.assign({ id: d.id }, d.data())).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
      scheduleRender();
    }, fail));
    L.unsubs.push(tref.collection('expenses').onSnapshot({ includeMetadataChanges: true }, (q) => {
      L.expenses = q.docs.map((d) => Object.assign({ id: d.id }, d.data()))
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || (a.id < b.id ? -1 : 1));
      L.pending = q.metadata.hasPendingWrites;
      scheduleRender();
    }, fail));
  }
  function retryDenied() {
    for (const [id, L] of live) if (L.state === 'denied' || L.state === 'missing') { L.attempts = 3; L.state = 'loading'; attach(id, L); }
  }

  function tripObj(id) {
    const L = live.get(id);
    if (!L || L.state !== 'ok' || !L.meta) return null;
    const m = L.meta;
    return {
      id,
      title: m.title || 'Seyahat',
      currency: CURRENCIES[m.currency] ? m.currency : 'EUR',
      customCurrency: m.customCurrency || null,
      people: Array.isArray(m.people) ? m.people : [],
      closed: !!m.closed,
      createdAt: m.createdAt || 0,
      ownerUid: m.ownerUid,
      ownerName: m.ownerName || '',
      inviteCode: m.inviteCode || null,
      isOwner: m.ownerUid === cloud.uid,
      members: L.members,
      expenses: L.expenses,
      pending: L.pending || L.metaPending,
    };
  }
  const allTrips = () => me.trips.map(tripObj).filter(Boolean).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const brokenTrips = () => me.trips.filter((id) => { const L = live.get(id); return L && (L.state === 'missing' || L.state === 'denied'); });
  const myMember = (t) => t.members.find((x) => x.uid === cloud.uid) || null;
  const nameOf = (t, uid, fallback) => { const mm = t.members.find((x) => x.uid === uid); return (mm && mm.name) || fallback || 'Biri'; };

  const tripRef = (id) => db.collection('trips').doc(id);
  const userRef = () => db.collection('users').doc(cloud.uid);
  function errText(e) {
    const c = e && e.code;
    if (c === 'permission-denied') return 'Bu işlem için izniniz yok.';
    if (c === 'unavailable') return 'Sunucuya ulaşılamadı; internet gelince tekrar deneyin.';
    return 'İşlem kaydedilemedi.';
  }
  // Yazmalar internetsizken de hemen ekranda görünür; sunucu reddederse uyarı çıkar.
  const fire = (p, msg) => { p.catch((e) => { console.warn(e); toast(msg || errText(e)); }); };

  function randomCode(n) {
    const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const a = new Uint32Array(n); crypto.getRandomValues(a);
    return Array.from(a, (x) => abc[x % abc.length]).join('');
  }

  // ---------- Yazma işlemleri ----------
  function createTrip({ title, currency, customCurrency, people, expenses, importedFrom }) {
    const ref = db.collection('trips').doc();
    const now = Date.now();
    const list = (expenses || []).map((e, i) => Object.assign({}, cleanExpense(e), {
      createdBy: cloud.uid, createdByName: me.name, createdAt: now + i,
    }));
    const first = db.batch();
    first.set(ref, {
      title, currency, customCurrency: customCurrency || null, people: people || [], closed: false,
      createdAt: now, ownerUid: cloud.uid, ownerName: me.name, inviteCode: null, importedFrom: importedFrom || null,
    });
    first.set(ref.collection('members').doc(cloud.uid), { uid: cloud.uid, name: me.name, person: null, joinedAt: now });
    first.set(userRef(), { name: me.name, trips: FV.arrayUnion(ref.id) }, { merge: true });
    list.slice(0, 400).forEach((e) => first.set(ref.collection('expenses').doc(), e));
    fire(first.commit());
    for (let i = 400; i < list.length; i += 450) {
      const b = db.batch();
      list.slice(i, i + 450).forEach((e) => b.set(ref.collection('expenses').doc(), e));
      fire(b.commit());
    }
    return ref.id;
  }
  function cleanExpense(e) {
    const o = { date: e.date || null, payer: e.payer, cents: e.cents, note: e.note || null, for: (e.for || []).slice() };
    if (e.orig) o.orig = { cur: e.orig.cur, cents: e.orig.cents, rate: e.orig.rate };
    return o;
  }
  function saveExpense(t, e, existing) {
    const col = tripRef(t.id).collection('expenses');
    const ref = existing ? col.doc(existing.id) : col.doc();
    fire(ref.set(Object.assign(cleanExpense(e), {
      createdBy: cloud.uid, createdByName: me.name, createdAt: existing ? existing.createdAt : Date.now(),
    })));
    return ref.id;
  }
  function restoreExpense(t, e) {
    const data = Object.assign(cleanExpense(e), { createdBy: e.createdBy, createdByName: e.createdByName, createdAt: e.createdAt });
    fire(tripRef(t.id).collection('expenses').doc(e.id).set(data));
  }
  function deleteExpenseDoc(t, id) { fire(tripRef(t.id).collection('expenses').doc(id).delete()); }
  function updateTripMeta(t, fields) { fire(tripRef(t.id).update(fields)); }
  function addPersonToTrip(t, name) { fire(tripRef(t.id).update({ people: FV.arrayUnion(name) })); }
  function removePersonFromTrip(t, name) { fire(tripRef(t.id).update({ people: FV.arrayRemove(name) })); }
  function setMyPerson(t, person) { fire(tripRef(t.id).collection('members').doc(cloud.uid).update({ person: person || null })); }

  function rotateInvite(t) {
    const code = randomCode(24);
    const b = db.batch();
    b.set(db.collection('invites').doc(code), { tripId: t.id, createdBy: cloud.uid, createdAt: Date.now() });
    if (t.inviteCode) b.delete(db.collection('invites').doc(t.inviteCode));
    b.update(tripRef(t.id), { inviteCode: code });
    fire(b.commit(), 'Davet bağlantısı oluşturulamadı.');
    return code;
  }
  function removeMember(t, uid) {
    fire(tripRef(t.id).collection('members').doc(uid).delete());
    rotateInvite(t); // çıkarılan kişi eski bağlantıyla geri dönemesin
  }
  function leaveTrip(t) {
    const b = db.batch();
    b.delete(tripRef(t.id).collection('members').doc(cloud.uid));
    b.set(userRef(), { trips: FV.arrayRemove(t.id) }, { merge: true });
    fire(b.commit());
  }
  function deleteTrip(t) {
    const b = db.batch();
    if (t.inviteCode) b.delete(db.collection('invites').doc(t.inviteCode));
    b.delete(tripRef(t.id));
    b.set(userRef(), { trips: FV.arrayRemove(t.id) }, { merge: true });
    fire(b.commit());
  }
  function forgetTrip(id) { fire(userRef().set({ trips: FV.arrayRemove(id) }, { merge: true })); }
  function saveName(name) {
    me.name = name; LS.set('name', name);
    if (!cloud.uid) return;
    fire(userRef().set({ name }, { merge: true }));
    for (const t of allTrips()) {
      if (myMember(t)) fire(tripRef(t.id).collection('members').doc(cloud.uid).update({ name }));
    }
  }

  // ---------- Davete katılma ----------
  function extractCode(text) {
    const s = String(text || '').trim();
    const m = /join=([A-Za-z0-9]{20,40})/.exec(s);
    if (m) return m[1];
    const m2 = /^[A-Za-z0-9]{20,40}$/.exec(s);
    return m2 ? s : null;
  }
  let pendingJoin = null;
  (function readHash() {
    const c = extractCode(location.hash);
    if (c) {
      pendingJoin = c;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    }
  })();
  function maybeHandleJoin() {
    if (!pendingJoin || !cloud.ready || !me.name) return;
    // iPhone'da Safari'de açıldıysa önce ana ekrana ekleme seçeneği sunulur
    if (isIOS() && !isStandalone() && !S.joinChoiceMade) { S.dialog = 'joinLanding'; renderOverlay(); return; }
    const code = pendingJoin; pendingJoin = null;
    joinWithCode(code);
  }
  async function joinWithCode(code) {
    if (!code) { toast('Bağlantı ya da kod tanınmadı.'); return; }
    if (!navigator.onLine) { toast('Davete katılmak için internet gerekli.'); return; }
    S.busy = 'Davete katılınıyor…'; render();
    try {
      const inv = await db.collection('invites').doc(code).get({ source: 'server' });
      if (!inv.exists) { toast('Bu davet bağlantısı geçersiz ya da yenilenmiş. Seyahat sahibinden yeni bağlantı isteyin.'); return; }
      const tripId = inv.data().tripId;
      if (!me.trips.includes(tripId)) {
        // Önce üyelik sunucuya yazılsın, sonra listeye eklensin (seyahat ancak üyelikten sonra okunabilir)
        try {
          await tripRef(tripId).collection('members').doc(cloud.uid).set({ uid: cloud.uid, name: me.name, person: null, joinedAt: Date.now(), code });
        } catch (e) {
          if (!(e && e.code === 'permission-denied')) throw e; // zaten üyeyse devam
        }
        await userRef().set({ name: me.name, trips: FV.arrayUnion(tripId) }, { merge: true });
      }
      openTripById(tripId); S.askWho = true;
      toast('Seyahate katıldınız.');
      window.scrollTo(0, 0);
    } catch (e) {
      toast(errText(e));
    } finally {
      S.busy = null; render();
    }
  }

  // ---------- Durum ----------
  const S = {
    view: 'trips', tripId: null,
    dialog: null,
    editingId: null,
    f: { date: '', payer: null, amount: '', note: '', for: [], cur: '', rate: '' },
    errors: false,
    personName: '',
    nameDraft: '',
    joinDraft: '',
    confirm: null,
    askWho: false,
    busy: null,
    joinChoiceMade: false,
  };
  const trip = () => (S.tripId ? tripObj(S.tripId) : null);
  const ratesOf = (id) => LS.get('rates-' + id, {});

  function resetForm() {
    const t = trip();
    const mine = t && myMember(t);
    S.editingId = null;
    S.f = { date: '', payer: (mine && mine.person && t.people.includes(mine.person)) ? mine.person : null, amount: '', note: '', for: [], cur: '', rate: '' };
    S.errors = false;
  }

  // ---------- Bildirim ----------
  let toastTimer = null;
  function toast(msg, actionLabel, action) {
    const old = document.querySelector('.toast');
    if (old) old.remove();
    clearTimeout(toastTimer);
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    const span = document.createElement('span'); span.textContent = msg; el.appendChild(span);
    if (actionLabel) {
      const b = document.createElement('button'); b.textContent = actionLabel;
      b.onclick = () => { el.remove(); action(); };
      el.appendChild(b);
    }
    document.body.appendChild(el);
    toastTimer = setTimeout(() => el.remove(), 4500);
  }

  // ---------- Kurulum ve yardımcı ekranlar ----------
  const app = document.getElementById('app');
  const overlay = document.getElementById('overlay');

  let installEvent = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; scheduleRender(); });
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function installNote() {
    if (isStandalone()) return '';
    if (installEvent) return `<div class="note">${ICON.info}<span class="grow">Uygulama gibi kullanmak ve internetsiz açmak için ana ekrana ekleyin.</span><button class="btn btn-tonal" data-act="install">Yükle</button></div>`;
    if (isIOS()) return `<div class="note">${ICON.info}<span class="grow">Ana ekrana eklemek için Safari'de <b>Paylaş</b> simgesine, sonra <b>Ana Ekrana Ekle</b>'ye dokunun.</span></div>`;
    return '';
  }

  function themeLabel() {
    const p = LS.get('theme', 'auto');
    return { auto: 'Tema: saate göre', light: 'Tema: açık', dark: 'Tema: koyu' }[p] || 'Tema: saate göre';
  }

  function statusBadge() {
    const pending = allTrips().some((t) => t.pending);
    if (!navigator.onLine) return `<span class="status"><span class="dot"></span>İnternetsiz${pending ? ' · değişiklikler bağlantı gelince gönderilecek' : ''}</span>`;
    return `<span class="status cloud"><span class="dot"></span>${pending ? 'Gönderiliyor…' : 'Eşitlendi'}</span>`;
  }

  function viewMessage(title, body, extra) {
    return `<header class="top"><div class="titles"><h1>Masraf Paylaş-2</h1></div></header>
      <section class="card empty"><h2>${title}</h2><p class="hint" style="font-size:.95rem">${body}</p>${extra || ''}</section>`;
  }

  function viewName() {
    return `<header class="top"><div class="titles"><h1>Masraf Paylaş-2</h1></div></header>
      <section class="card empty">
        <h2>Hoş geldiniz</h2>
        <p class="hint" style="font-size:.95rem">Seyahatlerinizi arkadaşlarınızla paylaşabilir, masrafları birlikte girebilirsiniz. Başlamak için adınızı yazın; seyahati paylaştığınız kişiler masraflarınızın yanında bu adı görür.</p>
        <div class="field"><label for="nameInput">Adınız</label>
          <div class="input-wrap"><input id="nameInput" maxlength="24" placeholder="örn. Barış" value="${esc(S.nameDraft)}" autocomplete="given-name"></div></div>
        <div class="actions"><button class="btn btn-primary" data-act="saveName">Devam</button></div>
        ${pendingJoin ? '<p class="hint">Devam edince davet edildiğiniz seyahate katılacaksınız.</p>' : ''}
      </section>`;
  }

  // ---------- Görünümler ----------
  function viewTrips() {
    const trips = allTrips();
    const broken = brokenTrips();
    let h = `<header class="top"><div class="titles"><h1>Seyahatlerim</h1><div class="sub">${statusBadge()}</div></div>
      <button class="btn btn-primary" data-act="newTrip">${ICON.plus}Yeni seyahat</button></header>
      <div class="stack">${installNote()}
      <div class="toolbar">
        <button class="btn btn-outline" data-act="openJoin">${ICON.join}Davete katıl</button>
        <span class="grow"></span>
        <button class="btn btn-text small" data-act="editName">Adım: ${esc(me.name)}</button>
        <button class="btn btn-text small" data-act="theme">${themeLabel()}</button>
      </div>`;
    const loading = me.trips.some((id) => { const L = live.get(id); return !L || L.state === 'loading'; });
    if (!trips.length && !broken.length) {
      if (loading) {
        h += '<p class="hint">Seyahatler yükleniyor…</p>';
      } else {
        h += `<section class="card empty">
          <h2>Ortak masrafları birlikte tutun</h2>
          <p class="hint" style="font-size:.95rem">Bir seyahat açın, para birimini seçin, masrafları girin. <b>Paylaş</b> ile bağlantıyı WhatsApp'tan gönderin: katılan herkes masrafları görür ve kendi masraflarını ekler. Kimse başkasının masrafını değiştiremez.</p>
          <div class="actions">
            <button class="btn btn-primary" data-act="newTrip">${ICON.plus}Yeni seyahat</button>
            <button class="btn btn-outline" data-act="importKatanya">Katanya listesini yükle (57 masraf)</button>
          </div>
        </section>`;
      }
    }
    for (const t of trips) {
      const m = money(t);
      const shared = t.members.length > 1;
      h += `<div class="trip">
        <button class="open" data-act="openTrip" data-id="${esc(t.id)}">
          <span class="name">${esc(t.title)} ${t.closed ? `<span class="badge is-closed">${ICON.lock}Kapalı</span>` : '<span class="badge is-open">Açık</span>'}${shared ? `<span class="badge is-shared">${ICON.share}${t.members.length} kişi</span>` : ''}</span>
          <span class="meta">${esc(currencyLabel(t))} · ${t.expenses.length} masraf${t.isOwner ? '' : ` · Sahibi: ${esc(t.ownerName || nameOf(t, t.ownerUid))}`}</span>
          <span class="total num">${esc(m.fmt(totalOf(t)))}</span>
        </button>
        <button class="icon-btn" data-act="${t.isOwner ? 'askDeleteTrip' : 'askLeaveTrip'}" data-id="${esc(t.id)}" aria-label="${t.isOwner ? 'Seyahati sil' : 'Seyahatten ayrıl'}">${ICON.trash}</button>
      </div>`;
    }
    for (const id of broken) {
      const L = live.get(id);
      h += `<div class="note">${ICON.info}<span class="grow">${L.state === 'missing' ? 'Bir seyahat sahibi tarafından silinmiş.' : 'Bir seyahate artık erişiminiz yok (sahibi sizi çıkarmış olabilir).'}</span><button class="btn btn-text" data-act="forgetTrip" data-id="${esc(id)}">Listeden kaldır</button></div>`;
    }
    h += '</div>' + backupCard();
    return h;
  }

  function backupCard() {
    return `<div style="height:18px"></div><section class="card"><h2>Yedek</h2>
      <p class="hint">Seyahatler sunucuda saklanır ve internetsizken de açılır. İsterseniz bir kopyasını dosya olarak indirebilirsiniz. Eski Masraf Paylaş uygulamasının yedeğini de buradan yükleyebilirsiniz.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-outline" data-act="exportBackup">Yedeği indir</button>
        <button class="btn btn-outline" data-act="importBackup">Yedekten yükle</button>
        <input type="file" id="backupFile" accept=".json,application/json" hidden>
      </div></section>`;
  }

  function viewTrip(t) {
    const m = money(t);
    const f = S.f;
    const mine = myMember(t);
    const allOn = t.people.length > 0 && t.people.every((p) => f.for.includes(p));
    const amountCents = formCents(t);
    const om = curMoney(t, f.cur);
    const curOptions = [`<option value=""${!f.cur ? ' selected' : ''}>${esc(m.sym)}${t.currency !== 'OTHER' ? ' ' + t.currency : ''}</option>`]
      .concat(CUR_CODES.filter((c) => c !== t.currency).map((c) => `<option value="${c}"${f.cur === c ? ' selected' : ''}>${CURRENCIES[c].symbol} ${c}</option>`)).join('');
    const dateBad = f.date && !validDate(f.date);
    const others = t.members.length - 1;
    let h = `<header class="top">
      <button class="icon-btn" data-act="home" aria-label="Seyahatlerim">${ICON.back}</button>
      <div class="titles"><h1>${esc(t.title)}</h1><div class="sub"><span>${esc(currencyLabel(t))}</span>${t.closed ? `<span class="badge is-closed">${ICON.lock}Kapalı</span>` : ''}${others > 0 ? `<span class="badge is-shared">${ICON.share}${t.members.length} kişi</span>` : ''}</div></div>
      <button class="icon-btn" data-act="openShare" aria-label="Paylaş ve üyeler">${ICON.share}</button>
      ${t.isOwner ? `<button class="icon-btn" data-act="editTrip" aria-label="Başlık ve para birimi">${ICON.edit}</button>` : ''}
    </header><div class="stack">`;

    if (t.closed) {
      h += `<div class="note">${ICON.lock}<span class="grow">Bu seyahat kaydedilip kapatıldı. Masraflar yalnızca görüntülenebilir.</span>${t.isOwner ? '<button class="btn btn-text" data-act="reopen">Yeniden aç</button>' : ''}</div>`;
    } else {
      // Kişiler
      const mePerson = mine && mine.person && t.people.includes(mine.person) ? mine.person : '';
      h += `<section class="card"><h2>Kişiler</h2>
        <div style="display:flex;gap:8px;align-items:center">
          <div class="input-wrap" style="flex:1"><input id="personName" placeholder="Kişi adı (örn. BA)" maxlength="20" value="${esc(S.personName)}" autocomplete="off" aria-label="Kişi adı"></div>
          <button class="btn btn-tonal" data-act="addPerson">${ICON.plus}Ekle</button>
        </div>
        ${t.people.length ? `<div class="chips">${t.people.map((p) => `<span class="chip person${p === mePerson ? ' me' : ''}">${esc(p)}${p === mePerson ? ' <small>(siz)</small>' : ''}${t.isOwner ? `<button data-act="removePerson" data-name="${esc(p)}" aria-label="${esc(p)} kişisini sil">${ICON.close}</button>` : ''}</span>`).join('')}</div>`
          : '<p class="hint">Masrafa katılan kişileri ekleyin.</p>'}
        ${t.people.length ? `<div class="who-row${S.askWho && !mePerson ? ' attention' : ''}"><label for="mePerson">Listede siz hangisisiniz?</label>
          <select id="mePerson"><option value="">Seçin</option>${t.people.map((p) => `<option value="${esc(p)}"${p === mePerson ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></div>` : ''}
      </section>`;

      // Masraf formu
      h += `<section class="card" id="formCard"><h2>${S.editingId ? 'Masrafı düzenle' : 'Yeni masraf'}</h2>
        <div class="row2">
          <div class="field"><label for="fDate">Tarih <span class="hint">(isteğe bağlı)</span></label>
            <div class="input-wrap${dateBad && S.errors ? ' invalid' : ''}"><input id="fDate" inputmode="numeric" placeholder="GG.AA.YYYY" maxlength="10" value="${esc(f.date)}" autocomplete="off"><button class="btn btn-text" data-act="today" type="button">Bugün</button></div>
            ${dateBad && S.errors ? '<p class="error">Tarihi GG.AA.YYYY olarak girin (örn. 14.10.2026).</p>' : ''}
          </div>
          <div class="field"><label for="fAmount">Ne kadar ödedi? *</label>
            <div class="input-wrap${S.errors && amountCents == null ? ' invalid' : ''}"><input id="fAmount" class="num" inputmode="decimal" placeholder="${om.dec === 0 ? 'örn. 1500' : 'örn. 12,50'}" value="${esc(f.amount)}" autocomplete="off"><select id="fCur" class="cur-select" aria-label="Para birimi">${curOptions}</select></div>
            ${S.errors && amountCents == null ? `<p class="error">${f.cur && parseRate(f.rate) == null ? 'Kuru girin.' : 'Geçerli bir tutar girin.'}</p>` : ''}
          </div>
        </div>
        ${f.cur ? `<div class="field"><label for="fRate">Kur</label>
          <div class="rate-row"><span class="num">1 ${esc(CURRENCIES[f.cur].symbol)} =</span>
            <div class="input-wrap${S.errors && parseRate(f.rate) == null ? ' invalid' : ''}" style="flex:1;max-width:180px"><input id="fRate" class="num" inputmode="decimal" placeholder="örn. 1,07" value="${esc(f.rate)}" autocomplete="off"><span class="suffix">${esc(m.sym)}</span></div></div>
          <p class="hint" id="convHint" style="font-variant-numeric:tabular-nums">${convHintText(t)}</p></div>` : ''}
        <div class="field"><span class="label">Kim ödedi? *</span>
          ${t.people.length ? `<div class="chips">${t.people.map((p) => `<button class="chip${f.payer === p ? ' on' : ''}" data-act="payer" data-name="${esc(p)}" aria-pressed="${f.payer === p}">${f.payer === p ? ICON.check : ''}${esc(p)}</button>`).join('')}</div>` : '<p class="error">Önce yukarıdan kişi ekleyin.</p>'}
          ${S.errors && !f.payer ? '<p class="error">Ödeyen kişiyi seçin.</p>' : ''}
        </div>
        <div class="field"><label for="fNote">Açıklama <span class="hint">(isteğe bağlı)</span></label>
          <div class="input-wrap"><input id="fNote" placeholder="örn. Akşam yemeği" maxlength="60" value="${esc(f.note)}" autocomplete="off"></div>
        </div>
        <div class="field">
          <div class="label-row"><span class="label">Kimin için ödedi? *</span>${t.people.length ? `<button class="btn btn-text" data-act="allFor">${allOn ? 'Hiçbiri' : 'Hepsi'}</button>` : ''}</div>
          <div class="chips">${t.people.map((p) => { const on = f.for.includes(p); return `<button class="chip${on ? ' on' : ''}" data-act="for" data-name="${esc(p)}" aria-pressed="${on}">${on ? ICON.check : ''}${esc(p)}</button>`; }).join('')}</div>
          ${S.errors && !f.for.length ? '<p class="error">En az bir kişi seçin.</p>' : ''}
          <p class="hint" id="perPerson" style="font-variant-numeric:tabular-nums">${perPersonText(t)}</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          ${S.editingId ? '<button class="btn btn-outline" data-act="cancelEdit">Vazgeç</button>' : ''}
          <button class="btn btn-tonal" style="flex:1" data-act="submit">${S.editingId ? ICON.check + 'Güncelle' : ICON.plus + 'Masrafı ekle'}</button>
        </div>
      </section>`;
    }

    // Masraf listesi
    h += `<div class="list-head"><h2>Masraflar (${t.expenses.length})</h2><span class="hint num">Toplam ${esc(m.fmt(totalOf(t)))}</span></div>`;
    if (others > 0 && !t.closed) h += '<p class="hint" style="margin-top:-6px">Yalnızca kendi eklediğiniz masrafları değiştirebilirsiniz.</p>';
    if (!t.expenses.length) h += '<p class="hint">Henüz masraf yok.</p>';
    const rows = t.expenses.map((e, i) => ({ e, no: i + 1 })).reverse();
    for (const { e, no } of rows) {
      const isMine = e.createdBy === cloud.uid;
      const by = isMine ? 'Siz' : nameOf(t, e.createdBy, e.createdByName);
      const inner = `<span class="body">
          <span class="t" style="display:block"><span class="no">${no}.</span> ${e.note ? esc(e.note) : '<i>Açıklama yok</i>'}</span>
          <span class="m" style="display:block">${e.date ? esc(e.date) + ' · ' : ''}Ödeyen: ${esc(e.payer)}</span>
          <span class="m" style="display:block">Kimin için: ${esc((e.for || []).join(', '))}</span>
          ${others > 0 || !isMine ? `<span class="m by${isMine ? ' mine' : ''}" style="display:block">Ekleyen: ${esc(by)}</span>` : ''}
        </span>
        <span class="amt num" style="text-align:right">${esc(m.fmt(e.cents))}${e.orig ? `<span class="m" style="display:block;font-weight:500">${esc(curMoney(t, e.orig.cur).fmt(e.orig.cents))} × ${esc(rateText(e.orig.rate))}</span>` : ''}</span>`;
      if (t.closed || !isMine) {
        h += `<div class="expense" style="padding-right:16px">${inner}</div>`;
      } else {
        h += `<div class="expense clickable${S.editingId === e.id ? ' editing' : ''}">
          <button data-act="editExpense" data-id="${esc(e.id)}" style="all:unset;display:flex;align-items:center;gap:10px;flex:1;min-width:0;cursor:pointer" aria-label="Masrafı düzenle">${inner}</button>
          <button class="icon-btn" data-act="deleteExpense" data-id="${esc(e.id)}" aria-label="Masrafı sil">${ICON.trash}</button>
        </div>`;
      }
    }
    h += '</div>';
    h += `<div class="bottom-bar"><div class="inner">
      ${t.closed || !t.isOwner ? '' : '<button class="btn btn-outline btn-big" data-act="askClose">Kaydet ve kapat</button>'}
      <button class="btn btn-primary btn-big" data-act="calculate">HESAPLA</button>
    </div></div>`;
    return h;
  }

  function convHintText(t) {
    if (!S.f.cur) return '';
    const c = formCents(t);
    return c == null ? 'Tutar ve kur girildiğinde seyahat para birimindeki karşılığı burada görünür.' : `Hesaba ${money(t).fmt(c)} olarak girer.`;
  }

  function perPersonText(t) {
    const m = money(t);
    const c = formCents(t);
    if (c == null || !S.f.for.length) return '';
    return `Kişi başı pay: ${m.fmt(Math.round(c / S.f.for.length))} (${S.f.for.length} kişi)`;
  }

  function debtRows(list, m, strong) {
    return list.map((d) => `<div class="debt${strong ? ' strong' : ''}"><span class="who"><span class="p">${esc(d.from)}</span>${ICON.arrow}<span class="p">${esc(d.to)}</span></span><span class="v num">${esc(m.fmt(d.cents))}</span></div>`).join('');
  }

  function viewResult(t) {
    const m = money(t);
    const r = calculate(t.people, t.expenses, m.dec);
    let h = `<header class="top">
      <button class="icon-btn" data-act="backToTrip" aria-label="Seyahate dön">${ICON.back}</button>
      <div class="titles"><h1>Hesap Sonucu</h1><div class="sub">${esc(t.title)}</div></div>
    </header><div class="stack">
    <div class="result-actions">
      <button class="btn btn-tonal" data-act="copyResult">${ICON.copy}Kopyala</button>
      <button class="btn btn-primary" data-act="makePdf">${ICON.pdf}PDF oluştur</button>
    </div>`;
    h += `<section class="receipt">
      <div class="kicker">Toplam harcama</div>
      <div class="grand num">${esc(m.fmt(r.total))}</div>
      <div class="hint">${r.count} masraf · ${r.summaries.length} kişi · ${esc(currencyLabel(t))}</div>
      <hr class="dash">
      <div class="kicker" style="margin-bottom:4px">En az transferle kapatma</div>
      ${r.minT.length ? debtRows(r.minT, m, true) : '<p>Borç yok, herkes ödeşmiş görünüyor.</p>'}
      <p class="hint" style="margin-top:8px">Bu ${r.minT.length} ödeme yapıldığında herkes ödeşmiş olur.</p>
      <hr class="dash">
      <div class="kicker" style="margin-bottom:4px">Kim kime ne kadar ödeyecek? (masraf bazında)</div>
      ${r.net.length ? debtRows(r.net, m, false) : '<p>Borç yok.</p>'}
      <p class="hint" style="margin-top:8px">Herkes, kimin masrafından borçlandıysa ona öder; karşılıklı borçlar mahsup edildi. Bu yolla ${r.net.length} ödeme gerekir.</p>
    </section>
    <div style="height:6px"></div>`;
    h += `<section class="card"><h2>Kişi bazında özet</h2><div class="table-wrap"><table class="sum">
      <thead><tr><th>Kişi</th><th>Ödediği</th><th>Payı</th><th>Bakiye</th></tr></thead><tbody>
      ${r.summaries.map((s) => `<tr><td><b>${esc(s.name)}</b></td><td class="num">${esc(m.fmt(s.paid))}</td><td class="num">${esc(m.fmt(s.share))}</td><td class="num ${s.balance > 0 ? 'pos' : s.balance < 0 ? 'neg' : ''}">${esc(m.signed(s.balance))}</td></tr>`).join('')}
      </tbody></table></div><p class="hint">Bakiye = ödediği − payına düşen. Artı: alacaklı, eksi: borçlu.</p></section>`;
    h += `<section class="card"><h2>Brüt borçlar (mahsup öncesi)</h2><p class="hint">Soldaki kişinin, sağdakinin ödediği masraflardan doğan borcu.</p><div>${debtRows(r.gross, m, false)}</div></section>`;
    h += `<p class="hint" style="padding:0 4px">Yöntem: Her masraf, "kimin için" seçilen kişilere eşit bölünür. Listede olup masrafı ödemeyen herkes, kendi payı kadar ödeyene borçlanır. Kendi için yapılan masraf borç oluşturmaz.</p>`;
    h += '</div>';
    return h;
  }

  function resultText(t) {
    const m = money(t);
    const r = calculate(t.people, t.expenses, m.dec);
    const lines = [`${t.title} – Masraf Paylaşım Hesabı`, `Toplam: ${m.fmt(r.total)} (${r.count} masraf)`, '', 'En az transferle kapatma:'];
    r.minT.forEach((d) => lines.push(`• ${d.from} → ${d.to}: ${m.fmt(d.cents)}`));
    lines.push('', 'Kim kime ne kadar ödeyecek (masraf bazında):');
    r.net.forEach((d) => lines.push(`• ${d.from} → ${d.to}: ${m.fmt(d.cents)}`));
    lines.push('', 'Kişi bazında bakiye:');
    r.summaries.forEach((s) => lines.push(`• ${s.name}: ${m.signed(s.balance)}`));
    return lines.join('\n');
  }

  // ---------- Diyaloglar ----------
  const scrim = (inner, label) => `<div class="scrim" data-act="closeDialog"><div class="dialog" role="dialog" aria-modal="true"${label ? ` aria-label="${esc(label)}"` : ''} data-stop>${inner}</div></div>`;

  function inviteUrl(code) {
    const base = location.origin + location.pathname.replace(/index\.html$/, '');
    return `${base}#join=${code}`;
  }
  function inviteMessage(t, code) {
    return `${me.name || 'Bir arkadaşın'} seni "${t.title}" seyahatinin masraflarına davet etti. Masrafları birlikte tutalım:\n${inviteUrl(code)}\n\nUygulamadan katılmak için "Davete katıl"a dokunup bu kodu gir: ${code}`;
  }

  function dialogShare(t) {
    const mine = myMember(t);
    const code = t.inviteCode;
    let h = `<h3>${t.isOwner ? 'Seyahati paylaş' : 'Seyahat üyeleri'}</h3>`;
    if (t.isOwner) {
      h += `<p class="hint" style="margin:0">Bağlantıyı alan kişi bu seyahatin masraflarını görür ve kendi masraflarını ekler. Kimse başkasının masrafını değiştiremez. Bağlantıyı yalnızca davet etmek istediğiniz kişilere gönderin.</p>`;
      if (code) {
        h += `<div class="linkbox"><span class="num">${esc(inviteUrl(code))}</span></div>
          <div class="actions" style="justify-content:stretch">
            <button class="btn btn-primary" style="flex:1" data-act="sendInvite">${ICON.send}Bağlantıyı gönder</button>
            <button class="btn btn-tonal" data-act="copyInvite">${ICON.copy}Kopyala</button>
          </div>
          <p class="hint" style="margin:0">Uygulama içinden katılmak için kod: <b class="num">${esc(code)}</b>${navigator.onLine ? '' : '<br>İnternetsizsiniz: bağlantı internete bağlandığınızda çalışmaya başlar.'}</p>
          ${S.confirm === 'rotate'
            ? '<div class="confirm-row"><span>Eski bağlantı çalışmaz hale gelir. Emin misiniz?</span><button class="btn btn-text" data-act="cancelConfirm">Vazgeç</button><button class="btn btn-danger" data-act="rotateInvite">Yenile</button></div>'
            : '<button class="btn btn-text" style="align-self:flex-start" data-act="confirmRotate">Bağlantıyı yenile (eskisi geçersiz olur)</button>'}`;
      } else {
        h += `<p class="hint">Davet bağlantısı hazırlanıyor…</p>`;
      }
    }
    h += `<div class="label" style="margin-top:6px">Üyeler (${t.members.length})</div><div class="members">`;
    for (const mm of t.members) {
      const isMe = mm.uid === cloud.uid;
      const isOwnerRow = mm.uid === t.ownerUid;
      h += `<div class="member"><span class="grow"><b>${esc(mm.name || 'İsimsiz')}</b>${isMe ? ' <small>(siz)</small>' : ''}${isOwnerRow ? ' <span class="badge is-open">Sahip</span>' : ''}${mm.person ? `<span class="m">Listede: ${esc(mm.person)}</span>` : ''}</span>
        ${t.isOwner && !isMe ? (S.confirm === 'remove:' + mm.uid
          ? `<button class="btn btn-text" data-act="cancelConfirm">Vazgeç</button><button class="btn btn-danger" data-act="removeMember" data-uid="${esc(mm.uid)}">Çıkar</button>`
          : `<button class="btn btn-text" data-act="confirmRemove" data-uid="${esc(mm.uid)}">Çıkar</button>`) : ''}
      </div>`;
    }
    h += '</div>';
    if (t.isOwner && t.members.length > 1) h += '<p class="hint" style="margin:0">Birini çıkardığınızda davet bağlantısı otomatik yenilenir. Çıkarılan kişinin eklediği masraflar seyahatte kalır.</p>';
    if (!t.isOwner && mine) {
      h += S.confirm === 'leave'
        ? '<div class="confirm-row"><span>Seyahatten ayrılırsanız masraflarınız seyahatte kalır ama artık göremezsiniz.</span><button class="btn btn-text" data-act="cancelConfirm">Vazgeç</button><button class="btn btn-danger" data-act="leaveTrip">Ayrıl</button></div>'
        : '<button class="btn btn-text" style="align-self:flex-start;color:var(--neg)" data-act="confirmLeave">Seyahatten ayrıl</button>';
    }
    h += '<div class="actions"><button class="btn btn-primary" data-act="closeDialog">Tamam</button></div>';
    return scrim(h, 'Paylaş');
  }

  function dialogTrip(initial) {
    const lastPeople = (allTrips()[0] && allTrips()[0].people) || [];
    const d = S.td;
    const isNew = !initial;
    const valid = d.title.trim() && (d.currency !== 'OTHER' || d.custom.trim());
    return scrim(`
      <h3 id="dlgTitle">${isNew ? 'Yeni seyahat' : 'Seyahati düzenle'}</h3>
      <div class="field"><label for="tdTitle">Seyahat başlığı *</label><div class="input-wrap"><input id="tdTitle" placeholder="örn. İtalya" maxlength="40" value="${esc(d.title)}" autocomplete="off"></div></div>
      <div class="field"><span class="label">Para birimi</span>
        <div class="chips">${Object.keys(CURRENCIES).map((c) => `<button class="chip${d.currency === c ? ' on' : ''}" data-act="tdCurrency" data-cur="${c}" aria-pressed="${d.currency === c}">${d.currency === c ? ICON.check : ''}${c === 'OTHER' ? 'Diğer' : CURRENCIES[c].symbol + ' ' + c}</button>`).join('')}</div>
        <p class="hint">${d.currency === 'OTHER' ? 'Kendi para biriminizi yazın.' : esc(CURRENCIES[d.currency].label) + (d.currency === 'JPY' ? ' (kuruşsuz; tutarlar tam sayıya yuvarlanır)' : '')}</p>
      </div>
      ${d.currency === 'OTHER' ? `<div class="field"><label for="tdCustom">Para birimi kodu / simgesi *</label><div class="input-wrap"><input id="tdCustom" placeholder="örn. CHF" maxlength="6" value="${esc(d.custom)}" autocomplete="off"></div></div>` : ''}
      ${isNew && lastPeople.length ? `<label class="check"><input type="checkbox" id="tdCopy" ${d.copy ? 'checked' : ''}><span>Kişileri önceki seyahatten al (${esc(lastPeople.join(', '))})</span></label>` : ''}
      <div class="actions"><button class="btn btn-text" data-act="closeDialog">İptal</button><button class="btn btn-primary" data-act="saveTrip" ${valid ? '' : 'disabled style="opacity:.5;cursor:not-allowed"'}>${isNew ? 'Oluştur' : 'Kaydet'}</button></div>`, isNew ? 'Yeni seyahat' : 'Seyahati düzenle');
  }

  let lastOverlay = null;
  function renderOverlay() {
    const t = trip();
    let h = '';
    if (S.dialog === 'newTrip') h = dialogTrip(null);
    else if (S.dialog === 'editTrip' && t) h = dialogTrip(t);
    else if (S.dialog === 'share' && t) h = dialogShare(t);
    else if (S.dialog === 'join') {
      h = scrim(`<h3>Davete katıl</h3>
        <p class="hint" style="margin:0">Size gönderilen bağlantıyı ya da kodu yapıştırın.</p>
        <div class="input-wrap"><input id="joinInput" placeholder="Bağlantı veya kod" value="${esc(S.joinDraft)}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
        <div class="actions"><button class="btn btn-text" data-act="closeDialog">İptal</button><button class="btn btn-primary" data-act="doJoin">Katıl</button></div>`, 'Davete katıl');
    } else if (S.dialog === 'joinLanding') {
      h = scrim(`<h3>Bir seyahate davet edildiniz</h3>
        <p style="margin:0">Uygulamayı ana ekrandan kullanacaksanız <b>önce ana ekrana ekleyin</b>: Safari'de <b>Paylaş → Ana Ekrana Ekle</b>. Sonra ana ekrandaki <b>Masraf Paylaş-2</b>'yi açıp <b>Davete katıl</b>'a dokunun ve bu kodu yapıştırın:</p>
        <div class="linkbox"><b class="num">${esc(pendingJoin || '')}</b></div>
        <div class="actions" style="justify-content:stretch"><button class="btn btn-tonal" style="flex:1" data-act="copyCode">${ICON.copy}Kodu kopyala</button></div>
        <p class="hint" style="margin:0">iPhone'da Safari ile ana ekrandaki uygulama ayrı çalışır; Safari'de katılırsanız ana ekrandaki uygulamada seyahati göremezsiniz.</p>
        <div class="actions"><button class="btn btn-text" data-act="joinInSafari">Safari'de katıl</button><button class="btn btn-primary" data-act="closeDialog">Tamam</button></div>`, 'Davet');
    } else if (S.dialog === 'editName') {
      h = scrim(`<h3>Adınız</h3>
        <p class="hint" style="margin:0">Seyahati paylaştığınız kişiler masraflarınızın yanında bu adı görür.</p>
        <div class="input-wrap"><input id="nameEdit" maxlength="24" value="${esc(S.nameDraft)}" autocomplete="given-name"></div>
        <div class="actions"><button class="btn btn-text" data-act="closeDialog">İptal</button><button class="btn btn-primary" data-act="saveNameEdit">Kaydet</button></div>`, 'Adınız');
    } else if (S.dialog === 'confirmClose' && t) {
      h = scrim(`<h3>"${esc(t.title)}" kaydedilip kapatılsın mı?</h3>
        <p style="margin:0">Masraflar saklanır, hesap her zaman görüntülenebilir. Kapalı seyahate kimse yeni masraf giremez; gerekirse yeniden açabilirsiniz.</p>
        <div class="actions"><button class="btn btn-text" data-act="closeDialog">İptal</button><button class="btn btn-primary" data-act="closeTrip">Kaydet ve kapat</button></div>`);
    } else if (S.dialog && S.dialog.deleteTrip) {
      const dt = tripObj(S.dialog.deleteTrip);
      if (dt) h = scrim(`<h3>"${esc(dt.title)}" silinsin mi?</h3>
        <p style="margin:0">Seyahat${dt.members.length > 1 ? ' tüm üyeler için' : ''} kalıcı olarak silinecek.</p>
        <div class="actions"><button class="btn btn-text" data-act="closeDialog">İptal</button><button class="btn btn-danger" data-act="deleteTrip" data-id="${esc(dt.id)}">Sil</button></div>`);
    } else if (S.dialog && S.dialog.leaveTrip) {
      const dt = tripObj(S.dialog.leaveTrip);
      if (dt) h = scrim(`<h3>"${esc(dt.title)}" seyahatinden ayrılınsın mı?</h3>
        <p style="margin:0">Eklediğiniz masraflar seyahatte kalır ama siz artık göremezsiniz. Tekrar katılmak için yeni bir davet bağlantısı gerekir.</p>
        <div class="actions"><button class="btn btn-text" data-act="closeDialog">İptal</button><button class="btn btn-danger" data-act="leaveTripList" data-id="${esc(dt.id)}">Ayrıl</button></div>`);
    }
    const ae = document.activeElement;
    const hadFocus = overlay.contains(ae) ? ae.id : null;
    const sel = hadFocus && typeof ae.selectionStart === 'number' ? [ae.selectionStart, ae.selectionEnd] : null;
    if (lastOverlay === h) return;
    lastOverlay = h;
    overlay.innerHTML = h;
    if (hadFocus) {
      const el = document.getElementById(hadFocus);
      if (el) { el.focus(); if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
    } else { const first = overlay.querySelector('input'); if (first && !('ontouchstart' in window)) first.focus(); }
  }

  // ---------- Çizim ----------
  let renderQueued = false;
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => { renderQueued = false; render(); });
  }
  function render() {
    // Yazarken gelen güncellemeler imleci kaybettirmesin
    const ae = document.activeElement;
    const focusId = ae && app.contains(ae) && ae.id ? ae.id : null;
    const sel = focusId && typeof ae.selectionStart === 'number' ? [ae.selectionStart, ae.selectionEnd] : null;

    let html;
    if (cloud.error === 'config') {
      html = viewMessage('Kurulum tamamlanmadı', 'Bu uygulamanın çalışması için <b>firebase-config.js</b> dosyasına Firebase ayarlarınızı yapıştırmanız gerekiyor. Adımlar KURULUM.md dosyasında.');
    } else if (cloud.error === 'sdk') {
      html = viewMessage('Uygulama yüklenemedi', 'Gerekli dosyalar açılamadı. İnternete bağlanıp sayfayı yenileyin.');
    } else if (cloud.error === 'offline') {
      html = viewMessage('İlk açılışta internet gerekli', 'Uygulamayı bir kez internete bağlıyken açın. Sonrasında internetsiz de çalışır.', '<div class="actions"><button class="btn btn-primary" data-act="reload">Yeniden dene</button></div>');
    } else if (cloud.error === 'auth' || cloud.error === 'denied') {
      html = viewMessage('Sunucuya bağlanılamadı', 'Oturum açılamadı. Firebase kurulumunda "Anonymous" girişin açık olduğundan ve güvenlik kurallarının yayımlandığından emin olun.', '<div class="actions"><button class="btn btn-primary" data-act="reload">Yeniden dene</button></div>');
    } else if (!cloud.ready) {
      html = viewMessage('Yükleniyor…', 'Seyahatleriniz hazırlanıyor.');
    } else if (!me.name) {
      html = viewName();
    } else {
      const t = trip();
      if (S.view !== 'trips' && !t) {
        const L = S.tripId && live.get(S.tripId);
        const waiting = S.waitTrip && S.waitTrip.id === S.tripId && Date.now() < S.waitTrip.until;
        if ((L && L.state === 'loading') || (S.tripId && !L && me.trips.includes(S.tripId)) || waiting) {
          html = viewMessage('Seyahat açılıyor…', 'Bir saniye.');
          if (waiting) setTimeout(scheduleRender, 500);
        } else { S.view = 'trips'; S.tripId = null; html = viewTrips(); }
      } else if (S.view === 'trips') html = viewTrips();
      else if (S.view === 'trip') html = viewTrip(t);
      else html = viewResult(t);
    }
    if (S.busy) html += `<div class="busy"><span>${esc(S.busy)}</span></div>`;
    app.innerHTML = html;
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
    }
    renderOverlay();
  }

  // ---------- İşlemler ----------
  function openTripDialog(kind) {
    const t = kind === 'editTrip' ? trip() : null;
    const lastPeople = (allTrips()[0] && allTrips()[0].people) || [];
    S.td = t ? { title: t.title, currency: t.currency, custom: t.customCurrency || '', copy: false }
             : { title: '', currency: 'TRY', custom: '', copy: lastPeople.length > 0 };
    S.dialog = kind;
    renderOverlay();
  }

  function saveTripDialog() {
    const d = S.td;
    const title = d.title.trim();
    if (!title || (d.currency === 'OTHER' && !d.custom.trim())) return;
    const custom = d.currency === 'OTHER' ? d.custom.trim().slice(0, 6) : null;
    if (S.dialog === 'newTrip') {
      const lastPeople = (allTrips()[0] && allTrips()[0].people) || [];
      const id = createTrip({ title, currency: d.currency, customCurrency: custom, people: d.copy ? lastPeople.slice() : [] });
      openTripById(id);
    } else {
      const t = trip();
      if (t) updateTripMeta(t, { title, currency: d.currency, customCurrency: custom });
      S.f.amount = '';
    }
    S.dialog = null;
    render();
    window.scrollTo(0, 0);
  }

  function addPerson() {
    const t = trip(); if (!t) return;
    const name = S.personName.trim().slice(0, 20);
    if (!name) return;
    if (t.people.some((p) => p.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))) { toast(`${name} zaten listede.`); return; }
    addPersonToTrip(t, name);
    S.personName = '';
    render();
    const inp = document.getElementById('personName'); if (inp) inp.focus();
  }

  function submit() {
    const t = trip(); if (!t) return;
    const f = S.f;
    const cents = formCents(t);
    const dateOk = !f.date || validDate(f.date);
    if (!f.payer || cents == null || !f.for.length || !dateOk) { S.errors = true; render(); toast('Lütfen zorunlu alanları kontrol edin.'); return; }
    const e = { date: f.date || null, payer: f.payer, cents, note: f.note.trim() || null, for: t.people.filter((p) => f.for.includes(p)) };
    if (f.cur) e.orig = { cur: f.cur, cents: curMoney(t, f.cur).parse(f.amount), rate: parseRate(f.rate) };
    const editing = S.editingId ? t.expenses.find((x) => x.id === S.editingId) : null;
    if (S.editingId && (!editing || editing.createdBy !== cloud.uid)) { toast('Bu masrafı yalnızca ekleyen kişi değiştirebilir.'); resetForm(); render(); return; }
    saveExpense(t, e, editing);
    if (e.orig) LS.set('rates-' + t.id, Object.assign({}, ratesOf(t.id), { [e.orig.cur]: rateText(e.orig.rate) }));
    const lastCur = f.cur;
    resetForm();
    if (lastCur && !editing) { S.f.cur = lastCur; S.f.rate = ratesOf(t.id)[lastCur] || ''; }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast(editing ? 'Masraf güncellendi.' : 'Masraf eklendi.');
  }

  function importKatanya() {
    const ppl = ['BA', 'AB', 'DYY', 'MY', 'SÇ'];
    const id = createTrip({
      title: 'İtalya – Katanya', currency: 'EUR', customCurrency: null, people: ppl,
      expenses: KATANYA.map(([payer, cents, note, forList]) => ({ date: null, payer, cents, note, for: ppl.filter((p) => forList.includes(p)) })),
    });
    openTripById(id);
    render();
    window.scrollTo(0, 0);
  }

  function openTripById(id) {
    S.tripId = id; S.view = 'trip'; S.waitTrip = { id, until: Date.now() + 10000 };
    resetForm(); S.personName = '';
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch (e) {
      S.dialog = null;
      overlay.innerHTML = scrim(`<h3>Kopyalayın</h3><p class="hint" style="margin:0">Metin seçildi; Ctrl+C (telefonda Kopyala) ile kopyalayın.</p><textarea id="copyArea" rows="8" style="width:100%;font:inherit;border:1px solid var(--line);border-radius:10px;padding:10px;background:var(--bg);color:var(--fg)">${esc(text)}</textarea><div class="actions"><button class="btn btn-primary" data-act="closeDialog">Tamam</button></div>`);
      const ta = document.getElementById('copyArea'); ta.focus(); ta.select();
    }
  }
  function copyResult() { const t = trip(); if (t) copyText(resultText(t), 'Sonuç kopyalandı; WhatsApp\'a yapıştırabilirsiniz.'); }

  async function sendInvite(t) {
    const code = t.inviteCode; if (!code) return;
    const text = inviteMessage(t, code);
    if (navigator.share) {
      try { await navigator.share({ title: `${t.title} – Masraf Paylaş-2`, text }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    copyText(text, 'Davet metni kopyalandı; WhatsApp\'a yapıştırıp gönderin.');
  }

  // ---------- PDF ----------
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[data-src="${src}"]`)) return resolve();
      const s = document.createElement('script');
      s.src = src; s.dataset.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  const isMobile = () => isIOS() || /android/i.test(navigator.userAgent);

  async function makePdf(btn) {
    const t = trip(); if (!t) return;
    if (btn) { btn.disabled = true; btn.style.opacity = '.6'; }
    try {
      await loadScript('lib/jspdf.umd.min.js');
      await loadScript('lib/pdf-fonts.js');
      const file = buildPdf(t);
      if (isMobile() && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: file.name }); } catch (e) { /* kullanıcı vazgeçti */ }
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast('PDF indirildi.');
      }
    } catch (e) {
      toast('PDF oluşturulamadı. Uygulamayı internet varken bir kez açıp tekrar deneyin.');
    } finally {
      if (btn && btn.isConnected) { btn.disabled = false; btn.style.opacity = ''; }
    }
  }

  function buildPdf(t) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    doc.addFileToVFS('Fig-R.ttf', window.PDF_FONTS.regular); doc.addFont('Fig-R.ttf', 'Fig', 'normal');
    doc.addFileToVFS('Fig-B.ttf', window.PDF_FONTS.bold); doc.addFont('Fig-B.ttf', 'Fig', 'bold');
    const mm = money(t);
    const fix = (s) => String(s).replace(/₺/g, 'TL').replace(/\u00a0|\u202f/g, ' ');
    const fmt = (c) => fix(mm.fmt(c));
    const signed = (c) => fix(mm.signed(c));
    const r = calculate(t.people, t.expenses, mm.dec);
    const W = 210, L = 18, R = W - 18, TOP = 18, BOTTOM = 280;
    const TEAL = [15, 118, 110], INK = [20, 35, 33], MUTED = [85, 98, 95], LINE = [207, 220, 217];
    let y = TOP;
    const color = (c) => doc.setTextColor(c[0], c[1], c[2]);
    const ensure = (h) => { if (y + h > BOTTOM) { doc.addPage(); y = TOP; } };
    const hr = () => { doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.3); doc.line(L, y, R, y); };
    const section = (title) => {
      ensure(18); y += 6;
      doc.setFont('Fig', 'bold'); doc.setFontSize(12.5); color(TEAL); doc.text(fix(title), L, y);
      y += 3; hr(); y += 5.5;
    };
    const note = (s) => {
      doc.setFont('Fig', 'normal'); doc.setFontSize(9); color(MUTED);
      const lines = doc.splitTextToSize(fix(s), R - L);
      ensure(lines.length * 4.2); doc.text(lines, L, y); y += lines.length * 4.2 + 1;
    };
    const debts = (list, bold) => {
      if (!list.length) { note('Borç yok, herkes ödeşmiş görünüyor.'); return; }
      for (const d of list) {
        ensure(7);
        doc.setFont('Fig', 'bold'); doc.setFontSize(11); color(INK);
        doc.text(fix(d.from), L + 2, y);
        doc.setFont('Fig', 'normal'); color(MUTED); doc.text('→', L + 22, y);
        doc.setFont('Fig', 'bold'); color(INK); doc.text(fix(d.to), L + 30, y);
        doc.setFont('Fig', bold ? 'bold' : 'normal'); doc.text(fmt(d.cents), R - 2, y, { align: 'right' });
        y += 2.6; doc.setDrawColor(232, 238, 236); doc.setLineWidth(0.2); doc.line(L, y, R, y); y += 4.4;
      }
    };

    // Başlık
    doc.setFont('Fig', 'bold'); doc.setFontSize(20); color(INK);
    doc.text(fix(t.title), L, y + 4); y += 11;
    doc.setFont('Fig', 'normal'); doc.setFontSize(10); color(MUTED);
    doc.text(fix(`Masraf Paylaşım Hesabı · ${today()} · ${currencyLabel(t)}`), L, y); y += 8;
    // Toplam kutusu
    doc.setFillColor(213, 239, 234); doc.roundedRect(L, y, R - L, 18, 3, 3, 'F');
    doc.setFont('Fig', 'normal'); doc.setFontSize(9.5); color([11, 76, 70]); doc.text('TOPLAM HARCAMA', L + 5, y + 6.5);
    doc.setFont('Fig', 'bold'); doc.setFontSize(16); doc.text(fmt(r.total), L + 5, y + 14);
    doc.setFont('Fig', 'normal'); doc.setFontSize(10); doc.text(`${r.count} masraf · ${r.summaries.length} kişi`, R - 5, y + 14, { align: 'right' });
    y += 24;

    section('En az transferle kapatma');
    debts(r.minT, true);
    note(`Bu ${r.minT.length} ödeme yapıldığında herkes ödeşmiş olur.`);

    section('Kim kime ne kadar ödeyecek? (masraf bazında)');
    debts(r.net, false);
    note(`Herkes, kimin masrafından borçlandıysa ona öder; karşılıklı borçlar mahsup edildi. Bu yolla ${r.net.length} ödeme gerekir.`);

    section('Kişi bazında özet');
    const cols = [L + 2, L + 70, L + 115, R - 2];
    doc.setFont('Fig', 'bold'); doc.setFontSize(9); color(MUTED);
    doc.text('KİŞİ', cols[0], y); doc.text('ÖDEDİĞİ', cols[1], y, { align: 'right' }); doc.text('PAYI', cols[2], y, { align: 'right' }); doc.text('BAKİYE', cols[3], y, { align: 'right' });
    y += 6;
    for (const s of r.summaries) {
      ensure(7);
      doc.setFontSize(10.5); doc.setFont('Fig', 'bold'); color(INK); doc.text(fix(s.name), cols[0], y);
      doc.setFont('Fig', 'normal'); doc.text(fmt(s.paid), cols[1], y, { align: 'right' }); doc.text(fmt(s.share), cols[2], y, { align: 'right' });
      doc.setFont('Fig', 'bold'); color(s.balance > 0 ? [4, 120, 87] : s.balance < 0 ? [180, 35, 24] : INK);
      doc.text(signed(s.balance), cols[3], y, { align: 'right' });
      y += 6.5;
    }
    note('Bakiye = ödediği − payına düşen. Artı: alacaklı, eksi: borçlu.');

    section('Brüt borçlar (mahsup öncesi)');
    debts(r.gross, false);

    section(`Masraf listesi (${t.expenses.length})`);
    const X = { no: L + 1, date: L + 9, note: L + 30, payer: L + 86, for: L + 103, amt: R - 1 };
    doc.setFont('Fig', 'bold'); doc.setFontSize(8.5); color(MUTED);
    doc.text('#', X.no, y); doc.text('TARİH', X.date, y); doc.text('AÇIKLAMA', X.note, y); doc.text('ÖDEYEN', X.payer, y); doc.text('KİMİN İÇİN', X.for, y); doc.text('TUTAR', X.amt, y, { align: 'right' });
    y += 5.5;
    t.expenses.forEach((e, i) => {
      doc.setFont('Fig', 'normal'); doc.setFontSize(9);
      const noteLines = doc.splitTextToSize(fix(e.note || '—'), X.payer - X.note - 3);
      const forLines = doc.splitTextToSize(fix(e.for.join(', ')), X.amt - X.for - 26);
      const extra = e.orig ? 1 : 0;
      const n = Math.max(noteLines.length, forLines.length, 1 + extra);
      ensure(n * 4 + 2.5);
      color(MUTED); doc.text(String(i + 1), X.no, y); doc.text(fix(e.date || ''), X.date, y);
      color(INK); doc.text(noteLines, X.note, y);
      doc.setFont('Fig', 'bold'); doc.text(fix(e.payer), X.payer, y);
      doc.setFont('Fig', 'normal'); doc.text(forLines, X.for, y);
      doc.text(fmt(e.cents), X.amt, y, { align: 'right' });
      if (e.orig) { doc.setFontSize(7.5); color(MUTED); doc.text(fix(`${curMoney(t, e.orig.cur).fmt(e.orig.cents)} × ${rateText(e.orig.rate)}`), X.amt, y + 3.6, { align: 'right' }); }
      y += n * 4 + 1; doc.setDrawColor(232, 238, 236); doc.setLineWidth(0.2); doc.line(L, y - 2.2, R, y - 2.2); y += 1.5;
    });
    y += 2;
    note('Yöntem: Her masraf, "kimin için" seçilen kişilere eşit bölünür. Listede olup masrafı ödemeyen herkes, kendi payı kadar ödeyene borçlanır. Kendi için yapılan masraf borç oluşturmaz.');

    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i); doc.setFont('Fig', 'normal'); doc.setFontSize(8); color(MUTED);
      doc.text(fix(`${t.title} · Masraf Paylaş`), L, 290); doc.text(`Sayfa ${i}/${pages}`, R, 290, { align: 'right' });
    }
    const safe = t.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'seyahat';
    return new File([doc.output('blob')], `${safe}-hesap.pdf`, { type: 'application/pdf' });
  }


  // ---------- Yedek ----------
  function exportBackup() {
    const trips = allTrips().map((t) => ({
      id: t.id, title: t.title, currency: t.currency, customCurrency: t.customCurrency, people: t.people, closed: t.closed, createdAt: t.createdAt,
      expenses: t.expenses.map((e) => Object.assign(cleanExpense(e), { id: e.id, addedBy: e.createdByName || '' })),
    }));
    const data = JSON.stringify({ app: 'masraf-paylas-2', version: 1, exportedAt: new Date().toISOString(), trips }, null, 1);
    const d = new Date();
    const name = `masraf-paylas-2-yedek-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    const file = new File([data], name, { type: 'application/json' });
    if (isIOS() && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Masraf Paylaş-2 yedeği' }).catch(() => {});
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Yedek indirildi.');
  }

  function importBackup(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(reader.result);
        const list = Array.isArray(obj) ? obj : obj.trips;
        if (!Array.isArray(list)) throw new Error('format');
        const have = new Set();
        for (const id of me.trips) { const L = live.get(id); have.add(id); if (L && L.meta && L.meta.importedFrom) have.add(L.meta.importedFrom); }
        let added = 0, skipped = 0;
        for (const t of list) {
          if (!t || !t.title || !Array.isArray(t.expenses) || !Array.isArray(t.people)) continue;
          if (t.id && have.has(t.id)) { skipped++; continue; }
          createTrip({
            title: t.title, currency: CURRENCIES[t.currency] ? t.currency : 'EUR', customCurrency: t.customCurrency || null,
            people: t.people, expenses: t.expenses.filter((e) => e && e.payer && e.cents > 0), importedFrom: t.id || null,
          });
          added++;
        }
        render();
        toast(`Yedek yüklendi: ${added} seyahat eklendi${skipped ? `, ${skipped} zaten vardı` : ''}.`);
      } catch (e) { toast('Bu dosya bir Masraf Paylaş yedeği değil.'); }
    };
    reader.readAsText(file);
    document.getElementById('backupFile').value = '';
  }

  // ---------- Olaylar ----------
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'closeDialog' && el.classList.contains('scrim') && ev.target.closest('[data-stop]')) return;
    const t = trip();
    switch (act) {
      case 'reload': location.reload(); break;
      case 'saveName': {
        const n = S.nameDraft.trim().slice(0, 24);
        if (!n) { toast('Lütfen adınızı yazın.'); break; }
        saveName(n); render(); maybeHandleJoin();
        break;
      }
      case 'editName': S.nameDraft = me.name; S.dialog = 'editName'; renderOverlay(); break;
      case 'saveNameEdit': {
        const n = S.nameDraft.trim().slice(0, 24);
        if (!n) break;
        saveName(n); S.dialog = null; render(); toast('Adınız güncellendi.');
        break;
      }
      case 'newTrip': openTripDialog('newTrip'); break;
      case 'editTrip': if (t && t.isOwner) openTripDialog('editTrip'); break;
      case 'closeDialog': S.dialog = null; S.confirm = null; renderOverlay(); if (pendingJoin && !S.joinChoiceMade) { S.joinChoiceMade = true; pendingJoin = null; } break;
      case 'tdCurrency': S.td.currency = el.dataset.cur; renderOverlay(); break;
      case 'saveTrip': saveTripDialog(); break;
      case 'importKatanya': importKatanya(); break;
      case 'openTrip': S.tripId = el.dataset.id; S.view = 'trip'; resetForm(); S.personName = ''; S.askWho = false; render(); window.scrollTo(0, 0); break;
      case 'askDeleteTrip': S.dialog = { deleteTrip: el.dataset.id }; renderOverlay(); break;
      case 'askLeaveTrip': S.dialog = { leaveTrip: el.dataset.id }; renderOverlay(); break;
      case 'deleteTrip': { const dt = tripObj(el.dataset.id); if (dt) deleteTrip(dt); S.dialog = null; S.view = 'trips'; S.tripId = null; render(); toast('Seyahat silindi.'); break; }
      case 'leaveTripList': { const dt = tripObj(el.dataset.id); if (dt) leaveTrip(dt); S.dialog = null; S.view = 'trips'; S.tripId = null; render(); toast('Seyahatten ayrıldınız.'); break; }
      case 'forgetTrip': forgetTrip(el.dataset.id); break;
      case 'openJoin': S.joinDraft = ''; S.dialog = 'join'; renderOverlay(); break;
      case 'doJoin': { const c = extractCode(S.joinDraft); if (!c) { toast('Bağlantı ya da kod tanınmadı.'); break; } S.dialog = null; renderOverlay(); joinWithCode(c); break; }
      case 'copyCode': copyText(pendingJoin || '', 'Kod kopyalandı.'); break;
      case 'joinInSafari': { S.joinChoiceMade = true; S.dialog = null; renderOverlay(); const c = pendingJoin; pendingJoin = null; joinWithCode(c); break; }
      case 'home': S.view = 'trips'; S.tripId = null; render(); window.scrollTo(0, 0); break;
      case 'openShare':
        if (!t) break;
        if (t.isOwner && !t.inviteCode) rotateInvite(t);
        S.confirm = null; S.dialog = 'share'; renderOverlay();
        break;
      case 'sendInvite': if (t) sendInvite(t); break;
      case 'copyInvite': if (t && t.inviteCode) copyText(inviteMessage(t, t.inviteCode), 'Davet metni kopyalandı.'); break;
      case 'confirmRotate': S.confirm = 'rotate'; renderOverlay(); break;
      case 'rotateInvite': if (t) { rotateInvite(t); S.confirm = null; toast('Yeni bağlantı oluşturuldu; eskisi artık çalışmaz.'); } break;
      case 'confirmRemove': S.confirm = 'remove:' + el.dataset.uid; renderOverlay(); break;
      case 'removeMember': if (t && t.isOwner) { removeMember(t, el.dataset.uid); S.confirm = null; toast('Üye çıkarıldı; davet bağlantısı yenilendi.'); } break;
      case 'confirmLeave': S.confirm = 'leave'; renderOverlay(); break;
      case 'leaveTrip': if (t) { leaveTrip(t); S.dialog = null; S.confirm = null; S.view = 'trips'; S.tripId = null; render(); toast('Seyahatten ayrıldınız.'); } break;
      case 'cancelConfirm': S.confirm = null; renderOverlay(); break;
      case 'addPerson': addPerson(); break;
      case 'removePerson': {
        if (!t || !t.isOwner) break;
        const name = el.dataset.name;
        if (t.expenses.some((e) => e.payer === name || (e.for || []).includes(name))) { toast(`${name} masraflarda geçtiği için silinemez.`); break; }
        removePersonFromTrip(t, name);
        if (S.f.payer === name) S.f.payer = null;
        S.f.for = S.f.for.filter((p) => p !== name);
        break;
      }
      case 'payer': S.f.payer = el.dataset.name; render(); break;
      case 'for': {
        const n = el.dataset.name;
        S.f.for = S.f.for.includes(n) ? S.f.for.filter((p) => p !== n) : S.f.for.concat(n);
        render(); break;
      }
      case 'allFor': S.f.for = t.people.every((p) => S.f.for.includes(p)) ? [] : t.people.slice(); render(); break;
      case 'today': S.f.date = today(); render(); break;
      case 'submit': submit(); break;
      case 'cancelEdit': resetForm(); render(); break;
      case 'editExpense': {
        const e = t && t.expenses.find((x) => x.id === el.dataset.id); if (!e || e.createdBy !== cloud.uid) break;
        const m = money(t);
        S.editingId = e.id;
        S.f = e.orig
          ? { date: e.date || '', payer: e.payer, amount: curMoney(t, e.orig.cur).toInput(e.orig.cents), note: e.note || '', for: (e.for || []).slice(), cur: e.orig.cur, rate: rateText(e.orig.rate) }
          : { date: e.date || '', payer: e.payer, amount: m.toInput(e.cents), note: e.note || '', for: (e.for || []).slice(), cur: '', rate: '' };
        S.errors = false;
        render();
        document.getElementById('formCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
      }
      case 'deleteExpense': {
        const removed = t && t.expenses.find((x) => x.id === el.dataset.id);
        if (!removed || removed.createdBy !== cloud.uid) break;
        deleteExpenseDoc(t, removed.id);
        if (S.editingId === removed.id) resetForm();
        toast('Masraf silindi.', 'Geri al', () => { const tt = trip(); if (tt) restoreExpense(tt, removed); });
        break;
      }
      case 'askClose': S.dialog = 'confirmClose'; renderOverlay(); break;
      case 'closeTrip': if (t && t.isOwner) { updateTripMeta(t, { closed: true }); S.dialog = null; S.view = 'trips'; S.tripId = null; render(); toast(`"${t.title}" kaydedildi ve kapatıldı.`); } break;
      case 'reopen': if (t && t.isOwner) updateTripMeta(t, { closed: false }); break;
      case 'calculate':
        if (!t.expenses.length) { toast('Hesaplamak için önce masraf ekleyin.'); break; }
        S.view = 'result'; render(); window.scrollTo(0, 0); break;
      case 'backToTrip': S.view = 'trip'; render(); window.scrollTo(0, 0); break;
      case 'copyResult': copyResult(); break;
      case 'makePdf': makePdf(el); break;
      case 'install': if (installEvent) { const ev2 = installEvent; ev2.prompt(); ev2.userChoice.finally(() => { installEvent = null; render(); }); } break;
      case 'exportBackup': exportBackup(); break;
      case 'importBackup': document.getElementById('backupFile').click(); break;
      case 'theme': {
        const p = LS.get('theme', 'auto');
        LS.set('theme', { auto: 'light', light: 'dark', dark: 'auto' }[p] || 'auto');
        if (window.__applyTheme) window.__applyTheme();
        render();
        break;
      }
    }
  });

  document.addEventListener('input', (ev) => {
    const el = ev.target;
    switch (el.id) {
      case 'nameInput': case 'nameEdit': S.nameDraft = el.value; break;
      case 'joinInput': S.joinDraft = el.value; break;
      case 'personName': S.personName = el.value; break;
      case 'fDate': {
        const deleting = (ev.inputType || '').startsWith('delete');
        const v = formatDateTyping(el.value, deleting);
        el.value = v; S.f.date = v;
        break;
      }
      case 'fAmount':
      case 'fRate': {
        el.value = el.value.replace(/[^\d.,]/g, '');
        if (el.id === 'fAmount') S.f.amount = el.value; else S.f.rate = el.value;
        const t = trip(); const pp = document.getElementById('perPerson'); const ch = document.getElementById('convHint');
        if (t && pp) pp.textContent = perPersonText(t);
        if (t && ch) ch.textContent = convHintText(t);
        break;
      }
      case 'fNote': S.f.note = el.value; break;
      case 'tdTitle': S.td.title = el.value; refreshDialogButton(); break;
      case 'tdCustom': S.td.custom = el.value.toUpperCase(); el.value = S.td.custom; refreshDialogButton(); break;
    }
  });
  document.addEventListener('change', (ev) => {
    const id = ev.target.id;
    if (id === 'tdCopy') S.td.copy = ev.target.checked;
    if (id === 'backupFile' && ev.target.files[0]) importBackup(ev.target.files[0]);
    if (id === 'mePerson') {
      const t = trip(); if (!t) return;
      const p = ev.target.value || null;
      setMyPerson(t, p);
      S.askWho = false;
      if (p && !S.editingId && !S.f.payer) S.f.payer = p;
    }
    if (id === 'fCur') {
      const t = trip();
      S.f.cur = ev.target.value;
      S.f.rate = S.f.cur ? ((t && ratesOf(t.id)[S.f.cur]) || '') : '';
      render();
      const nxt = document.getElementById(S.f.cur && !S.f.rate ? 'fRate' : 'fAmount'); if (nxt) nxt.focus();
    }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      const id = ev.target.id;
      if (id === 'personName') { ev.preventDefault(); addPerson(); }
      else if (['fAmount', 'fNote', 'fDate', 'fRate'].includes(id)) { ev.preventDefault(); submit(); }
      else if (id === 'tdTitle' || id === 'tdCustom') { ev.preventDefault(); saveTripDialog(); }
      else if (id === 'nameInput') { ev.preventDefault(); document.querySelector('[data-act="saveName"]')?.click(); }
      else if (id === 'nameEdit') { ev.preventDefault(); document.querySelector('[data-act="saveNameEdit"]')?.click(); }
      else if (id === 'joinInput') { ev.preventDefault(); document.querySelector('[data-act="doJoin"]')?.click(); }
    } else if (ev.key === 'Escape' && S.dialog) { S.dialog = null; S.confirm = null; renderOverlay(); }
  });
  function refreshDialogButton() {
    const b = overlay.querySelector('[data-act="saveTrip"]'); if (!b) return;
    const d = S.td; const ok = d.title.trim() && (d.currency !== 'OTHER' || d.custom.trim());
    b.disabled = !ok; b.style.opacity = ok ? '' : '.5'; b.style.cursor = ok ? '' : 'not-allowed';
  }

  window.addEventListener('online', () => { if (db) retryDenied(); scheduleRender(); });
  window.addEventListener('offline', scheduleRender);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'activated' && hadController) toast('Yeni sürüm hazır.', 'Yenile', () => location.reload());
        });
      });
    }).catch(() => {});
  }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

  render();
  initFirebase();
})();
