// Füllt den Vordruck GewA 1 (gewa1.pdf) mit den Angaben aus dem Antrag.
// Läuft im Browser (window.PDFLib) und in Node (require('pdf-lib')).
(function (root) {
  const fmt = s => {
    if (!s) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return m ? `${m[3]}.${m[2]}.${m[1]}` : s;
  };
  const today = () => {
    const t = new Date();
    return `${String(t.getDate()).padStart(2, '0')}.${String(t.getMonth() + 1).padStart(2, '0')}.${t.getFullYear()}`;
  };
  const lines = (...a) => a.filter(Boolean).join('\n');

  async function fillGewA1(bytes, d, PDFLib) {
    const doc = await PDFLib.PDFDocument.load(bytes);
    const form = doc.getForm();
    const all = form.getFields();
    const exact = n => all.find(f => f.getName() === n);
    const incl = s => all.find(f => f.getName().includes(s));
    const T = (f, v, multi) => {
      if (!f || v == null || v === '') return;
      try { if (multi) f.enableMultiline(); f.setText(String(v)); f.setFontSize(9); } catch (e) {}
    };
    const C = n => { if (!n) return; const f = exact('Check Box' + n); try { if (f) { f.check(); f.updateAppearances(); } } catch (e) {} };

    const firma = d.rf && d.rf !== 'einzel';
    const zweig = d.fuer === 'zweig' || d.fuer === 'unselb';
    const pad = v => String(v || '').padStart(2, '0');
    const dmy = (t, m, j) => (t && m && j ? `${pad(t)}.${pad(m)}.${j}` : '');
    const adr = p => lines([d[p + '_str'], d[p + '_nr']].filter(Boolean).join(' '), [d[p + '_plz'], d[p + '_ort']].filter(Boolean).join(' '));
    const tel = p => (d[p + '_tel'] ? `${d[p + '_pre'] || '+49'} ${d[p + '_tel']}` : '');

    // Seite 1: Betriebsinhaber
    if (firma) {
      T(incl('eingetragener Name mit Rechtsform'), d.regname, true);
      T(incl('Ort und Nummer des Eintrages'), d.regnr);
      T(incl('Zahl der geschäftsführenden'), d.anzgf);
    }
    C({ ja: 21, nein: 22, unb: 23 }[d.oeff]);
    T(incl('Haargenau)'), d.fname);
    T(exact('Name'), d.nn);
    T(exact('Vornamen'), d.vn);
    C({ m: 11, w: 12, d: 13, o: 14 }[d.gesch]);
    if (d.gebabw) T(incl('Geburtsname'), d.gebname);
    T(exact('Geburtsdatum'), dmy(d.gebT, d.gebM, d.gebJ));
    T(exact('Geburtsort und -land'), d.gebort);
    if (d.nat === 'de') C(15); else if (d.nat === 'andere') T(exact('andere'), d.natand);
    T(incl('Anschrift der Wohnung'), adr('w'), true);
    T(incl('(Mobll-)Telefonnummer'), lines(tel('w'), d.w_mail), true);
    if (zweig) T(incl('Vertretungsberechtigte Person'), [d.vertreter, d.v_tel, d.v_mail].filter(Boolean).join(', '));
    T(exact('Betriebsstätte'), d.same ? adr('w') : adr('b'), true);
    T(incl('Internetadresse_15'), d.same ? lines(tel('w'), d.w_mail) : lines(tel('b'), d.b_mail), true);
    if (zweig) {
      T(incl('Hauptniederlassung'), adr('h'), true);
      T(incl('Internetadresse_16'), lines(tel('h'), d.h_mail), true);
    }
    if (d.grund === 'umzug') T(exact('Frühere Betriebsstätte'), d.fadr, true);

    // Seite 2: Tätigkeit und Betrieb
    T(incl('Beiblatt verwenden'), d.taet, true);
    C(d.neben === 'ja' ? 33 : d.neben === 'nein' ? 34 : 0);
    T(incl('Datum des Beginns'), dmy(d.begT, d.begM, d.begJ));
    C({ ind: 36, hw: 37, handel: 38, sonst: 39 }[d.art]);
    if (!(+d.vz) && !(+d.tz)) C(42);
    else { T(exact('Vollzeit'), d.vz || '0'); T(exact('Teilzeit'), d.tz || '0'); }
    C({ haupt: 45, reise: 46, zweig: 47, unselb: 48 }[d.fuer]);
    C({ neu: 49, form: 50, gesell: 51, umzug: 52, umwand: 53, ueber: 54 }[d.grund]);
    if (d.grund && d.grund !== 'neu') {
      T(incl('Name des früheren'), d.frueher);
      if (d.uvtnb) C(57); else T(incl('gesetzlichen Unfallversicherungsträgers'), d.uvt);
      if (d.unrnb) C(58); else T(incl('bisherigen Unternehmensnummer'), d.unr);
    }

    // Erlaubnisse (Felder 28 bis 31)
    if (d.erl === 'ja') { C(61); T(exact('Ausstellungsdatum und erteilende Behörde:'), d.erltxt); } else C(60);
    if (d.art === 'hw') {
      if (d.hwk === 'ja') { C(63); T(incl('Name der Handwerkskammer'), d.hwktxt); } else C(62);
    }
    if (d.nat === 'andere' && d.titelnoetig === 'ja') {
      if (d.titel === 'ja') { C(65); T(exact('Ausstellungsdatum und erteilende Behörde'), d.titeltxt); } else C(64);
      if (d.aufl === 'ja') { C(67); T(incl('Angabe der Auflage'), d.afltxt); } else C(66);
    }
    T(exact('Datum'), today());

    // Unterschrift (Feld 33) als Bild
    if (d.sig && d.sig.startsWith('data:image/png')) {
      const png = await doc.embedPng(d.sig);
      const w = 110, h = (png.height / png.width) * w;
      const hh = Math.min(h, 40);
      doc.getPage(1).drawImage(png, { x: 176, y: 160, width: hh < h ? w * hh / h : w, height: hh });
    }

    // Das Auswahlfeld "Erstattet für" zeigt sonst sichtbar "23/24" an
    // und hat die Zahlen zusätzlich im Seiteninhalt: Feld entfernen und Stelle grau überdecken
    const junk = exact('Erstattet für');
    if (junk) try { form.removeField(junk); } catch (e) {}
    doc.getPage(1).drawRectangle({ x: 144, y: 518, width: 21, height: 32, color: PDFLib.rgb(232 / 255, 232 / 255, 232 / 255) });

    return doc.save();
  }

  if (typeof module !== 'undefined') module.exports = { fillGewA1 };
  else root.fillGewA1 = fillGewA1;
})(this);
