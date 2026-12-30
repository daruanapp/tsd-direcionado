import * as conta from './conta.js';
const {eu}=conta;
const $=i=>document.getElementById(i), app=$('app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- datas: o dia vira às 4h da manhã ---------- */
const p2=n=>String(n).padStart(2,'0'), iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const dt=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12)};
const soma=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return iso(d)}, dow=s=>dt(s).getDay(), dif=(a,b)=>Math.round((dt(b)-dt(a))/864e5);
const agora=()=>new Date(), hoje=()=>iso(new Date(agora().getTime()-4*36e5)), ehNoite=()=>{const h=agora().getHours();return h>=18||h<4};
const ext=s=>dt(s).toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'}), curta=s=>dt(s).toLocaleDateString('pt-BR',{day:'numeric',month:'short'}).replace('.','').replace(' de ',' ');
const Mai=s=>s.charAt(0).toUpperCase()+s.slice(1), diaSem=s=>dt(s).toLocaleDateString('pt-BR',{weekday:'long'});
const quando=s=>{const n=dif(hoje(),s);return n===0?'hoje':n===1?'amanhã':diaSem(s)+', '+dt(s).toLocaleDateString('pt-BR',{day:'numeric',month:'long'})};

/* ---------- referências ---------- */
const LIV={Mt:'Mateus',Mc:'Marcos',Lc:'Lucas',Jo:'João',Fp:'Filipenses','2Co':'2 Coríntios',Gl:'Gálatas'};
const partes=r=>r.split(';').map(x=>{const m=x.trim().match(/^(\w+) (\d+)\.(\d+)(?:-(\d+))?$/);return m&&{l:m[1],c:+m[2],de:+m[3],ate:+(m[4]||m[3])}}).filter(Boolean);
const vv=p=>p.de===p.ate?p.c+'.'+p.de:p.c+'.'+p.de+'-'+p.ate;
function rot(r){const ps=partes(r);if(!ps.length)return r;const a=ps[0],z=ps[ps.length-1];
 if(ps.length>1&&ps.every((p,i)=>p.l===a.l&&(!i||(p.c===ps[i-1].c+1&&p.de===1))))return LIV[a.l]+' '+(ps.length>2&&a.de===1?a.c+'–'+z.c:a.c+'.'+a.de+'–'+z.c+'.'+z.ate);
 return ps.map((p,i)=>(i&&ps[i-1].l===p.l?'':LIV[p.l]+' ')+vv(p)).join(' e ')}

/* ---------- estado ---------- */
let plano=null,inicio='',prog={feitos:{},noites:{},revisoes:{},iniciados:{}},modo=ehNoite()?'noite':'manha',modoManual=false,hojeRender='';
const estudos=new Map(),textos=new Map(),notas=new Map(),DIAS=[],porId={};
let guia=null,rotina=null,pedidos=null,falha='';
const ids=o=>Object.keys(o||{}).filter(k=>o[k]);
const nFeitos=()=>{let n=0;while(n<DIAS.length&&prog.feitos[DIAS[n].id])n++;return n};
const atual=()=>DIAS[nFeitos()];
const feitosEm=d=>DIAS.filter(x=>prog.feitos[x.id]===d);

/* em que data cada estudo que falta deve cair, a partir de hoje */
function projetar(){const h=hoje(),ini=inicio,m={};let k=nFeitos(),d=h<ini?ini:h;
 if(d===h&&feitosEm(h).length)d=soma(d,1);
 else if(d===h&&(k===0||dow(d)===6&&situacao()==='recuperar')&&DIAS[k]){m[DIAS[k++].id]=d;d=soma(d,1)}
 for(;k<DIAS.length;k++){while(dow(d)===0||dow(d)===6)d=soma(d,1);m[DIAS[k].id]=d;d=soma(d,1)}return m}
function situacao(){const h=hoje(),n=nFeitos();
 if(n>=DIAS.length)return 'fim';
 if(feitosEm(h).length)return 'feito';
 if(h<inicio)return 'antes';
 if(!n)return 'estudo';
 if(dow(h)===0)return 'domingo';
 if(dow(h)===6){if(!semanaEmDia(h))return 'recuperar';const s=semanaFechada(),r=s&&prog.revisoes[s.id];return s&&(!r||r===h)?'revisao':'sabado'}
 return 'estudo'}
/* sábado: a pessoa fez um estudo por dia útil desta semana, desde que começou? */
const semanaFechada=()=>{const w=Math.floor(nFeitos()/5);return w?plano.semanas[w-1]:null};
function semanaEmDia(sab){const seg=soma(sab,-5),de=inicio>seg?inicio:seg,esp=Math.max(0,dif(de,sab));return DIAS.filter(x=>{const v=prog.feitos[x.id];return v&&v>=de&&v<sab}).length>=esp}
const etapaDe=s=>plano.etapas.find(e=>e.id===s.etapa), ultimaDaEtapa=s=>{const x=plano.semanas.filter(w=>w.etapa===s.etapa);return x[x.length-1].id===s.id};

/* ---------- banco ---------- */
const completo=e=>!!(e&&e.titulo&&e.oracao&&Array.isArray(e.contexto)&&e.contexto.length>2&&Array.isArray(e.perguntas)&&e.perguntas.length&&e.fecharOracao&&e.noite&&Array.isArray(e.noite.perguntas)&&e.noite.perguntas.length&&e.noite.spoiler);
const ROTA={'plano/ano':'plano','guia/atual':'guia','rotina/estado':'rotina'};
async function ler(path){for(let i=0;;i++)try{const r=await fetch('dados/'+(ROTA[path]||path)+'.json',{cache:'no-cache'});if(r.status===404)return null;if(!r.ok)throw r;return await r.json()}catch(e){if(i>1)throw e;await conta.espera(500+Math.random()*900)}}
async function getEstudo(id,novo){if(novo||!estudos.get(id))estudos.set(id,await ler('estudos/'+id));return estudos.get(id)}
async function getTexto(r){for(const p of partes(r)){const k=p.l.toLowerCase()+p.c;if(!textos.get(k))textos.set(k,await ler('texto/'+k))}}

/* anotações: rascunho local na hora, banco depois de uma pausa */
const RK='segueme:rasc:',sujo=new Map(),ocupado=new Set(),tempo=new Map();
const rascLer=id=>{try{return JSON.parse(localStorage.getItem(RK+id)||'null')}catch{return null}},rascPor=(id,o)=>{try{o?localStorage.setItem(RK+id,JSON.stringify(o)):localStorage.removeItem(RK+id)}catch{}};
async function getNota(id){if(!notas.has(id)){const n={...await conta.lerNota(id)},r=rascLer(id);if(r){Object.assign(n,r);sujo.set(id,{...r});agendar(id,50)}notas.set(id,n)}return notas.get(id)}
function anotar(id,campo,valor){const n=notas.get(id)||{};if(n[campo]===valor)return;n[campo]=valor;notas.set(id,n);const s=sujo.get(id)||{};s[campo]=valor;sujo.set(id,s);rascPor(id,s);aviso('Salvando…');agendar(id,700);
 if(porId[id]&&!prog.iniciados[id]){prog.iniciados[id]=hoje();gravarProg({iniciados:{[id]:hoje()}})}}
