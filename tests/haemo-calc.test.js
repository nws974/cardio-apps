const C=require(require('path').join(__dirname,'../src/haemo/calc.js'));const a=require('assert');
const i={w:80,h:180,sbp:90,dbp:60,hr:100,naRate:6,naMg:4,naMl:50,inoDrug:'dobutamin',inoRate:12,inoMg:250,inoMl:50,lac1:3.1,lac0:4.5,uMl:120,uH:3,
 cvp:12,svo2:52,sao2:95,hb:6.0,lvot:2.0,vti:12,pcwp:22,pasp:40,padp:24,trv:3.0};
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
near(C.derive({ivc:1.5,ivcCol:'gt50'}).cvp,3);near(C.derive({ivc:2.5,ivcCol:'lt50'}).cvp,15);near(C.derive({ivc:2.5,ivcCol:'gt50'}).cvp,8);a.equal(C.derive({ivc:2.5}).cvp,null);
// missing → null, never guessed
const e=C.derive({});for(const m of [...C.METRICS,...C.EXTRA]){const r=C.evaluate(m,{},e);a.equal(r.v,null,m.id);}
a.equal(C.parseNum('2,5'),2.5);a.equal(C.parseNum('abc'),null);a.equal(C.parseNum(''),null);
for(const m of [...C.METRICS,...C.EXTRA])console.log(m.id,C.fmt(get(m.id).v,m.dp),get(m.id).b?.s||'');
console.log('OK');
