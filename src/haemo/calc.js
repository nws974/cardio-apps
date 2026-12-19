// Pure calculation layer. Every metric: formula + normal range + source.
// Input object i: numbers or null (never guessed).
const S = {
  nbv4: 'DCS NBV 2026 kap. 4 Akut hjertesvigt',
  nbv42: 'DCS NBV 2026 kap. 4, Tabel 4.2 (infusionshastighed)',
  edw: 'Edwards Lifesciences, Normal Hemodynamic Parameters and Lab Values (EU)',
  fowler: 'Fowler, Cardiac Diagnosis and Treatment 1980 (via MSD Manual, Normal Pressures in the Heart)',
  ase15: 'ASE/EACVI chamber quantification 2015 (Lang et al.), RAP fra VCI',
  ase16: 'ASE/EACVI diastolisk funktion 2016 (Nagueh et al.)',
  ase02: 'ASE Doppler quantification 2002 (Quiñones et al.)',
  ph22: 'ESC/ERS 2022 pulmonal hypertension guideline',
  fincke: 'Fincke et al., JACC 2004 (SHOCK registry), CPO ≤0,53 W stærkeste mortalitetsprædiktor',
  korab: 'Korabathina et al., CCI 2012 (PAPi <0,9 ved RV-AMI)',
  kang: 'Kang et al., J Heart Lung Transplant 2016 (PAPi <1,85 efter LVAD)',
  shock: 'SHOCK trial definition (Hochman 1999): CI ≤2,2 på støtte / ≤1,8 uden, PCWP ≥15',
  kdigo: 'KDIGO AKI 2012 (oliguri <0,5 mL/kg/t)',
  lopez: 'Lopez-Sendon et al., Circulation 1981 (RA/PCWP ≥0,8 ved RV-infarkt)',
  kormos: 'Kormos et al., JTCVS 2010 (CVP/PCWP >0,63 → RV-svigt efter LVAD)',
  rudski: 'ASE RH guideline 2010 (Rudski et al.), sPAP = 4v² + RAP',
};

const ok = (...a) => a.every(x => typeof x === 'number' && isFinite(x));
const r = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

// Derived base quantities, each with a source label for the SP "(kilde)" convention
function derive(i) {
  const d = {};
  d.bsa = ok(i.w, i.h) && i.w > 0 && i.h > 0 ? Math.sqrt(i.w * i.h / 3600) : null; // Mosteller
  d.map = ok(i.mapd) ? i.mapd : ok(i.sbp, i.dbp) ? i.dbp + (i.sbp - i.dbp) / 3 : null;
  d.mapSrc = ok(i.mapd) ? 'målt' : d.map != null ? 'beregnet fra BT' : null;
  // CVP: direct (CVK) > VCI estimate (TTE)
  if (ok(i.cvp)) { d.cvp = i.cvp; d.cvpSrc = i.cvpSrc || 'CVK'; }
  else if (ok(i.ivc) && (i.ivcCol === 'gt50' || i.ivcCol === 'lt50')) {
    const small = i.ivc <= 2.1, col = i.ivcCol === 'gt50';
    d.cvp = small && col ? 3 : !small && !col ? 15 : 8; // ASE 2015
    d.cvpRange = small && col ? '0–5' : !small && !col ? '10–20' : '5–10';
    d.cvpSrc = 'TTE';
  } else d.cvp = null;
  // SV/CO from echo
  if (ok(i.lvot, i.vti) && i.lvot > 0) {
    d.sv = Math.PI * (i.lvot / 2) ** 2 * i.vti; // mL (cm³)
    d.coTTE = ok(i.hr) ? d.sv * i.hr / 1000 : null;
  }
  // Fick estimate: VO2 assumed 125 mL/min/m², Hb mmol/L → g/dL ×1.611
  if (ok(i.hb, i.sao2, i.svo2) && d.bsa && i.sao2 > i.svo2) {
    const hbg = i.hb * 1.611;
    const avd = 1.34 * hbg * (i.sao2 - i.svo2) / 100; // mL O2/dL
    d.coFick = (125 * d.bsa) / (avd * 10);
  }
  // CO priority: measured (PAK/termodilution) > TTE > Fick estimate
  if (ok(i.co)) { d.co = i.co; d.coSrc = i.coSrc || 'PAK'; }
  else if (d.coTTE != null) { d.co = d.coTTE; d.coSrc = 'TTE'; }
  else if (d.coFick != null) { d.co = d.coFick; d.coSrc = 'Fick est.'; }
  else d.co = null;
  d.ci = d.co != null && d.bsa ? d.co / d.bsa : null;
  if (d.sv == null && d.co != null && ok(i.hr) && i.hr > 0) { d.sv = d.co * 1000 / i.hr; d.svSrc = d.coSrc; }
  else if (d.sv != null) d.svSrc = 'TTE';
  d.svi = d.sv != null && d.bsa ? d.sv / d.bsa : null;
  d.mpap = ok(i.mpapd) ? i.mpapd : ok(i.pasp, i.padp) ? i.padp + (i.pasp - i.padp) / 3 : null;
  return d;
}

