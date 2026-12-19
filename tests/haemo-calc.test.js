const C=require(require('path').join(__dirname,'../src/haemo/calc.js'));const a=require('assert');
const i={w:80,h:180,sbp:90,dbp:60,hr:100,naRate:6,naMg:4,naMl:50,inoDrug:'dobutamin',inoRate:12,inoMg:250,inoMl:50,lac1:3.1,lac0:4.5,uMl:120,uH:3,
 cvp:12,svo2:52,sao2:95,hb:6.0,lvotMm:20,vti:12,pcwp:22,pasp:40,padp:24,trpg:36};
const d=C.derive(i);
const near=(x,y,t=0.01)=>a.ok(Math.abs(x-y)<t,`${x} vs ${y}`);
near(d.bsa,2.0);near(d.map,70);near(d.sv,Math.PI*12,0.01);near(d.co,Math.PI*12*100/1000);near(d.ci,d.co/2);near(d.mpap,29.333);
const get=id=>C.evaluate([...C.METRICS,...C.EXTRA].find(m=>m.id==id),i,d);
near(get('na').v,6*80/60/80); // 80 µg/mL*6/60/80=0.1
near(get('ino').v,12*5000/60/80); // 12.5
console.log('ino band',get('ino').b.s);
near(get('diuh').v,40);near(get('diukg').v,0.5);console.log('diukg band',get('diukg').b.s);
near(get('svr').v,80*(70-12)/d.co,0.5);near(get('cpo').v,70*d.co/451);near(get('papi').v,16/12);
near(get('pvr').v,(29.333-22)/d.co);near(get('rapcwp').v,12/22);near(get('spap').v,48);near(get('o2er').v,(95-52)/95*100);
// Fick: VO2 250; avd=1.34*9.666*(43)/100=5.5695 ; CO=250/55.695=4.489
const i2={w:80,h:180,hb:6,sao2:95,svo2:52};const d2=C.derive(i2);near(d2.co,250/(1.34*6*1.611*43/100*10));console.log('fick src',d2.coSrc);
// IVC estimate
near(C.derive({ivcMm:15,ivcCol:'gt50'}).cvp,3);near(C.derive({ivcMm:25,ivcCol:'lt50'}).cvp,15);near(C.derive({ivcMm:25,ivcCol:'gt50'}).cvp,8);near(C.derive({ivcMm:21,ivcCol:'gt50'}).cvp,3);a.equal(C.derive({ivcMm:25}).cvp,null);
// missing → null, never guessed
const e=C.derive({});for(const m of [...C.METRICS,...C.EXTRA]){const r=C.evaluate(m,{},e);a.equal(r.v,null,m.id);}
a.equal(C.parseNum('2,5'),2.5);a.equal(C.parseNum('abc'),null);a.equal(C.parseNum(''),null);
for(const m of [...C.METRICS,...C.EXTRA])console.log(m.id,C.fmt(get(m.id).v,m.dp),get(m.id).b?.s||'');
console.log('OK');
// support state and CI bands, unknown dose
const ci=C.METRICS.find(m=>m.id==='ci');const base={w:80,h:180,co:4.0}; // CI 2.0
a.equal(C.evaluate(ci,{...base,naOn:'nej',inoDrug:'ingen'},C.derive({...base,naOn:'nej',inoDrug:'ingen'})).b.s,'low');
a.equal(C.evaluate(ci,{...base,naOn:'ja'},C.derive({...base,naOn:'ja'})).b.s,'crit');
const na=C.METRICS.find(m=>m.id==='na');a.equal(C.evaluate(na,{naOn:'ja'},C.derive({naOn:'ja'})).txt,'kører, dosis ukendt');
const ino=C.METRICS.find(m=>m.id==='ino');a.equal(C.evaluate(ino,{inoDrug:'milrinon'},C.derive({inoDrug:'milrinon'})).txt,'kører, dosis ukendt');
// advice appears only when off, and always cites NBV
const adv=Object.entries(C.ADVICE);for(const[id]of adv){const m=[...C.METRICS,...C.EXTRA,...C.WALKX].find(x=>x.id===id);a.ok(m,'advice for unknown metric '+id)}
const hi={...i,cvp:16};a.match(C.evaluate(C.METRICS.find(m=>m.id==='cvp'),hi,C.derive(hi)).adv.src,/NBV 4\.5\.4/);
const okv={w:80,h:180,cvp:4,hr:80,sbp:120,dbp:70,co:5.5};a.equal(C.evaluate(C.METRICS.find(m=>m.id==='cvp'),okv,C.derive(okv)).adv,null);
for(const m of [...C.METRICS,...C.EXTRA,...C.WALKX]){const r=C.evaluate(m,i,d);if(r.adv){a.match(r.adv.src,/NBV|ESC/,m.id);a.ok(r.adv.h&&r.adv.b.length,m.id)}}
console.log('OK3');
{ // CI advice with inotropi: unknown dose -> optitrér; low dose -> kan øges; top of range -> MCS only
  const M = C.METRICS.find(m => m.id === 'ci');
  const base = { w: 80, h: 180, hr: 90, co: 3.0, lac1: 4, inoDrug: 'dobutamin' };
  const adv = (x) => { const r = C.evaluate(M, { ...base, ...x }, C.derive({ ...base, ...x })).adv; return r.h + ': ' + r.b.join('; '); };
  a.match(adv({}), /På dobutamin, dosis ukendt: tjek den\. NBV-interval for dobutamin: 2–10/);
  a.match(adv({ inoRate: 4, inoMg: 250, inoMl: 50 }), /Dobutamin 4,2 µg\/kg\/min: dosis kan øges/);
  a.match(adv({ inoRate: 10, inoMg: 500, inoMl: 50 }), /toppen af NBV-intervallet/);
  const na = C.evaluate(C.METRICS.find(m => m.id === 'na'), { w: 80, naMg: 4, naMl: 50 }, C.derive({ w: 80, naMg: 4, naMl: 50 }));
  a.equal(na.note, 'Blandingen er 80 µg/mL. Ved 80 kg svarer NBV-intervallet 0,01–0,5 µg/kg/min til 0,6–30 mL/t.');
  const L = C.METRICS.find(m => m.id === 'lac'), lt = C.evaluate(L, { lac0: 10, lac1: 5 }, C.derive({ lac0: 10, lac1: 5 })).trend;
  a.equal(lt.dir, 'down'); a.equal(Math.round(lt.pct), -50);
  console.log('OK4');
}
{ // echo: TAPSE and LVEF judged; findings carry a source wherever they give a tip
  const T = C.EXTRA.find(m => m.id === 'tapse'), E = C.EXTRA.find(m => m.id === 'lvef');
  a.equal(C.evaluate(T, { tapse: 14 }, C.derive({ tapse: 14 })).b.s, 'low');
  a.equal(C.evaluate(E, { lvef: 25 }, C.derive({ lvef: 25 })).b.s, 'crit');
  a.equal(C.evaluate(E, { lvef: 40 }, C.derive({ lvef: 40 })).b.s, 'low');
  a.equal(C.evaluate(E, { lvef: 55 }, C.derive({ lvef: 55 })).b.s, 'norm');
  a.equal(C.clean({ tapse: 1.8 }).i.tapse, null);
  for (const f of C.FINDINGS) if (f.adv) a.match(C.findAdv(f, {}, C.derive({})).src, /ESC|NBV/);
  console.log('OK5');
}
{ // dose typed straight from Epic wins over the pump; disagreement is flagged
  const NA = C.METRICS.find(m => m.id === 'na'), INOm = C.METRICS.find(m => m.id === 'ino');
  const e = (m, x) => C.evaluate(m, x, C.derive(x));
  const na = e(NA, { naDose: 1.528 });
  a.equal(na.v, 1.528); a.equal(na.srcTag, 'Epic'); a.equal(na.b.s, 'high');
  a.equal(C.derive({ naDose: 0.1 }).naOn, true);
  const mi = e(INOm, { inoDrug: 'milrinon', inoDose: 0.38 });
  a.equal(mi.v, 0.38); a.equal(mi.b.s, 'high');
  const both = e(NA, { w: 80, naDose: 0.1, naRate: 12, naMg: 4, naMl: 50 });
  a.match(both.note, /Pumpen giver 0,2 µg\/kg\/min/);
  a.equal(C.derive({ inoDose: 3 }).inoOn, true);
  console.log('OK6');
}
{ // high NA: tip depends on CI/SVR
  const NA = C.METRICS.find(m => m.id === 'na');
  const t = (x) => { const r = C.evaluate(NA, x, C.derive(x)).adv; return r ? r.b.join(' | ') : null; };
  a.equal(t({ naDose: 0.3 }), null);
  a.match(t({ naDose: 0.8 }), /mål CO/);
  a.match(t({ naDose: 0.8, w: 80, h: 180, co: 3, mapd: 60, cvp: 10 }), /kardiogen komponent\. NA alene/);
  a.match(t({ naDose: 0.8, w: 80, h: 180, co: 8, mapd: 60, cvp: 8 }), /vasoplegi/);
  console.log('OK7');
}
{ // explicit "nej"/"ingen" wins over leftover dose fields (stale "trods NA" bug)
  const NA = C.METRICS.find(m => m.id === 'na'), MAP = [...C.METRICS, ...C.EXTRA].find(m => m.id === 'map'), INOm = C.METRICS.find(m => m.id === 'ino');
  const x = { w: 80, h: 180, sbp: 85, dbp: 55, naOn: 'nej', naDose: 0.3, naRate: 5, naMg: 4, naMl: 50 };
  const d = C.derive(x);
  a.equal(d.naOn, false);
  const na = C.evaluate(NA, x, d); a.equal(na.v, null); a.equal(na.txt, 'ingen'); a.match(na.note, /tæller ikke/);
  const hit = (r) => r.b.filter((_, k) => r.hit[k]).join(' | ');
  a.match(hit(C.evaluate(MAP, x, d).adv), /Ingen NA: start noradrenalin/);
  a.match(hit(C.evaluate(MAP, { ...x, naOn: 'ja' }, C.derive({ ...x, naOn: 'ja' })).adv), /^$/); // NA on, perfusion unknown: no branch yet
  a.match(hit(C.evaluate(MAP, { ...x, naOn: 'ja', lac1: 1.2 }, C.derive({ ...x, naOn: 'ja', lac1: 1.2 })).adv), /NA kører, ingen hypoperfusion: øg NA/);
  a.match(hit(C.evaluate(MAP, { ...x, naOn: 'ja', lac1: 5 }, C.derive({ ...x, naOn: 'ja', lac1: 5 })).adv), /Hypoperfusion: NA sammen med inotropi/);
  const y = { inoDrug: 'ingen', inoDose: 3, inoRate: 5 };
  a.equal(C.derive(y).inoOn, false);
  a.match(C.evaluate(INOm, y, C.derive(y)).note, /tæller ikke/);
  a.equal(C.derive({ ...x, ...y }).support, false);
  console.log('OK8');
}
{ // tips are fixed trees: same branches whatever else is typed; only the highlight moves
  const all = [...C.METRICS, ...C.EXTRA, ...C.WALKX];
  const CI = all.find(m => m.id === 'ci'), NA = all.find(m => m.id === 'na');
  const e = (m, x) => C.evaluate(m, x, C.derive(x)).adv;
  const a1 = e(CI, { w: 80, h: 180, co: 3 }), a2 = e(CI, { w: 80, h: 180, co: 3, lac1: 5, cvp: 8, pcwp: 12, sbp: 85 });
  a.equal(a1.b.length, a2.b.length);
  a.equal(a1.hit.filter(Boolean).length, 0);
  a.deepEqual(a2.b.filter((_, k) => a2.hit[k]).map(t => t.split(':')[0]), ['CVP ≤12 og ingen lungestase', 'Hypoperfusion', 'BT sys under 90']);
  const n = e(NA, { naDose: 0.8 }); a.match(n.b[n.hit.indexOf(true)], /CO ikke målt/);
  const v = e(NA, { naDose: 0.8, w: 80, h: 180, co: 8, mapd: 60, cvp: 8 }); a.match(v.b.filter((_, k) => v.hit[k]).join(), /vasoplegi/);
  for (const m of all) { const r = C.evaluate(m, {}, C.derive({})); a.ok(!r.adv || r.adv.hit.every(h => !h), m.id); }
  console.log('OK9');
}
{ // overall assessment uses all values; steps follow NBV order and stop at 4
  const r = (x) => C.assess(x, C.derive(x));
  const e = r({});
  a.equal(e.steps.length, 0); a.ok(e.rows.every(x => x[2] === ''));
  const k = r({ w: 80, h: 180, sbp: 85, dbp: 55, hr: 95, naOn: 'ja', naDose: 0.3, inoDrug: 'dobutamin', inoDose: 3, uMl: 20, uH: 1, lac0: 10, lac1: 5, cvp: 14, svo2: 50, lvotMm: 21, vti: 12, tapse: 14, lvef: 25, pcwp: 24 });
  a.match(k.rows[0][1], /^Kold og våd/); a.match(k.rows[1][1], /^Biventrikulært/); a.match(k.rows[3][1], /bedring/);
  a.equal(k.steps[0], 'Øg NA til MAP >65'); a.ok(k.steps.length <= 4);
  const v = r({ w: 80, h: 180, sbp: 80, dbp: 45, naDose: 0.8, co: 8, cvp: 8, lac1: 4, pcwp: 10 });
  a.match(v.rows[2][1], /^Vasoplegi/); a.match(v.steps[0], /vasopressin/);
  const f = r({ w: 80, h: 180, co: 3, cvp: 6, pcwp: 10, lac1: 3.5, sbp: 95, dbp: 60 });
  a.deepEqual(f.steps.map(s => s.split(/[ :;]/)[0]), ['Væskebolus', 'Start', 'Drøft']);
  console.log('OK10');
}
{ // bedside signs: B-lines -> våd, cool/mottled skin -> kold
  const r = (x) => C.assess(x, C.derive(x)).rows[0][1];
  a.match(r({ cBlines: true, cCold: true }), /^Kold og våd \(kølig\/marmoreret hud, B-linjer bilateralt\)/);
  a.match(r({ cBlines: true, lac1: 1.1 }), /^Varm og våd/);
  a.equal(C.derive({ cCold: true }).hypoperf, true);
  const CI = C.METRICS.find(m => m.id === 'ci'), x = { w: 80, h: 180, co: 3, cvp: 6, cBlines: true }, ad = C.evaluate(CI, x, C.derive(x)).adv;
  a.equal(ad.hit[ad.b.findIndex(t => /væskebolus/.test(t))], false);
  a.equal(C.SIGNS.length, 2);
  console.log('OK11');
}
{ // valve findings and suspected PE give a tip and a first step
  const r = (x) => C.assess(x, C.derive(x));
  a.equal(r({ fAS: true }).steps[0], 'Svær AS: drøft akut/subakut intervention med invasivt center');
  const le = { fLE: true, sbp: 80, dbp: 50, lac1: 5 };
  a.match(r(le).steps[0], /^Mistanke om højrisiko-LE: trombolyse og UFH/);
  a.match(r(le).rows[1][1], /^RV-domineret \(akut RV-belastning\)/);
  const f = C.FINDINGS.find(x => x.id === 'fLE'), st = C.findAdv(f, { sbp: 120, lac1: 1 }, C.derive({ sbp: 120, lac1: 1 }));
  a.match(st.b[st.hit.indexOf(true)], /^Uden shock/);
  for (const x of C.FINDINGS) a.ok(C.findAdv(x, {}, C.derive({})), x.id + ' has a tip');
  console.log('OK12');
}
{ // refractory cardiogenic shock: escalation is not pushed out by the 4-step cap
  const x = { w: 60, h: 160, sbp: 65, dbp: 50, hr: 130, naDose: 1.53, inoDrug: 'milrinon', inoDose: 0.38, uMl: 20, uH: 1, lac0: 6, lac1: 3, svo2: 45, sao2: 92, hb: 6,
    ivcMm: 30, ivcCol: 'lt50', ee: 25, lvotMm: 20, vti: 6, trpg: 40, tapse: 10, lvef: 10, fMI: true };
  const r = C.assess(x, C.derive(x));
  a.equal(r.steps[0], 'Svær MI: drøft akut/subakut intervention med invasivt center');
  a.match(r.steps[1], /^Refraktært kardiogent shock \(CI 1,5; NA over NBV-interval, milrinon i toppen af NBV-intervallet, CPO 0,30\): drøft MCS/);
  a.ok(!r.steps.some(t => /^Øg NA/.test(t)));
  const MAP = [...C.METRICS, ...C.EXTRA].find(m => m.id === 'map'), ad = C.evaluate(MAP, x, C.derive(x)).adv;
  a.match(ad.b.filter((_, k) => ad.hit[k]).join(' | '), /refraktært kardiogent shock/);
  console.log('OK13');
}
{ // at the top of the NBV range, the product-summary room is named (milrinon 0,75; dobutamin 40)
  const x = { w: 60, h: 160, sbp: 65, dbp: 50, naDose: 1.53, inoDrug: 'milrinon', inoDose: 0.38, lac1: 3, lvotMm: 20, vti: 6, hr: 130 };
  a.match(C.assess(x, C.derive(x)).steps[0], /Indtil da kan milrinon øges ud over NBV \(produktresumé op til 0,75 µg\/kg\/min\)$/);
  const CI = C.METRICS.find(m => m.id === 'ci'), ad = C.evaluate(CI, x, C.derive(x)).adv;
  a.match(ad.b.filter((_, k) => ad.hit[k]).join(' | '), /Produktresuméet tillader op til 0,75/);
  const y = { ...x, inoDrug: 'levosimendan', inoDose: 0.2 };
  a.doesNotMatch(C.assess(y, C.derive(y)).steps[0], /Indtil da/);
  console.log('OK14');
}