function agendar(id,ms){clearTimeout(tempo.get(id));tempo.set(id,setTimeout(()=>enviar(id),ms))}
async function enviar(id){if(ocupado.has(id))return agendar(id,400);const s=sujo.get(id);if(!s)return;sujo.delete(id);ocupado.add(id);
 try{await conta.gravarNota(id,s);if(!sujo.has(id)){rascPor(id,null);aviso('Salvo')}}
 catch(e){sujo.set(id,{...s,...(sujo.get(id)||{})});aviso('Ainda não salvou. O texto está guardado neste aparelho e vou tentar de novo.');agendar(id,8000)}finally{ocupado.delete(id)}}
const aviso=t=>document.querySelectorAll('.salvo').forEach(e=>e.textContent=t);
let filaProg=Promise.resolve();
const ritmo=()=>eu.dono?conta.gravarRitmo(nFeitos(),ids(prog.iniciados).filter(k=>porId[k]&&!prog.feitos[k])).catch(()=>{}):null;
const gravarProg=c=>filaProg=filaProg.then(()=>conta.gravarProgresso(c)).then(ritmo).catch(()=>{setTimeout(()=>gravarProg(c),6000);aviso('Sem conexão. Vou tentar de novo.')});
let saiu=0;
addEventListener('visibilitychange',async()=>{if(document.hidden){saiu=Date.now();for(const id of sujo.keys())enviar(id);return}if(!plano)return;
 const virou=hojeRender!==hoje()+ehNoite();if(virou)modoManual=false;else if(Date.now()-saiu<6e4)return;
 if(/TEXTAREA|INPUT/.test(document.activeElement?.tagName||''))return;
 try{porProg(await conta.lerProgresso());for(const id of [...notas.keys()])if(!sujo.has(id))notas.delete(id);estudos.clear();ir(!virou)}catch{}});
const porProg=g=>{for(const k of ['feitos','noites','revisoes','iniciados'])prog[k]={...(g[k]||{})}};

/* ---------- cena ---------- */
function cena(){const n=modo==='noite',k=plano?nFeitos()/DIAS.length:0,el=$('cena'),W=Math.max(480,Math.round(270*(el.clientWidth||390)/(el.clientHeight||190))),x=W*(.13+k*.72),h=agora().getHours()+agora().getMinutes()/60,sy=170-Math.max(0,Math.min(1,(h-5)/7))*95;
 const C=n?{c:'#123A4E',f:'#0E3041',s:'#F4E7CF',m:'#0B2A3A',a:'#07304A',r:'#F4E7CF',v:'#EAF1F2',b:'#FF9A7E'}:{c:'#F9DDBB',f:'#8DB1AE',s:'#E4573D',m:'#5E9099',a:'#1F6F8B',r:'#F6A98C',v:'#FBF4E6',b:'#12303D'};
 const est=n?[[.46,30],[.4,96],[.55,64],[.62,104],[.68,34],[.93,96],[.06,118],[.3,124]].map(([a,b],i)=>`<circle cx="${a*W}" cy="${b}" r="${i%3?1.6:2.4}" fill="${C.s}"/>`).join(''):'';
 const cx=W*(n?.7:.7),cy=n?58:sy;
 $('svg').setAttribute('viewBox',`0 0 ${W} 270`);$('svg').innerHTML=`<rect width="${W}" height="270" fill="${C.c}"/>${est}<circle cx="${cx}" cy="${cy}" r="${n?22:40}" fill="${C.s}"/>${n?`<circle cx="${cx-9}" cy="${cy-5}" r="19" fill="${C.c}"/>`:''}
<g transform="scale(${W/700} 1)"><path d="M0 168 Q90 120 190 152 T400 138 T560 150 T700 128 V270H0Z" fill="${C.f}"/><path d="M0 186 Q140 158 290 178 T560 172 T700 180 V270H0Z" fill="${C.m}"/></g><rect y="188" width="${W}" height="82" fill="${C.a}"/>
${[[0,200,34],[-22,214,58],[8,230,26],[-14,248,44]].map(([o,y,w])=>`<rect x="${cx+o-w/2}" y="${y}" width="${w}" height="4" rx="2" fill="${C.r}" opacity=".75"/>`).join('')}
<g transform="translate(${x} 0)"><path d="M-34 212 H34 L24 229 H-22Z" fill="${C.b}"/><path d="M0 208 V160 L30 204Z" fill="${C.v}"/><path d="M-4 208 V170 L-24 204Z" fill="${C.v}" opacity=".85"/><rect x="-2.5" y="156" width="3" height="58" fill="${C.b}"/></g>`;
 document.body.dataset.modo=modo;$('eu').hidden=!plano;$('eu').textContent=(eu.nome||eu.email||'?').trim().charAt(0).toUpperCase();document.querySelector('nav.tab').hidden=!plano;document.body.classList.toggle('fora',!plano);document.querySelector('nav.tab a[href="#ajustes"]').hidden=!eu.dono;$('sub').textContent=plano?(nFeitos()?nFeitos()+' de '+DIAS.length+' estudos feitos':'Um ano com Jesus'):'Um ano com Jesus'}

/* ---------- pedaços ---------- */
function biblia(r){return `<div class="bib">`+partes(r).map((p,i,a)=>{const t=textos.get(p.l.toLowerCase()+p.c);if(!t)return `<p>Não consegui abrir ${esc(rot(p.l+' '+vv(p)))}. Leia na sua Bíblia.</p>`;let s='';for(let v=p.de;v<=p.ate;v++){const x=t.v[v];if(x&&x!=='—')s+=`<sup>${v}</sup>${esc(x)} `}
 const vs=s.split(/(?=<sup>)/);let out='';for(let k=0;k<vs.length;k+=4)out+=`<p>${vs.slice(k,k+4).join('')}</p>`;return (a.length>1?`<h3>${esc(LIV[p.l]+' '+vv(p))}</h3>`:'')+out}).join('')+`</div>`}
