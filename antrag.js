{
const RF={einzel:['Einzelunternehmen',49],gbr:['GbR, OHG, KG',69],gmbh:['GmbH, UG',79]};
const STEPS=['Vorab-Prüfung','Art der Anmeldung','Betriebsinhaber','Betriebsstätte','Prüfen und beauftragen'];
let S={step:0,d:{rf:'einzel',art:'haupt',grund:'neu',erw:'haupt'}};
try{const x=JSON.parse(localStorage.getItem('meldeklar')||'null');if(x&&x.d)S=x}catch(e){}

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rad=(n,v,t,sub)=>`<label class="radio"><input type="radio" name="${n}" id="${n}-${v}" value="${v}" ${S.d[n]===v?'checked':''}><span>${t}${sub?`<i>${sub}</i>`:''}</span></label>`;
const fld=(id,l,type='text',x='')=>`<label class="f" for="${id}">${l}<input id="${id}" name="${id}" type="${type}" value="${esc(S.d[id])}" ${x}></label>`;

const FREI=/arzt|ärzt|anwalt|anwält|steuerberat|architekt|journalist|übersetz|dolmetsch|künstler|schriftsteller|autor|lehrer|dozent|ingenieur|psychotherap|heilpraktik|physiotherap|hebamme|wirtschaftsprüf/i;
const ERL=[[/makler|immobilien|darlehen|bauträger/i,'Erlaubnis nach § 34c GewO erforderlich.'],[/versicherung/i,'Erlaubnis nach § 34d GewO erforderlich.'],[/finanzanlage|anlagevermitt|anlageberat/i,'Erlaubnis nach § 34f GewO erforderlich.'],[/bewach|security|sicherheitsdienst|türsteher/i,'Erlaubnis nach § 34a GewO erforderlich.'],[/gaststätte|restaurant|\bbar\b|kneipe|imbiss|alkohol|ausschank/i,'Je nach Bundesland Gaststättenerlaubnis erforderlich.'],[/taxi|personenbeförder|fahrdienst|mietwagen/i,'Genehmigung nach dem Personenbeförderungsgesetz erforderlich.'],[/spielhalle|wettbüro|glücksspiel/i,'Erlaubnispflichtige Tätigkeit.']];
const HW=/elektro|friseur|dachdeck|install|sanitär|heizung|bäcker|konditor|fleischer|metzger|kfz|zimmer|tischler|schreiner|maurer|augenoptik|zahntechnik|klempner|gerüstbau|fliesen/i;
function check(t){
 if(!t||t.trim().length<3)return['',''];
 if(FREI.test(t))return['warn','Hinweis: Die Tätigkeit könnte ein freier Beruf sein. Dann besteht keine Anzeigepflicht nach § 14 GewO, sondern nur eine Meldung beim Finanzamt.'];
 const e=ERL.filter(([r])=>r.test(t)).map(x=>x[1]);
 if(e.length)return['warn','Hinweis: '+e.join(' ')+' Die Gewerbeanzeige ist zusätzlich nötig.'];
 if(HW.test(t))return['warn','Hinweis: Möglicherweise zulassungspflichtiges Handwerk. Dann ist eine Eintragung in die Handwerksrolle erforderlich.'];
 return['ok','Nach erster Prüfung ist für diese Tätigkeit eine Gewerbeanzeige ohne zusätzliche Erlaubnis ausreichend.'];
}

function body(){
 const d=S.d;
 if(S.step===0){const[k,m]=check(d.taet);return `<fieldset><legend>Angemeldete Tätigkeit</legend>
  <p class="small mute" style="margin:0">Beschreiben Sie die Tätigkeit möglichst genau. Die Angabe wird in Feld 15 des GewA 1 übernommen.</p>
  <label class="f" for="taet">Tätigkeit<textarea id="taet" name="taet" placeholder="z. B. Onlinehandel mit Fahrradzubehör sowie Reparatur von Fahrrädern">${esc(d.taet)}</textarea></label>
  <div class="hint ${k}" id="hint" aria-live="polite">${m}</div></fieldset>`}
 if(S.step===1)return `<fieldset><legend>Rechtsform</legend>${rad('rf','einzel','Einzelunternehmen')}${rad('rf','gbr','GbR, OHG oder KG','mehrere Gesellschafter')}${rad('rf','gmbh','GmbH oder UG','im Handelsregister eingetragen')}</fieldset>
  <fieldset><legend>Die Anmeldung wird erstattet für</legend>${rad('art','haupt','eine Hauptniederlassung')}${rad('art','zweig','eine Zweigniederlassung')}${rad('art','unselb','eine unselbständige Zweigstelle')}</fieldset>
  <fieldset><legend>Grund der Anmeldung</legend>${rad('grund','neu','Neuerrichtung')}${rad('grund','ueber','Übernahme','Kauf, Pacht oder Erbfolge')}${rad('grund','umzug','Zuzug aus einem anderen Meldebezirk')}${rad('grund','form','Wechsel der Rechtsform')}</fieldset>
  <fieldset><legend>Art des Betriebs</legend>${rad('erw','haupt','Haupterwerb')}${rad('erw','neben','Nebenerwerb')}</fieldset>`;
 if(S.step===2)return `<fieldset><legend>Angaben zur Person</legend><p class="small mute" style="margin:0">Bitte wie im Ausweisdokument angeben.</p>
  <div class="g2">${fld('vn','Vorname','text','autocomplete="given-name"')}${fld('nn','Familienname','text','autocomplete="family-name"')}${fld('geb','Geburtsdatum','date','autocomplete="bday"')}${fld('gebort','Geburtsort')}${fld('nat','Staatsangehörigkeit','text','placeholder="deutsch"')}${fld('tel','Telefon','tel','autocomplete="tel"')}</div>
  ${fld('wohn','Wohnanschrift','text','autocomplete="street-address" placeholder="Straße, Hausnummer, PLZ, Ort"')}
  ${fld('mail','E-Mail-Adresse','email','autocomplete="email"')}
  ${d.rf==='gmbh'?fld('hr','Registergericht und Nummer','text','placeholder="Amtsgericht …, HRB …"'):''}</fieldset>`;
 if(S.step===3)return `<fieldset><legend>Angaben zur Betriebsstätte</legend>
  ${fld('fname','Geschäftsbezeichnung (falls vorhanden)')}
  ${fld('badr','Anschrift der Betriebsstätte','text','placeholder="Straße, Hausnummer, PLZ, Ort"')}
  <p class="small mute" style="margin:6px 0 0">Aus dieser Anschrift wird das zuständige Gewerbeamt ermittelt.</p>
  <div class="g2">${fld('start','Beginn der Tätigkeit','date')}<label class="f" for="mit">Anzahl Beschäftigte<select id="mit" name="mit">${['keine','1 bis 5','6 bis 20','mehr als 20'].map(v=>`<option ${d.mit===v?'selected':''}>${v}</option>`).join('')}</select></label></div></fieldset>`;
 const gb=RF[d.rf][1];
 const rows=[['Tätigkeit',d.taet],['Rechtsform',RF[d.rf][0]],['Grund',{neu:'Neuerrichtung',ueber:'Übernahme',umzug:'Zuzug',form:'Wechsel der Rechtsform'}[d.grund]],['Inhaber',[d.vn,d.nn].filter(Boolean).join(' ')],['Wohnanschrift',d.wohn],['Betriebsstätte',d.badr],['Beginn',d.start?new Date(d.start+'T12:00').toLocaleDateString('de-DE'):'']];
 const miss=rows.filter(r=>!r[1]).map(r=>r[0]);
 return `<fieldset><legend>Zusammenfassung</legend><table>${rows.map(([a,b])=>`<tr><th scope="row" style="width:35%">${a}</th><td>${b?esc(b):'<span style="color:var(--warn)">fehlt</span>'}</td></tr>`).join('')}</table>
  ${miss.length?`<div class="hint warn">Bitte ergänzen: ${miss.join(', ')}.</div>`:''}</fieldset>
  <fieldset><legend>Kosten</legend><table><tr><td>Servicegebühr gewerbe-anmelden.online (inkl. 19 % USt.)</td><td><b>${gb},00 €</b></td></tr><tr><td>Gebühr des Gewerbeamts, wird vom Amt gesondert erhoben</td><td>ca. 15–65 €</td></tr></table>
  <label class="consent" for="ok1"><input type="checkbox" id="ok1" name="ok1" ${d.ok1?'checked':''}><span>Mir ist bekannt, dass gewerbe-anmelden.online ein privater Dienstleister und keine Behörde ist und dass ich mein Gewerbe auch selbst ohne Servicegebühr beim Gewerbeamt anmelden kann.</span></label>
  <p class="small mute">Entwurf: Bezahlung und Einreichung sind in dieser Vorschau noch nicht angeschlossen.</p></fieldset>`;
}

function render(){
 const last=S.step===STEPS.length-1;
 document.getElementById('prog').innerHTML=STEPS.map((s,i)=>`<span class="${i===S.step?'on':i<S.step?'done':''}"><b>Schritt ${i+1}</b>${s}</span>`).join('');
 document.getElementById('wiz').innerHTML=body()+`<div class="acts">${S.step?`<button type="button" class="btn sec" data-go="${S.step-1}">Zurück</button>`:'<span class="small mute">Ihre Eingaben bleiben in diesem Browser gespeichert.</span>'}<button type="${last?'submit':'button'}" class="btn" ${last?'':`data-go="${S.step+1}"`}>${last?'Zahlungspflichtig beauftragen':'Weiter'}</button></div><p class="small" id="msg" aria-live="polite"></p>`;
}
function save(){try{localStorage.setItem('meldeklar',JSON.stringify(S))}catch(e){}window.claude?.hot?.snapshot?.(()=>S)}

const W=document.getElementById('wiz');
W.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(!g)return;S.step=+g.dataset.go;save();render();document.getElementById('ah').scrollIntoView()});
W.addEventListener('input',e=>{const t=e.target;if(!t.name)return;S.d[t.name]=t.type==='checkbox'?t.checked:t.value;save();
 if(t.name==='taet'){const[k,m]=check(t.value),h=document.getElementById('hint');h.className='hint '+k;h.textContent=m}});
W.addEventListener('change',e=>{if(e.target.type==='radio'){S.d[e.target.name]=e.target.value;save()}});
W.addEventListener('submit',e=>{e.preventDefault();const m=document.getElementById('msg');m.textContent=S.d.ok1?'In der fertigen Seite folgt hier die Bezahlung. In diesem Entwurf wird nichts gesendet.':'Bitte bestätigen Sie zuerst den Hinweis oben.'});

const start=d=>{if(d&&d.d)S=d;render()};
window.claude?.hot?.ready?window.claude.hot.ready(start):start(window.claude?.hot?.data);
}
