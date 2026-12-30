import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const rq=createRequire(import.meta.url), T=rq('targaryen'), {chromium}=rq('/opt/npm-tools/node_modules/playwright');
const regras=JSON.parse(fs.readFileSync('../firebase/regras.json','utf8')); const SITE=path.resolve('..');
let raiz=null, drives={}, semEscopo=new Set(), fora=false, faltam=new Set(); const negados=[];
const usuario=t=>{const u=(t||'').replace(/^tok-/,'');return u?{uid:u,token:{firebase:{sign_in_provider:'google.com'}}}:null};
function banco(metodo,p,tok,corpo){const db=T.database(regras,raiz),a=usuario(tok),d=a?db.as(a):db;
 if(metodo==='GET'){const r=d.read(p);if(!r.allowed){negados.push('GET '+p);return [401,'{"error":"Permission denied"}']}let v=raiz;for(const k of p.split('/').filter(Boolean))v=v?.[k];return [200,JSON.stringify(v??null)]}
 const v=metodo==='DELETE'?null:JSON.parse(corpo);const r=metodo==='PATCH'?d.update(p,v):d.write(p,v);if(!r.allowed){negados.push(metodo+' '+p+' '+corpo?.slice(0,80));return [401,'{"error":"Permission denied"}']}raiz=r.newDatabase.root.$value();return [204,'']}
function drive(req){const tok=req.headers()['authorization']?.replace('Bearer gt-',''),u=new URL(req.url());if(semEscopo.has(tok))return [403,'{"error":{"message":"insufficient scopes","status":"PERMISSION_DENIED"}}'];const fs_=drives[tok]||(drives[tok]=[]);
 if(req.method()==='POST'){const j=req.postData().split('\r\n').find(l=>l.startsWith('{"k"'));fs_.push({id:'f'+fs_.length+tok,createdTime:new Date().toISOString(),c:j});return [200,'{"id":"x"}']}
 const m=u.pathname.match(/files\/(.+)$/);if(m)return [200,fs_.find(f=>f.id===m[1]).c];return [200,JSON.stringify({files:fs_.map(({id,createdTime})=>({id,createdTime}))})]}