const campo=(id,c,ph,cl='')=>`<textarea id="${id}-${c}" data-n="${id}" data-c="${c}" class="${cl}" placeholder="${esc(ph)}">${esc(notas.get(id)?.[c]||'')}</textarea>`;
const fontes=e=>`<div class="fts">${e.fontes?.length?`<p>Fontes: ${e.fontes.map(f=>/^https:\/\//.test(f.u||'')?`<a href="${esc(f.u)}" target="_blank" rel="noopener">${esc(f.t)}</a>`:esc(f.t)).join(' · ')}</p>`:''}<p>Texto bíblico: Bíblia Livre (BLIVRE), © Diego Santos, Mario Sérgio e Marco Teles, fevereiro de 2018, Creative Commons Atribuição, com pequenas correções de digitação.</p></div>`;
const semanaDe=d=>plano.semanas[Math.floor((d.n-1)/5)];
const praticaBox=s=>`<div class="box"><h3>Prática da semana</h3><p>${esc(s.pratica)}</p></div>`;
const seg=()=>`<div class="seg" role="group" aria-label="Parte do dia"><button type="button" data-a="modo" data-v="manha" aria-pressed="${modo==='manha'}">Manhã</button><button type="button" data-a="modo" data-v="noite" aria-pressed="${modo==='noite'}">Noite</button></div>`;
const reserva=d=>({titulo:d.titulo,reserva:true,leitura:'Leia aqui e depois na sua Bíblia.',oracao:'Senhor, fala comigo por este texto. Amém.',contexto:[],perguntas:[{p:'O que Jesus fez, ensinou ou ordenou aqui?'},{p:'O que isso mostra sobre como ele pensava?'},{p:'Onde eu penso diferente?'}],fecharOracao:'Leve a Deus a sua resposta à última pergunta.',fecharPratica:'Escolha como praticar hoje.',noite:{perguntas:[{p:'O que você lembra do texto de hoje?',r:'Abra o texto e compare com o que você escreveu.'}],spoiler:''},fontes:[]});

/* ---------- estudo da manhã ---------- */
function telaManha(d,e){const s=semanaDe(d),f=prog.feitos[d.id],T=[['orar','Orar',1],['ler','Ler',4],['entender','Entender',8],['responder','Responder',8],['fechar','Fechar',4]];
 const h=k=>`<h2>${T[k][1]} <small>${T[k][2]} min</small></h2>`;
 return `<div class="tit"><p class="mute">Dia ${d.n} · semana ${s.n} · 25 minutos</p><h1>${esc(d.titulo)}</h1><p>${esc(rot(d.ref))} · marca do caráter: <b>${esc(d.marca)}</b></p></div>${praticaBox(s)}
<div class="passos">${T.map(([i,n])=>`<a href="#" data-a="passo" data-v="${i}">${n}</a>`).join('')}</div>
<section class="passo" id="p-orar">${h(0)}<p class="ora">${esc(e.oracao)}</p></section>
<section class="passo" id="p-ler">${h(1)}<p>${esc(e.leitura)}</p>${biblia(d.ref)}</section>
<section class="passo" id="p-entender">${h(2)}${e.reserva?'<div class="teo"><h3>O contexto de hoje ainda não chegou</h3><p>A rotina não conseguiu preparar este estudo. Você pode seguir com o texto e as perguntas, e o dia vale normalmente.</p></div>':e.contexto.map(b=>`<div class="blc ${b.k==='volte'?'volta':b.k==='teo'?'teo':b.k==='interp'?'intp':''}"><h3>${b.k==='teo'?'Teologia: ':''}${esc(b.t)}</h3><p>${esc(b.x)}</p></div>`).join('')}<button type="button" class="sec" data-a="folha">Ver o texto bíblico</button></section>
<section class="passo" id="p-responder">${h(3)}${e.perguntas.map((q,i)=>`<label class="q" for="${d.id}-r${i+1}"><b>${esc(q.p)}</b>${q.dica?`<span>${esc(q.dica)}</span>`:''}${campo(d.id,'r'+(i+1),'Escreva aqui')}</label>`).join('')}<div class="row"><button type="button" class="sec" data-a="folha">Ver o texto bíblico</button><span class="salvo" aria-live="polite"></span></div></section>
<section class="passo" id="p-fechar">${h(4)}<label class="q" for="${d.id}-ora"><b>Oração</b><span>${esc(e.fecharOracao)}</span>${campo(d.id,'ora','Escreva a sua oração, se quiser')}</label>
<label class="q" for="${d.id}-prat"><b>Prática de hoje</b><span>${esc(e.fecharPratica)}</span>${campo(d.id,'prat','Hoje eu vou…','p')}</label><span class="salvo" aria-live="polite"></span>
${f?`<div class="box"><h3>Dia ${d.n} concluído</h3><p>Feito em ${esc(ext(f))}.</p><button type="button" class="lk" data-a="desfazer" data-v="${d.id}">Desmarcar</button></div>`:atual()?.id===d.id?`<button type="button" class="go" data-a="concluir" data-v="${d.id}">Concluir o dia ${d.n}</button>`:''}</section>${fontes(e)}`}

/* ---------- revisão da noite ---------- */
function telaNoite(d,e){const n=notas.get(d.id)||{},f=prog.noites[d.id],px=DIAS[d.n],pr=projetar(),q=px&&pr[px.id];
 const am=soma(hoje(),1),fs=semanaFechada(),sab=q&&dow(am)===6&&prog.feitos[d.id]===hoje()&&fs&&!prog.revisoes[fs.id]&&semanaEmDia(am);
 return `<div class="tit"><p class="mute">Dia ${d.n} · revisão da noite · 5 minutos</p><h1>${esc(d.titulo)}</h1><p>${esc(rot(d.ref))}</p></div>
<section class="passo"><h2>Lembrar</h2><p class="mute">Tente responder sem abrir o texto.</p>${e.noite.perguntas.map((x,i)=>`<div class="stack"><label class="q" for="${d.id}-l${i+1}"><b>${esc(x.p)}</b>${campo(d.id,'l'+(i+1),'O que você lembra?','p')}</label>${n['v'+(i+1)]?`<div class="resp"><h3>Resposta</h3><p>${esc(x.r)}</p></div>`:`<button type="button" class="sec" data-a="ver" data-v="${i+1}" data-id="${d.id}">Já tentei, mostrar a resposta</button>`}</div>`).join('')}</section>
<section class="passo"><h2>Confirmar</h2><div class="box"><h3>Prática da semana</h3><p>${esc(semanaDe(d).pratica)}</p>${n.prat?`<p style="margin-top:8px"><b>De manhã você escreveu:</b> ${esc(n.prat)}</p>`:''}</div><p><b>Você conseguiu hoje?</b></p>
<div class="esc" role="group" aria-label="Você conseguiu praticar hoje?">${[['sim','Sim'],['parte','Em parte'],['nao','Não']].map(([v,t])=>`<button type="button" data-a="fez" data-id="${d.id}" data-v="${v}" aria-pressed="${n.fez===v}">${t}</button>`).join('')}</div>
<label class="q" for="${d.id}-como"><span>${n.fez==='nao'||n.fez==='parte'?'O que atrapalhou? Sem culpa: amanhã tem outra chance.':'Como foi, em uma linha?'}</span>${campo(d.id,'como','Escreva aqui','p')}</label><span class="salvo" aria-live="polite"></span></section>
${px?`<section class="passo"><h2>O que vem</h2>${sab?'<p>Amanhã é sábado, dia de revisão da semana.</p>':''}<div class="spoil"><p class="mute">${q?esc(Mai(quando(q))):'Próximo estudo'}</p><h3>${esc(px.titulo)} · ${esc(rot(px.ref))}</h3>${e.noite.spoiler?`<p class="g">${esc(e.noite.spoiler)}</p>`:''}</div></section>`:''}
<section class="passo">${f?`<div class="box"><h3>Revisão da noite concluída</h3><p>Boa noite. Até ${q?esc(quando(q).replace(/^hoje$/,'já')):'breve'}.</p></div>`:`<button type="button" class="go" data-a="noite" data-v="${d.id}">Concluir a revisão</button>`}</section>`}

/* ---------- revisão da semana e da etapa ---------- */
const QS=[['fiz','Eu fiz a prática da semana?'],['moveu','O que me moveu ou me travou?'],['aprendi','O que aprendi sobre Cristo?']];
const QE=[['sabe','Sem olhar: o que você mais aprendeu nesta etapa?'],['quem','Quem Cristo é? O que ficou mais claro para você?'],['vivia','Como ele vivia, e o que ensinou e ordenou?'],['mudou','Em que você já se parece mais com ele, e onde ainda não?']];
const respostas=(d,n)=>{const e=estudos.get(d.id),L=[];[1,2,3].forEach(i=>n['r'+i]&&L.push([e?.perguntas?.[i-1]?.p||'Resposta '+i,n['r'+i]]));n.ora&&L.push(['Oração',n.ora]);n.prat&&L.push(['Prática do dia',n.prat]);n.fez&&L.push(['À noite',{sim:'Consegui praticar.',parte:'Pratiquei em parte.',nao:'Não consegui praticar.'}[n.fez]+(n.como?' '+n.como:'')]);if(!n.fez&&n.como)L.push(['À noite',n.como]);return L};
const cartaoNota=(d,n)=>{const L=respostas(d,n);return `<div class="nt"><h3>Dia ${d.n} · ${esc(d.titulo)}</h3>${L.length?L.map(([a,b])=>`<div><p class="mute">${esc(a)}</p><p>${esc(b)}</p></div>`).join(''):'<p class="mute">Sem anotações neste dia.</p>'}</div>`};
function telaRevisao(s){const et=etapaDe(s),fim=ultimaDaEtapa(s),ok=prog.revisoes[s.id]&&(!fim||prog.revisoes[et.id]);
 return `<div class="tit"><p class="mute">Semana ${s.n} · revisão</p><h1>${esc(s.tema)}</h1><p>Releia o que você escreveu e responda com calma.</p></div>${praticaBox(s)}
<section class="passo"><h2>Suas anotações da semana</h2>${s.dias.map(d=>cartaoNota(d,notas.get(d.id)||{})).join('')}</section>
<section class="passo"><h2>Sobre a prática</h2>${QS.map(([c,q])=>`<label class="q" for="${s.id}-${c}"><b>${q}</b>${campo(s.id,c,'Escreva aqui','p')}</label>`).join('')}<span class="salvo" aria-live="polite"></span></section>
${fim?`<section class="passo"><h2>Fim da etapa: ${esc(et.nome)}</h2><p class="mute">São as três perguntas do ano, mais o que ficou na memória.</p>${QE.map(([c,q])=>`<label class="q" for="${et.id}-${c}"><b>${q}</b>${campo(et.id,c,'Escreva aqui')}</label>`).join('')}<span class="salvo" aria-live="polite"></span></section>`:''}
<section class="passo">${ok?'<div class="box"><h3>Revisão concluída</h3><p>Bom descanso. Domingo é livre.</p></div>':`<button type="button" class="go" data-a="revisao" data-v="${s.id}">Concluir a revisão</button>`}</section>`}

/* ---------- alertas ---------- */
const prontos=new Map();
async function verificar(){const pr=projetar(),h=hoje(),L=[];const alvo=DIAS.slice(nFeitos(),nFeitos()+7);
 await Promise.all(alvo.map(async d=>{try{prontos.set(d.id,completo(await getEstudo(d.id,!completo(estudos.get(d.id)))))}catch{}}));
 for(const d of alvo){const n=dif(h,pr[d.id]);if(prontos.get(d.id)===false&&n<=4)L.push({d,n,q:pr[d.id]})}
 let velho=0;try{rotina=await ler('rotina/estado');const u=rotina&&(rotina.ultimaExecucao||rotina.ativadaEm);if(u)velho=(Date.now()-new Date(u))/36e5}catch{}
 return {faltam:L,velho}}
async function mostrarAlertas(){const el=$('alertas');if(!el||!eu.dono)return;let r;try{r=await verificar()}catch{return}if(!el.isConnected)return;const x=[];
 if(r.faltam.length){const a=r.faltam[0];x.push(`<h3>${r.faltam.length>1?r.faltam.length+' estudos ainda não estão prontos':'Um estudo ainda não está pronto'}</h3><p>O primeiro é o dia ${a.d.n}, ${a.n===0?'de hoje':a.n===1?'de amanhã':'de '+esc(ext(a.q))}${a.n>1?` (faltam ${a.n} dias)`:''}. A rotina tenta de novo nesta madrugada.</p>`)}
 if(r.velho>50)x.push(`<h3>A rotina parou</h3><p>Ela não roda há ${Math.floor(r.velho/24)} dias, e os próximos estudos podem não chegar.</p>`);
 else if(rotina?.problema)x.push(`<h3>A rotina teve um problema</h3><p>${esc(rotina.problema)}</p>`);
 el.innerHTML=x.length?`<div class="al" role="alert">${x.join('')}<p>Para resolver agora, copie o pedido e cole em uma conversa com o Claude.</p><button type="button" class="sec" data-a="copiar" data-t="Os estudos do meu site Segue-me (github.com/daruanapp/tsd-direcionado) estão atrasados. Veja a tarefa agendada &quot;Segue-me: gerar estudos&quot;, descubra o que falhou e gere agora os estudos que faltam, seguindo o guia do site.">Copiar pedido</button></div>`:''}

/* ---------- telas ---------- */
const pendEtapa=()=>plano.etapas.find(e=>{const w=plano.semanas.filter(s=>s.etapa===e.id);return w.every(s=>s.dias.every(d=>prog.feitos[d.id]))&&!prog.revisoes[e.id]});
async function carregarDia(d,rec){let e=null;await Promise.all([getEstudo(d.id,rec).then(x=>e=x),getTexto(d.ref),getNota(d.id)]);return completo(e)?e:reserva(d)}
async function carregarSemana(s){await Promise.all([...s.dias.flatMap(d=>[getNota(d.id),getEstudo(d.id)]),getNota(s.id),getNota(s.etapa)])}
const vem=(d,q,ex='')=>`<div class="spoil"><p class="mute">${esc(Mai(quando(q)))}</p><h3>${esc(d.titulo)} · ${esc(rot(d.ref))}</h3>${ex}</div>`;
async function telaHoje(){const st=situacao(),h=hoje(),pr=projetar(),d=atual(),s=d&&semanaDe(d);const cab=(eu.soAqui?`<div class="box stack" style="margin-bottom:20px"><h3>Suas anotações estão só neste aparelho</h3><p>Para abrir em outros aparelhos, libere a permissão do Google.</p><button type="button" class="sec" data-a="liberar">Liberar agora</button><p class="erro" id="erro" aria-live="polite"></p></div>`:'')+`<div id="alertas"></div>`,pe=pendEtapa(),fs=semanaFechada(),ps=dow(h)===6&&st==='feito'&&fs&&!prog.revisoes[fs.id]&&fs;
 const cardEt=pe&&st!=='revisao'?`<div class="box stack" style="margin-bottom:20px"><h3>Falta a revisão da etapa: ${esc(pe.nome)}</h3><button type="button" class="sec" data-a="abrir" data-v="#revisao-${plano.semanas.filter(w=>w.etapa===pe.id).pop().n}">Fazer a revisão</button></div>`:ps?`<div class="box stack" style="margin-bottom:20px"><h3>Se quiser, faça a revisão da semana</h3><button type="button" class="sec" data-a="abrir" data-v="#revisao-${ps.n}">Abrir a revisão</button></div>`:'';
 const topo=t=>`<div class="tit"><p class="mute">${esc(Mai(ext(h)))}</p><h1>${t}</h1></div>`;
 if(st==='fim')return cab+cardEt+topo('Você terminou o ano')+`<p>Foram ${DIAS.length} estudos. Suas anotações continuam guardadas.</p><p style="margin-top:14px"><a href="#anotacoes">Reler as anotações</a></p>`;
 if(st==='antes'){const n=dif(h,inicio);return cab+topo(`Começa ${n===1?'amanhã':'na '+esc(ext(inicio))}`)+`<div class="stack"><p>${n===1?'Falta um dia.':`Faltam ${n} dias.`} De manhã, a página abre direto no estudo. A partir das 18h, ela vira a revisão da noite.</p>${vem(d,pr[d.id],`<p class="g">Um ano para responder a três perguntas: quem Cristo é, como ele vivia e o que ensinou e ordenou, e como posso me parecer mais com ele.</p>`)}<button type="button" class="go" data-a="abrir" data-v="#dia-${d.n}">Conhecer o dia ${d.n}</button></div>`}
 if(st==='domingo')return cab+cardEt+topo('Domingo é livre')+`<div class="stack"><p>Hoje não tem estudo. Descanse e esteja com a sua igreja.</p>${vem(d,pr[d.id])}<p><a href="#anotacoes">Reler as anotações</a></p></div>`;
 if(st==='sabado')return cab+cardEt+topo('Sábado livre')+`<div class="stack"><p>Você está em dia. Descanse, ou releia o que escreveu na semana.</p>${vem(d,pr[d.id])}<p><a href="#anotacoes">Reler as anotações</a></p></div>`;
 if(st==='revisao'){const w=semanaFechada();await carregarSemana(w);return cab+telaRevisao(w)}
 if(st==='feito'){const x=feitosEm(h).pop(),e=await carregarDia(x);if(modo==='noite')return cab+seg()+telaNoite(x,e);
  return cab+cardEt+seg()+`<div class="tit"><p class="mute">${esc(Mai(ext(h)))}</p><h1>Estudo de hoje concluído</h1><p>${esc(x.titulo)} · ${esc(rot(x.ref))}</p></div><div class="stack">${praticaBox(semanaDe(x))}${notas.get(x.id)?.prat?`<p><b>Hoje você escolheu:</b> ${esc(notas.get(x.id).prat)}</p>`:''}<p>${prog.noites[x.id]?'A revisão da noite também está feita.':'A revisão da noite abre às 18h e leva 5 minutos.'}</p><div class="row"><button type="button" class="sec" data-a="abrir" data-v="#dia-${x.n}">Rever o estudo</button><button type="button" class="sec" data-a="modo" data-v="noite">Abrir a noite agora</button></div>${d&&prontos.get(d.id)!==false?`<button type="button" class="lk" data-a="abrir" data-v="#dia-${d.n}">Adiantar o próximo estudo</button>`:''}</div>`}
 const e=await carregarDia(d);
 if(e.reserva&&!eu.dono)return cab+cardEt+telaEspera(d);
 if(modo==='noite')return cab+cardEt+seg()+`<div class="tit"><p class="mute">${esc(Mai(ext(h)))}</p><h1>O estudo de hoje ainda não foi feito</h1></div><div class="stack"><p>Dá para fazer agora, em 25 minutos. Se hoje não der, o plano espera por você, e o sábado serve para recuperar.</p>${vem(d,h)}<button type="button" class="go" data-a="modo" data-v="manha">Fazer o estudo agora</button></div>`;
 return cab+cardEt+seg()+(st==='recuperar'?`<div class="box" style="margin-bottom:20px"><h3>Sábado para completar a semana</h3><p>Este é o próximo estudo que falta.</p></div>`:'')+telaManha(d,e)}
const telaEspera=d=>`<div class="tit"><h1>Você chegou ao último estudo pronto</h1></div><div class="stack"><p>O próximo ainda está sendo preparado. Volte amanhã: o plano espera por você.</p>${vem(d,projetar()[d.id])}<p><a href="#anotacoes">Reler as anotações</a></p></div>`;
async function telaDia(n){const d=DIAS[n-1],a=atual();if(!d)return telaHoje();if(!prog.feitos[d.id]&&a?.id!==d.id)return `<div class="tit"><h1>${esc(d.titulo)}</h1><p>${esc(rot(d.ref))}</p></div><p>Este estudo ainda não abriu. Ele vem depois do dia ${a.n}.</p><p style="margin-top:14px"><a href="#hoje">Ir para o estudo de hoje</a></p>`;
 const e=await carregarDia(d);if(e.reserva&&!eu.dono)return telaEspera(d);return `<p style="margin-bottom:10px"><a href="#caminho">Voltar ao caminho</a></p>`+seg()+(modo==='noite'?telaNoite(d,e):telaManha(d,e))}
function telaCaminho(){const pr=projetar(),a=atual();return `<div class="tit"><h1>O caminho do ano</h1><p>${nFeitos()} de ${DIAS.length} estudos feitos. Mateus é o trilho, com paradas em outros livros.</p></div>`+plano.etapas.map(e=>{const W=plano.semanas.filter(s=>s.etapa===e.id),D=W.flatMap(s=>s.dias),f=D.filter(d=>prog.feitos[d.id]).length,q=pr[D[0].id]||prog.feitos[D[0].id];
 return `<details class="et" ${W.some(s=>s.dias.some(d=>d.id===a?.id))?'open':''}><summary><h3>${esc(e.nome)}</h3><span class="mute" style="grid-column:auto">${f===D.length?'concluída':f?f+' de '+D.length:q?esc(curta(q)):''}</span><span class="mute">${esc(e.sobre)}</span><span class="bar"><i style="width:${f/D.length*100}%"></i></span></summary>${W.map(s=>`<div class="sm"><h3>Semana ${s.n}: ${esc(s.tema)}</h3><p class="mute">Prática: ${esc(s.pratica)}</p>${s.dias.map(d=>{const ok=prog.feitos[d.id],t=`<span class="mute">${esc(curta(ok||pr[d.id]))}</span><span><b>${esc(d.titulo)}</b><br><span class="mute">${esc(rot(d.ref))}</span></span><span class="mute">${ok?'feito':d.id===a?.id?'próximo':''}</span>`;return ok||d.id===a?.id?`<a class="d ${ok?'ft':'ag'}" href="#dia-${d.n}">${t}</a>`:`<div class="d">${t}</div>`}).join('')}${s.dias.every(d=>prog.feitos[d.id])?`<a class="d ft" href="#revisao-${s.n}"><span></span><b>Revisão da semana</b><span class="mute">${prog.revisoes[s.id]?'feita':''}</span></a>`:''}</div>`).join('')}</details>`}).join('')}
let todas=[];
async function telaNotas(){const s=await conta.lerNotas();todas=[];for(const id in s)if(!notas.has(id))notas.set(id,{...s[id],...(sujo.get(id)||{})});
 for(const d of [...DIAS].reverse())if(notas.has(d.id)&&respostas(d,notas.get(d.id)).length)todas.push([d.n*10,cartaoNota(d,notas.get(d.id))]);
 const bl=(id,t,Q,o)=>{const n=notas.get(id);if(n&&Q.some(([c])=>n[c]))todas.push([o,`<div class="nt"><h3>${esc(t)}</h3>${Q.filter(([c])=>n[c]).map(([c,q])=>`<div><p class="mute">${q}</p><p>${esc(n[c])}</p></div>`).join('')}</div>`])};
 plano.semanas.forEach(w=>{bl(w.id,'Revisão da semana '+w.n,QS,w.n*50+1);if(ultimaDaEtapa(w))bl(w.etapa,'Revisão da etapa: '+etapaDe(w).nome,QE,w.n*50+2)});todas.sort((a,b)=>b[0]-a[0]);
 return `<div class="tit"><h1>Suas anotações</h1><p class="mute">${eu.soAqui?'Guardadas só neste aparelho.':'Criptografadas com a sua chave. Só você consegue ler.'}${conta.ilegiveis?' Algumas respostas antigas foram escritas com uma chave que não existe mais e não abrem.':''}</p></div>${todas.length?`<div class="stack"><label for="busca" class="q"><b>Procurar</b><input type="search" id="busca" placeholder="Uma palavra, um tema"></label><button type="button" class="sec" data-a="copiarNotas">Copiar tudo</button></div><div id="lista">${todas.map(x=>x[1]).join('')}</div>`:'<p>O que você escrever nos estudos aparece aqui, do mais novo para o mais antigo.</p>'}`}
const listaPedidos=()=>!pedidos?'<p class="mute">Carregando…</p>':pedidos.length?pedidos.map(p=>`<div class="ped"><p>${esc(p.texto)}</p><p class="mute">${p.status==='aplicado'?'Aplicado':p.status==='recusado'?'Não aplicado':'Aguardando a próxima madrugada'} · pedido em ${esc(new Date(p.em).toLocaleDateString('pt-BR'))}</p>${p.resposta?`<p class="mute">${esc(p.resposta)}</p>`:''}</div>`).join(''):'<p class="mute">Nenhum pedido até agora.</p>';
const lerPedidos=async()=>{const [p,r]=await Promise.all([conta.lerPedidos(),ler('pedidos')]);pedidos=Object.keys(p).sort().reverse().slice(0,20).map(k=>({...p[k],...(r?.[k]||{})}))};
async function telaAjustes(){try{guia=await ler('guia/atual');rotina=await ler('rotina/estado');await lerPedidos()}catch{}
 const pr=projetar();let ult=null;try{for(const d of DIAS.slice(nFeitos(),nFeitos()+15)){if(completo(await getEstudo(d.id)))ult=d;else break}}catch{}
 return `<div class="tit"><h1>Ajustes</h1><p>Peça aqui uma mudança nos estudos. Ela vale para todos, até você pedir outra. Só você vê esta aba.</p></div>
<div class="stack"><label class="q" for="pedido"><b>O que você quer mudar?</b><span>Exemplo: "quero contextos mais longos" ou "troque a prática da próxima semana".</span><textarea id="pedido" placeholder="Escreva o seu pedido"></textarea></label><p id="pedErro" class="salvo" aria-live="polite"></p><button type="button" class="go" data-a="pedir">Enviar pedido</button>
<p class="mute">A rotina lê os pedidos de madrugada, atualiza o guia e refaz os estudos prontos que você ainda não começou. Os que você já fez não mudam. Não escreva nada pessoal aqui: a rotina lê os pedidos por um endereço aberto.</p></div>
<section class="passo"><h2>Seus pedidos</h2><div id="peds">${listaPedidos()}</div></section>
<section class="passo"><h2>Mudanças em vigor</h2>${guia?.ajustes?.length?guia.ajustes.map(a=>`<div class="ped"><p>${esc(a.regra)}</p><p class="mute">desde ${esc(curta(a.em))}</p></div>`).join(''):'<p class="mute">Nenhuma. Os estudos seguem o modelo aprovado em dezembro.</p>'}</section>
<section class="passo"><h2>A rotina</h2><p>${ult?`Estudos prontos até o dia ${ult.n}, ${esc(ext(pr[ult.id]))}.`:'Nenhum estudo pronto no momento.'}</p><p class="mute">${rotina?.ultimaExecucao?`Última vez que rodou: ${esc(new Date(rotina.ultimaExecucao).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}))}.`:'Ainda não rodou. A primeira vez é na próxima madrugada.'} ${esc(rotina?.resumo||'')}</p></section>`}

