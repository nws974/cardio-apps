const C=require(require('path').join(__dirname,'../src/haemo/calc.js'));const a=require('assert');
let r=C.clean({lvotMm:2.1,hb:7.5,w:80,sbp:90,dbp:95,trpg:3,h:1.8,svo2:96,sao2:95});
console.log(r.warn);a.equal(r.i.lvotMm,null);a.equal(r.i.hb,7.5);a.equal(r.i.sbp,null);a.equal(r.i.trpg,null);a.equal(r.i.h,null);
r=C.clean({hb:120});a.equal(r.i.hb,null);console.log(r.warn.hb);
r=C.clean({cvp:6});const d=C.derive(r.i);const m=C.METRICS.find(x=>x.id=='cvp');console.log('cvp6',C.evaluate(m,r.i,d).b.s);
console.log('OK2');
