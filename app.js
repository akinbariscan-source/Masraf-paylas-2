// Masraf Paylaş-2 — paylaşılan seyahatler (Firebase Firestore)
// Sürüm 2: hesap bağlama, IBAN, kategoriler ve grafikler, otomatik kur, toplam yuvarlama,
// değişiklik geçmişi, Excel, İngilizce.
(() => {
  'use strict';

  // ---------- Yerel depolama ----------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('mp2-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mp2-' + k, JSON.stringify(v)); } catch (e) { /* depolama kapalı */ } },
  };

  // ---------- Dil ----------
  let LANG = LS.get('lang', null) || ((navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en');
  if (LANG !== 'tr' && LANG !== 'en') LANG = 'tr';
  const EN = {}; // sözlük en altta doldurulur (Türkçe metin → İngilizce)
  // T('Türkçe metin {n}', { n: 3 }) — İngilizcede sözlükten çevirir; dizi ise [tekil, çoğul]
  function T(s, v) {
    let out = s;
    if (LANG === 'en' && EN[s] != null) {
      out = EN[s];
      if (Array.isArray(out)) out = v && Number(v.n) === 1 ? out[0] : out[1];
    }
    if (v) out = out.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m));
    return out;
  }
  const numLocale = () => (LANG === 'en' ? 'en-GB' : 'tr-TR');
  const decSep = () => (LANG === 'en' ? '.' : ',');
  function setLang(l) {
    LANG = l === 'en' ? 'en' : 'tr';
    LS.set('lang', LANG);
    document.documentElement.lang = LANG;
    document.title = 'Masraf Paylaş-2';
  }
  document.documentElement.lang = LANG;

  // ---------- Sabitler ----------
  const CURRENCIES = {
    TRY: { label: 'Türk Lirası', symbol: '₺', decimals: 2 },
    EUR: { label: 'Euro', symbol: '€', decimals: 2 },
    USD: { label: 'ABD Doları', symbol: '$', decimals: 2 },
    GBP: { label: 'İngiliz Sterlini', symbol: '£', decimals: 2 },
    JPY: { label: 'Japon Yeni', symbol: '¥', decimals: 0 },
    OTHER: { label: 'Diğer', symbol: '', decimals: 2 },
  };
  const CUR_CODES = ['TRY', 'EUR', 'USD', 'GBP', 'JPY'];
  // Kategoriler: kimlik, Türkçe ad, anahtar sözcükler (açıklamadan tahmin için)
  const CATS = [
    { id: 'food', label: 'Yemek & içecek', words: ['yemek', 'kahvaltı', 'kahvalti', 'öğle', 'ogle', 'akşam', 'aksam', 'pizza', 'restoran', 'restaurant', 'lokanta', 'cafe', 'kafe', 'kahve', 'coffee', 'espresso', 'dinner', 'lunch', 'breakfast', 'balık', 'balik', 'sandviç', 'sandvic', 'kruvasan', 'croissant', 'vermut', 'şarap', 'sarap', 'wine', 'bira', 'beer', 'içki', 'icki', 'aperol', 'drink', 'dondurma', 'gelato', 'tatlı', 'kurabiye', 'burger', 'döner', 'kebap', 'meze', 'food', 'snack'] },
    { id: 'lodging', label: 'Konaklama', words: ['otel', 'hotel', 'konaklama', 'airbnb', 'pansiyon', 'hostel', 'apart', 'motel', 'lodging'] },
    { id: 'transport', label: 'Ulaşım', words: ['taksi', 'taxi', 'otobüs', 'otobus', 'bus', 'uçak', 'ucak', 'flight', 'uçuş', 'tren', 'train', 'metro', 'tramvay', 'tram', 'araba', 'araç kira', 'rent a car', 'benzin', 'yakıt', 'fuel', 'feribot', 'ferry', 'vapur', 'teleferik', 'transfer', 'havaalanı', 'havalimanı', 'airport', 'uber', 'otopark', 'parking', 'köprü', 'otoyol', 'toll'] },
    { id: 'activity', label: 'Aktivite', words: ['tur', 'tour', 'müze', 'muze', 'museum', 'tadım', 'tadim', 'tasting', 'kilise', 'church', 'konser', 'concert', 'yürüyüş', 'yuruyus', 'giriş', 'giris', 'ticket', 'bilet', 'sinema', 'tiyatro', 'park', 'plaj', 'beach', 'spa', 'hamam', 'dalış', 'tekne', 'boat'] },
    { id: 'shopping', label: 'Alışveriş', words: ['market', 'alışveriş', 'alisveris', 'shopping', 'süpermarket', 'supermarket', 'magnet', 'hediye', 'gift', 'souvenir', 'küpe', 'kupe', 'sefora', 'sephora', 'kıyafet', 'kiyafet', 'eczane', 'pharmacy', 'papirüs', 'mağaza'] },
    { id: 'other', label: 'Diğer', words: ['vergi', 'harç', 'harc', 'veteriner', 'sigara', 'bahşiş', 'bahsis', 'tip', 'komisyon', 'fee'] },
  ];
  const CAT_IDS = CATS.map((c) => c.id);
  const catLabel = (id) => { const c = CATS.find((x) => x.id === id); return c ? T(c.label) : T('Belirtilmemiş'); };
  function guessCategory(note) {
    const s = String(note || '').toLocaleLowerCase('tr');
    if (!s.trim()) return null;
    for (const id of ['lodging', 'transport', 'activity', 'food', 'shopping', 'other']) {
      const c = CATS.find((x) => x.id === id);
      if (c.words.some((w) => s.includes(w))) return id;
    }
    return null;
  }

  // Katanya listesi (57 masraf): [ödeyen, kuruş, açıklama, kimin için]
  const KATANYA = [["BA",900,"Sigara",["AB"]],["AB",4000,"Taksi",["BA","SÇ","AB"]],["BA",6800,"İlk Akşam yemek",["BA","SÇ","AB"]],["BA",1050,"Vermut",["BA","SÇ","AB"]],["BA",5000,"Yürüyüş Turu",["BA","SÇ","AB"]],["BA",5250,"Kızarmış Balık",["BA","SÇ","AB","MY","DYY"]],["BA",1250,"Yemek",["BA","SÇ","AB","MY","DYY"]],["BA",1100,null,["AB"]],["BA",7312,"Bialetti",["AB"]],["BA",1710,"Nespresso",["BA"]],["BA",2000,"Pesto",["AB"]],["BA",4000,"Vermut",["BA","SÇ","AB","MY","DYY"]],["BA",727,"Market",["BA","SÇ"]],["BA",4553,"Veteriner",["BA","SÇ"]],["BA",18050,"Şarap Tadımı",["BA","SÇ","AB","MY","DYY"]],["BA",8250,"Tadım Sonrası İçim",["BA","SÇ","AB","MY","DYY"]],["BA",1750,"Sandviç",["BA","SÇ","AB","MY","DYY"]],["BA",460,null,["BA","SÇ"]],["BA",1500,null,["SÇ"]],["BA",1200,"We Are together  Kruvasan",["BA","SÇ","AB","MY","DYY"]],["AB",800,"KÜPE",["SÇ"]],["BA",600,"Papirüs",["SÇ","BA"]],["BA",600,"Magnet",["SÇ","BA"]],["BA",1300,"Kurabiye",["SÇ","BA"]],["DYY",12700,"Sirakuza Öğle Yemek",["BA","SÇ","AB","MY","DYY"]],["BA",800,"Kilise",["BA","SÇ","AB","DYY"]],["BA",2550,"Taormina Otobüs",["BA","SÇ","AB","MY","DYY"]],["BA",4800,"Sirakuza Otobüs",["BA","SÇ","AB","MY","DYY"]],["BA",3500,"Havaalanı Otobüs",["BA","SÇ","AB","MY","DYY"]],["BA",2320,"Sirakuza Aperol",["BA","SÇ","AB","MY","DYY"]],["DYY",9800,"Akşam Yemek",["BA","SÇ","AB","MY","DYY"]],["BA",2350,"Soğan",["SÇ","BA"]],["BA",1050,"Vermut",["AB","DYY","BA"]],["BA",950,"Sabah",["SÇ","BA"]],["BA",2700,"Tax",["BA","SÇ","AB"]],["BA",3000,"Teleferik",["BA","SÇ"]],["BA",14000,"Pizzacı",["BA","SÇ","AB","MY","DYY"]],["BA",7600,"Sefora",["SÇ"]],["BA",400,null,["SÇ","BA"]],["AB",4600,"İçki",["BA","SÇ","AB","MY","DYY"]],["AB",12210,"Yemek 3/5",["BA","AB","SÇ"]],["BA",2150,"Kahvaltı",["BA","SÇ"]],["BA",16500,"Şarap Tadımı",["BA","SÇ"]],["BA",3700,"Duvar",["BA","SÇ"]],["AB",23600,"Son Akşam Yemek",["BA","SÇ","AB","MY","DYY"]],["BA",1300,"Bambar",["BA","SÇ"]],["BA",2000,"Market",["BA","SÇ"]],["BA",12800,"Market",["BA","SÇ"]],["BA",1200,"Vergi",["BA","SÇ"]],["BA",1600,"Vergi",["BA","SÇ"]],["DYY",14700,"Son Öğlen Pizza",["BA","SÇ","AB","MY","DYY"]],["BA",23637,"OTEL",["AB"]],["BA",23637,"OTEL",["BA","SÇ"]],["BA",21855,"OTEL",["AB"]],["BA",21855,"OTEL",["BA","SÇ"]],["DYY",46565,"Etna Turu",["BA","SÇ","AB"]],["BA",2200,"Çıkış harcı",["SÇ"]]];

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
    share: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5C15 14.17 10.33 13 8 13zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg>',
    join: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>',
    history: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6a7 7 0 1 1 2.05 4.95l-1.42 1.42A9 9 0 1 0 13 3zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4a5 5 0 0 0 0-10z"/></svg>',
    google: '<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.09A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.43.34-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"/></svg>',
    xls: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm-1.2 16-1.8-3-1.8 3H7.4l2.7-4.3L7.6 10h1.8l1.6 2.7 1.6-2.7h1.8l-2.5 3.7 2.7 4.3h-1.8zM13 9V3.5L18.5 9H13z"/></svg>',
  };

  // ---------- Yardımcılar ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const AV_H = [172, 218, 28, 282, 140, 346, 46, 196, 252, 10];
  let avOrder = new Map(); // kişi → sıra (renkler seyahatte birbirinden ayrı olsun)
  function avatar(name, sm) {
    const s = String(name || '?');
    let h = 0; for (const ch of s) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    if (avOrder.has(s)) h = avOrder.get(s);
    const words = s.split(/\s+/).filter(Boolean);
    let ini = words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 2) : (s.length <= 3 ? s : s.slice(0, 2));
    ini = ini.toLocaleUpperCase('tr');
    return `<span class="av${sm ? ' sm' : ''}" style="--h:${AV_H[h % AV_H.length]}" aria-hidden="true">${esc(ini)}</span>`;
  }
  const symbolOf = (t) => t.currency === 'OTHER' ? ((t.customCurrency || '').trim() || '¤') : CURRENCIES[t.currency].symbol;
  const decimalsOf = (t) => (CURRENCIES[t.currency] || CURRENCIES.EUR).decimals;
  const curName = (code) => T(CURRENCIES[code].label);
  const currencyLabel = (t) => t.currency === 'OTHER' ? `${symbolOf(t)} (${T('Diğer')})` : `${CURRENCIES[t.currency].symbol} ${curName(t.currency)}`;
  const totalOf = (t) => t.expenses.reduce((a, e) => a + e.cents, 0);

  function money(t) { return makeMoney(symbolOf(t), decimalsOf(t)); }
  // Masrafın girildiği para birimi ('' = seyahatin kendi para birimi)
  function curMoney(t, code) {
    if (!code) return money(t);
    const c = CURRENCIES[code] || CURRENCIES.EUR;
    return makeMoney(c.symbol, c.decimals);
  }
  // Sayı metnini çözer: "1.234,56", "1,234.56", "12,5", "12.5" hepsi anlaşılır
  function normNumber(text) {
    let s = String(text || '').replace(/[\s  ']/g, '');
    if (!s) return null;
    const hasC = s.includes(','), hasD = s.includes('.');
    if (hasC && hasD) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (hasC) {
      if (LANG === 'en' && /^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
      else if ((s.match(/,/g) || []).length > 1) s = s.replace(/,/g, '');
      else s = s.replace(',', '.');
    } else if (hasD) {
      if (LANG === 'tr' && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
      else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    }
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    return parseFloat(s);
  }
  function parseRate(s) { const v = normNumber(s); return v != null && v > 0 ? v : null; }
  const rateText = (v) => String(v).replace('.', decSep());
  // Kuru okunur hale getir: en fazla 6 anlamlı basamak
  const tidyRate = (v) => Number(v.toPrecision(6));
  function makeMoney(sym, dec) {
    const nf = new Intl.NumberFormat(numLocale(), { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const fmt = (c) => nf.format(c / 100) + (sym ? ' ' + sym : '');
    return {
      dec, sym,
      fmt,
      signed: (c) => c > 0 ? '+' + fmt(c) : c < 0 ? '−' + fmt(-c) : fmt(0),
      parse(text) {
        const n = normNumber(text);
        if (n == null) return null;
        const f = 10 ** dec;
        const v = Math.round(n * f + 1e-9) / f;
        if (!(v > 0)) return null;
        return Math.round(v * 100);
      },
      toInput: (c) => (c / 100).toFixed(dec).replace('.', decSep()),
    };
  }
  // Toplamlarda yuvarlama: ,01–,49 aşağı, ,50–,99 yukarı (yalnızca toplam/sonuç rakamlarında)
  const roundOn = () => LS.get('round', true) !== false;
  const roundUnit = (c) => (c < 0 ? -1 : 1) * Math.floor(Math.abs(c) / 100 + 0.5) * 100;
  function totMoney(t, force) {
    const m = money(t);
    const on = force != null ? force : roundOn();
    if (!on || m.dec === 0) return Object.assign({ rounded: false, r: (c) => c }, m);
    const m0 = makeMoney(m.sym, 0);
    return { dec: 0, sym: m.sym, rounded: true, r: roundUnit, fmt: (c) => m0.fmt(roundUnit(c)), signed: (c) => m0.signed(roundUnit(c)) };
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
    const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s || '');
    if (!m) return false;
    const dd = +m[1], mm = +m[2], yy = +m[3];
    const dt = new Date(yy, mm - 1, dd);
    return dt.getFullYear() === yy && dt.getMonth() === mm - 1 && dt.getDate() === dd;
  }
  const pad2 = (n) => String(n).padStart(2, '0');
  const dmy = (d) => pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear();
  const today = () => dmy(new Date());
  const isoOf = (s) => { const [d, m, y] = s.split('.'); return `${y}-${m}-${d}`; };
  // Masrafın günü: girilen tarih, yoksa eklendiği gün
  const dayOf = (e) => (e.date && validDate(e.date) ? e.date : (e.createdAt ? dmy(new Date(e.createdAt)) : ''));
  const timeText = (ms) => { const d = new Date(ms); return dmy(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
  const normNote = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');

  // ---------- IBAN ----------
  const cleanIban = (s) => String(s || '').replace(/[\s-]/g, '').toUpperCase();
  function validIban(s) {
    const v = cleanIban(s);
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(v)) return false;
    if (v.startsWith('TR') && v.length !== 26) return false;
    const r = v.slice(4) + v.slice(0, 4);
    let rem = 0;
    for (const ch of r) {
      const code = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
      for (const d of code) rem = (rem * 10 + +d) % 97;
    }
    return rem === 1;
  }
  const groupIban = (s) => cleanIban(s).replace(/(.{4})/g, '$1 ').trim();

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
  // Kategori ve gün dağılımı
  function breakdown(t) {
    const byCat = new Map();
    const byDay = new Map();
    for (const e of t.expenses) {
      if (!(e.cents > 0)) continue;
      const c = CAT_IDS.includes(e.category) ? e.category : '';
      byCat.set(c, (byCat.get(c) || 0) + e.cents);
      // Gün grafiği yalnızca girilmiş tarihlerle çizilir
      const d = e.date && validDate(e.date) ? e.date : '';
      if (d) byDay.set(d, (byDay.get(d) || 0) + e.cents);
    }
    const cats = [...byCat.entries()].map(([id, cents]) => ({ id, cents })).sort((a, b) => (a.id === '' ? 1 : 0) - (b.id === '' ? 1 : 0) || b.cents - a.cents);
    const days = [...byDay.entries()].map(([d, cents]) => ({ d, cents })).sort((a, b) => (isoOf(a.d) < isoOf(b.d) ? -1 : 1));
    return { cats, days };
  }

  // ---------- Firebase ----------
  const CFG = window.FIREBASE_CONFIG || null;
  const configured = !!(CFG && CFG.apiKey && CFG.projectId && !/BURAYA|YOUR_/i.test(CFG.apiKey + CFG.projectId));
  let db = null, auth = null, FV = null;
  const cloud = { uid: null, ready: false, error: null, userLoaded: false };
  const me = { name: LS.get('name', ''), trips: [], iban: '', ibanName: '' };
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
      if (u) {
        if (cloud.uid && cloud.uid !== u.uid) resetSession();
        cloud.uid = u.uid; cloud.error = null; onSignedIn(); return;
      }
      if (cloud.uid) resetSession();
      auth.signInAnonymously().catch(() => {
        cloud.error = navigator.onLine ? 'auth' : 'offline';
        render();
      });
    });
  }
  // Hesap değişince (giriş/çıkış) eski dinleyiciler kapatılır
  function resetSession() {
    if (userUnsub) { userUnsub(); userUnsub = null; }
    for (const [, L] of live) { L.unsubs.forEach((u) => u()); clearTimeout(L.timer); }
    live.clear();
    closeLog();
    me.trips = []; me.iban = ''; me.ibanName = '';
    cloud.ready = false; cloud.userLoaded = false; cloud.uid = null;
    S.view = 'trips'; S.tripId = null; S.dialog = null;
    render();
  }

  let userUnsub = null;
  function onSignedIn() {
    if (userUnsub) userUnsub();
    const uid = cloud.uid;
    userUnsub = db.collection('users').doc(uid).onSnapshot((s) => {
      if (uid !== cloud.uid) return;
      const d = s.exists ? s.data() : {};
      if (d.name) { me.name = d.name; LS.set('name', d.name); }
      me.iban = d.iban || ''; me.ibanName = d.ibanName || '';
      me.trips = Array.isArray(d.trips) ? d.trips.slice() : [];
      cloud.ready = true; cloud.userLoaded = true;
      if (me.name && !d.name) {
        // Ad bu cihazda var ama sunucuda yok: kaydet
        db.collection('users').doc(uid).set({ name: me.name }, { merge: true }).catch(() => {});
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
    const L = { state: 'loading', meta: null, members: [], expenses: [], pending: false, unsubs: [], attempts: 0, timer: null, seen: null };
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
      // Daha önce okunabiliyorduysa (ör. sahibi çıkardı) beklemeden erişim yok say
      if (L.state === 'ok' && L.membersOk) { L.state = 'denied'; L.meta = null; scheduleRender(); return; }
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
      L.membersOk = true;
      // Sahibe: yeni katılan kişi bildirimi
      const ids = new Set(L.members.map((x) => x.uid));
      if (L.seen && L.meta && L.meta.ownerUid === cloud.uid) {
        for (const x of L.members) if (!L.seen.has(x.uid) && x.uid !== cloud.uid) toast(T('{name}, "{trip}" seyahatine katıldı.', { name: x.name || T('Biri'), trip: L.meta.title || '' }));
      }
      L.seen = ids;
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
      title: m.title || T('Seyahat'),
      currency: CURRENCIES[m.currency] ? m.currency : 'EUR',
      customCurrency: m.customCurrency || null,
      people: Array.isArray(m.people) ? m.people : [],
      closed: !!m.closed,
      createdAt: m.createdAt || 0,
      ownerUid: m.ownerUid,
      ownerName: m.ownerName || '',
      inviteCode: m.inviteCode || null,
      inviteClosed: !!m.inviteClosed,
      isOwner: m.ownerUid === cloud.uid,
      members: L.members,
      expenses: L.expenses,
      pending: L.pending || L.metaPending,
    };
  }
  const allTrips = () => me.trips.map(tripObj).filter(Boolean).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const brokenTrips = () => me.trips.filter((id) => { const L = live.get(id); return L && (L.state === 'missing' || L.state === 'denied'); });
  const myMember = (t) => t.members.find((x) => x.uid === cloud.uid) || null;
  const isMemberUid = (t, uid) => t.members.some((x) => x.uid === uid);
  const nameOf = (t, uid, fallback) => { const mm = t.members.find((x) => x.uid === uid); return (mm && mm.name) || fallback || T('Biri'); };
  // Listede bu kişiyi seçmiş ve IBAN eklemiş üye
  const ibanFor = (t, person) => t.members.find((x) => x.person === person && x.iban) || null;

  const tripRef = (id) => db.collection('trips').doc(id);
  const userRef = () => db.collection('users').doc(cloud.uid);
  function errText(e) {
    const c = e && e.code;
    if (c === 'permission-denied') return T('Bu işlem için izniniz yok.');
    if (c === 'unavailable') return T('Sunucuya ulaşılamadı; internet gelince tekrar deneyin.');
    return T('İşlem kaydedilemedi.');
  }
  // Yazmalar internetsizken de hemen ekranda görünür; sunucu reddederse uyarı çıkar.
  const fire = (p, msg) => { p.catch((e) => { console.warn(e); toast(msg || errText(e)); }); };

  function randomCode(n) {
    const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const a = new Uint32Array(n); crypto.getRandomValues(a);
    return Array.from(a, (x) => abc[x % abc.length]).join('');
  }

  // ---------- Değişiklik geçmişi (yalnızca sahibi okur) ----------
  function logTo(tripId, type, d) {
    if (!db || !cloud.uid) return;
    const doc = { at: Date.now(), by: cloud.uid, byName: me.name || '', type, d: d || {} };
    tripRef(tripId).collection('log').doc().set(doc).catch(() => { /* geçmiş en iyi çabayla yazılır */ });
  }
  const logExp = (e) => ({ note: e.note || '', cents: e.cents, payer: e.payer || '' });
  let logUnsub = null;
  function openLog(t) {
    closeLog();
    S.logs = null;
    const col = tripRef(t.id).collection('log');
    const q = col.orderBy ? col.orderBy('at', 'desc').limit(300) : col;
    logUnsub = q.onSnapshot((s) => {
      S.logs = s.docs.map((d) => d.data()).sort((a, b) => (b.at || 0) - (a.at || 0));
      renderOverlay();
    }, () => { S.logs = 'denied'; renderOverlay(); });
  }
  function closeLog() { if (logUnsub) { logUnsub(); logUnsub = null; } }

  // ---------- Yazma işlemleri ----------
  function memberDoc(extra) {
    return Object.assign({ uid: cloud.uid, name: me.name, person: null, joinedAt: Date.now(), iban: me.iban || null, ibanName: me.ibanName || null }, extra || {});
  }
  function createTrip({ title, currency, customCurrency, people, expenses, importedFrom }) {
    const ref = db.collection('trips').doc();
    const now = Date.now();
    const list = (expenses || []).map((e, i) => Object.assign({}, cleanExpense(e), {
      createdBy: cloud.uid, createdByName: me.name, createdAt: now + i,
    }));
    const first = db.batch();
    first.set(ref, {
      title, currency, customCurrency: customCurrency || null, people: people || [], closed: false,
      createdAt: now, ownerUid: cloud.uid, ownerName: me.name, inviteCode: null, inviteClosed: false, importedFrom: importedFrom || null,
    });
    first.set(ref.collection('members').doc(cloud.uid), memberDoc({ joinedAt: now }));
    first.set(userRef(), { name: me.name, trips: FV.arrayUnion(ref.id) }, { merge: true });
    list.slice(0, 400).forEach((e) => first.set(ref.collection('expenses').doc(), e));
    fire(first.commit());
    for (let i = 400; i < list.length; i += 450) {
      const b = db.batch();
      list.slice(i, i + 450).forEach((e) => b.set(ref.collection('expenses').doc(), e));
      fire(b.commit());
    }
    logTo(ref.id, 'create', { title, n: list.length });
    return ref.id;
  }
  function cleanExpense(e) {
    const o = { date: e.date || null, payer: e.payer, cents: e.cents, note: e.note || null, for: (e.for || []).slice(), category: CAT_IDS.includes(e.category) ? e.category : null };
    if (e.orig) o.orig = { cur: e.orig.cur, cents: e.orig.cents, rate: e.orig.rate };
    return o;
  }
  function saveExpense(t, e, existing) {
    const col = tripRef(t.id).collection('expenses');
    const ref = existing ? col.doc(existing.id) : col.doc();
    fire(ref.set(Object.assign(cleanExpense(e), {
      createdBy: cloud.uid, createdByName: me.name, createdAt: existing ? existing.createdAt : Date.now(),
    })));
    if (existing) logTo(t.id, 'edit', Object.assign(logExp(e), { prev: logExp(existing) }));
    else logTo(t.id, 'add', logExp(e));
    return ref.id;
  }
  function restoreExpense(t, e) {
    const data = Object.assign(cleanExpense(e), { createdBy: e.createdBy, createdByName: e.createdByName, createdAt: e.createdAt });
    fire(tripRef(t.id).collection('expenses').doc(e.id).set(data));
    logTo(t.id, 'restore', logExp(e));
  }
  function deleteExpenseDoc(t, e) {
    fire(tripRef(t.id).collection('expenses').doc(e.id).delete());
    logTo(t.id, e.createdBy === cloud.uid ? 'delete' : 'purge', Object.assign(logExp(e), { who: e.createdByName || '' }));
  }
  function updateTripMeta(t, fields, logType, d) { fire(tripRef(t.id).update(fields)); if (logType) logTo(t.id, logType, d); }
  function addPersonToTrip(t, name) { fire(tripRef(t.id).update({ people: FV.arrayUnion(name) })); logTo(t.id, 'person+', { who: name }); }
  function removePersonFromTrip(t, name) { fire(tripRef(t.id).update({ people: FV.arrayRemove(name) })); logTo(t.id, 'person-', { who: name }); }
  function setMyPerson(t, person) { fire(tripRef(t.id).collection('members').doc(cloud.uid).update({ person: person || null })); }

  function rotateInvite(t) {
    const code = randomCode(24);
    const b = db.batch();
    b.set(db.collection('invites').doc(code), { tripId: t.id, createdBy: cloud.uid, createdAt: Date.now() });
    if (t.inviteCode) b.delete(db.collection('invites').doc(t.inviteCode));
    b.update(tripRef(t.id), { inviteCode: code, inviteClosed: false });
    fire(b.commit(), T('Davet bağlantısı oluşturulamadı.'));
    return code;
  }
  function closeInvite(t) {
    const b = db.batch();
    if (t.inviteCode) b.delete(db.collection('invites').doc(t.inviteCode));
    b.update(tripRef(t.id), { inviteCode: null, inviteClosed: true });
    fire(b.commit());
    logTo(t.id, 'invite-off', {});
  }
  // Sahip bir üyeyi çıkarır; istenirse o kişinin eklediği masraflar da silinir
  function removeMember(t, uid, purge) {
    const mm = t.members.find((x) => x.uid === uid);
    const theirs = purge ? t.expenses.filter((e) => e.createdBy === uid) : [];
    logTo(t.id, 'remove', { who: (mm && mm.name) || '', n: theirs.length });
    const b = db.batch();
    b.delete(tripRef(t.id).collection('members').doc(uid));
    theirs.slice(0, 450).forEach((e) => b.delete(tripRef(t.id).collection('expenses').doc(e.id)));
    fire(b.commit());
    for (let i = 450; i < theirs.length; i += 450) {
      const b2 = db.batch();
      theirs.slice(i, i + 450).forEach((e) => b2.delete(tripRef(t.id).collection('expenses').doc(e.id)));
      fire(b2.commit());
    }
    if (!t.inviteClosed) rotateInvite(t); // çıkarılan kişi eski bağlantıyla geri dönemesin
  }
  function leaveTrip(t) {
    logTo(t.id, 'leave', {});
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
  // Ad ve IBAN: profil ve üye olunan tüm seyahatler güncellenir
  function saveProfile(fields) {
    Object.assign(me, fields);
    if (fields.name != null) LS.set('name', fields.name);
    if (!cloud.uid) return;
    fire(userRef().set(fields, { merge: true }));
    for (const t of allTrips()) {
      if (myMember(t)) fire(tripRef(t.id).collection('members').doc(cloud.uid).update(fields));
    }
  }
  const saveName = (name) => saveProfile({ name });

  // ---------- Hesap (cihaza bağlı / e-posta / Google) ----------
  function accountInfo() {
    const u = auth && auth.currentUser;
    if (!u) return { kind: 'none' };
    const prov = (u.providerData || []).map((p) => p && p.providerId);
    if (prov.includes('google.com')) return { kind: 'google', email: u.email || ((u.providerData || []).find((p) => p.providerId === 'google.com') || {}).email || '' };
    if (prov.includes('password')) return { kind: 'password', email: u.email || '' };
    return { kind: u.isAnonymous === false ? 'other' : 'device' };
  }
  function authErr(e) {
    const c = (e && e.code) || '';
    const map = {
      'auth/email-already-in-use': 'Bu e-posta ile zaten bir hesap var. "Giriş yap"ı kullanın.',
      'auth/credential-already-in-use': 'Bu hesap başka bir cihazda zaten kullanılıyor. "Giriş yap"ı kullanın.',
      'auth/provider-already-linked': 'Bu cihaz zaten bir hesaba bağlı.',
      'auth/invalid-email': 'E-posta adresi geçersiz.',
      'auth/weak-password': 'Şifre en az 6 karakter olmalı.',
      'auth/missing-password': 'Şifre en az 6 karakter olmalı.',
      'auth/wrong-password': 'E-posta ya da şifre hatalı.',
      'auth/user-not-found': 'E-posta ya da şifre hatalı.',
      'auth/invalid-credential': 'E-posta ya da şifre hatalı.',
      'auth/invalid-login-credentials': 'E-posta ya da şifre hatalı.',
      'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.',
      'auth/network-request-failed': 'İnternet bağlantısı yok.',
      'auth/popup-blocked': 'Açılır pencere engellendi. Tarayıcıda açılır pencerelere izin verin ya da e-posta ile devam edin.',
      'auth/popup-closed-by-user': 'Google penceresi kapatıldı.',
      'auth/cancelled-popup-request': 'Google penceresi kapatıldı.',
      'auth/operation-not-supported-in-this-environment': 'Google girişi bu ortamda açılamıyor. E-posta ve şifre ile devam edin.',
      'auth/operation-not-allowed': 'Bu giriş yöntemi Firebase\'de açılmamış (Authentication → Sign-in method).',
      'auth/unauthorized-domain': 'Bu site adresi Firebase\'de yetkili alan adı olarak eklenmemiş.',
      'auth/requires-recent-login': 'Güvenlik için yeniden giriş yapmanız gerekiyor.',
    };
    return T(map[c] || 'İşlem tamamlanamadı.') + (map[c] ? '' : (c ? ` (${c})` : ''));
  }
  async function accRun(fn, okMsg) {
    S.acc.busy = true; S.acc.err = ''; renderOverlay();
    try {
      await fn();
      S.acc.busy = false;
      if (okMsg) { S.dialog = null; renderOverlay(); toast(okMsg); }
      render();
    } catch (e) {
      console.warn(e);
      S.acc.busy = false; S.acc.err = authErr(e);
      if (e && e.code === 'auth/credential-already-in-use' && e.credential) S.acc.pendingCred = e.credential;
      renderOverlay();
    }
  }
  const googleProvider = () => { const p = new firebase.auth.GoogleAuthProvider(); try { p.setCustomParameters({ prompt: 'select_account' }); } catch (e) {} return p; };
  function linkEmail(email, pw) {
    return accRun(() => auth.currentUser.linkWithCredential(firebase.auth.EmailAuthProvider.credential(email, pw)),
      T('Bu cihaz hesabınıza bağlandı. Başka cihazda aynı e-posta ve şifreyle giriş yapabilirsiniz.'));
  }
  function signInEmail(email, pw) { return accRun(() => auth.signInWithEmailAndPassword(email, pw), T('Giriş yapıldı.')); }
  function linkGoogle() { return accRun(() => auth.currentUser.linkWithPopup(googleProvider()), T('Bu cihaz Google hesabınıza bağlandı.')); }
  function signInGoogle() { return accRun(() => auth.signInWithPopup(googleProvider()), T('Giriş yapıldı.')); }
  function usePendingCred() { const c = S.acc.pendingCred; S.acc.pendingCred = null; return accRun(() => auth.signInWithCredential(c), T('Giriş yapıldı.')); }
  function resetPassword(email) {
    return accRun(async () => { await auth.sendPasswordResetEmail(email); S.acc.mode = 'signin'; S.acc.err = ''; }, T('Şifre sıfırlama e-postası gönderildi. Gelen kutunuzu (ve istenmeyenleri) kontrol edin.'));
  }
  function signOut() { return accRun(() => auth.signOut(), T('Çıkış yapıldı.')); }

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
    if (!code) { toast(T('Bağlantı ya da kod tanınmadı.')); return; }
    if (!navigator.onLine) { toast(T('Davete katılmak için internet gerekli.')); return; }
    S.busy = T('Davete katılınıyor…'); render();
    try {
      const inv = await db.collection('invites').doc(code).get({ source: 'server' });
      if (!inv.exists) { toast(T('Bu davet bağlantısı geçersiz, yenilenmiş ya da kapatılmış. Seyahat sahibinden yeni bağlantı isteyin.')); return; }
      const tripId = inv.data().tripId;
      if (!me.trips.includes(tripId)) {
        // Önce üyelik sunucuya yazılsın, sonra listeye eklensin (seyahat ancak üyelikten sonra okunabilir)
        let joined = true;
        try {
          await tripRef(tripId).collection('members').doc(cloud.uid).set(memberDoc({ code }));
        } catch (e) {
          if (!(e && e.code === 'permission-denied')) throw e; // zaten üyeyse devam
          joined = false;
        }
        await userRef().set({ name: me.name, trips: FV.arrayUnion(tripId) }, { merge: true });
        if (joined) logTo(tripId, 'join', {});
      }
      openTripById(tripId); S.askWho = true;
      toast(T('Seyahate katıldınız.'));
      window.scrollTo(0, 0);
    } catch (e) {
      toast(errText(e));
    } finally {
      S.busy = null; render();
    }
  }

  // ---------- Otomatik kur (Avrupa Merkez Bankası, frankfurter.dev — ücretsiz, anahtarsız) ----------
  const FX_CODES = ['TRY', 'EUR', 'USD', 'GBP', 'JPY'];
  async function fetchRate(from, to, dateStr) {
    let day = 'latest';
    if (dateStr && validDate(dateStr)) { const iso = isoOf(dateStr); const nowIso = isoOf(today()); if (iso < nowIso) day = iso; }
    const key = `fx-${day}-${from}-${to}`;
    const hit = LS.get(key, null);
    if (hit && (day !== 'latest' || Date.now() - hit.t < 6 * 3600e3)) return hit;
    const res = await fetch(`https://api.frankfurter.dev/v1/${day}?base=${from}&symbols=${to}`);
    if (!res.ok) throw new Error('fx ' + res.status);
    const j = await res.json();
    const rate = j && j.rates && j.rates[to];
    if (!(rate > 0)) throw new Error('fx none');
    const out = { rate: tidyRate(rate), date: j.date, t: Date.now() };
    LS.set(key, out);
    return out;
  }
  let fxSeq = 0;
  // Formda başka para birimi seçiliyse kuru getirir (elle girilmiş kur korunur)
  function autoRate(force) {
    const t = trip(); const f = S.f;
    if (!t || !f.cur || t.currency === 'OTHER' || !FX_CODES.includes(t.currency) || !FX_CODES.includes(f.cur)) { S.fx = null; return; }
    if (f.rate && !f.rateAuto && !force) return;
    const seq = ++fxSeq;
    const cur = f.cur, date = f.date;
    S.fx = { state: 'loading' };
    fetchRate(cur, t.currency, validDate(date) ? date : '')
      .then((r) => {
        if (seq !== fxSeq || S.f.cur !== cur) return;
        S.f.rate = rateText(r.rate); S.f.rateAuto = true;
        const [y, m, d] = String(r.date || '').split('-');
        S.fx = { state: 'ok', date: d ? `${d}.${m}.${y}` : '' };
        render();
      })
      .catch(() => {
        if (seq !== fxSeq) return;
        S.fx = { state: 'fail' };
        if (!S.f.rate) { const saved = ratesOf(t.id)[cur]; if (saved) { S.f.rate = saved; S.f.rateAuto = false; } }
        render();
      });
  }

  // ---------- Durum ----------
  const S = {
    view: 'trips', tripId: null,
    dialog: null,
    editingId: null,
    f: { date: '', payer: null, amount: '', note: '', for: [], cur: '', rate: '', rateAuto: false, cat: null, catAuto: false },
    errors: false,
    personName: '',
    nameDraft: '',
    joinDraft: '',
    confirm: null,
    askWho: false,
    busy: null,
    joinChoiceMade: false,
    fx: null,
    acc: { mode: 'menu', email: '', pw: '', busy: false, err: '' },
    prof: { name: '', iban: '', ibanName: '' },
    logs: null,
    purge: true,
  };
  const trip = () => (S.tripId ? tripObj(S.tripId) : null);
  const ratesOf = (id) => LS.get('rates-' + id, {});

  function resetForm() {
    const t = trip();
    const mine = t && myMember(t);
    S.editingId = null;
    S.f = { date: '', payer: (mine && mine.person && t.people.includes(mine.person)) ? mine.person : null, amount: '', note: '', for: [], cur: '', rate: '', rateAuto: false, cat: null, catAuto: false };
    S.errors = false; S.fx = null;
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
    if (installEvent) return `<div class="note">${ICON.info}<span class="grow">${T('Uygulama gibi kullanmak ve internetsiz açmak için ana ekrana ekleyin.')}</span><button class="btn btn-tonal" data-act="install">${T('Yükle')}</button></div>`;
    if (isIOS()) return `<div class="note">${ICON.info}<span class="grow">${T('Ana ekrana eklemek için Safari\'de <b>Paylaş</b> simgesine, sonra <b>Ana Ekrana Ekle</b>\'ye dokunun.')}</span></div>`;
    return '';
  }

  function themeLabel() {
    const p = LS.get('theme', 'auto');
    return { auto: T('Tema: saate göre'), light: T('Tema: açık'), dark: T('Tema: koyu') }[p] || T('Tema: saate göre');
  }

  function statusBadge() {
    const pending = allTrips().some((t) => t.pending);
    if (!navigator.onLine) return `<span class="status"><span class="dot"></span>${T('İnternetsiz')}${pending ? ' · ' + T('değişiklikler bağlantı gelince gönderilecek') : ''}</span>`;
    return `<span class="status cloud"><span class="dot"></span>${pending ? T('Gönderiliyor…') : T('Eşitlendi')}</span>`;
  }

  function viewMessage(title, body, extra) {
    return `<header class="top"><div class="titles"><h1>Masraf Paylaş-2</h1></div></header>
      <section class="card empty"><h2>${title}</h2><p class="hint" style="font-size:.95rem">${body}</p>${extra || ''}</section>`;
  }

  const langBtn = () => `<button class="btn btn-text small lang" data-act="lang" aria-label="${LANG === 'tr' ? 'Switch to English' : 'Türkçeye geç'}">${LANG === 'tr' ? 'EN' : 'TR'}</button>`;

  function viewName() {
    return `<header class="top"><div class="titles"><h1>Masraf Paylaş-2</h1></div>${langBtn()}</header>
      <section class="card empty">
        <h2>${T('Hoş geldiniz')}</h2>
        <p class="hint" style="font-size:.95rem">${T('Seyahatlerinizi arkadaşlarınızla paylaşabilir, masrafları birlikte girebilirsiniz. Başlamak için adınızı yazın; seyahati paylaştığınız kişiler masraflarınızın yanında bu adı görür.')}</p>
        <div class="field"><label for="nameInput">${T('Adınız')}</label>
          <div class="input-wrap"><input id="nameInput" maxlength="24" placeholder="${T('örn. Barış')}" value="${esc(S.nameDraft)}" autocomplete="given-name"></div></div>
        <div class="actions"><button class="btn btn-primary" data-act="saveName">${T('Devam')}</button></div>
        ${pendingJoin ? `<p class="hint">${T('Devam edince davet edildiğiniz seyahate katılacaksınız.')}</p>` : ''}
        <div class="or-line"><span>${T('ya da')}</span></div>
        <button class="btn btn-outline" data-act="openSignIn">${ICON.user}${T('Başka cihazda hesabım var: giriş yap')}</button>
      </section>`;
  }

  // ---------- Görünümler ----------
  function accountChip() {
    const a = accountInfo();
    const label = a.kind === 'device' || a.kind === 'none' ? T('Hesap bağlı değil') : (a.email || T('Hesap bağlı'));
    return `<button class="btn btn-text small acct${a.kind === 'device' ? ' warn' : ''}" data-act="openProfile">${ICON.user}<span>${esc(me.name)}</span><span class="acct-sub">· ${esc(label)}</span></button>`;
  }
  function viewTrips() {
    const trips = allTrips();
    const broken = brokenTrips();
    const tm = (t) => totMoney(t);
    let h = `<header class="top"><div class="titles"><h1>${T('Seyahatlerim')}</h1><div class="sub">${statusBadge()}</div></div>
      <button class="btn btn-primary" data-act="newTrip">${ICON.plus}${T('Yeni seyahat')}</button></header>
      <div class="stack">${installNote()}
      <div class="toolbar">
        <button class="btn btn-outline" data-act="openJoin">${ICON.join}${T('Davete katıl')}</button>
        <span class="grow"></span>
        ${accountChip()}
        <button class="btn btn-text small" data-act="theme">${themeLabel()}</button>
        ${langBtn()}
      </div>`;
    const loading = me.trips.some((id) => { const L = live.get(id); return !L || L.state === 'loading'; });
    if (!trips.length && !broken.length) {
      if (loading) {
        h += `<p class="hint">${T('Seyahatler yükleniyor…')}</p>`;
      } else {
        h += `<section class="card empty">
          <h2>${T('Ortak masrafları birlikte tutun')}</h2>
          <p class="hint" style="font-size:.95rem">${T('Bir seyahat açın, para birimini seçin, masrafları girin. <b>Paylaş</b> ile bağlantıyı WhatsApp\'tan gönderin: katılan herkes masrafları görür ve kendi masraflarını ekler. Kimse başkasının masrafını değiştiremez.')}</p>
          <div class="actions">
            <button class="btn btn-primary" data-act="newTrip">${ICON.plus}${T('Yeni seyahat')}</button>
            <button class="btn btn-outline" data-act="importKatanya">${T('Katanya listesini yükle (57 masraf)')}</button>
          </div>
        </section>`;
      }
    }
    if (trips.length) h += '<div class="group">';
    for (const t of trips) {
      const shared = t.members.length > 1;
      h += `<div class="trip">
        <button class="open" data-act="openTrip" data-id="${esc(t.id)}">
          <span class="name">${esc(t.title)} ${t.closed ? `<span class="badge is-closed">${ICON.lock}${T('Kapalı')}</span>` : ''}</span>
          <span class="meta">${esc(currencyLabel(t))} · ${T('{n} masraf', { n: t.expenses.length })}${shared ? ` · ${ICON.share}${T('{n} kişi', { n: t.members.length })}` : ''}${t.isOwner ? '' : ` · ${T('Sahibi')}: ${esc(t.ownerName || nameOf(t, t.ownerUid))}`}</span>
          <span class="total num">${esc(tm(t).fmt(totalOf(t)))}</span>
        </button>
        <button class="icon-btn" data-act="${t.isOwner ? 'askDeleteTrip' : 'askLeaveTrip'}" data-id="${esc(t.id)}" aria-label="${t.isOwner ? T('Seyahati sil') : T('Seyahatten ayrıl')}">${ICON.trash}</button>
      </div>`;
    }
    if (trips.length) h += '</div>';
    for (const id of broken) {
      const L = live.get(id);
      h += `<div class="note">${ICON.info}<span class="grow">${L.state === 'missing' ? T('Bir seyahat sahibi tarafından silinmiş.') : T('Bir seyahate artık erişiminiz yok (sahibi sizi çıkarmış olabilir).')}</span><button class="btn btn-text" data-act="forgetTrip" data-id="${esc(id)}">${T('Listeden kaldır')}</button></div>`;
    }
    const a = accountInfo();
    if (trips.length && a.kind === 'device' && !LS.get('accHintOff', false)) {
      h += `<div class="note">${ICON.link}<span class="grow">${T('Seyahatleriniz şu an yalnızca bu cihaza bağlı. Telefon değişirse ya da uygulama silinirse kaybolmasın diye hesabınızı Google veya e-posta ile bağlayın.')}</span><button class="btn btn-tonal" data-act="openAccount">${T('Bağla')}</button><button class="icon-btn" data-act="accHintOff" aria-label="${T('Kapat')}" style="border:0;background:transparent">${ICON.close}</button></div>`;
    }
    h += '</div>' + backupCard();
    return h;
  }

  function backupCard() {
    return `<div style="height:18px"></div><section class="card"><h2>${T('Yedek')}</h2>
      <p class="hint">${T('Seyahatler sunucuda saklanır ve internetsizken de açılır. İsterseniz bir kopyasını dosya olarak indirebilirsiniz. Eski Masraf Paylaş uygulamasının yedeğini de buradan yükleyebilirsiniz.')}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-outline" data-act="exportBackup">${T('Yedeği indir')}</button>
        <button class="btn btn-outline" data-act="importBackup">${T('Yedekten yükle')}</button>
        <input type="file" id="backupFile" accept=".json,application/json" hidden>
      </div></section>`;
  }

  function fxHint(t) {
    const f = S.f;
    if (!f.cur) return '';
    if (t.currency === 'OTHER' || !FX_CODES.includes(t.currency)) return T('Bu para birimi için otomatik kur yok; kuru elle girin.');
    if (!S.fx) return f.rateAuto ? '' : T('Kuru elle girdiniz.') + ` <button class="btn-link" data-act="fxRefresh">${T('Güncel kuru getir')}</button>`;
    if (S.fx.state === 'loading') return T('Kur getiriliyor…');
    if (S.fx.state === 'saved') return T('Kayıtlı kur.') + ` <button class="btn-link" data-act="fxRefresh">${T('Güncel kuru getir')}</button>`;
    if (S.fx.state === 'fail') return T('Kur alınamadı (internet yok olabilir); elle girin.') + ` <button class="btn-link" data-act="fxRefresh">${T('Tekrar dene')}</button>`;
    if (f.rateAuto) return T('Otomatik kur: Avrupa Merkez Bankası, {d}.', { d: esc(S.fx.date) }) + ' ' + T('İsterseniz değiştirebilirsiniz.');
    return T('Kuru elle girdiniz.') + ` <button class="btn-link" data-act="fxRefresh">${T('Güncel kuru getir')}</button>`;
  }

  function viewTrip(t) {
    avOrder = new Map(t.people.map((p, i) => [p, i]));
    const m = money(t);
    const tm = totMoney(t);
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
      <button class="icon-btn" data-act="home" aria-label="${T('Seyahatlerim')}">${ICON.back}</button>
      <div class="titles"><h1>${esc(t.title)}</h1><div class="sub"><span>${esc(currencyLabel(t))}</span>${t.closed ? `<span class="badge is-closed">${ICON.lock}${T('Kapalı')}</span>` : ''}${others > 0 ? `<span class="badge is-shared">${ICON.share}${T('{n} kişi', { n: t.members.length })}</span>` : ''}</div></div>
      <button class="icon-btn" data-act="openShare" aria-label="${T('Paylaş ve üyeler')}">${ICON.share}</button>
      ${t.isOwner ? `<button class="icon-btn" data-act="openLog" aria-label="${T('Değişiklik geçmişi')}">${ICON.history}</button>
      <button class="icon-btn" data-act="editTrip" aria-label="${T('Başlık ve para birimi')}">${ICON.edit}</button>` : ''}
    </header><div class="stack">`;

    if (t.closed) {
      h += `<div class="note">${ICON.lock}<span class="grow">${T('Bu seyahat kaydedilip kapatıldı. Masraflar yalnızca görüntülenebilir.')}</span>${t.isOwner ? `<button class="btn btn-text" data-act="reopen">${T('Yeniden aç')}</button>` : ''}</div>`;
    } else {
      // Kişiler
      const mePerson = mine && mine.person && t.people.includes(mine.person) ? mine.person : '';
      h += `<section class="card"><h2>${T('Kişiler')}</h2>
        <div style="display:flex;gap:8px;align-items:center">
          <div class="input-wrap" style="flex:1"><input id="personName" placeholder="${T('Kişi adı (örn. BA)')}" maxlength="20" value="${esc(S.personName)}" autocomplete="off" aria-label="${T('Kişi adı')}"></div>
          <button class="btn btn-tonal" data-act="addPerson">${ICON.plus}${T('Ekle')}</button>
        </div>
        ${t.people.length ? `<div class="chips">${t.people.map((p) => `<span class="chip person${p === mePerson ? ' me' : ''}">${avatar(p, true)}${esc(p)}${p === mePerson ? ` <small>(${T('siz')})</small>` : ''}${t.isOwner ? `<button data-act="removePerson" data-name="${esc(p)}" aria-label="${T('{p} kişisini sil', { p: esc(p) })}">${ICON.close}</button>` : ''}</span>`).join('')}</div>`
          : `<p class="hint">${T('Masrafa katılan kişileri ekleyin.')}</p>`}
        ${t.people.length ? `<div class="who-row${S.askWho && !mePerson ? ' attention' : ''}"><label for="mePerson">${T('Listede siz hangisisiniz?')}</label>
          <select id="mePerson"><option value="">${T('Seçin')}</option>${t.people.map((p) => `<option value="${esc(p)}"${p === mePerson ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></div>` : ''}
        ${mePerson && !me.iban ? `<p class="hint">${T('Size ödeme yapılacaksa IBAN\'ınızı ekleyin; hesap sonucunda arkadaşlarınız görür.')} <button class="btn-link" data-act="openProfile">${T('IBAN ekle')}</button></p>` : ''}
      </section>`;

      // Masraf formu
      h += `<section class="card" id="formCard"><h2>${S.editingId ? T('Masrafı düzenle') : T('Yeni masraf')}</h2>
        <div class="row2">
          <div class="field"><label for="fDate">${T('Tarih')} <span class="hint">(${T('isteğe bağlı')})</span></label>
            <div class="input-wrap${dateBad && S.errors ? ' invalid' : ''}"><input id="fDate" inputmode="numeric" placeholder="${T('GG.AA.YYYY')}" maxlength="10" value="${esc(f.date)}" autocomplete="off"><button class="btn btn-text" data-act="today" type="button">${T('Bugün')}</button></div>
            ${dateBad && S.errors ? `<p class="error">${T('Tarihi GG.AA.YYYY olarak girin (örn. 14.10.2026).')}</p>` : ''}
          </div>
          <div class="field"><label for="fAmount">${T('Ne kadar ödedi?')} *</label>
            <div class="input-wrap${S.errors && amountCents == null ? ' invalid' : ''}"><input id="fAmount" class="num" inputmode="decimal" placeholder="${om.dec === 0 ? T('örn. 1500') : T('örn. 12,50')}" value="${esc(f.amount)}" autocomplete="off"><select id="fCur" class="cur-select" aria-label="${T('Para birimi')}">${curOptions}</select></div>
            ${S.errors && amountCents == null ? `<p class="error">${f.cur && parseRate(f.rate) == null ? T('Kuru girin.') : T('Geçerli bir tutar girin.')}</p>` : ''}
          </div>
        </div>
        ${f.cur ? `<div class="field"><label for="fRate">${T('Kur')}</label>
          <div class="rate-row"><span class="num">1 ${esc(CURRENCIES[f.cur].symbol)} =</span>
            <div class="input-wrap${S.errors && parseRate(f.rate) == null ? ' invalid' : ''}" style="flex:1;max-width:180px"><input id="fRate" class="num" inputmode="decimal" placeholder="${T('örn. 1,07')}" value="${esc(f.rate)}" autocomplete="off"><span class="suffix">${esc(m.sym)}</span></div></div>
          <p class="hint" id="fxHint">${fxHint(t)}</p>
          <p class="hint" id="convHint" style="font-variant-numeric:tabular-nums">${convHintText(t)}</p></div>` : ''}
        <div class="field"><span class="label">${T('Kim ödedi?')} *</span>
          ${t.people.length ? `<div class="chips">${t.people.map((p) => `<button class="chip${f.payer === p ? ' on' : ''}" data-act="payer" data-name="${esc(p)}" aria-pressed="${f.payer === p}">${avatar(p, true)}${esc(p)}</button>`).join('')}</div>` : `<p class="error">${T('Önce yukarıdan kişi ekleyin.')}</p>`}
          ${S.errors && !f.payer ? `<p class="error">${T('Ödeyen kişiyi seçin.')}</p>` : ''}
        </div>
        <div class="field"><label for="fNote">${T('Açıklama')} <span class="hint">(${T('isteğe bağlı')})</span></label>
          <div class="input-wrap"><input id="fNote" placeholder="${T('örn. Akşam yemeği')}" maxlength="60" value="${esc(f.note)}" autocomplete="off"></div>
        </div>
        <div class="field"><span class="label">${T('Kategori')} <span class="hint">(${T('isteğe bağlı')})</span></span>
          <div class="chips cats">${CATS.map((c) => `<button class="chip cat${f.cat === c.id ? ' on' : ''}" data-act="cat" data-cat="${c.id}" aria-pressed="${f.cat === c.id}"><span class="cdot c-${c.id}"></span>${esc(T(c.label))}</button>`).join('')}</div>
          ${f.cat && f.catAuto ? `<p class="hint">${T('Açıklamaya göre seçildi; değiştirebilirsiniz.')}</p>` : ''}
        </div>
        <div class="field">
          <div class="label-row"><span class="label">${T('Kimin için ödedi?')} *</span>${t.people.length ? `<button class="btn btn-text" data-act="allFor">${allOn ? T('Hiçbiri') : T('Hepsi')}</button>` : ''}</div>
          <div class="chips">${t.people.map((p) => { const on = f.for.includes(p); return `<button class="chip${on ? ' on' : ''}" data-act="for" data-name="${esc(p)}" aria-pressed="${on}">${avatar(p, true)}${esc(p)}</button>`; }).join('')}</div>
          ${S.errors && !f.for.length ? `<p class="error">${T('En az bir kişi seçin.')}</p>` : ''}
          <p class="hint" id="perPerson" style="font-variant-numeric:tabular-nums">${perPersonText(t)}</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          ${S.editingId ? `<button class="btn btn-outline" data-act="cancelEdit">${T('Vazgeç')}</button>` : ''}
          <button class="btn btn-tonal" style="flex:1" data-act="submit">${S.editingId ? ICON.check + T('Güncelle') : ICON.plus + T('Masrafı ekle')}</button>
        </div>
      </section>`;
    }

    // Masraf listesi
    h += `<div class="list-head"><h2>${T('Masraflar ({n})', { n: t.expenses.length })}</h2><span class="hint num">${T('Toplam')} ${esc(tm.fmt(totalOf(t)))}</span></div>`;
    if (others > 0 && !t.closed) h += `<p class="hint" style="margin-top:-6px">${T('Yalnızca kendi eklediğiniz masrafları değiştirebilirsiniz.')}</p>`;
    if (!t.expenses.length) h += `<p class="hint">${T('Henüz masraf yok.')}</p>`;
    const rows = t.expenses.map((e, i) => ({ e, no: i + 1 })).reverse();
    if (rows.length) h += '<div class="group">';
    for (const { e, no } of rows) {
      const isMine = e.createdBy === cloud.uid;
      const gone = !isMine && !isMemberUid(t, e.createdBy);
      const by = isMine ? T('Siz') : nameOf(t, e.createdBy, e.createdByName);
      const forText = (e.for || []).length === t.people.length && t.people.length > 1 ? T('herkes için') : T('{list} için', { list: esc((e.for || []).join(', ')) });
      const inner = `${avatar(e.payer)}<span class="body">
          <span class="t" style="display:block"><span class="no">${no}.</span> ${e.note ? esc(e.note) : `<i>${T('Açıklama yok')}</i>`}</span>
          <span class="m" style="display:block">${T('<b>{p}</b> ödedi', { p: esc(e.payer) })} · ${forText}</span>
          <span class="m by${isMine ? ' mine' : ''}" style="display:block">${[e.category ? `<span class="cat-tag"><span class="cdot c-${esc(e.category)}"></span>${esc(catLabel(e.category))}</span>` : '', e.date ? esc(e.date) : '', others > 0 || !isMine ? T('Ekleyen') + ': ' + esc(by) + (gone ? ' (' + T('çıkarıldı') + ')' : '') : ''].filter(Boolean).join(' · ')}</span>
        </span>
        <span class="amt num" style="text-align:right">${esc(m.fmt(e.cents))}${e.orig ? `<span class="m" style="display:block;font-weight:500">${esc(curMoney(t, e.orig.cur).fmt(e.orig.cents))} × ${esc(rateText(e.orig.rate))}</span>` : ''}</span>`;
      if (t.closed || !isMine) {
        // Sahip, çıkarılmış üyelerin masraflarını silebilir (bağlantının kötüye kullanılmasına karşı)
        const canPurge = t.isOwner && gone;
        h += `<div class="expense"${canPurge ? '' : ' style="padding-right:16px"'}>${inner}${canPurge ? `<button class="icon-btn" data-act="purgeExpense" data-id="${esc(e.id)}" aria-label="${T('Çıkarılan üyenin masrafını sil')}">${ICON.trash}</button>` : ''}</div>`;
      } else {
        h += `<div class="expense clickable${S.editingId === e.id ? ' editing' : ''}">
          <button data-act="editExpense" data-id="${esc(e.id)}" style="all:unset;display:flex;align-items:center;gap:10px;flex:1;min-width:0;cursor:pointer" aria-label="${T('Masrafı düzenle')}">${inner}</button>
          <button class="icon-btn" data-act="deleteExpense" data-id="${esc(e.id)}" aria-label="${T('Masrafı sil')}">${ICON.trash}</button>
        </div>`;
      }
    }
    if (rows.length) h += '</div>';
    h += '</div>';
    h += `<div class="bottom-bar"><div class="inner">
      ${t.closed || !t.isOwner ? '' : `<button class="btn btn-outline btn-big" data-act="askClose">${T('Kaydet ve kapat')}</button>`}
      <button class="btn btn-primary btn-big" data-act="calculate">${T('HESAPLA')}</button>
    </div></div>`;
    return h;
  }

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
  function convHintText(t) {
    if (!S.f.cur) return '';
    const c = formCents(t);
    return c == null ? T('Tutar ve kur girildiğinde seyahat para birimindeki karşılığı burada görünür.') : T('Hesaba {v} olarak girer.', { v: money(t).fmt(c) });
  }
  function perPersonText(t) {
    const m = money(t);
    const c = formCents(t);
    if (c == null || !S.f.for.length) return '';
    return T('Kişi başı pay: {v} ({n} kişi)', { v: m.fmt(Math.round(c / S.f.for.length)), n: S.f.for.length });
  }

  function ibanLine(t, person) {
    const mm = ibanFor(t, person);
    if (!mm) return '';
    return `<div class="iban-row"><span class="grow"><span class="lbl">IBAN</span> <span class="num">${esc(groupIban(mm.iban))}</span>${mm.ibanName ? ` · ${esc(mm.ibanName)}` : ''}</span><button class="btn-link" data-act="copyIban" data-iban="${esc(cleanIban(mm.iban))}">${T('Kopyala')}</button></div>`;
  }
  function debtRows(t, list, m, strong, withIban) {
    return list.map((d) => `<div class="debt-wrap"><div class="debt${strong ? ' strong' : ''}"><span class="who">${avatar(d.from, true)}${esc(d.from)}${ICON.arrow}${avatar(d.to, true)}${esc(d.to)}</span><span class="v num">${esc(m.fmt(d.cents))}</span></div>${withIban ? ibanLine(t, d.to) : ''}</div>`).join('');
  }

  // ---------- Grafikler ----------
  function catChart(t, tm, total) {
    const { cats } = breakdown(t);
    if (!cats.length) return '';
    const max = Math.max(...cats.map((c) => c.cents));
    const noCat = cats.length === 1 && cats[0].id === '';
    let h = `<section class="card"><h2>${T('Kategorilere göre harcama')}</h2>`;
    if (noCat) h += `<p class="hint">${T('Masraflara kategori eklerseniz burada dağılımı görürsünüz.')}</p>`;
    h += '<div class="bars">';
    for (const c of cats) {
      const pct = total ? Math.round((c.cents / total) * 1000) / 10 : 0;
      const name = catLabel(c.id);
      const label = `${name}: ${tm.fmt(c.cents)} (%${pct.toLocaleString(numLocale())})`;
      h += `<div class="bar-row" title="${esc(label)}" role="img" aria-label="${esc(label)}">
        <span class="bar-name"><span class="cdot c-${c.id || 'none'}"></span>${esc(name)}</span>
        <span class="bar-track"><span class="bar-fill${c.id ? '' : ' muted'}" style="width:${Math.max(1.5, (c.cents / max) * 100).toFixed(1)}%"></span></span>
        <span class="bar-val num">${esc(tm.fmt(c.cents))}<small>${LANG === 'en' ? pct.toLocaleString('en-GB') + '%' : '%' + pct.toLocaleString('tr-TR')}</small></span>
      </div>`;
    }
    h += '</div></section>';
    return h;
  }
  function balanceChart(r, tm) {
    const list = r.summaries.filter((s) => s.paid || s.share);
    if (list.length < 2) return '';
    const max = Math.max(1, ...list.map((s) => Math.abs(s.balance)));
    let h = `<section class="card"><h2>${T('Kim alacaklı, kim borçlu?')}</h2><div class="div-bars">`;
    for (const s of list) {
      const w = (Math.abs(s.balance) / max) * 50;
      const label = `${s.name}: ${tm.signed(s.balance)}`;
      h += `<div class="div-row" title="${esc(label)}" role="img" aria-label="${esc(label)}">
        <span class="bar-name">${avatar(s.name, true)}${esc(s.name)}</span>
        <span class="div-track"><span class="div-mid"></span>${s.balance ? `<span class="div-fill ${s.balance > 0 ? 'pos' : 'neg'}" style="${s.balance > 0 ? 'left:50%' : 'right:50%'};width:${Math.max(1, w).toFixed(1)}%"></span>` : ''}</span>
        <span class="bar-val num ${s.balance > 0 ? 'pos' : s.balance < 0 ? 'neg' : ''}">${esc(tm.signed(s.balance))}</span>
      </div>`;
    }
    h += `</div><p class="hint">${T('Sağa doğru: alacaklı (ödediği payından fazla). Sola doğru: borçlu.')}</p></section>`;
    return h;
  }
  function dayChart(t, tm) {
    const { days } = breakdown(t);
    if (days.length < 2) return '';
    const shown = days.slice(-31);
    const max = Math.max(...shown.map((d) => d.cents));
    const best = shown.reduce((a, b) => (b.cents > a.cents ? b : a), shown[0]);
    let h = `<section class="card"><h2>${T('Günlere göre harcama')}</h2><div class="cols${shown.length > 10 ? ' dense' : ''}" style="--n:${shown.length}">`;
    for (const d of shown) {
      const label = `${d.d}: ${tm.fmt(d.cents)}`;
      h += `<div class="col" title="${esc(label)}" role="img" aria-label="${esc(label)}"><span class="col-fill${d === best ? ' best' : ''}" style="height:${Math.max(2, (d.cents / max) * 100).toFixed(1)}%"></span><span class="col-lbl">${esc(d.d.slice(0, 5))}</span></div>`;
    }
    h += `</div><p class="hint">${T('En çok harcanan gün: {d} · {v}', { d: esc(best.d), v: esc(tm.fmt(best.cents)) })}</p></section>`;
    return h;
  }

  function viewResult(t) {
    avOrder = new Map(t.people.map((p, i) => [p, i]));
    const m = money(t);
    const tm = totMoney(t);
    const r = calculate(t.people, t.expenses, m.dec);
    let h = `<header class="top">
      <button class="icon-btn" data-act="backToTrip" aria-label="${T('Seyahate dön')}">${ICON.back}</button>
      <div class="titles"><h1>${T('Hesap Sonucu')}</h1><div class="sub">${esc(t.title)}</div></div>
    </header><div class="stack">
    <div class="result-actions">
      <button class="btn btn-tonal" data-act="copyResult">${ICON.copy}${T('Kopyala')}</button>
      <button class="btn btn-primary" data-act="makePdf">${ICON.pdf}${T('PDF oluştur')}</button>
    </div>
    <div class="result-sub">
      <button class="btn-link small-link" data-act="makeXlsx">${ICON.xls}${T('Excel olarak indir')}</button>
      ${m.dec > 0 ? `<label class="switch"><input type="checkbox" id="roundToggle"${roundOn() ? ' checked' : ''}><span>${T('Toplamları yuvarla')}</span></label>` : ''}
    </div>`;
    h += `<section class="receipt">
      <div class="kicker">${T('Toplam harcama')}</div>
      <div class="grand num">${esc(tm.fmt(r.total))}</div>
      <div class="hint">${T('{n} masraf', { n: r.count })} · ${T('{n} kişi', { n: r.summaries.length })} · ${esc(currencyLabel(t))}${tm.rounded ? ' · ' + T('tam sayıya yuvarlandı') : ''}</div>
      <hr class="dash">
      <div class="kicker" style="margin-bottom:4px">${T('En az transferle kapatma')}</div>
      ${r.minT.length ? debtRows(t, r.minT, tm, true, true) : `<p class="pad">${T('Borç yok, herkes ödeşmiş görünüyor.')}</p>`}
      <p class="hint" style="margin-top:8px">${T('Bu {n} ödeme yapıldığında herkes ödeşmiş olur.', { n: r.minT.length })}</p>
      <hr class="dash">
      <div class="kicker" style="margin-bottom:4px">${T('Masraf bazında ödemeler')}</div>
      ${r.net.length ? debtRows(t, r.net, tm, false, false) : `<p class="pad">${T('Borç yok.')}</p>`}
      <p class="hint" style="margin-top:8px">${T('Herkes, kimin masrafından borçlandıysa ona öder; karşılıklı borçlar mahsup edildi. Bu yolla {n} ödeme gerekir.', { n: r.net.length })}</p>
    </section>
    <div style="height:6px"></div>`;
    h += catChart(t, tm, r.total);
    h += balanceChart(r, tm);
    h += dayChart(t, tm);
    h += `<section class="card"><h2>${T('Kişi bazında özet')}</h2><div class="table-wrap"><table class="sum">
      <thead><tr><th>${T('Kişi')}</th><th>${T('Ödediği')}</th><th>${T('Payı')}</th><th>${T('Bakiye')}</th></tr></thead><tbody>
      ${r.summaries.map((s) => `<tr><td><b>${avatar(s.name, true)}${esc(s.name)}</b></td><td class="num">${esc(tm.fmt(s.paid))}</td><td class="num">${esc(tm.fmt(s.share))}</td><td class="num ${s.balance > 0 ? 'pos' : s.balance < 0 ? 'neg' : ''}">${esc(tm.signed(s.balance))}</td></tr>`).join('')}
      </tbody></table></div><p class="hint">${T('Bakiye = ödediği − payına düşen. Artı: alacaklı, eksi: borçlu.')}</p></section>`;
    h += `<section class="card"><h2>${T('Brüt borçlar (mahsup öncesi)')}</h2><p class="hint">${T('Soldaki kişinin, sağdakinin ödediği masraflardan doğan borcu.')}</p><div>${debtRows(t, r.gross, tm, false, false)}</div></section>`;
    h += `<p class="hint" style="padding:0 4px">${T('Yöntem: Her masraf, "kimin için" seçilen kişilere eşit bölünür. Listede olup masrafı ödemeyen herkes, kendi payı kadar ödeyene borçlanır. Kendi için yapılan masraf borç oluşturmaz.')}${tm.rounded ? ' ' + T('Toplamlar ,50 ve üstü yukarı, altı aşağı olacak şekilde tam sayıya yuvarlanır; masrafların kendisi yuvarlanmaz.') : ''}</p>`;
    h += '</div>';
    return h;
  }

  function resultText(t) {
    const m = money(t);
    const tm = totMoney(t);
    const r = calculate(t.people, t.expenses, m.dec);
    const lines = [T('{t} – Masraf Paylaşım Hesabı', { t: t.title }), T('Toplam: {v} ({n} masraf)', { v: tm.fmt(r.total), n: r.count }), '', T('En az transferle kapatma:')];
    r.minT.forEach((d) => lines.push(`• ${d.from} → ${d.to}: ${tm.fmt(d.cents)}`));
    const ib = [...new Set(r.minT.map((d) => d.to))].map((p) => ({ p, mm: ibanFor(t, p) })).filter((x) => x.mm);
    if (ib.length) {
      lines.push('', T('Ödeme bilgileri (IBAN):'));
      ib.forEach((x) => lines.push(`• ${x.p}: ${groupIban(x.mm.iban)}${x.mm.ibanName ? ' (' + x.mm.ibanName + ')' : ''}`));
    }
    lines.push('', T('Kim kime ne kadar ödeyecek (masraf bazında):'));
    r.net.forEach((d) => lines.push(`• ${d.from} → ${d.to}: ${tm.fmt(d.cents)}`));
    lines.push('', T('Kişi bazında bakiye:'));
    r.summaries.forEach((s) => lines.push(`• ${s.name}: ${tm.signed(s.balance)}`));
    const { cats } = breakdown(t);
    if (cats.length > 1 || (cats[0] && cats[0].id)) {
      lines.push('', T('Kategoriler:'));
      cats.forEach((c) => lines.push(`• ${catLabel(c.id)}: ${tm.fmt(c.cents)}`));
    }
    return lines.join('\n');
  }

  // ---------- Diyaloglar ----------
  const scrim = (inner, label) => `<div class="scrim" data-act="closeDialog"><div class="dialog" role="dialog" aria-modal="true"${label ? ` aria-label="${esc(label)}"` : ''} data-stop>${inner}</div></div>`;

  function inviteUrl(code) {
    const base = location.origin + location.pathname.replace(/index\.html$/, '');
    return `${base}#join=${code}`;
  }
  function inviteMessage(t, code) {
    return T('{me} seni "{t}" seyahatinin masraflarına davet etti. Masrafları birlikte tutalım:', { me: me.name || T('Bir arkadaşın'), t: t.title }) + `\n${inviteUrl(code)}\n\n` + T('Uygulamadan katılmak için "Davete katıl"a dokunup bu kodu gir: {c}', { c: code });
  }

  function dialogShare(t) {
    const mine = myMember(t);
    const code = t.inviteCode;
    let h = `<h3>${t.isOwner ? T('Seyahati paylaş') : T('Seyahat üyeleri')}</h3>`;
    if (t.isOwner) {
      if (t.inviteClosed) {
        h += `<div class="note">${ICON.lock}<span class="grow">${T('Davet bağlantısı kapalı. Bağlantıyı açana kadar kimse yeni katılamaz.')}</span><button class="btn btn-tonal" data-act="openInvite">${T('Bağlantıyı aç')}</button></div>`;
      } else {
        h += `<p class="hint" style="margin:0">${T('Bağlantıyı alan kişi bu seyahatin masraflarını görür ve kendi masraflarını ekler. Kimse başkasının masrafını değiştiremez. Bağlantıyı yalnızca davet etmek istediğiniz kişilere gönderin.')}</p>`;
        if (code) {
          h += `<div class="linkbox"><span class="num">${esc(inviteUrl(code))}</span></div>
            <div class="actions" style="justify-content:stretch">
              <button class="btn btn-primary" style="flex:1" data-act="sendInvite">${ICON.send}${T('Bağlantıyı gönder')}</button>
              <button class="btn btn-tonal" data-act="copyInvite">${ICON.copy}${T('Kopyala')}</button>
            </div>
            <p class="hint" style="margin:0">${T('Uygulama içinden katılmak için kod:')} <b class="num">${esc(code)}</b>${navigator.onLine ? '' : '<br>' + T('İnternetsizsiniz: bağlantı internete bağlandığınızda çalışmaya başlar.')}</p>
            ${S.confirm === 'rotate'
              ? `<div class="confirm-row"><span>${T('Eski bağlantı çalışmaz hale gelir. Emin misiniz?')}</span><button class="btn btn-text" data-act="cancelConfirm">${T('Vazgeç')}</button><button class="btn btn-danger" data-act="rotateInvite">${T('Yenile')}</button></div>`
              : S.confirm === 'closeInvite'
                ? `<div class="confirm-row"><span>${T('Bağlantı kapanır; yeni kimse katılamaz. Mevcut üyeler kalır.')}</span><button class="btn btn-text" data-act="cancelConfirm">${T('Vazgeç')}</button><button class="btn btn-danger" data-act="closeInvite">${T('Kapat')}</button></div>`
                : `<div class="link-actions"><button class="btn btn-text" data-act="confirmRotate">${T('Bağlantıyı yenile')}</button><button class="btn btn-text danger" data-act="confirmCloseInvite">${T('Bağlantıyı kapat')}</button></div>`}`;
        } else {
          h += `<p class="hint">${T('Davet bağlantısı hazırlanıyor…')}</p>`;
        }
      }
    }
    h += `<div class="label" style="margin-top:6px">${T('Üyeler ({n})', { n: t.members.length })}</div><div class="members">`;
    for (const mm of t.members) {
      const isMe = mm.uid === cloud.uid;
      const isOwnerRow = mm.uid === t.ownerUid;
      const theirs = t.expenses.filter((e) => e.createdBy === mm.uid).length;
      h += `<div class="member">${avatar(mm.person || mm.name || '?')}<span class="grow"><b>${esc(mm.name || T('İsimsiz'))}</b>${isMe ? ` <small>(${T('siz')})</small>` : ''}${isOwnerRow ? ` <span class="badge is-open">${T('Sahip')}</span>` : ''}<span class="m">${[mm.person ? T('Listede: {p}', { p: esc(mm.person) }) : T('Listede kim olduğunu seçmedi'), T('{n} masraf ekledi', { n: theirs }), mm.iban ? T('IBAN var') : ''].filter(Boolean).join(' · ')}</span></span>
        ${t.isOwner && !isMe ? (S.confirm === 'remove:' + mm.uid ? '' : `<button class="btn btn-text danger" data-act="confirmRemove" data-uid="${esc(mm.uid)}">${T('Çıkar')}</button>`) : ''}
      </div>`;
      if (t.isOwner && !isMe && S.confirm === 'remove:' + mm.uid) {
        h += `<div class="confirm-row col"><span>${T('{n} seyahatten çıkarılsın mı? Artık seyahati göremez ve masraf ekleyemez.', { n: esc(mm.name || T('İsimsiz')) })}</span>
          ${theirs ? `<label class="check"><input type="checkbox" id="purgeToggle"${S.purge ? ' checked' : ''}><span>${T('Eklediği {n} masrafı da sil', { n: theirs })}</span></label>` : ''}
          <div class="row-end"><button class="btn btn-text" data-act="cancelConfirm">${T('Vazgeç')}</button><button class="btn btn-danger" data-act="removeMember" data-uid="${esc(mm.uid)}">${T('Çıkar')}</button></div></div>`;
      }
    }
    h += '</div>';
    if (t.isOwner && t.members.length > 1) h += `<p class="hint" style="margin:0">${T('Tanımadığınız biri katıldıysa onu çıkarın: davet bağlantısı otomatik yenilenir, eski bağlantı çalışmaz. İsterseniz eklediği masrafları da silebilirsiniz.')}</p>`;
    if (!t.isOwner && mine) {
      h += S.confirm === 'leave'
        ? `<div class="confirm-row"><span>${T('Seyahatten ayrılırsanız masraflarınız seyahatte kalır ama artık göremezsiniz.')}</span><button class="btn btn-text" data-act="cancelConfirm">${T('Vazgeç')}</button><button class="btn btn-danger" data-act="leaveTrip">${T('Ayrıl')}</button></div>`
        : `<button class="btn btn-text danger" style="align-self:flex-start" data-act="confirmLeave">${T('Seyahatten ayrıl')}</button>`;
    }
    h += `<div class="actions"><button class="btn btn-primary" data-act="closeDialog">${T('Tamam')}</button></div>`;
    return scrim(h, T('Paylaş'));
  }

  function dialogTrip(initial) {
    const lastPeople = (allTrips()[0] && allTrips()[0].people) || [];
    const d = S.td;
    const isNew = !initial;
    const valid = d.title.trim() && (d.currency !== 'OTHER' || d.custom.trim());
    return scrim(`
      <h3 id="dlgTitle">${isNew ? T('Yeni seyahat') : T('Seyahati düzenle')}</h3>
      <div class="field"><label for="tdTitle">${T('Seyahat başlığı')} *</label><div class="input-wrap"><input id="tdTitle" placeholder="${T('örn. İtalya')}" maxlength="40" value="${esc(d.title)}" autocomplete="off"></div></div>
      <div class="field"><span class="label">${T('Para birimi')}</span>
        <div class="chips">${Object.keys(CURRENCIES).map((c) => `<button class="chip${d.currency === c ? ' on' : ''}" data-act="tdCurrency" data-cur="${c}" aria-pressed="${d.currency === c}">${d.currency === c ? ICON.check : ''}${c === 'OTHER' ? T('Diğer') : CURRENCIES[c].symbol + ' ' + c}</button>`).join('')}</div>
        <p class="hint">${d.currency === 'OTHER' ? T('Kendi para biriminizi yazın.') : esc(curName(d.currency)) + (d.currency === 'JPY' ? ' ' + T('(kuruşsuz; tutarlar tam sayıya yuvarlanır)') : '')}</p>
      </div>
      ${d.currency === 'OTHER' ? `<div class="field"><label for="tdCustom">${T('Para birimi kodu / simgesi')} *</label><div class="input-wrap"><input id="tdCustom" placeholder="${T('örn. CHF')}" maxlength="6" value="${esc(d.custom)}" autocomplete="off"></div></div>` : ''}
      ${isNew && lastPeople.length ? `<label class="check"><input type="checkbox" id="tdCopy" ${d.copy ? 'checked' : ''}><span>${T('Kişileri önceki seyahatten al ({p})', { p: esc(lastPeople.join(', ')) })}</span></label>` : ''}
      <div class="actions"><button class="btn btn-text" data-act="closeDialog">${T('İptal')}</button><button class="btn btn-primary" data-act="saveTrip" ${valid ? '' : 'disabled style="opacity:.5;cursor:not-allowed"'}>${isNew ? T('Oluştur') : T('Kaydet')}</button></div>`, isNew ? T('Yeni seyahat') : T('Seyahati düzenle'));
  }

  function dialogProfile() {
    const p = S.prof;
    const a = accountInfo();
    const ibanBad = p.iban.trim() && !validIban(p.iban);
    const accText = a.kind === 'google' ? T('Google hesabı: {e}', { e: esc(a.email) })
      : a.kind === 'password' ? T('E-posta hesabı: {e}', { e: esc(a.email) })
      : T('Hesap bağlı değil — seyahatler yalnızca bu cihazda.');
    return scrim(`<h3>${T('Profil')}</h3>
      <div class="field"><label for="profName">${T('Adınız')}</label>
        <div class="input-wrap"><input id="profName" maxlength="24" value="${esc(p.name)}" autocomplete="given-name"></div>
        <p class="hint">${T('Seyahati paylaştığınız kişiler masraflarınızın yanında bu adı görür.')}</p></div>
      <div class="field"><label for="profIban">IBAN <span class="hint">(${T('isteğe bağlı')})</span></label>
        <div class="input-wrap${ibanBad ? ' invalid' : ''}"><input id="profIban" class="num" maxlength="42" placeholder="TR00 0000 0000 0000 0000 0000 00" value="${esc(p.iban)}" autocomplete="off" autocapitalize="characters" spellcheck="false"></div>
        ${ibanBad ? `<p class="error">${T('IBAN geçersiz görünüyor; harf ve rakamları kontrol edin.')}</p>` : `<p class="hint">${T('Hesap sonucunda size ödeme yapacak kişiler görür ve kopyalayabilir. Yalnızca seyahat üyeleri görebilir.')}</p>`}</div>
      <div class="field"><label for="profIbanName">${T('Hesap sahibinin adı soyadı')} <span class="hint">(${T('isteğe bağlı')})</span></label>
        <div class="input-wrap"><input id="profIbanName" maxlength="40" value="${esc(p.ibanName)}" autocomplete="name"></div></div>
      <div class="acc-box">${ICON.user}<span class="grow">${accText}</span><button class="btn btn-tonal" data-act="openAccount">${a.kind === 'device' ? T('Bağla') : T('Yönet')}</button></div>
      <div class="field"><span class="label">${T('Dil')}</span>
        <div class="chips"><button class="chip${LANG === 'tr' ? ' on' : ''}" data-act="setLang" data-lang="tr">Türkçe</button><button class="chip${LANG === 'en' ? ' on' : ''}" data-act="setLang" data-lang="en">English</button></div></div>
      <div class="actions"><button class="btn btn-text" data-act="closeDialog">${T('İptal')}</button><button class="btn btn-primary" data-act="saveProfile">${T('Kaydet')}</button></div>`, T('Profil'));
  }

  function dialogAccount() {
    const A = S.acc;
    const a = accountInfo();
    const busy = A.busy ? ' disabled' : '';
    const err = A.err ? `<p class="error" role="alert">${esc(A.err)}</p>` : '';
    const iosNote = isIOS() && isStandalone() ? `<p class="hint">${T('iPhone\'da ana ekran uygulamasında Google penceresi açılmazsa e-posta ve şifre ile devam edin.')}</p>` : '';
    const back = `<button class="btn btn-text" data-act="accMode" data-mode="menu">${T('Geri')}</button>`;
    const emailFields = (pwAuto) => `
      <div class="field"><label for="accEmail">${T('E-posta')}</label><div class="input-wrap"><input id="accEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" value="${esc(A.email)}"></div></div>
      <div class="field"><label for="accPw">${T('Şifre')}</label><div class="input-wrap"><input id="accPw" type="password" autocomplete="${pwAuto}" value="${esc(A.pw)}" minlength="6"></div>${pwAuto === 'new-password' ? `<p class="hint">${T('En az 6 karakter.')}</p>` : ''}</div>`;
    let h = '';
    if (A.mode === 'link') {
      h = `<h3>${T('E-posta ve şifre ile bağla')}</h3>
        <p class="hint" style="margin:0">${T('Bu cihazdaki seyahatleriniz bu hesaba bağlanır. Başka bir cihazda aynı e-posta ve şifreyle giriş yaparak aynı seyahatleri görürsünüz.')}</p>
        ${emailFields('new-password')}${err}
        <div class="actions">${back}<button class="btn btn-primary" data-act="accLinkEmail"${busy}>${A.busy ? T('Bekleyin…') : T('Bağla')}</button></div>`;
    } else if (A.mode === 'signin') {
      const n = allTrips().filter((t) => t.isOwner).length;
      h = `<h3>${T('Hesabınızla giriş yapın')}</h3>
        ${a.kind === 'device' && n ? `<div class="note warn">${ICON.info}<span class="grow">${T('Bu cihazda oluşturduğunuz {n} seyahat, giriş yaptığınız hesapta görünmez. Bunları korumak istiyorsanız önce bu cihazı bir hesaba bağlayın.', { n })}</span></div>` : ''}
        <button class="btn btn-outline google" data-act="accSignInGoogle"${busy}>${ICON.google}${T('Google ile giriş yap')}</button>
        <div class="or-line"><span>${T('ya da')}</span></div>
        ${emailFields('current-password')}${err}
        ${A.pendingCred ? `<button class="btn btn-tonal" data-act="accUsePending">${T('O hesaba giriş yap')}</button>` : ''}
        <div class="actions"><button class="btn btn-text" data-act="accMode" data-mode="reset">${T('Şifremi unuttum')}</button><span class="grow"></span>${back}<button class="btn btn-primary" data-act="accSignInEmail"${busy}>${A.busy ? T('Bekleyin…') : T('Giriş yap')}</button></div>${iosNote}`;
    } else if (A.mode === 'reset') {
      h = `<h3>${T('Şifre sıfırlama')}</h3>
        <p class="hint" style="margin:0">${T('E-posta adresinize şifre sıfırlama bağlantısı gönderilir.')}</p>
        <div class="field"><label for="accEmail">${T('E-posta')}</label><div class="input-wrap"><input id="accEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" value="${esc(A.email)}"></div></div>${err}
        <div class="actions"><button class="btn btn-text" data-act="accMode" data-mode="signin">${T('Geri')}</button><button class="btn btn-primary" data-act="accReset"${busy}>${T('Gönder')}</button></div>`;
    } else if (a.kind === 'device' || a.kind === 'none') {
      h = `<h3>${T('Hesabınızı bağlayın')}</h3>
        <p style="margin:0">${T('Şu an seyahatleriniz yalnızca bu cihaza bağlı. Bir hesap bağlarsanız telefonunuzu değiştirdiğinizde ya da başka bir cihazda aynı seyahatleri görürsünüz. Ücretsizdir.')}</p>
        <button class="btn btn-outline google" data-act="accLinkGoogle"${busy}>${ICON.google}${T('Google hesabıyla bağla')}</button>
        <button class="btn btn-outline" data-act="accMode" data-mode="link"${busy}>${ICON.mail}${T('E-posta ve şifre ile bağla')}</button>
        ${err}${A.pendingCred ? `<p class="hint">${T('Bu Google hesabı zaten başka bir cihazda kullanılıyor. O hesaba geçebilirsiniz (bu cihazdaki seyahatler o hesapta görünmez).')}</p><button class="btn btn-tonal" data-act="accUsePending">${T('O hesaba giriş yap')}</button>` : ''}
        <div class="or-line"><span>${T('ya da')}</span></div>
        <button class="btn btn-text" data-act="accMode" data-mode="signin">${T('Başka cihazda hesabım var: giriş yap')}</button>
        ${iosNote}
        <div class="actions"><button class="btn btn-primary" data-act="closeDialog">${T('Kapat')}</button></div>`;
    } else {
      h = `<h3>${T('Hesabınız')}</h3>
        <div class="acc-box">${a.kind === 'google' ? ICON.google : ICON.mail}<span class="grow"><b>${esc(a.email || T('Hesap bağlı'))}</b><span class="m">${a.kind === 'google' ? T('Google ile') : T('E-posta ve şifre ile')}</span></span></div>
        <p class="hint" style="margin:0">${T('Başka bir cihazda Masraf Paylaş-2\'yi açıp Profil → Bağla → "Başka cihazda hesabım var" ile aynı hesaba giriş yapın; tüm seyahatleriniz orada da görünür.')}</p>
        ${err}
        ${S.confirm === 'signout'
          ? `<div class="confirm-row"><span>${T('Çıkış yaparsanız bu cihazda seyahatleriniz görünmez; tekrar giriş yapınca geri gelir.')}</span><button class="btn btn-text" data-act="cancelConfirm">${T('Vazgeç')}</button><button class="btn btn-danger" data-act="accSignOut">${T('Çıkış yap')}</button></div>`
          : `<button class="btn btn-text danger" style="align-self:flex-start" data-act="confirmSignOut">${T('Bu cihazda çıkış yap')}</button>`}
        <div class="actions"><button class="btn btn-primary" data-act="closeDialog">${T('Tamam')}</button></div>`;
    }
    return scrim(h, T('Hesap'));
  }

  function logText(t, l) {
    const tm = money(t);
    const d = l.d || {};
    const by = `<b>${esc(nameOf(t, l.by, l.byName))}</b>${l.by === cloud.uid ? ` <small>(${T('siz')})</small>` : ''}`;
    const exp = (x) => `“${esc(x.note || T('Açıklama yok'))}” · ${esc(tm.fmt(x.cents || 0))}${x.payer ? ' (' + T('<b>{p}</b> ödedi', { p: esc(x.payer) }) + ')' : ''}`;
    switch (l.type) {
      case 'create': return T('{by} seyahati oluşturdu.', { by });
      case 'add': return T('{by} masraf ekledi: {e}', { by, e: exp(d) });
      case 'edit': {
        const p = d.prev || {};
        const ch = [];
        if ((p.cents || 0) !== (d.cents || 0)) ch.push(`${esc(tm.fmt(p.cents || 0))} → ${esc(tm.fmt(d.cents || 0))}`);
        if ((p.note || '') !== (d.note || '')) ch.push(`“${esc(p.note || '—')}” → “${esc(d.note || '—')}”`);
        if ((p.payer || '') !== (d.payer || '')) ch.push(T('ödeyen') + `: ${esc(p.payer)} → ${esc(d.payer)}`);
        return T('{by} masrafı değiştirdi: {e}', { by, e: exp(d) }) + (ch.length ? `<span class="m">${ch.join(' · ')}</span>` : '');
      }
      case 'delete': return T('{by} masrafı sildi: {e}', { by, e: exp(d) });
      case 'purge': return T('{by}, çıkarılan {who} kişisinin masrafını sildi: {e}', { by, who: esc(d.who || ''), e: exp(d) });
      case 'restore': return T('{by} silinen masrafı geri aldı: {e}', { by, e: exp(d) });
      case 'close': return T('{by} seyahati kaydedip kapattı.', { by });
      case 'reopen': return T('{by} seyahati yeniden açtı.', { by });
      case 'meta': return T('{by} başlığı / para birimini değiştirdi: {v}', { by, v: esc(d.title || '') + (d.currency ? ' · ' + esc(d.currency) : '') });
      case 'person+': return T('{by} listeye {who} kişisini ekledi.', { by, who: esc(d.who || '') });
      case 'person-': return T('{by} listeden {who} kişisini sildi.', { by, who: esc(d.who || '') });
      case 'join': return T('{by} davet bağlantısıyla katıldı.', { by });
      case 'leave': return T('{by} seyahatten ayrıldı.', { by });
      case 'remove': return T('{by}, {who} kişisini seyahatten çıkardı.', { by, who: esc(d.who || '') }) + (d.n ? ' ' + T('Eklediği {n} masraf silindi.', { n: d.n }) : '');
      case 'invite-off': return T('{by} davet bağlantısını kapattı.', { by });
      case 'invite-on': return T('{by} davet bağlantısını açtı.', { by });
      case 'invite-new': return T('{by} davet bağlantısını yeniledi.', { by });
      default: return `${by} · ${esc(l.type)}`;
    }
  }
  function dialogLog(t) {
    let body;
    if (S.logs === 'denied') body = `<p class="error">${T('Geçmiş okunamadı. Firebase güvenlik kurallarının güncellendiğinden emin olun.')}</p>`;
    else if (!S.logs) body = `<p class="hint">${T('Yükleniyor…')}</p>`;
    else if (!S.logs.length) body = `<p class="hint">${T('Henüz kayıt yok. Bu sürümden sonra yapılan değişiklikler burada listelenir.')}</p>`;
    else body = `<div class="log">${S.logs.map((l) => `<div class="log-row"><span class="when num">${esc(timeText(l.at || 0))}</span><span class="what">${logText(t, l)}</span></div>`).join('')}</div>`;
    return scrim(`<h3>${T('Değişiklik geçmişi')}</h3>
      <p class="hint" style="margin:0">${T('Kim ne ekledi, neyi değiştirdi ya da sildi. Bu listeyi yalnızca seyahat sahibi görür.')}</p>
      ${body}
      <div class="actions"><button class="btn btn-primary" data-act="closeDialog">${T('Kapat')}</button></div>`, T('Değişiklik geçmişi'));
  }

  function dialogDup(t, d) {
    const m = money(t);
    const x = d.match;
    return scrim(`<h3>${T('Bu masraf zaten girilmiş olabilir')}</h3>
      <p style="margin:0">${T('Aynı gün, aynı tutar ve aynı açıklamayla bir masraf var:')}</p>
      <div class="dup-box"><b>${esc(x.note || T('Açıklama yok'))}</b> · <span class="num">${esc(m.fmt(x.cents))}</span><span class="m">${esc(dayOf(x))} · ${T('<b>{p}</b> ödedi', { p: esc(x.payer) })} · ${T('Ekleyen')}: ${esc(x.createdBy === cloud.uid ? T('Siz') : nameOf(t, x.createdBy, x.createdByName))}</span></div>
      <div class="actions"><button class="btn btn-text" data-act="closeDialog">${T('Vazgeç')}</button><button class="btn btn-primary" data-act="dupAdd">${T('Yine de ekle')}</button></div>`, T('Tekrar uyarısı'));
  }

  let lastOverlay = null;
  function renderOverlay() {
    const t = trip();
    let h = '';
    if (S.dialog === 'newTrip') h = dialogTrip(null);
    else if (S.dialog === 'editTrip' && t) h = dialogTrip(t);
    else if (S.dialog === 'share' && t) h = dialogShare(t);
    else if (S.dialog === 'profile') h = dialogProfile();
    else if (S.dialog === 'account') h = dialogAccount();
    else if (S.dialog === 'log' && t) h = dialogLog(t);
    else if (S.dialog && S.dialog.dup && t) h = dialogDup(t, S.dialog.dup);
    else if (S.dialog === 'join') {
      h = scrim(`<h3>${T('Davete katıl')}</h3>
        <p class="hint" style="margin:0">${T('Size gönderilen bağlantıyı ya da kodu yapıştırın.')}</p>
        <div class="input-wrap"><input id="joinInput" placeholder="${T('Bağlantı veya kod')}" value="${esc(S.joinDraft)}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
        <div class="actions"><button class="btn btn-text" data-act="closeDialog">${T('İptal')}</button><button class="btn btn-primary" data-act="doJoin">${T('Katıl')}</button></div>`, T('Davete katıl'));
    } else if (S.dialog === 'joinLanding') {
      h = scrim(`<h3>${T('Bir seyahate davet edildiniz')}</h3>
        <p style="margin:0">${T('Uygulamayı ana ekrandan kullanacaksanız <b>önce ana ekrana ekleyin</b>: Safari\'de <b>Paylaş → Ana Ekrana Ekle</b>. Sonra ana ekrandaki <b>Masraf Paylaş-2</b>\'yi açıp <b>Davete katıl</b>\'a dokunun ve bu kodu yapıştırın:')}</p>
        <div class="linkbox"><b class="num">${esc(pendingJoin || '')}</b></div>
        <div class="actions" style="justify-content:stretch"><button class="btn btn-tonal" style="flex:1" data-act="copyCode">${ICON.copy}${T('Kodu kopyala')}</button></div>
        <p class="hint" style="margin:0">${T('iPhone\'da Safari ile ana ekrandaki uygulama ayrı çalışır; Safari\'de katılırsanız ana ekrandaki uygulamada seyahati göremezsiniz (hesap bağlarsanız ikisinde de görürsünüz).')}</p>
        <div class="actions"><button class="btn btn-text" data-act="joinInSafari">${T('Safari\'de katıl')}</button><button class="btn btn-primary" data-act="closeDialog">${T('Tamam')}</button></div>`, T('Davet'));
    } else if (S.dialog === 'confirmClose' && t) {
      h = scrim(`<h3>${T('"{t}" kaydedilip kapatılsın mı?', { t: esc(t.title) })}</h3>
        <p style="margin:0">${T('Masraflar saklanır, hesap her zaman görüntülenebilir. Kapalı seyahate kimse yeni masraf giremez; gerekirse yeniden açabilirsiniz.')}</p>
        <div class="actions"><button class="btn btn-text" data-act="closeDialog">${T('İptal')}</button><button class="btn btn-primary" data-act="closeTrip">${T('Kaydet ve kapat')}</button></div>`);
    } else if (S.dialog && S.dialog.deleteTrip) {
      const dt = tripObj(S.dialog.deleteTrip);
      if (dt) h = scrim(`<h3>${T('"{t}" silinsin mi?', { t: esc(dt.title) })}</h3>
        <p style="margin:0">${dt.members.length > 1 ? T('Seyahat tüm üyeler için kalıcı olarak silinecek.') : T('Seyahat kalıcı olarak silinecek.')}</p>
        <div class="actions"><button class="btn btn-text" data-act="closeDialog">${T('İptal')}</button><button class="btn btn-danger" data-act="deleteTrip" data-id="${esc(dt.id)}">${T('Sil')}</button></div>`);
    } else if (S.dialog && S.dialog.leaveTrip) {
      const dt = tripObj(S.dialog.leaveTrip);
      if (dt) h = scrim(`<h3>${T('"{t}" seyahatinden ayrılınsın mı?', { t: esc(dt.title) })}</h3>
        <p style="margin:0">${T('Eklediğiniz masraflar seyahatte kalır ama siz artık göremezsiniz. Tekrar katılmak için yeni bir davet bağlantısı gerekir.')}</p>
        <div class="actions"><button class="btn btn-text" data-act="closeDialog">${T('İptal')}</button><button class="btn btn-danger" data-act="leaveTripList" data-id="${esc(dt.id)}">${T('Ayrıl')}</button></div>`);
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
    } else { const first = overlay.querySelector('input:not([type=checkbox])'); if (first && !('ontouchstart' in window)) first.focus(); }
    if (!h) closeLog();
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
      html = viewMessage(T('Kurulum tamamlanmadı'), T('Bu uygulamanın çalışması için <b>firebase-config.js</b> dosyasına Firebase ayarlarınızı yapıştırmanız gerekiyor. Adımlar KURULUM.md dosyasında.'));
    } else if (cloud.error === 'sdk') {
      html = viewMessage(T('Uygulama yüklenemedi'), T('Gerekli dosyalar açılamadı. İnternete bağlanıp sayfayı yenileyin.'));
    } else if (cloud.error === 'offline') {
      html = viewMessage(T('İlk açılışta internet gerekli'), T('Uygulamayı bir kez internete bağlıyken açın. Sonrasında internetsiz de çalışır.'), `<div class="actions"><button class="btn btn-primary" data-act="reload">${T('Yeniden dene')}</button></div>`);
    } else if (cloud.error === 'auth' || cloud.error === 'denied') {
      html = viewMessage(T('Sunucuya bağlanılamadı'), T('Oturum açılamadı. Firebase kurulumunda "Anonymous" girişin açık olduğundan ve güvenlik kurallarının yayımlandığından emin olun.'), `<div class="actions"><button class="btn btn-primary" data-act="reload">${T('Yeniden dene')}</button></div>`);
    } else if (!cloud.ready) {
      html = viewMessage(T('Yükleniyor…'), T('Seyahatleriniz hazırlanıyor.'));
    } else if (!me.name) {
      html = viewName();
    } else {
      const t = trip();
      if (S.view !== 'trips' && !t) {
        const L = S.tripId && live.get(S.tripId);
        const gone = L && (L.state === 'denied' || L.state === 'missing');
        const waiting = !gone && S.waitTrip && S.waitTrip.id === S.tripId && Date.now() < S.waitTrip.until;
        if ((L && L.state === 'loading') || (S.tripId && !L && me.trips.includes(S.tripId)) || waiting) {
          html = viewMessage(T('Seyahat açılıyor…'), T('Bir saniye.'));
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
      if (t) updateTripMeta(t, { title, currency: d.currency, customCurrency: custom }, 'meta', { title, currency: d.currency === 'OTHER' ? custom : d.currency });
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
    if (t.people.some((p) => p.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))) { toast(T('{n} zaten listede.', { n: name })); return; }
    addPersonToTrip(t, name);
    S.personName = '';
    render();
    const inp = document.getElementById('personName'); if (inp) inp.focus();
  }

  function submit(force) {
    const t = trip(); if (!t) return;
    const f = S.f;
    const cents = formCents(t);
    const dateOk = !f.date || validDate(f.date);
    if (!f.payer || cents == null || !f.for.length || !dateOk) { S.errors = true; render(); toast(T('Lütfen zorunlu alanları kontrol edin.')); return; }
    const e = { date: f.date || null, payer: f.payer, cents, note: f.note.trim() || null, for: t.people.filter((p) => f.for.includes(p)), category: f.cat || null };
    if (f.cur) e.orig = { cur: f.cur, cents: curMoney(t, f.cur).parse(f.amount), rate: parseRate(f.rate) };
    const editing = S.editingId ? t.expenses.find((x) => x.id === S.editingId) : null;
    if (S.editingId && (!editing || editing.createdBy !== cloud.uid)) { toast(T('Bu masrafı yalnızca ekleyen kişi değiştirebilir.')); resetForm(); render(); return; }
    // Tekrar uyarısı: aynı gün + aynı tutar + aynı açıklama
    if (!editing && !force) {
      const day = e.date || today();
      const match = t.expenses.find((x) => dayOf(x) === day && x.cents === e.cents && normNote(x.note) === normNote(e.note));
      if (match) { S.dialog = { dup: { match } }; renderOverlay(); return; }
    }
    saveExpense(t, e, editing);
    if (e.orig) LS.set('rates-' + t.id, Object.assign({}, ratesOf(t.id), { [e.orig.cur]: rateText(e.orig.rate) }));
    const lastCur = f.cur, lastAuto = f.rateAuto, lastFx = S.fx;
    resetForm();
    if (lastCur && !editing) { S.f.cur = lastCur; S.f.rate = ratesOf(t.id)[lastCur] || ''; S.f.rateAuto = lastAuto; S.fx = lastFx; }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast(editing ? T('Masraf güncellendi.') : T('Masraf eklendi.'));
  }

  function importKatanya() {
    const ppl = ['BA', 'AB', 'DYY', 'MY', 'SÇ'];
    const id = createTrip({
      title: 'İtalya – Katanya', currency: 'EUR', customCurrency: null, people: ppl,
      expenses: KATANYA.map(([payer, cents, note, forList]) => ({ date: null, payer, cents, note, for: ppl.filter((p) => forList.includes(p)), category: guessCategory(note) || 'other' })),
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
      lastOverlay = null;
      overlay.innerHTML = scrim(`<h3>${T('Kopyalayın')}</h3><p class="hint" style="margin:0">${T('Metin seçildi; Ctrl+C (telefonda Kopyala) ile kopyalayın.')}</p><textarea id="copyArea" rows="8" style="width:100%;font:inherit;border:1px solid var(--line);border-radius:10px;padding:10px;background:var(--bg);color:var(--fg)">${esc(text)}</textarea><div class="actions"><button class="btn btn-primary" data-act="closeDialog">${T('Tamam')}</button></div>`);
      const ta = document.getElementById('copyArea'); ta.focus(); ta.select();
    }
  }
  function copyResult() { const t = trip(); if (t) copyText(resultText(t), T('Sonuç kopyalandı; WhatsApp\'a yapıştırabilirsiniz.')); }

  async function sendInvite(t) {
    const code = t.inviteCode; if (!code) return;
    const text = inviteMessage(t, code);
    if (navigator.share) {
      try { await navigator.share({ title: `${t.title} – Masraf Paylaş-2`, text }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    copyText(text, T('Davet metni kopyalandı; WhatsApp\'a yapıştırıp gönderin.'));
  }

  // ---------- Dosya indirme / paylaşma ----------
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[data-src="${src}"]`)) return resolve();
      const s = document.createElement('script');
      s.src = src; s.dataset.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  const isMobile = () => isIOS() || /android/i.test(navigator.userAgent);
  // Dosya adı: Türkçe harfler sadeleştirilir (bazı tarayıcılar ASCII olmayan adları "download" yapar)
  const asciiName = (s) => String(s).replace(/[İI]/g, 'I').replace(/ı/g, 'i').replace(/[Şş]/g, (c) => (c === 'Ş' ? 'S' : 's')).replace(/[Ğğ]/g, (c) => (c === 'Ğ' ? 'G' : 'g'))
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const safeName = (t) => asciiName(t.title) || 'seyahat';
  async function deliverFile(file, okMsg) {
    if (isMobile() && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: file.name }); } catch (e) { /* kullanıcı vazgeçti */ }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(okMsg);
  }

  // ---------- PDF ----------
  async function makePdf(btn) {
    const t = trip(); if (!t) return;
    if (btn) { btn.disabled = true; btn.style.opacity = '.6'; }
    try {
      await loadScript('lib/jspdf.umd.min.js');
      await loadScript('lib/pdf-fonts.js');
      await deliverFile(buildPdf(t), T('PDF indirildi.'));
    } catch (e) {
      console.warn(e);
      toast(T('PDF oluşturulamadı. Uygulamayı internet varken bir kez açıp tekrar deneyin.'));
    } finally {
      if (btn && btn.isConnected) { btn.disabled = false; btn.style.opacity = ''; }
    }
  }

  function buildPdf(t) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    doc.addFileToVFS('Jak-R.ttf', window.PDF_FONTS.regular); doc.addFont('Jak-R.ttf', 'Jak', 'normal');
    doc.addFileToVFS('Jak-B.ttf', window.PDF_FONTS.bold); doc.addFont('Jak-B.ttf', 'Jak', 'bold');
    const mm = money(t);
    const tmm = totMoney(t);
    const fix = (s) => String(s).replace(/ | /g, ' ');
    const fmtE = (c) => fix(mm.fmt(c)); // masraf satırları: yuvarlanmaz
    const fmt = (c) => fix(tmm.fmt(c)); // toplamlar
    const signed = (c) => fix(tmm.signed(c));
    const r = calculate(t.people, t.expenses, mm.dec);
    const W = 210, L = 18, R = W - 18, TOP = 18, BOTTOM = 280;
    const TEAL = [11, 107, 99], INK = [15, 28, 31], MUTED = [93, 107, 111], LINE = [214, 222, 225], SOFT = [226, 241, 238];
    let y = TOP;
    const color = (c) => doc.setTextColor(c[0], c[1], c[2]);
    const ensure = (h) => { if (y + h > BOTTOM) { doc.addPage(); y = TOP; } };
    const hr = () => { doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.3); doc.line(L, y, R, y); };
    const section = (title, need) => {
      ensure(18 + (need || 0)); y += 6;
      doc.setFont('Jak', 'bold'); doc.setFontSize(12.5); color(TEAL); doc.text(fix(title), L, y);
      y += 3; hr(); y += 5.5;
    };
    const note = (s) => {
      doc.setFont('Jak', 'normal'); doc.setFontSize(9); color(MUTED);
      const lines = doc.splitTextToSize(fix(s), R - L);
      ensure(lines.length * 4.2); doc.text(lines, L, y); y += lines.length * 4.2 + 1;
    };
    const debts = (list, bold, withIban) => {
      if (!list.length) { note(T('Borç yok, herkes ödeşmiş görünüyor.')); return; }
      for (const d of list) {
        const ib = withIban ? ibanFor(t, d.to) : null;
        ensure(ib ? 11 : 7);
        doc.setFont('Jak', 'bold'); doc.setFontSize(11); color(INK);
        doc.text(fix(d.from), L + 2, y);
        doc.setFont('Jak', 'normal'); color(MUTED); doc.text('→', L + 22, y);
        doc.setFont('Jak', 'bold'); color(INK); doc.text(fix(d.to), L + 30, y);
        doc.setFont('Jak', bold ? 'bold' : 'normal'); doc.text(fmt(d.cents), R - 2, y, { align: 'right' });
        if (ib) {
          y += 4.6; doc.setFont('Jak', 'normal'); doc.setFontSize(8.5); color(MUTED);
          doc.text(fix(`IBAN ${groupIban(ib.iban)}${ib.ibanName ? ' · ' + ib.ibanName : ''}`), L + 30, y);
        }
        y += 2.6; doc.setDrawColor(232, 238, 236); doc.setLineWidth(0.2); doc.line(L, y, R, y); y += 4.4;
      }
    };

    // Başlık
    doc.setFont('Jak', 'bold'); doc.setFontSize(20); color(INK);
    doc.text(fix(t.title), L, y + 4); y += 11;
    doc.setFont('Jak', 'normal'); doc.setFontSize(10); color(MUTED);
    doc.text(fix(`${T('Masraf Paylaşım Hesabı')} · ${today()} · ${currencyLabel(t)}`), L, y); y += 8;
    // Toplam kutusu
    doc.setFillColor(SOFT[0], SOFT[1], SOFT[2]); doc.roundedRect(L, y, R - L, 18, 3, 3, 'F');
    doc.setFont('Jak', 'normal'); doc.setFontSize(9.5); color([10, 82, 76]); doc.text(fix(T('TOPLAM HARCAMA')), L + 5, y + 6.5);
    doc.setFont('Jak', 'bold'); doc.setFontSize(16); doc.text(fmt(r.total), L + 5, y + 14);
    doc.setFont('Jak', 'normal'); doc.setFontSize(10); doc.text(fix(`${T('{n} masraf', { n: r.count })} · ${T('{n} kişi', { n: r.summaries.length })}`), R - 5, y + 14, { align: 'right' });
    y += 24;

    section(T('En az transferle kapatma'), 14);
    debts(r.minT, true, true);
    note(T('Bu {n} ödeme yapıldığında herkes ödeşmiş olur.', { n: r.minT.length }));

    section(T('Kim kime ne kadar ödeyecek? (masraf bazında)'));
    debts(r.net, false, false);
    note(T('Herkes, kimin masrafından borçlandıysa ona öder; karşılıklı borçlar mahsup edildi. Bu yolla {n} ödeme gerekir.', { n: r.net.length }));

    section(T('Kişi bazında özet'), 20);
    const cols = [L + 2, L + 70, L + 115, R - 2];
    doc.setFont('Jak', 'bold'); doc.setFontSize(9); color(MUTED);
    doc.text(fix(T('KİŞİ')), cols[0], y); doc.text(fix(T('ÖDEDİĞİ')), cols[1], y, { align: 'right' }); doc.text(fix(T('PAYI')), cols[2], y, { align: 'right' }); doc.text(fix(T('BAKİYE')), cols[3], y, { align: 'right' });
    y += 6;
    for (const s of r.summaries) {
      ensure(7);
      doc.setFontSize(10.5); doc.setFont('Jak', 'bold'); color(INK); doc.text(fix(s.name), cols[0], y);
      doc.setFont('Jak', 'normal'); doc.text(fmt(s.paid), cols[1], y, { align: 'right' }); doc.text(fmt(s.share), cols[2], y, { align: 'right' });
      doc.setFont('Jak', 'bold'); color(s.balance > 0 ? [10, 122, 79] : s.balance < 0 ? [192, 54, 44] : INK);
      doc.text(signed(s.balance), cols[3], y, { align: 'right' });
      y += 6.5;
    }
    note(T('Bakiye = ödediği − payına düşen. Artı: alacaklı, eksi: borçlu.'));

    const { cats } = breakdown(t);
    if (cats.length > 1 || (cats[0] && cats[0].id)) {
      section(T('Kategorilere göre harcama'), Math.min(cats.length, 3) * 6.5);
      const max = Math.max(...cats.map((c) => c.cents));
      for (const c of cats) {
        ensure(7);
        const pct = r.total ? Math.round((c.cents / r.total) * 1000) / 10 : 0;
        doc.setFont('Jak', 'normal'); doc.setFontSize(10); color(INK); doc.text(fix(catLabel(c.id)), L + 2, y);
        const bx = L + 48, bw = 80;
        doc.setFillColor(238, 242, 243); doc.roundedRect(bx, y - 3.2, bw, 3.6, 1.2, 1.2, 'F');
        if (c.id) doc.setFillColor(TEAL[0], TEAL[1], TEAL[2]); else doc.setFillColor(160, 172, 175);
        doc.roundedRect(bx, y - 3.2, Math.max(1, (c.cents / max) * bw), 3.6, 1.2, 1.2, 'F');
        doc.setFont('Jak', 'bold'); doc.text(fmt(c.cents), R - 16, y, { align: 'right' });
        doc.setFont('Jak', 'normal'); color(MUTED); doc.text(LANG === 'en' ? `${pct}%` : `%${String(pct).replace('.', ',')}`, R - 2, y, { align: 'right' });
        y += 6.5;
      }
    }

    section(T('Brüt borçlar (mahsup öncesi)'), 14);
    debts(r.gross, false, false);

    section(T('Masraf listesi ({n})', { n: t.expenses.length }), 14);
    const X = { no: L + 1, date: L + 9, note: L + 30, payer: L + 86, for: L + 103, amt: R - 1 };
    doc.setFont('Jak', 'bold'); doc.setFontSize(8.5); color(MUTED);
    doc.text('#', X.no, y); doc.text(fix(T('TARİH')), X.date, y); doc.text(fix(T('AÇIKLAMA')), X.note, y); doc.text(fix(T('ÖDEYEN')), X.payer, y); doc.text(fix(T('KİMİN İÇİN')), X.for, y); doc.text(fix(T('TUTAR')), X.amt, y, { align: 'right' });
    y += 5.5;
    t.expenses.forEach((e, i) => {
      doc.setFont('Jak', 'normal'); doc.setFontSize(9);
      const noteLines = doc.splitTextToSize(fix(e.note || '—'), X.payer - X.note - 3);
      const forLines = doc.splitTextToSize(fix(e.for.join(', ')), X.amt - X.for - 26);
      const extra = (e.orig ? 1 : 0) + (e.category ? 1 : 0);
      const n = Math.max(noteLines.length + (e.category ? 1 : 0), forLines.length, 1 + (e.orig ? 1 : 0));
      ensure(n * 4 + 2.5);
      color(MUTED); doc.text(String(i + 1), X.no, y); doc.text(fix(e.date || ''), X.date, y);
      color(INK); doc.text(noteLines, X.note, y);
      if (e.category) { doc.setFontSize(7.5); color(MUTED); doc.text(fix(catLabel(e.category)), X.note, y + noteLines.length * 4 - 0.4); doc.setFontSize(9); color(INK); }
      doc.setFont('Jak', 'bold'); doc.text(fix(e.payer), X.payer, y);
      doc.setFont('Jak', 'normal'); doc.text(forLines, X.for, y);
      doc.text(fmtE(e.cents), X.amt, y, { align: 'right' });
      if (e.orig) { doc.setFontSize(7.5); color(MUTED); doc.text(fix(`${curMoney(t, e.orig.cur).fmt(e.orig.cents)} × ${rateText(e.orig.rate)}`), X.amt, y + 3.6, { align: 'right' }); }
      void extra;
      y += n * 4 + 1; doc.setDrawColor(232, 238, 236); doc.setLineWidth(0.2); doc.line(L, y - 2.2, R, y - 2.2); y += 1.5;
    });
    y += 2;
    note(T('Yöntem: Her masraf, "kimin için" seçilen kişilere eşit bölünür. Listede olup masrafı ödemeyen herkes, kendi payı kadar ödeyene borçlanır. Kendi için yapılan masraf borç oluşturmaz.') + (tmm.rounded ? ' ' + T('Toplamlar ,50 ve üstü yukarı, altı aşağı olacak şekilde tam sayıya yuvarlanır; masrafların kendisi yuvarlanmaz.') : ''));

    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i); doc.setFont('Jak', 'normal'); doc.setFontSize(8); color(MUTED);
      doc.text(fix(`${t.title} · Masraf Paylaş-2`), L, 290); doc.text(fix(T('Sayfa {i}/{n}', { i, n: pages })), R, 290, { align: 'right' });
    }
    return new File([doc.output('blob')], `${safeName(t)}-${asciiName(T('hesap'))}.pdf`, { type: 'application/pdf' });
  }

  // ---------- Excel (.xlsx; kütüphanesiz, sıkıştırmasız zip) ----------
  const CRC_T = (() => { const tb = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; tb[n] = c >>> 0; } return tb; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipStore(files) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    const d = new Date();
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
      ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true); ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cdSize = central.reduce((a, p) => a + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const xesc = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  // Stiller: 0 normal, 1 başlık, 2 para, 3 kalın para, 4 tam sayı, 5 kalın tam sayı, 6 yüzde, 7 kalın metin, 8 başlık (büyük)
  function sheetXml(sh) {
    let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
    if (sh.freeze) x += `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
    if (sh.cols) x += '<cols>' + sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
    x += '<sheetData>';
    sh.rows.forEach((row, ri) => {
      x += `<row r="${ri + 1}">`;
      row.forEach((cell, ci) => {
        if (cell == null || cell === '') return;
        const c = typeof cell === 'object' ? cell : { v: cell };
        const ref = colName(ci) + (ri + 1);
        const s = c.s ? ` s="${c.s}"` : '';
        if (c.f) x += `<c r="${ref}"${s}><f>${xesc(c.f)}</f></c>`;
        else if (typeof c.v === 'number' && isFinite(c.v)) x += `<c r="${ref}"${s}><v>${c.v}</v></c>`;
        else x += `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xesc(c.v)}</t></is></c>`;
      });
      x += '</row>';
    });
    return x + '</sheetData></worksheet>';
  }
  function makeXlsxBlob(sheets) {
    const ns = 'http://schemas.openxmlformats.org';
    const files = [];
    files.push({ name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` });
    files.push({ name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` });
    files.push({ name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xesc(s.name.replace(/[\[\]:*?/\\]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` });
    files.push({ name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${ns}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` });
    const xf = (num, font, fill, extra) => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0"${num ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}${fill ? ' applyFill="1"' : ''}${extra || ''}/>`;
    files.push({ name: 'xl/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${ns}/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="11"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="14"/><name val="Arial"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2F1EE"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9">${xf(0, 0, 0)}${xf(0, 1, 2)}${xf(164, 0, 0)}${xf(164, 1, 0)}${xf(165, 0, 0)}${xf(165, 1, 0)}${xf(166, 0, 0)}${xf(0, 1, 0)}${xf(0, 2, 0)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` });
    sheets.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) }));
    return zipStore(files);
  }
  function buildXlsx(t) {
    const mm = money(t);
    const tmm = totMoney(t);
    const r = calculate(t.people, t.expenses, mm.dec);
    const sym = symbolOf(t);
    const mE = mm.dec === 0 ? 4 : 2, mEB = mm.dec === 0 ? 5 : 3;           // masraf tutarları
    const mT = tmm.dec === 0 ? 4 : 2, mTB = tmm.dec === 0 ? 5 : 3;         // toplamlar
    const v = (c) => c / 100;
    const vt = (c) => tmm.r(c) / 100;
    const H = (s) => ({ v: s, s: 1 });
    const exp = t.expenses;
    const rows1 = [[H('#'), H(T('Tarih')), H(T('Açıklama')), H(T('Kategori')), H(T('Ödeyen')), H(T('Kimin için')), H(T('Tutar ({s})', { s: sym })), H(T('Orijinal tutar')), H(T('Para birimi')), H(T('Kur')), H(T('Ekleyen'))]];
    exp.forEach((e, i) => rows1.push([i + 1, e.date || '', e.note || '', e.category ? catLabel(e.category) : '', e.payer, (e.for || []).join(', '), { v: v(e.cents), s: mE },
      e.orig ? { v: e.orig.cents / 100, s: (CURRENCIES[e.orig.cur] || {}).decimals === 0 ? 4 : 2 } : '', e.orig ? e.orig.cur : '', e.orig ? e.orig.rate : '', e.createdBy === cloud.uid ? me.name : nameOf(t, e.createdBy, e.createdByName)]));
    rows1.push(['', '', { v: T('Toplam'), s: 7 }, '', '', '', exp.length ? { f: `SUM(G2:G${exp.length + 1})`, s: mEB } : { v: 0, s: mEB }]);
    const rows2 = [[{ v: t.title, s: 8 }], [`${T('Masraf Paylaşım Hesabı')} · ${today()} · ${currencyLabel(t)}${tmm.rounded ? ' · ' + T('tam sayıya yuvarlandı') : ''}`], [],
      [H(T('Kişi')), H(T('Ödediği ({s})', { s: sym })), H(T('Payı ({s})', { s: sym })), H(T('Bakiye ({s})', { s: sym }))]];
    r.summaries.forEach((s) => rows2.push([{ v: s.name, s: 7 }, { v: vt(s.paid), s: mT }, { v: vt(s.share), s: mT }, { v: vt(s.balance), s: mTB }]));
    rows2.push([{ v: T('Toplam'), s: 7 }, { v: vt(r.total), s: mTB }]);
    rows2.push([], [T('Bakiye = ödediği − payına düşen. Artı: alacaklı, eksi: borçlu.')]);
    const rows3 = [[{ v: T('En az transferle kapatma'), s: 8 }], [H(T('Kimden')), H(T('Kime')), H(T('Tutar ({s})', { s: sym })), H('IBAN'), H(T('Hesap sahibi'))]];
    r.minT.forEach((d) => { const ib = ibanFor(t, d.to); rows3.push([d.from, d.to, { v: vt(d.cents), s: mTB }, ib ? groupIban(ib.iban) : '', ib ? ib.ibanName || '' : '']); });
    rows3.push([], [{ v: T('Masraf bazında ödemeler'), s: 8 }], [H(T('Kimden')), H(T('Kime')), H(T('Tutar ({s})', { s: sym }))]);
    r.net.forEach((d) => rows3.push([d.from, d.to, { v: vt(d.cents), s: mT }]));
    rows3.push([], [{ v: T('Brüt borçlar (mahsup öncesi)'), s: 8 }], [H(T('Kimden')), H(T('Kime')), H(T('Tutar ({s})', { s: sym }))]);
    r.gross.forEach((d) => rows3.push([d.from, d.to, { v: vt(d.cents), s: mT }]));
    const { cats, days } = breakdown(t);
    const rows4 = [[H(T('Kategori')), H(T('Tutar ({s})', { s: sym })), H(T('Pay'))]];
    cats.forEach((c, i) => rows4.push([catLabel(c.id), { v: vt(c.cents), s: mT }, { f: `B${i + 2}/SUM(B$2:B$${cats.length + 1})`, s: 6 }]));
    rows4.push([{ v: T('Toplam'), s: 7 }, cats.length ? { f: `SUM(B2:B${cats.length + 1})`, s: mTB } : 0]);
    if (days.length) {
      rows4.push([], [H(T('Gün')), H(T('Tutar ({s})', { s: sym }))]);
      days.forEach((d) => rows4.push([d.d, { v: vt(d.cents), s: mT }]));
    }
    const blob = makeXlsxBlob([
      { name: T('Masraflar'), cols: [5, 11, 30, 16, 10, 28, 13, 13, 11, 9, 14], rows: rows1, freeze: 1 },
      { name: T('Özet'), cols: [18, 16, 16, 16], rows: rows2 },
      { name: T('Ödemeler'), cols: [12, 12, 14, 34, 24], rows: rows3 },
      { name: T('Kategoriler'), cols: [20, 16, 10], rows: rows4, freeze: 1 },
    ]);
    return new File([blob], `${safeName(t)}-${T('masraflar')}.xlsx`, { type: blob.type });
  }
  async function makeXlsx() {
    const t = trip(); if (!t) return;
    try { await deliverFile(buildXlsx(t), T('Excel dosyası indirildi.')); }
    catch (e) { console.warn(e); toast(T('Excel dosyası oluşturulamadı.')); }
  }

  // ---------- Yedek ----------
  function exportBackup() {
    const trips = allTrips().map((t) => ({
      id: t.id, title: t.title, currency: t.currency, customCurrency: t.customCurrency, people: t.people, closed: t.closed, createdAt: t.createdAt,
      expenses: t.expenses.map((e) => Object.assign(cleanExpense(e), { id: e.id, addedBy: e.createdByName || '' })),
    }));
    const data = JSON.stringify({ app: 'masraf-paylas-2', version: 2, exportedAt: new Date().toISOString(), trips }, null, 1);
    const d = new Date();
    const name = `masraf-paylas-2-${T('yedek')}-${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}.json`;
    const file = new File([data], name, { type: 'application/json' });
    if (isIOS() && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: T('Masraf Paylaş-2 yedeği') }).catch(() => {});
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(T('Yedek indirildi.'));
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
        toast(T('Yedek yüklendi: {a} seyahat eklendi', { a: added }) + (skipped ? T(', {s} zaten vardı', { s: skipped }) : '') + '.');
      } catch (e) { toast(T('Bu dosya bir Masraf Paylaş yedeği değil.')); }
    };
    reader.readAsText(file);
    document.getElementById('backupFile').value = '';
  }

  // ---------- Olaylar ----------
  function openProfile() {
    S.prof = { name: me.name || '', iban: me.iban ? groupIban(me.iban) : '', ibanName: me.ibanName || '' };
    S.dialog = 'profile'; renderOverlay();
  }
  function openAccount(mode) {
    S.acc = { mode: mode || 'menu', email: '', pw: '', busy: false, err: '', pendingCred: null };
    S.confirm = null; S.dialog = 'account'; renderOverlay();
  }
  function accValues() {
    const email = S.acc.email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { S.acc.err = T('E-posta adresi geçersiz.'); renderOverlay(); return null; }
    if (S.acc.mode !== 'reset' && S.acc.pw.length < 6) { S.acc.err = T('Şifre en az 6 karakter olmalı.'); renderOverlay(); return null; }
    return { email, pw: S.acc.pw };
  }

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
        if (!n) { toast(T('Lütfen adınızı yazın.')); break; }
        saveName(n); render(); maybeHandleJoin();
        break;
      }
      case 'lang': setLang(LANG === 'tr' ? 'en' : 'tr'); lastOverlay = null; render(); break;
      case 'setLang': setLang(el.dataset.lang); lastOverlay = null; render(); break;
      case 'openProfile': openProfile(); break;
      case 'saveProfile': {
        const p = S.prof;
        const name = p.name.trim().slice(0, 24);
        if (!name) { toast(T('Lütfen adınızı yazın.')); break; }
        const iban = cleanIban(p.iban);
        if (iban && !validIban(iban)) { toast(T('IBAN geçersiz görünüyor; harf ve rakamları kontrol edin.')); break; }
        const fields = {};
        if (name !== me.name) fields.name = name;
        if (iban !== (me.iban || '') || p.ibanName.trim() !== (me.ibanName || '')) { fields.iban = iban || null; fields.ibanName = p.ibanName.trim().slice(0, 40) || null; }
        if (Object.keys(fields).length) saveProfile(fields);
        S.dialog = null; render(); toast(T('Profil kaydedildi.'));
        break;
      }
      case 'openAccount': openAccount(); break;
      case 'openSignIn': openAccount('signin'); break;
      case 'accMode': S.acc.mode = el.dataset.mode; S.acc.err = ''; renderOverlay(); break;
      case 'accLinkEmail': { const v = accValues(); if (v) linkEmail(v.email, v.pw); break; }
      case 'accSignInEmail': { const v = accValues(); if (v) signInEmail(v.email, v.pw); break; }
      case 'accLinkGoogle': linkGoogle(); break;
      case 'accSignInGoogle': signInGoogle(); break;
      case 'accUsePending': usePendingCred(); break;
      case 'accReset': { const v = accValues(); if (v) resetPassword(v.email); break; }
      case 'confirmSignOut': S.confirm = 'signout'; renderOverlay(); break;
      case 'accSignOut': S.confirm = null; signOut(); break;
      case 'accHintOff': LS.set('accHintOff', true); render(); break;
      case 'newTrip': openTripDialog('newTrip'); break;
      case 'editTrip': if (t && t.isOwner) openTripDialog('editTrip'); break;
      case 'closeDialog': S.dialog = null; S.confirm = null; renderOverlay(); if (pendingJoin && !S.joinChoiceMade) { S.joinChoiceMade = true; pendingJoin = null; } break;
      case 'tdCurrency': S.td.currency = el.dataset.cur; renderOverlay(); break;
      case 'saveTrip': saveTripDialog(); break;
      case 'importKatanya': importKatanya(); break;
      case 'openTrip': S.tripId = el.dataset.id; S.view = 'trip'; resetForm(); S.personName = ''; S.askWho = false; render(); window.scrollTo(0, 0); break;
      case 'askDeleteTrip': S.dialog = { deleteTrip: el.dataset.id }; renderOverlay(); break;
      case 'askLeaveTrip': S.dialog = { leaveTrip: el.dataset.id }; renderOverlay(); break;
      case 'deleteTrip': { const dt = tripObj(el.dataset.id); if (dt) deleteTrip(dt); S.dialog = null; S.view = 'trips'; S.tripId = null; render(); toast(T('Seyahat silindi.')); break; }
      case 'leaveTripList': { const dt = tripObj(el.dataset.id); if (dt) leaveTrip(dt); S.dialog = null; S.view = 'trips'; S.tripId = null; render(); toast(T('Seyahatten ayrıldınız.')); break; }
      case 'forgetTrip': forgetTrip(el.dataset.id); break;
      case 'openJoin': S.joinDraft = ''; S.dialog = 'join'; renderOverlay(); break;
      case 'doJoin': { const c = extractCode(S.joinDraft); if (!c) { toast(T('Bağlantı ya da kod tanınmadı.')); break; } S.dialog = null; renderOverlay(); joinWithCode(c); break; }
      case 'copyCode': copyText(pendingJoin || '', T('Kod kopyalandı.')); break;
      case 'joinInSafari': { S.joinChoiceMade = true; S.dialog = null; renderOverlay(); const c = pendingJoin; pendingJoin = null; joinWithCode(c); break; }
      case 'home': S.view = 'trips'; S.tripId = null; render(); window.scrollTo(0, 0); break;
      case 'openShare':
        if (!t) break;
        if (t.isOwner && !t.inviteCode && !t.inviteClosed) rotateInvite(t);
        S.confirm = null; S.purge = true; S.dialog = 'share'; renderOverlay();
        break;
      case 'openLog': if (t && t.isOwner) { openLog(t); S.dialog = 'log'; renderOverlay(); } break;
      case 'sendInvite': if (t) sendInvite(t); break;
      case 'copyInvite': if (t && t.inviteCode) copyText(inviteMessage(t, t.inviteCode), T('Davet metni kopyalandı.')); break;
      case 'confirmRotate': S.confirm = 'rotate'; renderOverlay(); break;
      case 'rotateInvite': if (t) { rotateInvite(t); logTo(t.id, 'invite-new', {}); S.confirm = null; toast(T('Yeni bağlantı oluşturuldu; eskisi artık çalışmaz.')); } break;
      case 'confirmCloseInvite': S.confirm = 'closeInvite'; renderOverlay(); break;
      case 'closeInvite': if (t && t.isOwner) { closeInvite(t); S.confirm = null; toast(T('Davet bağlantısı kapatıldı. Yeni kimse katılamaz.')); } break;
      case 'openInvite': if (t && t.isOwner) { rotateInvite(t); logTo(t.id, 'invite-on', {}); toast(T('Yeni davet bağlantısı oluşturuldu.')); } break;
      case 'confirmRemove': S.confirm = 'remove:' + el.dataset.uid; S.purge = true; renderOverlay(); break;
      case 'removeMember': if (t && t.isOwner) {
        const n = S.purge ? t.expenses.filter((e) => e.createdBy === el.dataset.uid).length : 0;
        removeMember(t, el.dataset.uid, S.purge); S.confirm = null;
        toast(n ? T('Üye çıkarıldı, eklediği {n} masraf silindi.', { n }) : T('Üye çıkarıldı.') + (t.inviteClosed ? '' : ' ' + T('Davet bağlantısı yenilendi.')));
      } break;
      case 'confirmLeave': S.confirm = 'leave'; renderOverlay(); break;
      case 'leaveTrip': if (t) { leaveTrip(t); S.dialog = null; S.confirm = null; S.view = 'trips'; S.tripId = null; render(); toast(T('Seyahatten ayrıldınız.')); } break;
      case 'cancelConfirm': S.confirm = null; renderOverlay(); break;
      case 'addPerson': addPerson(); break;
      case 'removePerson': {
        if (!t || !t.isOwner) break;
        const name = el.dataset.name;
        if (t.expenses.some((e) => e.payer === name || (e.for || []).includes(name))) { toast(T('{n} masraflarda geçtiği için silinemez.', { n: name })); break; }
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
      case 'cat': { const c = el.dataset.cat; S.f.cat = S.f.cat === c && !S.f.catAuto ? null : c; S.f.catAuto = false; render(); break; }
      case 'allFor': S.f.for = t.people.every((p) => S.f.for.includes(p)) ? [] : t.people.slice(); render(); break;
      case 'today': S.f.date = today(); render(); if (S.f.cur && S.f.rateAuto) autoRate(true); break;
      case 'fxRefresh': S.f.rateAuto = true; autoRate(true); render(); break;
      case 'submit': submit(); break;
      case 'dupAdd': S.dialog = null; renderOverlay(); submit(true); break;
      case 'cancelEdit': resetForm(); render(); break;
      case 'editExpense': {
        const e = t && t.expenses.find((x) => x.id === el.dataset.id); if (!e || e.createdBy !== cloud.uid) break;
        const m = money(t);
        S.editingId = e.id;
        const base = { date: e.date || '', payer: e.payer, note: e.note || '', for: (e.for || []).slice(), cat: CAT_IDS.includes(e.category) ? e.category : null, catAuto: false, rateAuto: false };
        S.f = e.orig
          ? Object.assign(base, { amount: curMoney(t, e.orig.cur).toInput(e.orig.cents), cur: e.orig.cur, rate: rateText(e.orig.rate) })
          : Object.assign(base, { amount: m.toInput(e.cents), cur: '', rate: '' });
        S.fx = e.orig ? { state: 'saved' } : null;
        S.errors = false;
        render();
        document.getElementById('formCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
      }
      case 'deleteExpense': {
        const removed = t && t.expenses.find((x) => x.id === el.dataset.id);
        if (!removed || removed.createdBy !== cloud.uid) break;
        deleteExpenseDoc(t, removed);
        if (S.editingId === removed.id) resetForm();
        toast(T('Masraf silindi.'), T('Geri al'), () => { const tt = trip(); if (tt) restoreExpense(tt, removed); });
        break;
      }
      case 'purgeExpense': {
        const x = t && t.isOwner && t.expenses.find((e) => e.id === el.dataset.id);
        if (!x || isMemberUid(t, x.createdBy)) break;
        deleteExpenseDoc(t, x);
        toast(T('Masraf silindi.'));
        break;
      }
      case 'askClose': S.dialog = 'confirmClose'; renderOverlay(); break;
      case 'closeTrip': if (t && t.isOwner) { updateTripMeta(t, { closed: true }, 'close'); S.dialog = null; S.view = 'trips'; S.tripId = null; render(); toast(T('"{t}" kaydedildi ve kapatıldı.', { t: t.title })); } break;
      case 'reopen': if (t && t.isOwner) updateTripMeta(t, { closed: false }, 'reopen'); break;
      case 'calculate':
        if (!t.expenses.length) { toast(T('Hesaplamak için önce masraf ekleyin.')); break; }
        S.view = 'result'; render(); window.scrollTo(0, 0); break;
      case 'backToTrip': S.view = 'trip'; render(); window.scrollTo(0, 0); break;
      case 'copyResult': copyResult(); break;
      case 'copyIban': copyText(el.dataset.iban, T('IBAN kopyalandı.')); break;
      case 'makePdf': makePdf(el); break;
      case 'makeXlsx': makeXlsx(); break;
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
      case 'nameInput': S.nameDraft = el.value; break;
      case 'joinInput': S.joinDraft = el.value; break;
      case 'personName': S.personName = el.value; break;
      case 'profName': S.prof.name = el.value; break;
      case 'profIban': S.prof.iban = el.value.toUpperCase(); break;
      case 'profIbanName': S.prof.ibanName = el.value; break;
      case 'accEmail': S.acc.email = el.value; break;
      case 'accPw': S.acc.pw = el.value; break;
      case 'fDate': {
        const deleting = (ev.inputType || '').startsWith('delete');
        const v = formatDateTyping(el.value, deleting);
        el.value = v; S.f.date = v;
        if (validDate(v) && S.f.cur && (S.f.rateAuto || !S.f.rate)) autoRate(true);
        break;
      }
      case 'fAmount':
      case 'fRate': {
        el.value = el.value.replace(/[^\d.,]/g, '');
        if (el.id === 'fAmount') S.f.amount = el.value;
        else {
          S.f.rate = el.value; S.f.rateAuto = false;
          if (S.fx && S.fx.state !== 'loading') S.fx = null;
          fxSeq++; // gelmekte olan otomatik kur elle girileni ezmesin
          const fh = document.getElementById('fxHint'); const t0 = trip(); if (fh && t0) fh.innerHTML = fxHint(t0);
        }
        const t = trip(); const pp = document.getElementById('perPerson'); const ch = document.getElementById('convHint');
        if (t && pp) pp.textContent = perPersonText(t);
        if (t && ch) ch.textContent = convHintText(t);
        break;
      }
      case 'fNote': {
        S.f.note = el.value;
        if (!S.f.cat || S.f.catAuto) {
          const g = guessCategory(el.value);
          if (g !== S.f.cat) { S.f.cat = g; S.f.catAuto = !!g; render(); }
        }
        break;
      }
      case 'tdTitle': S.td.title = el.value; refreshDialogButton(); break;
      case 'tdCustom': S.td.custom = el.value.toUpperCase(); el.value = S.td.custom; refreshDialogButton(); break;
    }
  });
  // IBAN alanından çıkınca geçerlilik uyarısı gösterilsin
  document.addEventListener('focusout', (ev) => {
    if (ev.target.id === 'profIban' && S.dialog === 'profile') { S.prof.iban = cleanIban(S.prof.iban) ? groupIban(S.prof.iban) : ''; lastOverlay = null; setTimeout(renderOverlay, 0); }
  });
  document.addEventListener('change', (ev) => {
    const id = ev.target.id;
    if (id === 'tdCopy') S.td.copy = ev.target.checked;
    if (id === 'purgeToggle') S.purge = ev.target.checked;
    if (id === 'roundToggle') { LS.set('round', ev.target.checked); render(); }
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
      S.f.rate = ''; S.f.rateAuto = false; S.fx = null;
      if (S.f.cur) {
        if (navigator.onLine && t && FX_CODES.includes(t.currency)) autoRate(true);
        else S.f.rate = (t && ratesOf(t.id)[S.f.cur]) || '';
      }
      render();
      const nxt = document.getElementById(S.f.cur && !S.f.rate && !(S.fx && S.fx.state === 'loading') ? 'fRate' : 'fAmount'); if (nxt) nxt.focus();
    }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      const id = ev.target.id;
      if (id === 'personName') { ev.preventDefault(); addPerson(); }
      else if (['fAmount', 'fNote', 'fDate', 'fRate'].includes(id)) { ev.preventDefault(); submit(); }
      else if (id === 'tdTitle' || id === 'tdCustom') { ev.preventDefault(); saveTripDialog(); }
      else if (id === 'nameInput') { ev.preventDefault(); document.querySelector('[data-act="saveName"]')?.click(); }
      else if (['profName', 'profIban', 'profIbanName'].includes(id)) { ev.preventDefault(); document.querySelector('[data-act="saveProfile"]')?.click(); }
      else if (id === 'accEmail' || id === 'accPw') { ev.preventDefault(); document.querySelector('[data-act="accLinkEmail"],[data-act="accSignInEmail"],[data-act="accReset"]')?.click(); }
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
          if (w.state === 'activated' && hadController) toast(T('Yeni sürüm hazır.'), T('Yenile'), () => location.reload());
        });
      });
    }).catch(() => {});
  }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

  // ---------- İngilizce sözlük ----------
  Object.assign(EN, {
"Belirtilmemiş": "Uncategorised",
"Diğer": "Other",
"{name}, \"{trip}\" seyahatine katıldı.": "{name} joined \"{trip}\".",
"Biri": "Someone",
"Seyahat": "Trip",
"Bu işlem için izniniz yok.": "You don't have permission to do this.",
"Sunucuya ulaşılamadı; internet gelince tekrar deneyin.": "Couldn't reach the server; try again when you're online.",
"İşlem kaydedilemedi.": "Couldn't save the change.",
"İşlem tamamlanamadı.": "Something went wrong.",
"Davet bağlantısı oluşturulamadı.": "Couldn't create the invite link.",
"Bu cihaz hesabınıza bağlandı. Başka cihazda aynı e-posta ve şifreyle giriş yapabilirsiniz.": "This device is now linked to your account. Sign in with the same email and password on another device.",
"Giriş yapıldı.": "Signed in.",
"Bu cihaz Google hesabınıza bağlandı.": "This device is now linked to your Google account.",
"Şifre sıfırlama e-postası gönderildi. Gelen kutunuzu (ve istenmeyenleri) kontrol edin.": "Password reset email sent. Check your inbox (and spam folder).",
"Çıkış yapıldı.": "Signed out.",
"Bağlantı ya da kod tanınmadı.": "Link or code not recognised.",
"Davete katılmak için internet gerekli.": "You need to be online to join.",
"Davete katılınıyor…": "Joining…",
"Bu davet bağlantısı geçersiz, yenilenmiş ya da kapatılmış. Seyahat sahibinden yeni bağlantı isteyin.": "This invite link is invalid, renewed or closed. Ask the trip owner for a new link.",
"Seyahate katıldınız.": "You joined the trip.",
"Uygulama gibi kullanmak ve internetsiz açmak için ana ekrana ekleyin.": "Add it to your home screen to use it like an app, even offline.",
"Yükle": "Install",
"Ana ekrana eklemek için Safari'de <b>Paylaş</b> simgesine, sonra <b>Ana Ekrana Ekle</b>'ye dokunun.": "To add it to your home screen, tap <b>Share</b> in Safari, then <b>Add to Home Screen</b>.",
"Tema: saate göre": "Theme: by time",
"Tema: açık": "Theme: light",
"Tema: koyu": "Theme: dark",
"İnternetsiz": "Offline",
"değişiklikler bağlantı gelince gönderilecek": "changes will sync when you're back online",
"Gönderiliyor…": "Syncing…",
"Eşitlendi": "Synced",
"Hoş geldiniz": "Welcome",
"Seyahatlerinizi arkadaşlarınızla paylaşabilir, masrafları birlikte girebilirsiniz. Başlamak için adınızı yazın; seyahati paylaştığınız kişiler masraflarınızın yanında bu adı görür.": "Share trips with friends and enter expenses together. Type your name to start; the people you share a trip with see it next to your expenses.",
"Adınız": "Your name",
"örn. Barış": "e.g. Alex",
"Devam": "Continue",
"Devam edince davet edildiğiniz seyahate katılacaksınız.": "You'll join the trip you were invited to after this step.",
"ya da": "or",
"Başka cihazda hesabım var: giriş yap": "I have an account on another device: sign in",
"Hesap bağlı değil": "Not linked",
"Hesap bağlı": "Account linked",
"Seyahatlerim": "My trips",
"Yeni seyahat": "New trip",
"Davete katıl": "Join a trip",
"Seyahatler yükleniyor…": "Loading trips…",
"Ortak masrafları birlikte tutun": "Track shared expenses together",
"Bir seyahat açın, para birimini seçin, masrafları girin. <b>Paylaş</b> ile bağlantıyı WhatsApp'tan gönderin: katılan herkes masrafları görür ve kendi masraflarını ekler. Kimse başkasının masrafını değiştiremez.": "Create a trip, pick a currency and enter expenses. Use <b>Share</b> to send the link on WhatsApp: everyone who joins sees the expenses and adds their own. Nobody can change anyone else's expenses.",
"Katanya listesini yükle (57 masraf)": "Load the Catania list (57 expenses)",
"Kapalı": "Closed",
"{n} masraf": [
"{n} expense",
"{n} expenses"
],
"{n} kişi": [
"{n} person",
"{n} people"
],
"Sahibi": "Owner",
"Seyahati sil": "Delete trip",
"Seyahatten ayrıl": "Leave trip",
"Bir seyahat sahibi tarafından silinmiş.": "A trip was deleted by its owner.",
"Bir seyahate artık erişiminiz yok (sahibi sizi çıkarmış olabilir).": "You no longer have access to a trip (the owner may have removed you).",
"Listeden kaldır": "Remove from list",
"Seyahatleriniz şu an yalnızca bu cihaza bağlı. Telefon değişirse ya da uygulama silinirse kaybolmasın diye hesabınızı Google veya e-posta ile bağlayın.": "Your trips are tied to this device only. Link a Google or email account so they're not lost if you change phones or delete the app.",
"Bağla": "Link",
"Kapat": "Close",
"Yedek": "Backup",
"Seyahatler sunucuda saklanır ve internetsizken de açılır. İsterseniz bir kopyasını dosya olarak indirebilirsiniz. Eski Masraf Paylaş uygulamasının yedeğini de buradan yükleyebilirsiniz.": "Trips are stored on the server and open offline too. You can download a copy as a file. You can also load a backup from the old Masraf Paylaş app here.",
"Yedeği indir": "Download backup",
"Yedekten yükle": "Load backup",
"Bu para birimi için otomatik kur yok; kuru elle girin.": "No automatic rate for this currency; enter it manually.",
"Kuru elle girdiniz.": "Rate entered manually.",
"Güncel kuru getir": "Get current rate",
"Kur getiriliyor…": "Fetching rate…",
"Kayıtlı kur.": "Saved rate.",
"Kur alınamadı (internet yok olabilir); elle girin.": "Couldn't get the rate (you may be offline); enter it manually.",
"Tekrar dene": "Try again",
"Otomatik kur: Avrupa Merkez Bankası, {d}.": "Automatic rate: European Central Bank, {d}.",
"İsterseniz değiştirebilirsiniz.": "You can change it.",
"Paylaş ve üyeler": "Share and members",
"Değişiklik geçmişi": "Change history",
"Başlık ve para birimi": "Title and currency",
"Bu seyahat kaydedilip kapatıldı. Masraflar yalnızca görüntülenebilir.": "This trip was saved and closed. Expenses are view-only.",
"Yeniden aç": "Reopen",
"Kişiler": "People",
"Kişi adı (örn. BA)": "Name (e.g. BA)",
"Kişi adı": "Name",
"Ekle": "Add",
"siz": "you",
"{p} kişisini sil": "Remove {p}",
"Masrafa katılan kişileri ekleyin.": "Add the people who share the costs.",
"Listede siz hangisisiniz?": "Which one are you?",
"Seçin": "Choose",
"Size ödeme yapılacaksa IBAN'ınızı ekleyin; hesap sonucunda arkadaşlarınız görür.": "If people will pay you, add your IBAN; your friends will see it in the results.",
"IBAN ekle": "Add IBAN",
"Masrafı düzenle": "Edit expense",
"Yeni masraf": "New expense",
"Tarih": "Date",
"isteğe bağlı": "optional",
"GG.AA.YYYY": "DD.MM.YYYY",
"Bugün": "Today",
"Tarihi GG.AA.YYYY olarak girin (örn. 14.10.2026).": "Enter the date as DD.MM.YYYY (e.g. 14.10.2026).",
"Ne kadar ödedi?": "Amount paid",
"örn. 1500": "e.g. 1500",
"örn. 12,50": "e.g. 12.50",
"Para birimi": "Currency",
"Kuru girin.": "Enter the rate.",
"Geçerli bir tutar girin.": "Enter a valid amount.",
"Kur": "Rate",
"örn. 1,07": "e.g. 1.07",
"Kim ödedi?": "Who paid?",
"Önce yukarıdan kişi ekleyin.": "Add people above first.",
"Ödeyen kişiyi seçin.": "Choose who paid.",
"Açıklama": "Description",
"örn. Akşam yemeği": "e.g. Dinner",
"Kategori": "Category",
"Açıklamaya göre seçildi; değiştirebilirsiniz.": "Picked from the description; you can change it.",
"Kimin için ödedi?": "Paid for whom?",
"Hiçbiri": "None",
"Hepsi": "All",
"En az bir kişi seçin.": "Choose at least one person.",
"Vazgeç": "Cancel",
"Güncelle": "Update",
"Masrafı ekle": "Add expense",
"Masraflar ({n})": "Expenses ({n})",
"Toplam": "Total",
"Yalnızca kendi eklediğiniz masrafları değiştirebilirsiniz.": "You can only change expenses you added.",
"Henüz masraf yok.": "No expenses yet.",
"Siz": "You",
"herkes için": "for everyone",
"{list} için": "for {list}",
"Açıklama yok": "No description",
"<b>{p}</b> ödedi": "<b>{p}</b> paid",
"Ekleyen": "Added by",
"çıkarıldı": "removed",
"Çıkarılan üyenin masrafını sil": "Delete expense of removed member",
"Masrafı sil": "Delete expense",
"Kaydet ve kapat": "Save and close",
"HESAPLA": "CALCULATE",
"Tutar ve kur girildiğinde seyahat para birimindeki karşılığı burada görünür.": "Enter the amount and rate to see the value in the trip currency.",
"Hesaba {v} olarak girer.": "Counts as {v}.",
"Kişi başı pay: {v} ({n} kişi)": "Per person: {v} ({n} people)",
"Kopyala": "Copy",
"Kategorilere göre harcama": "Spending by category",
"Masraflara kategori eklerseniz burada dağılımı görürsünüz.": "Add categories to expenses to see the breakdown here.",
"Kim alacaklı, kim borçlu?": "Who is owed, who owes?",
"Sağa doğru: alacaklı (ödediği payından fazla). Sola doğru: borçlu.": "To the right: is owed (paid more than their share). To the left: owes.",
"Günlere göre harcama": "Spending by day",
"En çok harcanan gün: {d} · {v}": "Biggest day: {d} · {v}",
"Seyahate dön": "Back to trip",
"Hesap Sonucu": "Settlement",
"PDF oluştur": "Create PDF",
"Excel olarak indir": "Download as Excel",
"Toplamları yuvarla": "Round totals",
"Toplam harcama": "Total spent",
"tam sayıya yuvarlandı": "rounded to whole units",
"En az transferle kapatma": "Settle with fewest transfers",
"Borç yok, herkes ödeşmiş görünüyor.": "No debts; everyone is settled.",
"Bu {n} ödeme yapıldığında herkes ödeşmiş olur.": [
"After this {n} payment everyone is settled.",
"After these {n} payments everyone is settled."
],
"Masraf bazında ödemeler": "Payments by expense",
"Borç yok.": "No debts.",
"Herkes, kimin masrafından borçlandıysa ona öder; karşılıklı borçlar mahsup edildi. Bu yolla {n} ödeme gerekir.": "Everyone pays whoever paid for them; mutual debts are netted. This takes {n} payments.",
"Kişi bazında özet": "Summary by person",
"Kişi": "Person",
"Ödediği": "Paid",
"Payı": "Share",
"Bakiye": "Balance",
"Bakiye = ödediği − payına düşen. Artı: alacaklı, eksi: borçlu.": "Balance = paid − share. Plus: is owed, minus: owes.",
"Brüt borçlar (mahsup öncesi)": "Gross debts (before netting)",
"Soldaki kişinin, sağdakinin ödediği masraflardan doğan borcu.": "What the person on the left owes from expenses paid by the person on the right.",
"Yöntem: Her masraf, \"kimin için\" seçilen kişilere eşit bölünür. Listede olup masrafı ödemeyen herkes, kendi payı kadar ödeyene borçlanır. Kendi için yapılan masraf borç oluşturmaz.": "Method: each expense is split equally among the people it was for. Everyone in that list who didn't pay owes their share to the payer. Paying for yourself creates no debt.",
"Toplamlar ,50 ve üstü yukarı, altı aşağı olacak şekilde tam sayıya yuvarlanır; masrafların kendisi yuvarlanmaz.": "Totals are rounded to whole units (.50 and above up, below down); individual expenses are not rounded.",
"{t} – Masraf Paylaşım Hesabı": "{t} – Expense split",
"Toplam: {v} ({n} masraf)": "Total: {v} ({n} expenses)",
"En az transferle kapatma:": "Settle with fewest transfers:",
"Ödeme bilgileri (IBAN):": "Payment details (IBAN):",
"Kim kime ne kadar ödeyecek (masraf bazında):": "Who pays whom (by expense):",
"Kişi bazında bakiye:": "Balance by person:",
"Kategoriler:": "Categories:",
"{me} seni \"{t}\" seyahatinin masraflarına davet etti. Masrafları birlikte tutalım:": "{me} invited you to the expenses of \"{t}\". Let's track them together:",
"Bir arkadaşın": "A friend",
"Uygulamadan katılmak için \"Davete katıl\"a dokunup bu kodu gir: {c}": "To join from the app, tap \"Join a trip\" and enter this code: {c}",
"Seyahati paylaş": "Share trip",
"Seyahat üyeleri": "Trip members",
"Davet bağlantısı kapalı. Bağlantıyı açana kadar kimse yeni katılamaz.": "The invite link is closed. Nobody new can join until you open it.",
"Bağlantıyı aç": "Open link",
"Bağlantıyı alan kişi bu seyahatin masraflarını görür ve kendi masraflarını ekler. Kimse başkasının masrafını değiştiremez. Bağlantıyı yalnızca davet etmek istediğiniz kişilere gönderin.": "Anyone with the link sees this trip's expenses and can add their own. Nobody can change anyone else's expenses. Only send the link to people you want to invite.",
"Bağlantıyı gönder": "Send link",
"Uygulama içinden katılmak için kod:": "Code for joining in the app:",
"İnternetsizsiniz: bağlantı internete bağlandığınızda çalışmaya başlar.": "You're offline: the link starts working once you're online.",
"Eski bağlantı çalışmaz hale gelir. Emin misiniz?": "The old link will stop working. Are you sure?",
"Yenile": "Renew",
"Bağlantı kapanır; yeni kimse katılamaz. Mevcut üyeler kalır.": "The link is turned off; nobody new can join. Current members stay.",
"Bağlantıyı yenile": "Renew link",
"Bağlantıyı kapat": "Close link",
"Davet bağlantısı hazırlanıyor…": "Preparing invite link…",
"Üyeler ({n})": "Members ({n})",
"İsimsiz": "Unnamed",
"Sahip": "Owner",
"Listede: {p}": "In list: {p}",
"Listede kim olduğunu seçmedi": "Hasn't picked who they are",
"{n} masraf ekledi": [
"added {n} expense",
"added {n} expenses"
],
"IBAN var": "has IBAN",
"Çıkar": "Remove",
"{n} seyahatten çıkarılsın mı? Artık seyahati göremez ve masraf ekleyemez.": "Remove {n} from the trip? They won't see the trip or be able to add expenses.",
"Eklediği {n} masrafı da sil": [
"Also delete the {n} expense they added",
"Also delete the {n} expenses they added"
],
"Tanımadığınız biri katıldıysa onu çıkarın: davet bağlantısı otomatik yenilenir, eski bağlantı çalışmaz. İsterseniz eklediği masrafları da silebilirsiniz.": "If someone you don't know joined, remove them: the invite link is renewed automatically and the old one stops working. You can also delete the expenses they added.",
"Seyahatten ayrılırsanız masraflarınız seyahatte kalır ama artık göremezsiniz.": "If you leave, your expenses stay in the trip but you won't see them any more.",
"Ayrıl": "Leave",
"Tamam": "OK",
"Paylaş": "Share",
"Seyahati düzenle": "Edit trip",
"Seyahat başlığı": "Trip title",
"örn. İtalya": "e.g. Italy",
"Kendi para biriminizi yazın.": "Type your own currency.",
"(kuruşsuz; tutarlar tam sayıya yuvarlanır)": "(no decimals; amounts are rounded to whole numbers)",
"Para birimi kodu / simgesi": "Currency code / symbol",
"örn. CHF": "e.g. CHF",
"Kişileri önceki seyahatten al ({p})": "Copy people from the previous trip ({p})",
"İptal": "Cancel",
"Oluştur": "Create",
"Kaydet": "Save",
"Google hesabı: {e}": "Google account: {e}",
"E-posta hesabı: {e}": "Email account: {e}",
"Hesap bağlı değil — seyahatler yalnızca bu cihazda.": "No account linked — trips are on this device only.",
"Profil": "Profile",
"Seyahati paylaştığınız kişiler masraflarınızın yanında bu adı görür.": "People you share a trip with see this name next to your expenses.",
"IBAN geçersiz görünüyor; harf ve rakamları kontrol edin.": "This IBAN doesn't look valid; check the letters and digits.",
"Hesap sonucunda size ödeme yapacak kişiler görür ve kopyalayabilir. Yalnızca seyahat üyeleri görebilir.": "People who owe you see it in the results and can copy it. Only trip members can see it.",
"Hesap sahibinin adı soyadı": "Account holder's full name",
"Yönet": "Manage",
"Dil": "Language",
"iPhone'da ana ekran uygulamasında Google penceresi açılmazsa e-posta ve şifre ile devam edin.": "If the Google window doesn't open in the home-screen app on iPhone, use email and password instead.",
"Geri": "Back",
"E-posta": "Email",
"Şifre": "Password",
"En az 6 karakter.": "At least 6 characters.",
"E-posta ve şifre ile bağla": "Link with email and password",
"Bu cihazdaki seyahatleriniz bu hesaba bağlanır. Başka bir cihazda aynı e-posta ve şifreyle giriş yaparak aynı seyahatleri görürsünüz.": "Your trips on this device are linked to this account. Sign in with the same email and password on another device to see the same trips.",
"Bekleyin…": "Please wait…",
"Hesabınızla giriş yapın": "Sign in to your account",
"Bu cihazda oluşturduğunuz {n} seyahat, giriş yaptığınız hesapta görünmez. Bunları korumak istiyorsanız önce bu cihazı bir hesaba bağlayın.": [
"The {n} trip you created on this device won't appear in the account you sign in to. To keep it, link this device to an account first.",
"The {n} trips you created on this device won't appear in the account you sign in to. To keep them, link this device to an account first."
],
"Google ile giriş yap": "Sign in with Google",
"O hesaba giriş yap": "Sign in to that account",
"Şifremi unuttum": "Forgot password",
"Giriş yap": "Sign in",
"Şifre sıfırlama": "Reset password",
"E-posta adresinize şifre sıfırlama bağlantısı gönderilir.": "We'll email you a password reset link.",
"Gönder": "Send",
"Hesabınızı bağlayın": "Link your account",
"Şu an seyahatleriniz yalnızca bu cihaza bağlı. Bir hesap bağlarsanız telefonunuzu değiştirdiğinizde ya da başka bir cihazda aynı seyahatleri görürsünüz. Ücretsizdir.": "Right now your trips are tied to this device only. Link an account to see the same trips after changing phones or on another device. It's free.",
"Google hesabıyla bağla": "Link with Google",
"Bu Google hesabı zaten başka bir cihazda kullanılıyor. O hesaba geçebilirsiniz (bu cihazdaki seyahatler o hesapta görünmez).": "This Google account is already used on another device. You can switch to it (trips on this device won't appear there).",
"Hesabınız": "Your account",
"Google ile": "with Google",
"E-posta ve şifre ile": "with email and password",
"Başka bir cihazda Masraf Paylaş-2'yi açıp Profil → Bağla → \"Başka cihazda hesabım var\" ile aynı hesaba giriş yapın; tüm seyahatleriniz orada da görünür.": "On another device, open Masraf Paylaş-2 and go to Profile → Link → \"I have an account on another device\" to sign in to the same account; all your trips will appear there too.",
"Çıkış yaparsanız bu cihazda seyahatleriniz görünmez; tekrar giriş yapınca geri gelir.": "If you sign out, your trips disappear from this device; they come back when you sign in again.",
"Çıkış yap": "Sign out",
"Bu cihazda çıkış yap": "Sign out on this device",
"Hesap": "Account",
"{by} seyahati oluşturdu.": "{by} created the trip.",
"{by} masraf ekledi: {e}": "{by} added an expense: {e}",
"ödeyen": "payer",
"{by} masrafı değiştirdi: {e}": "{by} edited an expense: {e}",
"{by} masrafı sildi: {e}": "{by} deleted an expense: {e}",
"{by}, çıkarılan {who} kişisinin masrafını sildi: {e}": "{by} deleted an expense of removed member {who}: {e}",
"{by} silinen masrafı geri aldı: {e}": "{by} restored a deleted expense: {e}",
"{by} seyahati kaydedip kapattı.": "{by} saved and closed the trip.",
"{by} seyahati yeniden açtı.": "{by} reopened the trip.",
"{by} başlığı / para birimini değiştirdi: {v}": "{by} changed the title / currency: {v}",
"{by} listeye {who} kişisini ekledi.": "{by} added {who} to the list.",
"{by} listeden {who} kişisini sildi.": "{by} removed {who} from the list.",
"{by} davet bağlantısıyla katıldı.": "{by} joined with the invite link.",
"{by} seyahatten ayrıldı.": "{by} left the trip.",
"{by}, {who} kişisini seyahatten çıkardı.": "{by} removed {who} from the trip.",
"Eklediği {n} masraf silindi.": [
"Their {n} expense was deleted.",
"Their {n} expenses were deleted."
],
"{by} davet bağlantısını kapattı.": "{by} closed the invite link.",
"{by} davet bağlantısını açtı.": "{by} opened the invite link.",
"{by} davet bağlantısını yeniledi.": "{by} renewed the invite link.",
"Geçmiş okunamadı. Firebase güvenlik kurallarının güncellendiğinden emin olun.": "Couldn't read the history. Make sure the Firebase security rules are updated.",
"Yükleniyor…": "Loading…",
"Henüz kayıt yok. Bu sürümden sonra yapılan değişiklikler burada listelenir.": "Nothing yet. Changes made from this version on are listed here.",
"Kim ne ekledi, neyi değiştirdi ya da sildi. Bu listeyi yalnızca seyahat sahibi görür.": "Who added, changed or deleted what. Only the trip owner sees this list.",
"Bu masraf zaten girilmiş olabilir": "This expense may already be entered",
"Aynı gün, aynı tutar ve aynı açıklamayla bir masraf var:": "There's already an expense with the same day, amount and description:",
"Yine de ekle": "Add anyway",
"Tekrar uyarısı": "Duplicate warning",
"Size gönderilen bağlantıyı ya da kodu yapıştırın.": "Paste the link or code you received.",
"Bağlantı veya kod": "Link or code",
"Katıl": "Join",
"Bir seyahate davet edildiniz": "You've been invited to a trip",
"Uygulamayı ana ekrandan kullanacaksanız <b>önce ana ekrana ekleyin</b>: Safari'de <b>Paylaş → Ana Ekrana Ekle</b>. Sonra ana ekrandaki <b>Masraf Paylaş-2</b>'yi açıp <b>Davete katıl</b>'a dokunun ve bu kodu yapıştırın:": "If you'll use the app from your home screen, <b>add it first</b>: in Safari tap <b>Share → Add to Home Screen</b>. Then open <b>Masraf Paylaş-2</b> from the home screen, tap <b>Join a trip</b> and paste this code:",
"Kodu kopyala": "Copy code",
"iPhone'da Safari ile ana ekrandaki uygulama ayrı çalışır; Safari'de katılırsanız ana ekrandaki uygulamada seyahati göremezsiniz (hesap bağlarsanız ikisinde de görürsünüz).": "On iPhone, Safari and the home-screen app are separate; if you join in Safari you won't see the trip in the home-screen app (unless you link an account in both).",
"Safari'de katıl": "Join in Safari",
"Davet": "Invite",
"\"{t}\" kaydedilip kapatılsın mı?": "Save and close \"{t}\"?",
"Masraflar saklanır, hesap her zaman görüntülenebilir. Kapalı seyahate kimse yeni masraf giremez; gerekirse yeniden açabilirsiniz.": "Expenses are kept and the settlement can always be viewed. Nobody can add expenses to a closed trip; you can reopen it if needed.",
"\"{t}\" silinsin mi?": "Delete \"{t}\"?",
"Seyahat tüm üyeler için kalıcı olarak silinecek.": "The trip will be permanently deleted for all members.",
"Seyahat kalıcı olarak silinecek.": "The trip will be permanently deleted.",
"Sil": "Delete",
"\"{t}\" seyahatinden ayrılınsın mı?": "Leave \"{t}\"?",
"Eklediğiniz masraflar seyahatte kalır ama siz artık göremezsiniz. Tekrar katılmak için yeni bir davet bağlantısı gerekir.": "Your expenses stay in the trip but you won't see them. You'll need a new invite link to rejoin.",
"Kurulum tamamlanmadı": "Setup not finished",
"Bu uygulamanın çalışması için <b>firebase-config.js</b> dosyasına Firebase ayarlarınızı yapıştırmanız gerekiyor. Adımlar KURULUM.md dosyasında.": "Paste your Firebase settings into <b>firebase-config.js</b> for the app to work. The steps are in KURULUM.md.",
"Uygulama yüklenemedi": "Couldn't load the app",
"Gerekli dosyalar açılamadı. İnternete bağlanıp sayfayı yenileyin.": "Required files couldn't be opened. Go online and reload the page.",
"İlk açılışta internet gerekli": "Internet needed the first time",
"Uygulamayı bir kez internete bağlıyken açın. Sonrasında internetsiz de çalışır.": "Open the app once while online. After that it works offline too.",
"Yeniden dene": "Try again",
"Sunucuya bağlanılamadı": "Couldn't connect to the server",
"Oturum açılamadı. Firebase kurulumunda \"Anonymous\" girişin açık olduğundan ve güvenlik kurallarının yayımlandığından emin olun.": "Couldn't sign in. Make sure \"Anonymous\" sign-in is enabled in Firebase and the security rules are published.",
"Seyahatleriniz hazırlanıyor.": "Getting your trips ready.",
"Seyahat açılıyor…": "Opening trip…",
"Bir saniye.": "One moment.",
"{n} zaten listede.": "{n} is already in the list.",
"Lütfen zorunlu alanları kontrol edin.": "Please check the required fields.",
"Bu masrafı yalnızca ekleyen kişi değiştirebilir.": "Only the person who added this expense can change it.",
"Masraf güncellendi.": "Expense updated.",
"Masraf eklendi.": "Expense added.",
"Kopyalayın": "Copy",
"Metin seçildi; Ctrl+C (telefonda Kopyala) ile kopyalayın.": "Text selected; copy it with Ctrl+C (or Copy on your phone).",
"Sonuç kopyalandı; WhatsApp'a yapıştırabilirsiniz.": "Result copied; you can paste it into WhatsApp.",
"Davet metni kopyalandı; WhatsApp'a yapıştırıp gönderin.": "Invite copied; paste it into WhatsApp and send.",
"PDF indirildi.": "PDF downloaded.",
"PDF oluşturulamadı. Uygulamayı internet varken bir kez açıp tekrar deneyin.": "Couldn't create the PDF. Open the app once while online and try again.",
"Masraf Paylaşım Hesabı": "Expense split",
"TOPLAM HARCAMA": "TOTAL SPENT",
"Kim kime ne kadar ödeyecek? (masraf bazında)": "Who pays whom? (by expense)",
"KİŞİ": "PERSON",
"ÖDEDİĞİ": "PAID",
"PAYI": "SHARE",
"BAKİYE": "BALANCE",
"Masraf listesi ({n})": "Expense list ({n})",
"TARİH": "DATE",
"AÇIKLAMA": "DESCRIPTION",
"ÖDEYEN": "PAID BY",
"KİMİN İÇİN": "FOR",
"TUTAR": "AMOUNT",
"Sayfa {i}/{n}": "Page {i}/{n}",
"hesap": "settlement",
"Ödeyen": "Paid by",
"Kimin için": "For",
"Tutar ({s})": "Amount ({s})",
"Orijinal tutar": "Original amount",
"Ödediği ({s})": "Paid ({s})",
"Payı ({s})": "Share ({s})",
"Bakiye ({s})": "Balance ({s})",
"Kimden": "From",
"Kime": "To",
"Hesap sahibi": "Account holder",
"Pay": "Share",
"Gün": "Day",
"Masraflar": "Expenses",
"Özet": "Summary",
"Ödemeler": "Payments",
"Kategoriler": "Categories",
"masraflar": "expenses",
"Excel dosyası indirildi.": "Excel file downloaded.",
"Excel dosyası oluşturulamadı.": "Couldn't create the Excel file.",
"yedek": "backup",
"Masraf Paylaş-2 yedeği": "Masraf Paylaş-2 backup",
"Yedek indirildi.": "Backup downloaded.",
"Yedek yüklendi: {a} seyahat eklendi": "Backup loaded: {a} trip(s) added",
", {s} zaten vardı": ", {s} already existed",
"Bu dosya bir Masraf Paylaş yedeği değil.": "This file isn't a Masraf Paylaş backup.",
"E-posta adresi geçersiz.": "Invalid email address.",
"Şifre en az 6 karakter olmalı.": "Password must be at least 6 characters.",
"Lütfen adınızı yazın.": "Please type your name.",
"Profil kaydedildi.": "Profile saved.",
"Seyahat silindi.": "Trip deleted.",
"Seyahatten ayrıldınız.": "You left the trip.",
"Kod kopyalandı.": "Code copied.",
"Davet metni kopyalandı.": "Invite copied.",
"Yeni bağlantı oluşturuldu; eskisi artık çalışmaz.": "New link created; the old one no longer works.",
"Davet bağlantısı kapatıldı. Yeni kimse katılamaz.": "Invite link closed. Nobody new can join.",
"Yeni davet bağlantısı oluşturuldu.": "New invite link created.",
"Üye çıkarıldı, eklediği {n} masraf silindi.": [
"Member removed; their {n} expense was deleted.",
"Member removed; their {n} expenses were deleted."
],
"Üye çıkarıldı.": "Member removed.",
"Davet bağlantısı yenilendi.": "The invite link was renewed.",
"{n} masraflarda geçtiği için silinemez.": "{n} appears in expenses and can't be removed.",
"Masraf silindi.": "Expense deleted.",
"Geri al": "Undo",
"\"{t}\" kaydedildi ve kapatıldı.": "\"{t}\" saved and closed.",
"Hesaplamak için önce masraf ekleyin.": "Add expenses first.",
"IBAN kopyalandı.": "IBAN copied.",
"Yeni sürüm hazır.": "New version ready.",
"Türk Lirası": "Turkish Lira",
"Euro": "Euro",
"ABD Doları": "US Dollar",
"İngiliz Sterlini": "British Pound",
"Japon Yeni": "Japanese Yen",
"Yemek & içecek": "Food & drink",
"Konaklama": "Lodging",
"Ulaşım": "Transport",
"Aktivite": "Activities",
"Alışveriş": "Shopping",
"Bu e-posta ile zaten bir hesap var. \"Giriş yap\"ı kullanın.": "An account with this email already exists. Use \"Sign in\".",
"Bu hesap başka bir cihazda zaten kullanılıyor. \"Giriş yap\"ı kullanın.": "This account is already used on another device. Use \"Sign in\".",
"Bu cihaz zaten bir hesaba bağlı.": "This device is already linked to an account.",
"E-posta ya da şifre hatalı.": "Wrong email or password.",
"Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.": "Too many attempts. Try again later.",
"İnternet bağlantısı yok.": "No internet connection.",
"Açılır pencere engellendi. Tarayıcıda açılır pencerelere izin verin ya da e-posta ile devam edin.": "The pop-up was blocked. Allow pop-ups in your browser or use email instead.",
"Google penceresi kapatıldı.": "The Google window was closed.",
"Google girişi bu ortamda açılamıyor. E-posta ve şifre ile devam edin.": "Google sign-in can't open here. Use email and password instead.",
"Bu giriş yöntemi Firebase'de açılmamış (Authentication → Sign-in method).": "This sign-in method isn't enabled in Firebase (Authentication → Sign-in method).",
"Bu site adresi Firebase'de yetkili alan adı olarak eklenmemiş.": "This site's address isn't an authorised domain in Firebase.",
"Güvenlik için yeniden giriş yapmanız gerekiyor.": "For security, please sign in again."
});

  render();
  initFirebase();
})();