/* ---------- navegação ---------- */
let vez=0,obs=null;
async function ir(manterRolagem){const my=++vez,r=(location.hash||'#hoje').slice(1);if(!modoManual)modo=ehNoite()?'noite':'manha';hojeRender=hoje()+ehNoite();
 const tab=/^dia-|^revisao-/.test(r)?'caminho':['caminho','anotacoes','conta'].includes(r)||r==='ajustes'&&eu.dono?r:'hoje';document.querySelectorAll('nav.tab a').forEach(a=>a.getAttribute('href')==='#'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 if(!plano)return;
 if(r==='dono'){if(!eu.dono)try{await conta.virarDono(plano.inicio);inicio=plano.inicio}catch{}location.hash=eu.dono?'#ajustes':'#hoje';return} // só a primeira conta consegue, e as regras do Firebase garantem isso
 let h;
 try{const m=r.match(/^(dia|revisao)-(\d+)$/);
  if(m&&m[1]==='dia')h=await telaDia(+m[2]);else if(m){const s=plano.semanas[+m[2]-1];if(s){await carregarSemana(s);h=telaRevisao(s)}else h=await telaHoje()}
  else if(tab==='caminho')h=telaCaminho();else if(tab==='anotacoes')h=await telaNotas();else if(tab==='ajustes')h=await telaAjustes();else if(tab==='conta')h=telaConta();else h=await telaHoje()}
 catch(e){h=`<div class="tit"><h1>Não consegui abrir</h1></div><p>A conexão falhou. O que você escreveu está guardado neste aparelho.</p><p style="margin-top:14px"><button type="button" class="go" data-a="tentar">Tentar de novo</button></p>`}
 if(my!==vez)return;cena();app.innerHTML=h;if(!manterRolagem)scrollTo({top:0,behavior:'instant'});
 document.querySelectorAll('#app textarea').forEach(cresce);obs?.disconnect();const ps=[...document.querySelectorAll('.passo[id]')];
 if(ps.length){obs=new IntersectionObserver(es=>es.forEach(x=>{if(x.isIntersecting)document.querySelectorAll('.passos a').forEach(a=>a.classList.toggle('on','p-'+a.dataset.v===x.target.id))}),{rootMargin:'-30% 0px -60%'});ps.forEach(p=>obs.observe(p))}
 mostrarAlertas()}
const cresce=t=>{if(CSS.supports('field-sizing','content'))return;t.style.height='auto';t.style.height=t.scrollHeight+4+'px'};
addEventListener('resize',()=>cena());
addEventListener('hashchange',()=>{modoManual=false;ir()});
app.addEventListener('input',e=>{const t=e.target;if(t.dataset.c){anotar(t.dataset.n,t.dataset.c,t.value);cresce(t)}
 if(t.id==='busca'){const q=t.value.trim().toLowerCase();[...$('lista').children].forEach(c=>c.hidden=q&&!c.textContent.toLowerCase().includes(q))}if(t.id==='pedido'){$('pedErro').textContent='';cresce(t)}});
async function copiar(t,b){try{await navigator.clipboard.writeText(t);b.textContent='Copiado'}catch{b.textContent='Não consegui copiar'}setTimeout(()=>b.isConnected&&ir(true),1800)}
function folha(){const r=location.hash.match(/^#dia-(\d+)$/),d=r?DIAS[r[1]-1]:atual(),f=$('folha');f.innerHTML=`<div class="top"><h3>${esc(rot(d.ref))}</h3><button type="button" class="sec" data-x>Fechar</button></div>${biblia(d.ref)}`;f.showModal();f.scrollTop=0}
$('folha').addEventListener('click',e=>{if(e.target===$('folha')||e.target.closest('[data-x]'))$('folha').close()});
app.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,v=b.dataset.v;
 if(a==='passo'){e.preventDefault();$('p-'+v)?.scrollIntoView();return}
 if(a==='folha')return folha();
 if(a==='modo'){modo=v;modoManual=true;return ir()}
 if(a==='abrir'){location.hash=v;return}
 if(a==='tentar'){return plano?ir():iniciar()}
 if(a==='entrar'||a==='liberar'||a==='nova')return entrar(b,a==='nova');
 if(a==='aqui'){conta.soNesteAparelho();return abrirPlano()}
 if(a==='sair'){b.disabled=true;await Promise.all([...sujo.keys()].map(enviar));return conta.sair()}
 if(a==='apagar'){if(!b.dataset.ok){b.dataset.ok=1;b.textContent='Tocar de novo para apagar tudo, sem volta';return}b.disabled=true;try{await conta.apagarTudo()}catch{b.disabled=false;b.textContent='Não consegui apagar. Tente de novo.'}return}
 if(a==='copiar')return copiar(b.dataset.t,b);
 if(a==='copiarNotas')return copiar([...$('lista').children].filter(c=>!c.hidden).map(c=>c.innerText).join('\n\n'),b);
 if(a==='concluir'){prog.feitos[v]=hoje();gravarProg({feitos:{[v]:hoje()}});enviar(v);modo='manha';modoManual=true;if(location.hash&&location.hash!=='#hoje')location.hash='#hoje';else ir();return}
 if(a==='desfazer'){if(DIAS[porId[v].n]&&prog.feitos[DIAS[porId[v].n].id]){b.textContent='Desmarque antes o dia seguinte';return}prog.feitos[v]=null;gravarProg({feitos:{[v]:null}});return ir(true)}
 if(a==='ver'){anotar(b.dataset.id,'v'+v,true);const y=scrollY;await ir(true);scrollTo({top:y,behavior:'instant'});return}
 if(a==='fez'){anotar(b.dataset.id,'fez',v);b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));const sp=document.querySelector(`label[for="${b.dataset.id}-como"] span`);if(sp)sp.textContent=v==='sim'?'Como foi, em uma linha?':'O que atrapalhou? Sem culpa: amanhã tem outra chance.';return}
 if(a==='noite'){prog.noites[v]=hoje();gravarProg({noites:{[v]:hoje()}});enviar(v);return ir(true)}
 if(a==='revisao'){const s=plano.semanas.find(x=>x.id===v),c={[v]:hoje()};if(ultimaDaEtapa(s))c[s.etapa]=hoje();Object.assign(prog.revisoes,c);gravarProg({revisoes:c});enviar(v);return ir(true)}
 if(a==='pedir'){const t=$('pedido').value.trim();if(!t){$('pedErro').textContent='Escreva o pedido antes de enviar.';$('pedido').focus();return}b.disabled=true;try{await conta.pedir(t.slice(0,2000));$('pedido').value='';$('pedErro').textContent='Pedido enviado.';await lerPedidos();$('peds').innerHTML=listaPedidos()}catch{$('pedErro').textContent='Não enviou. O texto continua aqui, tente de novo.'}b.disabled=false}});