const dose = (rate, mg, ml, w) => ok(rate, mg, ml, w) && ml > 0 && w > 0 ? rate * (mg * 1000 / ml) / 60 / w : null;

const INO = {
  dobutamin: { n: 'Dobutamin', lo: 2, hi: 10 },
  milrinon: { n: 'Milrinon', lo: 0.2, hi: 0.375 },
  levosimendan: { n: 'Levosimendan', lo: 0.05, hi: 0.2 },
  adrenalin: { n: 'Adrenalin', lo: 0.01, hi: 0.5 },
  dopamin: { n: 'Dopamin', lo: 2, hi: 10 },
};

// bands: ascending [{lt, s, t}], last one without lt. s: low|norm|high|crit
function band(v, bands) {
  for (const b of bands) if (b.lt == null || v < b.lt) return b;
}

// Metric list in SmartPhrase order. need: input names shown when missing.
const METRICS = [
  { id: 'na', sec: 'pressor', name: 'Noradrenalin', unit: 'µg/kg/min', dp: 2,
    need: 'hastighed, mg, mL, vægt',
    calc: (i) => ({ v: dose(i.naRate, i.naMg, i.naMl, i.w) }),
    normal: 'NBV-interval 0,01–0,50',
    bands: [{ lt: 0.01, s: 'low', t: 'Under NBV-interval' }, { lt: 0.5000001, s: 'norm', t: 'Inden for NBV-interval' }, { s: 'high', t: 'Over NBV-interval: refraktær vasoplegi/shock? Overvej årsag, MCS, vasopressin' }],
    f: 'mL/t × (mg × 1000 / mL) / 60 / kg', src: S.nbv42 },
  { id: 'ino', sec: 'pressor', name: 'Inotropi', unit: 'µg/kg/min', dp: 3, trim: true,
    need: 'stof, hastighed, mg, mL, vægt',
    calc: (i) => { const g = INO[i.inoDrug]; const v = g ? dose(i.inoRate, i.inoMg, i.inoMl, i.w) : null; return { v, label: g ? g.n : null }; },
    normalFn: (i) => { const g = INO[i.inoDrug]; return g ? `NBV-interval ${fmt(g.lo, 3, true)}–${fmt(g.hi, 3, true)}` : 'vælg stof'; },
    bandsFn: (i) => { const g = INO[i.inoDrug]; return g ? [{ lt: g.lo, s: 'low', t: 'Under NBV-interval' }, { lt: g.hi + 1e-9, s: 'norm', t: 'Inden for NBV-interval' }, { s: 'high', t: 'Over NBV-interval: øget arytmirisiko og O₂-forbrug' }] : null; },
    f: 'mL/t × (mg × 1000 / mL) / 60 / kg', src: S.nbv42 },
  { id: 'lac', sec: 'lac', name: 'Laktat', unit: 'mmol/L', dp: 1, need: 'laktat',
    calc: (i) => {
      const v = ok(i.lac1) ? i.lac1 : null;
      let note = null;
      if (v != null && ok(i.lac0) && i.lac0 > 0) {
        const c = (i.lac0 - v) / i.lac0 * 100;
        note = `${fmt(i.lac0, 1)} → ${fmt(v, 1)}: ${c >= 0 ? 'fald' : 'stigning'} ${fmt(Math.abs(c), 0)} %`;
      }
      return { v, note };
    },
    normal: '<2,0 (NBV-mål); >2,5 ved kardiogent shock',
    bands: [{ lt: 2, s: 'norm', t: 'Normal / NBV-mål nået' }, { lt: 2.5, s: 'high', t: 'Let forhøjet' }, { s: 'crit', t: 'Hypoperfusion / anaerob metabolisme (også adrenalin, leversvigt, sepsis)' }],
    f: 'Ændring = (forrige − nyeste) / forrige', src: S.nbv4 + ' (4.3, 4.5.3)' },
  { id: 'diuh', sec: 'diu', name: 'Diurese', unit: 'mL/t', dp: 0, need: 'mL og timer',
    calc: (i) => ({ v: ok(i.uMl, i.uH) && i.uH > 0 ? i.uMl / i.uH : null }),
    normal: '≥100 mL/t (NBV-mål)',
    bands: [{ lt: 100, s: 'low', t: 'Under NBV-mål ≥100 mL/t' }, { s: 'norm', t: 'NBV-mål nået' }],
    f: 'mL / timer', src: S.nbv4 + ' (4.5.3 Behandlingsmål)' },
  { id: 'diukg', sec: 'diu', name: 'Diurese pr. kg', unit: 'mL/kg/t', dp: 2, need: 'mL, timer, vægt',
    calc: (i) => ({ v: ok(i.uMl, i.uH, i.w) && i.uH > 0 && i.w > 0 ? i.uMl / i.uH / i.w : null }),
    normal: 'mål 0,5–1 (NBV); oliguri <0,5',
    bands: [{ lt: 0.5, s: 'low', t: 'Oliguri: nedsat nyreperfusion / AKI' }, { s: 'norm', t: 'NBV-mål nået' }],
    f: 'mL / timer / kg', src: S.nbv4 + '; ' + S.kdigo },
  { id: 'cvp', sec: 'cvp', name: 'CVP', unit: 'mmHg', dp: 0, need: 'CVP eller VCI + kollaps',
    calc: (i, d) => ({ v: d.cvp, srcTag: d.cvpSrc, note: d.cvpRange ? `VCI-estimat, interval ${d.cvpRange} mmHg. Upålidelig ved overtryksventilation (NBV).` : null }),
    normal: '2–6 (Edwards); NBV: >12–15 betydeligt forhøjet',
    bands: [{ lt: 0, s: 'low', t: 'Lav: lavt preload / hypovolæmi mulig' }, { lt: 6.0001, s: 'norm', t: 'Normal. Udelukker ikke hypovolæmi og forudsiger ikke væskerespons' }, { lt: 12.0001, s: 'high', t: 'Forhøjet: volumen, RV-dysfunktion, TI, tamponade, PEEP' }, { s: 'crit', t: 'Betydeligt forhøjet: undgå mere volumen, overvej diuretika (NBV 4.5.4)' }],
    f: 'Målt (CVK) eller VCI: ≤2,1 cm & >50 % kollaps → 3; >2,1 cm & <50 % → 15; ellers 8', src: S.edw + '; ' + S.ase15 + '; ' + S.nbv4 + ' (4.5.4)' },
  { id: 'svo2', sec: 'svo2', name: 'ScvO₂ / SvO₂', unit: '%', dp: 0, need: 'ScvO₂/SvO₂',
    calc: (i) => ({ v: ok(i.svo2) ? i.svo2 : null, srcTag: i.svo2Src }),
    normal: 'SvO₂ 60–80, ScvO₂ ~70; NBV-mål >55',
    bands: [{ lt: 55, s: 'crit', t: 'Under NBV-mål: DO₂ utilstrækkelig (lav CO, Hb eller SaO₂) eller høj VO₂' }, { lt: 60, s: 'low', t: 'Lav: øget O₂-ekstraktion, typisk lav CO' }, { lt: 80.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Høj: lav ekstraktion (sepsis, shunt), høj CO, eller kateterplacering' }],
    f: 'Målt. ScvO₂ ligger normalt lidt over SvO₂, i shock kan det vende', src: S.edw + '; ' + S.nbv4 + ' (4.5.3)' },
  { id: 'co', sec: 'co', name: 'CO', unit: 'L/min', dp: 1, need: 'CO, eller LVOT + VTI + puls, eller Hb + SaO₂ + SvO₂ + vægt/højde',
    calc: (i, d) => {
      const alt = [];
      if (d.coSrc !== 'TTE' && d.coTTE != null) alt.push(`TTE ${fmt(d.coTTE, 1)}`);
      if (d.coSrc !== 'Fick est.' && d.coFick != null) alt.push(`Fick est. ${fmt(d.coFick, 1)}`);
      let note = alt.length ? 'Også: ' + alt.join(', ') + ' L/min' : null;
      if (d.coSrc === 'Fick est.') note = 'Antaget VO₂ 125 mL/min/m², ScvO₂ brugt som SvO₂: grovt estimat (±25 %+)';
      return { v: d.co, srcTag: d.coSrc, note };
    },
    normal: '4,0–8,0',
    bands: [{ lt: 4, s: 'low', t: 'Lav: pumpesvigt, lavt preload, brady/takyarytmi, obstruktion' }, { lt: 8.0001, s: 'norm', t: 'Normal (vurdér altid indekseret, CI)' }, { s: 'high', t: 'Høj: sepsis/vasodilatation, anæmi, shunt, tyreotoksikose' }],
    f: 'TTE: π·(LVOT/2)² × VTI × puls / 1000. Fick: VO₂ / (1,34 × Hb[g/dL] × (SaO₂ − SvO₂) × 10), Hb g/dL = mmol/L × 1,611', src: S.edw + '; ' + S.ase02 },
  { id: 'ci', sec: 'co', name: 'CI', unit: 'L/min/m²', dp: 1, need: 'CO + vægt + højde',
    calc: (i, d) => ({ v: d.ci, srcTag: d.coSrc }),
    normal: '2,5–4,0; shock ≤2,2 (på støtte) / ≤1,8 (uden)',
    bands: [{ lt: 1.8, s: 'crit', t: 'Svært nedsat: shock-niveau selv uden støtte' }, { lt: 2.2000001, s: 'crit', t: 'Shock-niveau (SHOCK-definition ≤2,2 på støtte)' }, { lt: 2.5, s: 'low', t: 'Lavt' }, { lt: 4.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Hyperdynamisk: sepsis, anæmi, shunt' }],
    f: 'CO / BSA (Mosteller: √(cm × kg / 3600))', src: S.edw + '; ' + S.shock },
  { id: 'pcwp', sec: 'pcwp', name: 'PCWP', unit: 'mmHg', dp: 0, need: 'PCWP (PAK) — eller se E/e′',
    calc: (i) => ({ v: ok(i.pcwp) ? i.pcwp : null, srcTag: 'PAK' }),
    normal: '6–12; >15 post-kapillær (ESC/ERS)',
    bands: [{ lt: 6, s: 'low', t: 'Lav: lavt LV-preload / hypovolæmi' }, { lt: 12.0001, s: 'norm', t: 'Normal' }, { lt: 15.0001, s: 'high', t: 'Let forhøjet' }, { s: 'crit', t: 'Forhøjet LA-tryk: LV-svigt, MI/MS, volumen. >18 ≈ lungestase' }],
    f: 'Målt med PAK', src: S.edw + '; ' + S.ph22 },
  { id: 'ee', sec: 'pcwp', name: 'E/e′ (gns.)', unit: '', dp: 1, need: 'E/e′',
    calc: (i) => ({ v: ok(i.ee) ? i.ee : null, srcTag: 'TTE' }),
    normal: '≤14 (estimeret LAP normal)',
    bands: [{ lt: 14.0001, s: 'norm', t: 'Ikke tegn på forhøjet LAP (alene)' }, { s: 'high', t: '>14: forhøjet LA-tryk sandsynligt. Ingen PCWP-tal angives (upræcist)' }],
    f: 'Gennemsnit af septal og lateral e′. Bruges i ASE-algoritmen med TR-hastighed og LAVI', src: S.ase16 },
  { id: 'svr', sec: 'svr', name: 'SVR', unit: 'dyn·s·cm⁻⁵', dp: 0, need: 'MAP, CVP, CO',
    calc: (i, d) => ({ v: ok(d.map, d.cvp, d.co) && d.co > 0 ? 80 * (d.map - d.cvp) / d.co : null, note: ok(d.map, d.cvp, d.co) && d.co > 0 ? `${fmt((d.map - d.cvp) / d.co, 1)} WU · CO fra ${d.coSrc}, CVP fra ${d.cvpSrc}` : null }),
    normal: '800–1200',
    bands: [{ lt: 800, s: 'low', t: 'Lav: vasodilatation (sepsis, SIRS, anafylaksi, inodilatator)' }, { lt: 1200.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Høj: vasokonstriktion (kompensation for lav CO, vasopressor)' }],
    f: '80 × (MAP − CVP) / CO', src: S.edw },
  { id: 'cpo', sec: 'cpo', name: 'CPO', unit: 'W', dp: 2, need: 'MAP + CO',
    calc: (i, d) => ({ v: ok(d.map, d.co) ? d.map * d.co / 451 : null }),
    normal: '~1 W i hvile; <0,6 høj mortalitet',
    bands: [{ lt: 0.6, s: 'crit', t: 'Kritisk lav pumpeeffekt: høj mortalitet i kardiogent shock' }, { lt: 0.8, s: 'low', t: 'Nedsat' }, { s: 'norm', t: 'Acceptabel' }],
    f: 'MAP × CO / 451', src: S.fincke },
  { id: 'papi', sec: 'papi', name: 'PAPi', unit: '', dp: 2, need: 'PA sys, PA dia, CVP',
    calc: (i, d) => ({ v: ok(i.pasp, i.padp, d.cvp) && d.cvp > 0 ? (i.pasp - i.padp) / d.cvp : null, note: d.cvpSrc === 'TTE' ? 'OBS: CVP er VCI-estimat, PAPi kræver målt RAP' : null }),
    normal: 'rask typisk >2; <0,9 RV-svigt (RV-AMI)',
    bands: [{ lt: 0.9, s: 'crit', t: 'RV-svigt: høj risiko (RV-AMI)' }, { lt: 1.85, s: 'low', t: 'Nedsat: risiko for RV-svigt (efter LVAD)' }, { s: 'norm', t: 'Ikke tegn på RV-svigt' }],
    f: '(PA sys − PA dia) / RAP', src: S.korab + '; ' + S.kang },
];

// Extra values outside the SmartPhrase, still with normals
const EXTRA = [
  { id: 'map', name: 'MAP', unit: 'mmHg', dp: 0, need: 'MAP eller sys/dia',
    calc: (i, d) => ({ v: d.map, srcTag: d.mapSrc }), normal: '70–105; NBV-mål typisk >65',
    bands: [{ lt: 65, s: 'crit', t: 'Under NBV-mål: perfusionstryk utilstrækkeligt' }, { lt: 70, s: 'low', t: 'Lavt-normalt' }, { lt: 105.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Højt afterload' }],
    f: 'dia + (sys − dia) / 3', src: S.edw + '; ' + S.nbv4 },
  { id: 'bsa', name: 'BSA', unit: 'm²', dp: 2, need: 'vægt + højde', calc: (i, d) => ({ v: d.bsa }), normal: '—', bands: null, f: '√(cm × kg / 3600) (Mosteller)', src: 'Mosteller, NEJM 1987' },
  { id: 'vti', name: 'LVOT VTI', unit: 'cm', dp: 0, need: 'VTI', calc: (i) => ({ v: ok(i.vti) ? i.vti : null, srcTag: 'TTE' }), normal: '18–22',
    bands: [{ lt: 18, s: 'low', t: 'Lavt slagvolumen' }, { lt: 22.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Højt SV (hyperdynamisk, AI)' }], f: 'Målt PW i LVOT', src: S.ase02 },
  { id: 'sv', name: 'SV', unit: 'mL', dp: 0, need: 'LVOT + VTI, eller CO + puls', calc: (i, d) => ({ v: d.sv, srcTag: d.svSrc }), normal: '60–100',
    bands: [{ lt: 60, s: 'low', t: 'Lavt slagvolumen' }, { lt: 100.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Højt' }], f: 'π·(LVOT/2)² × VTI, eller CO × 1000 / puls', src: S.edw },
  { id: 'svi', name: 'SVI', unit: 'mL/m²', dp: 0, need: 'SV + BSA', calc: (i, d) => ({ v: d.svi, srcTag: d.svSrc }), normal: '33–47',
    bands: [{ lt: 33, s: 'low', t: 'Lavt' }, { lt: 47.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Højt' }], f: 'SV / BSA', src: S.edw },
  { id: 'svri', name: 'SVRI', unit: 'dyn·s·cm⁻⁵·m²', dp: 0, need: 'MAP, CVP, CI',
    calc: (i, d) => ({ v: ok(d.map, d.cvp, d.ci) && d.ci > 0 ? 80 * (d.map - d.cvp) / d.ci : null }), normal: '1970–2390',
    bands: [{ lt: 1970, s: 'low', t: 'Lav: vasodilatation' }, { lt: 2390.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Høj: vasokonstriktion' }], f: '80 × (MAP − CVP) / CI', src: S.edw },
  { id: 'o2er', name: 'O₂-ekstraktion', unit: '%', dp: 0, need: 'SaO₂ + SvO₂',
    calc: (i) => ({ v: ok(i.sao2, i.svo2) && i.sao2 > i.svo2 ? (i.sao2 - i.svo2) / i.sao2 * 100 : null }), normal: '22–30',
    bands: [{ lt: 22, s: 'low', t: 'Lav ekstraktion (sepsis, shunt) eller høj DO₂' }, { lt: 30.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Øget ekstraktion: DO₂ for lav i forhold til behov' }], f: '(SaO₂ − SvO₂) / SaO₂', src: S.edw },
  { id: 'mpap', name: 'mPAP', unit: 'mmHg', dp: 0, need: 'mPAP eller PA sys/dia',
    calc: (i, d) => ({ v: d.mpap, srcTag: 'PAK' }), normal: '≤20',
    bands: [{ lt: 20.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: '>20: pulmonal hypertension' }], f: 'dia + (sys − dia) / 3, eller målt', src: S.ph22 },
  { id: 'pvr', name: 'PVR', unit: 'WU', dp: 1, need: 'mPAP, PCWP, CO',
    calc: (i, d) => ({ v: ok(d.mpap, i.pcwp, d.co) && d.co > 0 ? (d.mpap - i.pcwp) / d.co : null, note: d.coSrc && d.coSrc !== 'PAK' ? `CO fra ${d.coSrc}` : null }), normal: '≤2',
    bands: [{ lt: 2.0001, s: 'norm', t: 'Normal: ingen prækapillær komponent' }, { s: 'high', t: '>2: prækapillær komponent (LE, lungesygdom, PAH, kombineret PH)' }], f: '(mPAP − PCWP) / CO', src: S.ph22 },
  { id: 'rapcwp', name: 'RA/PCWP', unit: '', dp: 2, need: 'CVP + PCWP',
    calc: (i, d) => ({ v: ok(d.cvp, i.pcwp) && i.pcwp > 0 ? d.cvp / i.pcwp : null }), normal: '<0,63',
    bands: [{ lt: 0.63, s: 'norm', t: 'Ikke RV-domineret' }, { lt: 0.8, s: 'high', t: '>0,63: RV-svigt sandsynligt (LVAD-data)' }, { s: 'crit', t: '≥0,8: RV-domineret svigt (RV-infarkt-data)' }], f: 'RAP / PCWP', src: S.kormos + '; ' + S.lopez },
  { id: 'spap', name: 'sPAP (TTE)', unit: 'mmHg', dp: 0, need: 'TR Vmax + CVP',
    calc: (i, d) => ({ v: ok(i.trv, d.cvp) ? 4 * i.trv ** 2 + d.cvp : null, srcTag: 'TTE', note: ok(i.trv) ? `TR Vmax ${fmt(i.trv, 1)} m/s (normal ≤2,8)` : null }), normal: '≤35 (TR Vmax ≤2,8 m/s)',
    bands: [{ lt: 35.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Forhøjet: PH sandsynlig (post- eller prækapillær)' }], f: '4 × TR Vmax² + RAP', src: S.rudski + '; ' + S.ph22 },
];


// Raw inputs shown at stations in the circulation walk
const WALKX = [
  { id: 'hrv', name: 'Puls', unit: '/min', dp: 0, need: 'puls', calc: (i) => ({ v: ok(i.hr) ? i.hr : null }), normal: '60–100',
    bands: [{ lt: 60, s: 'low', t: 'Bradykardi: CO falder hvis SV ikke kompenserer (pacing?)' }, { lt: 100.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Takykardi: kort fyldningstid, øget O₂-forbrug' }], f: 'Målt', src: S.edw },
  { id: 'pasv', name: 'PA sys', unit: 'mmHg', dp: 0, need: 'PA sys', calc: (i) => ({ v: ok(i.pasp) ? i.pasp : null, srcTag: 'PAK' }), normal: '15–25',
    bands: [{ lt: 15, s: 'low', t: 'Lavt' }, { lt: 25.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Forhøjet PA-tryk' }], f: 'Målt', src: S.edw },
  { id: 'padv', name: 'PA dia', unit: 'mmHg', dp: 0, need: 'PA dia', calc: (i) => ({ v: ok(i.padp) ? i.padp : null, srcTag: 'PAK' }), normal: '8–15',
    bands: [{ lt: 8, s: 'low', t: 'Lavt' }, { lt: 15.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Forhøjet' }], f: 'Målt', src: S.edw },
  { id: 'sbpv', name: 'BT sys', unit: 'mmHg', dp: 0, need: 'BT sys', calc: (i) => ({ v: ok(i.sbp) ? i.sbp : null }), normal: '90–140',
    bands: [{ lt: 90, s: 'crit', t: 'Hypotension (<90: typisk ved kardiogent shock, NBV)' }, { lt: 140.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Højt afterload' }], f: 'Målt', src: S.edw + '; ' + S.nbv4 + ' (4.3)' },
  { id: 'dbpv', name: 'BT dia', unit: 'mmHg', dp: 0, need: 'BT dia', calc: (i) => ({ v: ok(i.dbp) ? i.dbp : null }), normal: '60–90',
    bands: [{ lt: 60, s: 'low', t: 'Lavt: vasodilatation eller lav CO; lavt koronart perfusionstryk' }, { lt: 90.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Højt' }], f: 'Målt', src: S.edw },
];
// Targets. src 'NBV' = DCS NBV 2026 kap. 4.5.3 (primary); 'JK' = Kjærgaard FYC 2024 slide (suggestion only)
const TARGETS = [
  { src: 'NBV', t: 'MAP >65 mmHg (individuelt)', f: (i, d) => d.map == null ? null : d.map > 65 },
  { src: 'NBV', t: 'ScvO₂/SvO₂ >55 %', f: (i) => ok(i.svo2) ? i.svo2 > 55 : null },
  { src: 'NBV', t: 'Laktat <2,0 mmol/L', f: (i) => ok(i.lac1) ? i.lac1 < 2 : null },
  { src: 'NBV', t: 'Diurese 0,5–1 mL/kg/t / ≥100 mL/t', f: (i) => ok(i.uMl, i.uH, i.w) && i.uH > 0 && i.w > 0 ? i.uMl / i.uH / i.w >= 0.5 : null },
  { src: 'NBV', t: 'SaO₂ ≥90 %', f: (i) => ok(i.sao2) ? i.sao2 >= 90 : null },
  { src: 'JK', t: 'Systolisk BT <150 mmHg (afterload)', f: (i) => ok(i.sbp) ? i.sbp < 150 : null },
  { src: 'JK', t: 'CI >2,0 L/min/m²', f: (i, d) => d.ci == null ? null : d.ci > 2.0 },
  { src: 'JK', t: 'Diurese >1 mL/kg/t', f: (i) => ok(i.uMl, i.uH, i.w) && i.uH > 0 && i.w > 0 ? i.uMl / i.uH / i.w > 1 : null },
  { src: 'JK', t: 'PaCO₂ 4,5–6 kPa, PaO₂ 9–10 kPa', f: () => null },
];


// Plausibility limits: outside [min,max] the value is NOT used (shown as warning). unit: hint for the commonest unit mistake.
const LIMITS = {
  w: [20, 300], h: [100, 230, (v) => v < 3 ? 'Ser ud som meter: skriv cm' : null], hr: [20, 250],
  sbp: [30, 300], dbp: [10, 200], mapd: [20, 200],
  naRate: [0, 100], naMg: [0.1, 100], naMl: [1, 1000], inoRate: [0, 200], inoMg: [0.1, 2000], inoMl: [1, 1000],
  lac1: [0.1, 30], lac0: [0.1, 30], uMl: [0, 5000], uH: [0.25, 24],
  cvp: [-5, 40], ivc: [0.3, 4, (v) => v > 4 ? 'Ser ud som mm: skriv cm' : null],
  svo2: [10, 100], sao2: [50, 100], hb: [2, 13, (v) => v > 13 ? 'Ser ud som g/dL eller g/L: Hb skal i mmol/L' : null],
  co: [0.5, 20], lvot: [1.2, 3.5, (v) => v > 5 ? 'Ser ud som mm: skriv cm (fx 2,1)' : null], vti: [2, 40],
  pcwp: [0, 50], ee: [2, 40], pasp: [5, 150], padp: [0, 80], trv: [0.5, 6, (v) => v > 10 ? 'Ser ud som cm/s: skriv m/s' : null], mpapd: [3, 100],
};
function clean(raw) {
  const i = { ...raw }, warn = {};
  for (const [k, [lo, hi, unit]] of Object.entries(LIMITS)) {
    const v = i[k];
    if (v == null) continue;
    if (v < lo || v > hi) { warn[k] = (unit && unit(v)) || `Uden for muligt interval (${fmt(lo, lo < 1 ? 2 : 0)}–${fmt(hi, 0)}): bruges ikke`; i[k] = null; }
  }
  if (i.sbp != null && i.dbp != null && i.dbp >= i.sbp) { warn.dbp = 'Diastolisk ≥ systolisk: BT bruges ikke'; i.sbp = i.dbp = null; }
  if (i.pasp != null && i.padp != null && i.padp >= i.pasp) { warn.padp = 'PA dia ≥ PA sys: bruges ikke'; i.pasp = i.padp = null; }
  if (i.sao2 != null && i.svo2 != null && i.svo2 >= i.sao2) warn.svo2 = 'SvO₂ ≥ SaO₂: tjek prøverne (Fick og O₂-ekstraktion regnes ikke)';
  if (i.hb != null && i.hb > 11) warn.hb = 'Meget højt for mmol/L: tjek at det ikke er g/dL';
  if (i.mapd != null && i.sbp != null && i.dbp != null && (i.mapd > i.sbp || i.mapd < i.dbp)) warn.mapd = 'MAP ligger uden for sys/dia: tjek værdierne';
  return { i, warn };
}

function fmt(v, dp, trim) {
  if (v == null || !isFinite(v)) return '—';
  const t = r(v, dp).toFixed(dp);
  return (trim && dp > 0 ? t.replace(/\.?0+$/, '') : t).replace('.', ',');
}

function evaluate(m, i, d) {
  const o = m.calc(i, d);
  const bands = m.bandsFn ? m.bandsFn(i) : m.bands;
  const normal = m.normalFn ? m.normalFn(i) : m.normal;
  let b = o.v != null && isFinite(o.v) && bands ? band(r(o.v, m.dp), bands) : null;
  // dir: which side of normal a band lies on (display only: 'Markant lav' vs 'Markant høj')
  if (b) { const k = bands.indexOf(b), n = bands.findIndex(x => x.s === 'norm'); b = { ...b, dir: n < 0 || k === n ? null : k < n ? 'low' : 'high' }; }
  return { ...o, v: o.v != null && isFinite(o.v) ? o.v : null, b, normal };
}

const parseNum = (s) => {
  if (s == null) return null;
  s = String(s).trim().replace(',', '.');
  if (s === '' || !/^-?\d*\.?\d+$/.test(s)) return null;
  return parseFloat(s);
};

if (typeof module !== 'undefined') module.exports = { clean, LIMITS, derive, METRICS, EXTRA, WALKX, TARGETS, evaluate, fmt, parseNum, dose, INO };
