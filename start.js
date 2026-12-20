{
const K='meldeklar';
const load=()=>{try{return JSON.parse(localStorage.getItem(K)||'null')||{step:0,d:{rf:'einzel',art:'haupt',grund:'neu',erw:'haupt'}}}catch(e){return{step:0,d:{rf:'einzel',art:'haupt',grund:'neu',erw:'haupt'}}}};
const put=(patch)=>{const s=load();Object.assign(s.d,patch);s.step=0;try{localStorage.setItem(K,JSON.stringify(s))}catch(e){}};

const f=document.getElementById('quick');
const s0=load();
if(s0.d.taet)document.getElementById('q-taet').value=s0.d.taet;
if(s0.d.rf)document.getElementById('q-rf').value=s0.d.rf;
f.addEventListener('submit',e=>{e.preventDefault();put({taet:document.getElementById('q-taet').value,rf:document.getElementById('q-rf').value});location.href='antrag.html'});

for(const a of document.querySelectorAll('a[data-grund]'))a.addEventListener('click',()=>{const p={grund:a.dataset.grund};if(a.dataset.erw)p.erw=a.dataset.erw;if(a.dataset.rf)p.rf=a.dataset.rf;put(p)});
}