/* ---------- conta e entrada ---------- */
const vis=`<ul><li><b>O que você escreve é criptografado</b>Respostas e orações são cifradas no seu aparelho. Nem o dono do site consegue ler.</li><li><b>O que o dono do site pode ver</b>Seu nome e e-mail do Google e quais dias você fez.</li></ul>`;
const telaConta=()=>`<div class="tit"><h1>Sua conta</h1><p>${esc(eu.nome)}<br><span class="mute">${esc(eu.email)}</span></p></div><div class="ent">${eu.soAqui?'<div class="box stack"><h3>Suas anotações estão só neste aparelho</h3><p>Se você trocar de celular, elas não vão junto.</p><button type="button" class="sec" data-a="liberar">Liberar a permissão do Google</button><p class="erro" id="erro" aria-live="polite"></p></div>':''}
<div class="box ent"><h2>Quem vê o quê</h2>${vis}<p class="mute">A chave que abre as suas anotações fica em um espaço oculto do seu Google Drive, que só este site abre, com o seu login. Se você apagar os dados do aplicativo no Drive, as anotações antigas deixam de abrir.</p></div>
<button type="button" class="sec" data-a="sair">Sair deste aparelho</button><button type="button" class="fim" data-a="apagar">Apagar minha conta e meus dados</button></div>`;
const noApp=/Instagram|FBAN|FBAV|WhatsApp|; wv\)/.test(navigator.userAgent);
const telaEntrada=()=>`<div class="ent"><div class="tit"><h1>Um ano para se parecer mais com Jesus</h1><p>Um estudo por dia, com base em Mateus. Você abre e já sabe o que fazer.</p></div>
<div>${noApp?'<div class="al"><h3>Abra no navegador</h3><p>O Google não deixa entrar por dentro deste aplicativo. Toque no menu e escolha abrir no Chrome ou no Safari.</p></div>':''}<button type="button" class="go" data-a="entrar">Entrar com o Google</button><p class="erro" id="erro" aria-live="polite" style="margin-top:10px"></p></div>
<ul><li><b>De manhã, 25 minutos</b>Orar, ler, entender o contexto, responder e fechar com uma prática.</li><li><b>À noite, 5 minutos</b>Lembrar o estudo, contar se deu para praticar e espiar o próximo.</li><li><b>No seu ritmo</b>São cinco estudos por semana. Se você perder um dia, o plano espera.</li></ul>
<div class="box ent"><h2>Antes de entrar</h2>${vis}<p class="mute">Na primeira vez, o Google pede para o site guardar dados próprios no seu Drive. É ali que fica a sua chave. O site não vê os seus arquivos.</p></div></div>`;
const telaChave=()=>`<div class="ent"><div class="tit"><h1>Falta abrir as suas anotações</h1><p>Olá, ${esc(eu.nome.split(' ')[0])}. Entre de novo uma vez, para buscar a sua chave neste aparelho.</p></div><div><button type="button" class="go" data-a="entrar">Entrar com o Google</button><p class="erro" id="erro" aria-live="polite" style="margin-top:10px"></p></div><button type="button" class="lk" data-a="sair">Usar outra conta</button></div>`;
const telaPermissao=()=>`<div class="ent"><div class="tit"><h1>Falta uma permissão</h1><p>Sem ela, o site não consegue guardar a chave que protege as suas anotações.</p></div><p>Toque em entrar e, na tela do Google, marque a opção sobre os dados do próprio aplicativo no Google Drive.</p><button type="button" class="go" data-a="entrar">Entrar e permitir</button><p class="erro" id="erro" aria-live="polite"></p><div class="box stack"><h3>Prefere não permitir?</h3><p>Você pode usar o site mesmo assim. As anotações ficam só neste aparelho, sem cópia.</p><button type="button" class="sec" data-a="aqui">Continuar sem permitir</button></div></div>`;
const telaPerdida=()=>`<div class="ent"><div class="tit"><h1>A sua chave não está mais no Google</h1><p>Você já tem anotações, mas a chave delas foi apagada do seu Drive. Sem ela, ninguém consegue abrir o que foi escrito antes.</p></div><p>Se você ainda usa o site em outro aparelho, entre de novo por lá primeiro: a chave volta para a sua conta.</p><button type="button" class="go" data-a="entrar">Tentar de novo</button><button type="button" class="sec" data-a="nova">Começar com uma chave nova</button><p class="erro" id="erro" aria-live="polite"></p><p class="mute">Os dias que você já fez continuam marcados.</p></div>`;
const mostrar=h=>{cena();app.innerHTML=h;scrollTo({top:0,behavior:'instant'})};
async function entrar(b,nova){b.disabled=true;const er=t=>{const e=$('erro');if(e)e.textContent=t;b.disabled=false};
 try{nova?await conta.chaveNova():await conta.entrar();await conta.levarParaConta();notas.clear();await abrirPlano()}
 catch(e){if(e.tipo==='permissao')return mostrar(telaPermissao());if(e.tipo==='perdida')return mostrar(telaPerdida());
  er(e.tipo==='desistiu'?'A janela do Google foi fechada antes de terminar.':e.tipo==='navegador'?'O navegador bloqueou a janela do Google. Abra este endereço no Chrome ou no Safari e tente de novo.':e.tipo==='config'?'O login ainda não foi liberado neste site. '+e.message:'A conexão falhou. Tente de novo em instantes.')}}
async function abrirPlano(){mostrar('<p class="mute">Abrindo o estudo de hoje…</p>');const p=await ler('plano/ano');if(!p)throw new Error('plano');
 const d=await conta.carregar(dono=>dono?p.inicio:hoje());inicio=d.inicio;porProg(d.progresso);
 DIAS.length=0;p.semanas.forEach(s=>s.dias.forEach(x=>{DIAS.push(x);porId[x.id]=x}));plano=p;
 await ir()}

/* ---------- início ---------- */
const semRede=()=>mostrar(`<div class="tit"><h1>Não consegui abrir o estudo</h1></div><p>Confira a internet e tente de novo. O que você escreveu está guardado neste aparelho.</p><p style="margin-top:14px"><button type="button" class="go" data-a="tentar">Tentar de novo</button></p>`);
async function iniciar(){cena();try{const dentro=await conta.preparar();if(!dentro)return mostrar(telaEntrada());if(!eu.temChave&&!eu.soAqui)return mostrar(telaChave());await abrirPlano()}catch(e){if(e.tipo!=='config')return semRede();mostrar(telaEntrada());$('erro').textContent='O login ainda não foi liberado neste site. '+e.message}}
iniciar();