const APP='export const initializeApp=(c,n)=>({c,n});';
const AUTH=`const K='__u';const mk=u=>u&&{...u,isAnonymous:false,getIdToken:async()=>'tok-'+u.uid};export const getAuth=()=>({currentUser:mk(JSON.parse(localStorage.getItem(K)||'null')),authStateReady:async()=>{}});
export class GoogleAuthProvider{addScope(){}setCustomParameters(){}static credentialFromResult(r){return {accessToken:'gt-'+r.user.uid}}}
export const signInWithPopup=async a=>{const q=window.__quem;if(!q)throw{code:'auth/popup-closed-by-user'};localStorage.setItem(K,JSON.stringify(q));a.currentUser=mk(q);return{user:a.currentUser}};
export const signOut=async a=>{localStorage.removeItem(K);a.currentUser=null};export const deleteUser=async()=>{};`;
const tipos={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']}); let falhas=0,total=0; const ok=(n,c,x='')=>{total++;if(!c)falhas++;console.log(c?'ok   ':'FALHA',n,x)};
async function aparelho(quando,w=390){const c=await b.newContext({viewport:{width:w,height:844},timezoneId:'America/Sao_Paulo',locale:'pt-BR',deviceScaleFactor:1.5});const pg=await c.newPage();pg.erros=[];pg.on('pageerror',e=>pg.erros.push(String(e)));await pg.clock.install({time:new Date(quando+'-03:00')});
 await c.route('**/*',async r=>{const q=r.request(),u=new URL(q.url());try{
  if(u.host==='seg.test'){const f=path.join(SITE,u.pathname==='/'?'index.html':u.pathname);if(u.pathname==='/config.js')return r.fulfill({body:"export const firebaseConfig={apiKey:'x',databaseURL:'https://teste.firebaseio.com'};",contentType:'text/javascript'});if(faltam.has(u.pathname)||!fs.existsSync(f))return r.fulfill({status:404,body:''});return r.fulfill({body:fs.readFileSync(f),contentType:tipos[path.extname(f)]||'text/plain'})}
  if(/firebase-app/.test(u.pathname))return r.fulfill({body:APP,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});if(/firebase-auth/.test(u.pathname))return r.fulfill({body:AUTH,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  if(u.host.endsWith('firebaseio.com')){if(fora)return r.abort();const [s,t]=banco(q.method(),decodeURIComponent(u.pathname.replace(/\.json$/,'')),u.searchParams.get('auth'),q.postData());return r.fulfill({status:s,body:t,headers:cors})}
  if(u.host==='www.googleapis.com'){const [s,t]=drive(q);return r.fulfill({status:s,body:t,headers:cors})}
  return r.abort()}catch(e){console.log('erro no servidor de teste',e.message);return r.abort()}});
 pg.vai=async(h='')=>{await pg.goto('https://seg.test/'+h);await pg.passa()};pg.passa=async(ms=1500)=>{for(let i=0;i<4;i++){await pg.clock.runFor(ms/4);await pg.waitForTimeout(90)}};
 pg.quem=(uid,nome)=>pg.evaluate(([u,n])=>{window.__quem={uid:u,displayName:n,email:u+'@exemplo.com'}},[uid,nome]);pg.t=()=>pg.innerText('#app');pg.h1=()=>pg.locator('#app h1').first().innerText();return pg}
const D=(n,de='2027-01-04')=>{const f={};let d=new Date(de+'T12:00');for(let k=1;k<=n;k++){while([0,6].includes(d.getDay()))d.setDate(d.getDate()+1);f['d'+String(k).padStart(3,'0')]=d.toLocaleDateString('sv');d.setDate(d.getDate()+1)}return f};

/* ---- dono ---- */
let p=await aparelho('2026-12-31T09:00:00'); await p.vai(); ok('entrada sem login',(await p.h1()).startsWith('Um ano para'));ok('sem abas antes de entrar',!(await p.isVisible('nav.tab')));await p.screenshot({path:'s-entrada.png',fullPage:true});
await p.click('[data-a=entrar]');await p.passa();ok('desistiu da janela',(await p.innerText('#erro')).includes('fechada'));
await p.quem('daruan','Daruan');await p.click('[data-a=entrar]');await p.passa();ok('entrou',(await p.h1())==='O modo de pensar de Cristo',await p.h1());ok('ainda sem Ajustes',!(await p.isVisible('nav.tab a[href="#ajustes"]')));
await p.vai('#dono');await p.passa();ok('virou dono',(await p.h1())==='Ajustes'&&await p.isVisible('nav.tab a[href="#ajustes"]'),await p.h1());ok('início do dono',raiz.segueme.pessoas.daruan.inicio==='2027-01-04');
await p.vai();ok('dono começa dia 4',(await p.h1()).includes('4 de janeiro'));await p.screenshot({path:'s-dono.png'});
await p.click('nav.tab a[href="#ajustes"]');await p.passa();await p.fill('#pedido','mais contexto histórico');await p.click('[data-a=pedir]');await p.passa();ok('pedido gravado',Object.values(raiz.segueme.pedidos||{})[0]?.texto==='mais contexto histórico');ok('pedido aparece',(await p.innerText('#peds')).includes('Aguardando'));
/* ---- outra pessoa ---- */
let q=await aparelho('2026-12-31T09:00:00'); await q.vai();await q.quem('bia','Bia Souza');await q.click('[data-a=entrar]');await q.passa();ok('outra pessoa começa hoje',(await q.h1())==='O modo de pensar de Cristo',await q.h1());ok('outra pessoa sem Ajustes',!(await q.isVisible('nav.tab a[href="#ajustes"]')));
await q.vai('#ajustes');ok('endereço direto não abre Ajustes',(await q.h1())!=='Ajustes',await q.h1());await q.vai('#dono');ok('não toma o lugar do dono',raiz.segueme.dono==='daruan'&&!(await q.isVisible('nav.tab a[href="#ajustes"]')));
await q.vai();await q.fill('#d001-r1','Segredo da Bia: tenho medo');await q.fill('#d001-prat','Lavar a louça');await q.passa(3000);ok('salvou',(await q.locator('.salvo').first().innerText())==='Salvo');
const cru=JSON.stringify(raiz.segueme.pessoas.bia);ok('no Firebase só texto cifrado',!cru.includes('Segredo')&&!cru.includes('louça')&&/"r1":"1\./.test(cru),cru.slice(0,150));ok('chave não vai ao Firebase',!cru.includes(JSON.parse(drives.bia[0].c).k));
await q.click('[data-a=concluir]');await q.passa();ok('concluiu',(await q.h1())==='Estudo de hoje concluído');await q.click('.row [data-a=modo]');await q.passa();ok('noite com a prática',(await q.t()).includes('Lavar a louça'));
await q.click('[data-a=ver] >> nth=0');await q.passa();await q.click('[data-a=fez][data-v=sim]');await q.click('[data-a=noite]');await q.passa(2500);ok('noite concluída',(await q.t()).includes('concluída'));
/* ---- segundo aparelho ---- */
let q2=await aparelho('2027-01-01T08:00:00');await q2.vai();await q2.quem('bia','Bia Souza');await q2.click('[data-a=entrar]');await q2.passa();ok('segundo aparelho segue no dia 2',(await q2.h1())==='A forma de servo',await q2.h1());await q2.vai('#anotacoes');ok('segundo aparelho lê as anotações',(await q2.t()).includes('Segredo da Bia'));ok('uma chave só',drives.bia.length===1);
await q2.vai('#conta');await q2.screenshot({path:'s-conta.png',fullPage:true});ok('conta',(await q2.t()).includes('Quem vê o quê'));
await q2.reload();await q2.passa();await q2.passa();ok('recarregar não pede login',(await q2.h1())==='Sua conta',await q2.h1());
/* ---- dono não lê ---- */
{const [s]=banco('GET','/segueme/pessoas/bia','tok-daruan');ok('dono não lê pelas regras',s===401);const [s2]=banco('GET','/segueme/pedidos',null);ok('pedidos abertos para a rotina',s2===200)}
/* ---- permissão negada ---- */
semEscopo.add('caio');let r=await aparelho('2027-01-05T08:00:00');await r.vai();await r.quem('caio','Caio');await r.click('[data-a=entrar]');await r.passa();ok('sem permissão explica',(await r.h1())==='Falta uma permissão');await r.click('[data-a=aqui]');await r.passa();ok('segue só no aparelho',(await r.t()).includes('só neste aparelho'));await r.fill('#d001-r1','nota local');await r.passa(2500);ok('nada no Firebase',!raiz.segueme.pessoas.caio.notas);
await r.reload();await r.passa();ok('nota local volta',(await r.inputValue('#d001-r1'))==='nota local');semEscopo.delete('caio');await r.quem('caio','Caio');await r.click('[data-a=liberar]');await r.passa(2500);ok('leva para a conta',!!raiz.segueme.pessoas.caio.notas?.d001?.r1&&(await r.inputValue('#d001-r1'))==='nota local');
/* ---- chave apagada ---- */
drives.caio=[];let r2=await aparelho('2027-01-05T09:00:00');await r2.vai();await r2.quem('caio','Caio');await r2.click('[data-a=entrar]');await r2.passa();ok('chave perdida avisa',(await r2.h1()).includes('não está mais'));ok('não cria outra sozinho',drives.caio.length===0);
await r.click('nav.tab a[href="#conta"]').catch(()=>{});await r.vai();await r.evaluate(()=>0);/* aparelho antigo devolve a chave */await r.quem('caio','Caio');await r.evaluate(async()=>{const c=await import('./conta.js');await c.preparar();await c.entrar()});ok('aparelho antigo devolve a chave',drives.caio.length===1);await r2.click('[data-a=entrar]');await r2.passa();ok('abre de novo',(await r2.inputValue('#d001-r1'))==='nota local');
/* ---- ritmo, espera e sábado ---- */
const fixo=(uid,o)=>{raiz.segueme.pessoas[uid]={...raiz.segueme.pessoas[uid],...o}};
fixo('bia',{inicio:'2026-12-31',progresso:{feitos:D(10,'2026-12-31')}});let s=await aparelho('2027-01-14T08:00:00');await s.vai();await s.quem('bia','Bia');await s.click('[data-a=entrar]');await s.passa();ok('mais rápida espera',(await s.h1()).includes('último estudo pronto'),await s.h1());ok('sem alerta de rotina para ela',!(await s.isVisible('.al')));
fixo('daruan',{progresso:{feitos:D(8)}});let t=await aparelho('2027-01-14T08:00:00');await t.vai();await t.quem('daruan','Daruan');await t.click('[data-a=entrar]');await t.passa(3000);ok('dono vê o alerta',(await t.innerText('#alertas')).includes('dia 11'));
await t.click('[data-a=concluir]');await t.passa(2500);ok('ritmo do dono',raiz.segueme.ritmo?.feitos===9,JSON.stringify(raiz.segueme.ritmo));
const sab=async(nome,ini,feitos,quando,esp,rev)=>{fixo('zeca',{inicio:ini,progresso:{feitos,...(rev?{revisoes:rev}:{})}});const z=await aparelho(quando);await z.vai();await z.quem('zeca','Zeca');await z.click('[data-a=entrar]');await z.passa();ok(nome,(await z.t()).includes(esp),(await z.h1()));ok(nome+': sem erros',!z.erros.length,z.erros.join());await z.context().close()};
raiz.segueme.pessoas.zeca={inicio:'2027-01-04'};
await sab('sábado com semana completa: revisão','2027-01-04',D(5),'2027-01-09T09:00:00','Suas anotações da semana');
await sab('sábado com dia perdido: recupera','2027-01-04',D(4),'2027-01-09T09:00:00','completar a semana');
await sab('começou na quinta: sábado livre','2027-01-07',D(2,'2027-01-07'),'2027-01-09T09:00:00','Sábado livre');
await sab('começou na quinta: revisão no 2º sábado','2027-01-07',D(7,'2027-01-07'),'2027-01-16T09:00:00','Suas anotações da semana');
await sab('sumiu a semana toda: recupera','2027-01-04',D(5),'2027-01-16T09:00:00','completar a semana',{s01:'2027-01-09'});
await sab('entrou no domingo: começa já','2027-01-10',{},'2027-01-10T09:00:00','O modo de pensar');
await sab('domingo livre','2027-01-04',D(5),'2027-01-10T09:00:00','Domingo é livre');
/* ---- internet cai, sair e apagar ---- */
let v=await aparelho('2027-01-04T08:00:00');await v.vai();await v.quem('lia','Lia');await v.click('[data-a=entrar]');await v.passa();fora=true;await v.fill('#d001-r2','sem rede');await v.passa(2500);ok('avisa que não salvou',(await v.locator('.salvo').first().innerText()).includes('guardado neste aparelho'));fora=false;await v.passa(12000);ok('reenvia sozinho',!!raiz.segueme.pessoas.lia.notas?.d001?.r2);
await v.vai('#conta');await v.click('[data-a=apagar]');ok('pede confirmação',!!raiz.segueme.pessoas.lia);await v.click('[data-a=apagar]');await v.passa(2500);ok('apagou tudo',!raiz.segueme.pessoas.lia);ok('voltou para a entrada',(await v.h1()).startsWith('Um ano para'),await v.h1());
const lado=await q.evaluate(()=>document.documentElement.scrollWidth-innerWidth);ok('sem rolagem lateral',lado<=0);
const w=await aparelho('2026-12-31T09:00:00',1200);await w.vai();await w.screenshot({path:'s-largo.png'});ok('erros de script',![p,q,q2,r,r2,s,t,v].some(x=>x.erros.length),[p,q,q2,r,r2,s,t,v].flatMap(x=>x.erros).join('|'));
console.log('negados pelas regras:',[...new Set(negados.map(x=>x.replace(/p\d{6,}/,'p#')))].join(' ; '));console.log(falhas,'falhas de',total);await b.close();
