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
  eschf: 'ESC 2021 hjertesvigt-guideline (HFrEF ≤40, HFmrEF 41–49)',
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

const dose = (rate, mg, ml, w) => ok(rate, mg, ml, w) && ml > 0 && w > 0 ? rate * (mg * 1000 / ml) / 60 / w : null;

// Derived base quantities, each with a source label for the SP "(kilde)" convention
function derive(i) {
  const d = {};
  d.bsa = ok(i.w, i.h) && i.w > 0 && i.h > 0 ? Math.sqrt(i.w * i.h / 3600) : null; // Mosteller
  d.map = ok(i.mapd) ? i.mapd : ok(i.sbp, i.dbp) ? i.dbp + (i.sbp - i.dbp) / 3 : null;
  d.mapSrc = ok(i.mapd) ? 'målt' : d.map != null ? 'beregnet fra BT' : null;
  // CVP: direct (CVK) > VCI estimate (TTE)
  if (ok(i.cvp)) { d.cvp = i.cvp; d.cvpSrc = i.cvpSrc || 'CVK'; }
  else if (ok(i.ivcMm) && (i.ivcCol === 'gt50' || i.ivcCol === 'lt50')) {
    const small = i.ivcMm <= 21, col = i.ivcCol === 'gt50';
    d.cvp = small && col ? 3 : !small && !col ? 15 : 8; // ASE 2015
    d.cvpRange = small && col ? '0–5' : !small && !col ? '10–20' : '5–10';
    d.cvpSrc = 'TTE';
  } else d.cvp = null;
  // SV/CO from echo
  if (ok(i.lvotMm, i.vti) && i.lvotMm > 0) {
    d.sv = Math.PI * (i.lvotMm / 20) ** 2 * i.vti; // LVOT mm → radius cm; mL (cm³)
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
  // Circulatory support: true / false / null (unknown). An explicit "nej"/"ingen" wins over
  // leftover dose fields; otherwise a dose counts as "on".
  const naDose = naDoseOf(i), inoDose = inoDoseOf(i);
  d.naOn = i.naOn === 'nej' ? false : (naDose != null && naDose > 0) || i.naOn === 'ja' || (ok(i.naRate) && i.naRate > 0) ? true : null;
  d.inoOn = i.inoDrug === 'ingen' ? false : INO[i.inoDrug] || (inoDose != null && inoDose > 0) ? true : null;
  d.support = d.naOn || d.inoOn ? true : d.naOn === false && d.inoOn === false ? false : null;
  // Signs of hypoperfusion among the typed values (NBV 4.3): lactate >2, ScvO2/SvO2 <55, diuresis <0,5 mL/kg/t
  // Bedside sign: cool or mottled skin counts as hypoperfusion (NBV Figur 4.1 "kold")
  d.hypoperf = !!i.cCold || (ok(i.lac1) && i.lac1 > 2) || (ok(i.svo2) && i.svo2 < 55) || (ok(i.uMl, i.uH, i.w) && i.uH > 0 && i.w > 0 && i.uMl / i.uH / i.w < 0.5);
  return d;
}


const INO = {
  // smpc: highest dose the product summary allows, beyond the NBV range (only where it states one)
  dobutamin: { n: 'Dobutamin', lo: 2, hi: 10, dp: 1, smpc: 40, smpcTxt: 'sjældent op til 40' },
  milrinon: { n: 'Milrinon', lo: 0.2, hi: 0.375, dp: 3, smpc: 0.75, smpcTxt: 'op til 0,75' },
  levosimendan: { n: 'Levosimendan', lo: 0.05, hi: 0.2, dp: 2 },
  adrenalin: { n: 'Adrenalin', lo: 0.01, hi: 0.5, dp: 2 },
  dopamin: { n: 'Dopamin', lo: 2, hi: 10, dp: 1 },
};
// Dose: typed straight from Epic (µg/kg/min) wins; otherwise calculated from pump rate and syringe label
const anyOk = (...a) => a.some(x => ok(x));
const OFF_NOTE = (f, v) => `Dosisfelterne tæller ikke, fordi ${f} står på ${v}.`;
const naDoseOf = (i) => ok(i.naDose) ? i.naDose : dose(i.naRate, i.naMg, i.naMl, i.w);
const inoDoseOf = (i) => ok(i.inoDose) ? i.inoDose : dose(i.inoRate, i.inoMg, i.inoMl, i.w);
// When both are given and disagree by >10 %, say so (wrong label or weight?)
function pumpCheck(direct, rate, mg, ml, w, dp) {
  const p = dose(rate, mg, ml, w);
  if (!ok(direct) || p == null || direct <= 0) return null;
  return Math.abs(p - direct) / direct > 0.1 ? `Pumpen giver ${fmt(p, dp, true)} µg/kg/min: tjek etiket og vægt.` : null;
}
// Sanity check for a mixture: which pump rates (mL/t) the NBV dose range corresponds to at this weight
function mixNote(mg, ml, w, lo, hi, dp) {
  if (!ok(mg, ml, w) || mg <= 0 || ml <= 0 || w <= 0) return null;
  const c = mg * 1000 / ml, rate = (x) => fmt(x * w * 60 / c, 1, true);
  const conc = c >= 1000 ? `${fmt(c / 1000, 2, true)} mg/mL` : `${fmt(c, 1, true)} µg/mL`;
  return `Blandingen er ${conc}. Ved ${fmt(w, 0)} kg svarer NBV-intervallet ${fmt(lo, dp, true)}–${fmt(hi, dp, true)} µg/kg/min til ${rate(lo)}–${rate(hi)} mL/t.`;
}

// bands: ascending [{lt, s, t}], last one without lt. s: low|norm|high|crit
function band(v, bands) {
  for (const b of bands) if (b.lt == null || v < b.lt) return b;
}

// Metric list in SmartPhrase order. need: input names shown when missing.
const METRICS = [
  { id: 'na', sec: 'pressor', name: 'Noradrenalin', unit: 'µg/kg/min', dp: 2,
    need: 'dosis fra Epic, eller hastighed, mg, mL og vægt',
    calc: (i, d) => { if (i.naOn === 'nej') return { v: null, txt: 'ingen', note: anyOk(i.naDose, i.naRate, i.naMg, i.naMl) ? OFF_NOTE('Kører', 'nej') : null };
      const v = naDoseOf(i); return { v, srcTag: v == null ? null : ok(i.naDose) ? 'Epic' : 'pumpe', txt: v == null ? (d.naOn ? 'kører, dosis ukendt' : d.naOn === false ? 'ingen' : null) : null,
      note: [pumpCheck(i.naDose, i.naRate, i.naMg, i.naMl, i.w, 2), mixNote(i.naMg, i.naMl, i.w, 0.01, 0.5, 2)].filter(Boolean).join(' ') || null }; },
    normal: 'NBV-interval 0,01–0,50',
    bands: [{ lt: 0.01, s: 'low', t: 'Under NBV-interval' }, { lt: 0.5000001, s: 'norm', t: 'Inden for NBV-interval' }, { s: 'high', t: 'Over NBV-interval' }],
    f: 'mL/t × (mg × 1000 / mL) / 60 / kg', src: S.nbv42 },
  { id: 'ino', sec: 'pressor', name: 'Inotropi', unit: 'µg/kg/min', dp: 3, trim: true,
    need: 'stof og dosis fra Epic, eller hastighed, mg, mL og vægt',
    calc: (i) => { const g = INO[i.inoDrug]; const v = g ? inoDoseOf(i) : null; return { v, dp: g ? g.dp : null, label: g ? g.n : null, srcTag: v == null ? null : ok(i.inoDose) ? 'Epic' : 'pumpe',
      txt: v == null ? (g ? 'kører, dosis ukendt' : i.inoDrug === 'ingen' ? 'ingen' : null) : null,
      note: g ? [pumpCheck(i.inoDose, i.inoRate, i.inoMg, i.inoMl, i.w, g.dp), mixNote(i.inoMg, i.inoMl, i.w, g.lo, g.hi, g.dp)].filter(Boolean).join(' ') || null
        : i.inoDrug === 'ingen' ? (anyOk(i.inoDose, i.inoRate, i.inoMg, i.inoMl) ? OFF_NOTE('Stof', 'ingen') : null)
        : (ok(i.inoDose) ? 'Vælg stof for at vurdere dosis' : null) }; },
    normalFn: (i) => { const g = INO[i.inoDrug]; return g ? `NBV-interval ${fmt(g.lo, 3, true)}–${fmt(g.hi, 3, true)}` : 'vælg stof'; },
    bandsFn: (i) => { const g = INO[i.inoDrug]; return g ? [{ lt: g.lo, s: 'low', t: 'Under NBV-interval' }, { lt: g.hi + 1e-9, s: 'norm', t: 'Inden for NBV-interval' }, { s: 'high', t: 'Over NBV-interval: øget arytmirisiko og O₂-forbrug' }] : null; },
    f: 'mL/t × (mg × 1000 / mL) / 60 / kg', src: S.nbv42 },
  { id: 'lac', sec: 'lac', name: 'Laktat', unit: 'mmol/L', dp: 1, need: 'laktat',
    calc: (i) => {
      const v = ok(i.lac1) ? i.lac1 : null;
      let trend = null;
      if (v != null && ok(i.lac0) && i.lac0 > 0) {
        const c = (v - i.lac0) / i.lac0 * 100;
        trend = { pct: c, from: i.lac0, to: v, dir: Math.abs(c) < 5 ? 'flat' : c < 0 ? 'down' : 'up' };
      }
      return { v, trend };
    },
    normal: '<2,0 (NBV-mål); >2,5 ved kardiogent shock',
    bands: [{ lt: 2, s: 'norm', t: 'Normal / NBV-mål nået' }, { lt: 2.5, s: 'high', t: 'Let forhøjet' }, { s: 'crit', t: 'Hypoperfusion / anaerob metabolisme (også adrenalin, leversvigt, sepsis)' }],
    f: 'Ændring = (første − nu) / første', src: S.nbv4 + ' (4.3, 4.5.3)' },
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
    bands: [{ lt: 0, s: 'low', t: 'Lav: lavt preload / hypovolæmi mulig' }, { lt: 6.0001, s: 'norm', t: 'Normal. Udelukker ikke hypovolæmi og forudsiger ikke væskerespons' }, { lt: 12.0001, s: 'high', t: 'Forhøjet: volumen, RV-dysfunktion, TI, tamponade, PEEP' }, { s: 'crit', t: 'Betydeligt forhøjet: stase / volumenbelastning / RV-svigt' }],
    f: 'Målt (CVK) eller VCI: ≤21 mm & >50 % kollaps → 3; >21 mm & <50 % → 15; ellers 8', src: S.edw + '; ' + S.ase15 + '; ' + S.nbv4 + ' (4.5.4)' },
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
    bands: [{ lt: 4, s: 'low', t: 'Lav: systolisk dysfunktion, lavt preload, brady-/takyarytmi, obstruktion' }, { lt: 8.0001, s: 'norm', t: 'Normal (vurdér altid indekseret, CI)' }, { s: 'high', t: 'Høj: sepsis/vasodilatation, anæmi, shunt, tyreotoksikose' }],
    f: 'TTE: π·(LVOT/2)² × VTI × puls / 1000 (LVOT i cm = mm / 10). Fick: VO₂ / (1,34 × Hb[g/dL] × (SaO₂ − SvO₂) × 10), Hb g/dL = mmol/L × 1,611', src: S.edw + '; ' + S.ase02 },
  { id: 'ci', sec: 'co', name: 'CI', unit: 'L/min/m²', dp: 1, need: 'CO + vægt + højde',
    calc: (i, d) => ({ v: d.ci, srcTag: d.coSrc }),
    normal: '2,5–4,0; shock ≤2,2 (på støtte) / ≤1,8 (uden)',
    bandsFn: (i, d) => {
      const tail = [{ lt: 4.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Hyperdynamisk: sepsis, anæmi, shunt' }];
      if (d.support === false) return [{ lt: 1.8000001, s: 'crit', t: 'Shock-niveau uden støtte (SHOCK-definition ≤1,8)' }, { lt: 2.5, s: 'low', t: 'Lavt (uden støtte er SHOCK-grænsen ≤1,8)' }, ...tail];
      if (d.support === true) return [{ lt: 1.8, s: 'crit', t: 'Svært nedsat trods støtte' }, { lt: 2.2000001, s: 'crit', t: 'Shock-niveau på støtte (SHOCK-definition ≤2,2)' }, { lt: 2.5, s: 'low', t: 'Lavt' }, ...tail];
      return [{ lt: 1.8, s: 'crit', t: 'Svært nedsat: shock-niveau selv uden støtte' }, { lt: 2.2000001, s: 'crit', t: 'Shock-niveau, hvis på NA/inotropi (SHOCK ≤2,2); uden støtte er grænsen ≤1,8' }, { lt: 2.5, s: 'low', t: 'Lavt' }, ...tail];
    },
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
    calc: (i, d) => {
      if (!(ok(d.map, d.cvp, d.co) && d.co > 0)) return { v: null };
      const v = 80 * (d.map - d.cvp) / d.co;
      const svri = d.bsa ? ` · SVRI ${fmt(v * d.bsa, 0)} (= SVR × BSA; vurderes på SVR)` : '';
      return { v, note: `${fmt((d.map - d.cvp) / d.co, 1)} WU · CO fra ${d.coSrc}, CVP fra ${d.cvpSrc}${svri}` };
    },
    normal: '800–1200',
    bands: [{ lt: 800, s: 'low', t: 'Lav: vasodilatation (sepsis, SIRS, anafylaksi, inodilatator)' }, { lt: 1200.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Høj: vasokonstriktion (kompensation for lav CO, vasopressor)' }],
    f: '80 × (MAP − CVP) / CO', src: S.edw },
  { id: 'cpo', sec: 'cpo', name: 'CPO', unit: 'W', dp: 2, need: 'MAP + CO',
    calc: (i, d) => ({ v: ok(d.map, d.co) ? d.map * d.co / 451 : null }),
    normal: '~1 W i hvile; <0,6 høj mortalitet',
    bands: [{ lt: 0.6, s: 'crit', t: 'Kritisk lav: høj mortalitet ved kardiogent shock' }, { lt: 0.8, s: 'low', t: 'Nedsat' }, { s: 'norm', t: 'Acceptabel' }],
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
  { id: 'trpg', name: 'TR-gradient', unit: 'mmHg', dp: 0, need: 'TR-gradient (TTE)',
    calc: (i) => ({ v: ok(i.trpg) ? i.trpg : null, srcTag: 'TTE', note: ok(i.trpg) ? `svarer til TR Vmax ${fmt(Math.sqrt(i.trpg / 4), 1)} m/s` : null }),
    normal: '≤31 (TR Vmax ≤2,8 m/s)',
    bands: [{ lt: 31.0001, s: 'norm', t: 'PH usandsynlig (alene)' }, { lt: 46.0001, s: 'high', t: 'PH mulig (TR Vmax 2,9–3,4 m/s)' }, { s: 'crit', t: 'PH sandsynlig (TR Vmax >3,4 m/s)' }],
    f: 'Peak gradient = 4 × TR Vmax²', src: S.ph22 },
  { id: 'tapse', name: 'TAPSE', unit: 'mm', dp: 0, need: 'TAPSE (TTE)', calc: (i) => ({ v: ok(i.tapse) ? i.tapse : null, srcTag: 'TTE' }), normal: '≥17',
    bands: [{ lt: 17, s: 'low', t: 'Nedsat RV-længdefunktion' }, { s: 'norm', t: 'Normal RV-længdefunktion' }], f: 'M-mode i apikal 4-kammer, lateral trikuspidalannulus', src: S.ase15 },
  { id: 'lvef', name: 'LVEF', unit: '%', dp: 0, need: 'LVEF (TTE)', calc: (i) => ({ v: ok(i.lvef) ? i.lvef : null, srcTag: 'TTE' }), normal: '≥50',
    bands: [{ lt: 30, s: 'crit', t: 'Svært nedsat' }, { lt: 41, s: 'low', t: 'Nedsat (HFrEF-område)' }, { lt: 50, s: 'low', t: 'Let nedsat (HFmrEF-område)' }, { s: 'norm', t: 'Normal' }], f: 'Simpson biplan eller visuelt skøn', src: S.eschf + '; ' + S.ase15 },
  { id: 'spap', name: 'sPAP (TTE)', unit: 'mmHg', dp: 0, need: 'TR-gradient + CVP',
    calc: (i, d) => ({ v: ok(i.trpg, d.cvp) ? i.trpg + d.cvp : null, srcTag: 'TTE', note: ok(i.trpg, d.cvp) ? `TR-gradient ${fmt(i.trpg, 0)} + RAP ${fmt(d.cvp, 0)} (${d.cvpSrc})` : null }), normal: '≤35',
    bands: [{ lt: 35.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Forhøjet: PH sandsynlig (post- eller prækapillær)' }], f: 'TR-gradient + RAP', src: S.rudski + '; ' + S.ph22 },
];


// Raw inputs shown at stations in the circulation walk
const WALKX = [
  { id: 'hrv', name: 'Puls', unit: '/min', dp: 0, need: 'puls', calc: (i) => ({ v: ok(i.hr) ? i.hr : null }), normal: '60–100',
    bands: [{ lt: 60, s: 'low', t: 'Bradykardi: CO falder hvis SV ikke kompenserer (pacing?)' }, { lt: 100.0001, s: 'norm', t: 'Normal' }, { s: 'high', t: 'Takykardi: kort diastolisk fyldning, øget myokardielt O₂-forbrug' }], f: 'Målt', src: S.edw },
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


// Echo findings that are yes/no: each marks its place in the drawing and walk. Tips only where a guideline is clear.
const FINDINGS = [
  { id: 'fTI', name: 'Svær TI', st: 2,
    adv: { step: 'Svær TI: drøft intervention subakut med hjerteteam', h: 'Svær TI', b: ['Oftest sekundær: behandl RV-belastning og volumenstatus', 'Drøft subakut intervention med hjerteteam på invasivt center'], src: 'ESC/EACTS klapsygdom 2025' } },
  { id: 'fLE', name: 'Akut RV-belastning (LE?)', st: 3,
    // NBV 12: unstable = sys <90 or vasopressor need, plus hypoperfusion; then reperfusion without waiting for CT
    adv: (i, d) => {
      const press = (ok(i.sbp) && i.sbp < 90) || d.naOn === true ? true : ok(i.sbp) || d.naOn === false ? false : null;
      const unstable = and_(press, perfOf(i, d));
      return { step: unstable ? 'Mistanke om højrisiko-LE: trombolyse og UFH; kontraindikation: ring til invasivt center'
        : unstable === false ? 'Mistanke om LE uden shock: CT-angiografi og antikoagulation' : 'Mistanke om LE: vurder shock og hypoperfusion (højrisiko: trombolyse)', ...A('Akut RV-belastning: mistanke om lungeemboli', [
        ['Shock eller hypotension (højrisiko): trombolyse, derefter UFH inkl. bolus (givet LMH: vent 12 t). CT kun hvis patienten kan stabiliseres', unstable],
        'Kontraindikation eller manglende effekt: konferér straks med invasivt center (embolektomi, kateterbehandling, MCS). Ved livstruende LE er alle kontraindikationer relative',
        ['Uden shock: CT-angiografi og risikostratificering; LMH eller UFH og tæt monitorering', unstable === null ? null : !unstable],
        'RV-svigt: forsigtig med volumen, NA ± inotropi',
      ], 'DCS NBV kap. 12 (Figur 12.1, 12.1.7); NBV 4.5.4') };
    } },
  { id: 'fPS', name: 'Pulmonalstenose', st: 3,
    adv: { step: 'Svær PS: drøft ballonvalvuloplastik med invasivt center', h: 'Svær pulmonalstenose', b: ['Med RV-svigt: drøft ballonvalvuloplastik med invasivt center'], src: 'ESC voksne med medfødt hjertesygdom 2020' } },
  { id: 'fMI', name: 'Svær MI', st: 5,
    adv: { step: 'Svær MI: drøft akut/subakut intervention med invasivt center', h: 'Svær MI', b: ['Drøft akut/subakut intervention (kirurgi eller TEER) med invasivt center', 'Afterloadreduktion, hvis BT tillader; inotropi; IABP eller MCS som bro'], src: 'ESC/EACTS klapsygdom 2025' } },
  { id: 'fLVOTO', name: 'LVOT-obstruktion', st: 6,
    adv: { step: 'LVOT-obstruktion: undgå inotropi og vasodilatatorer', h: 'LVOT-obstruktion', b: ['Inotropi og vasodilatatorer kan forværre obstruktionen', 'Volumen, vasopressor og betablokker i stedet'], src: 'ESC kardiomyopati 2023' } },
  { id: 'fMek', name: 'Mekanisk komplikation', st: 6,
    adv: { step: 'Mekanisk komplikation: akut hjerteteam og kirurgi', h: 'Mekanisk komplikation (VSR, papillærmuskel, fri væg)', b: ['Akut hjerteteam og kirurgi', 'MCS som bro hos udvalgte'], src: 'ESC AKS 2023' } },
  { id: 'fAS', name: 'Svær AS', st: 7,
    adv: { step: 'Svær AS: drøft akut/subakut intervention med invasivt center', h: 'Svær AS', b: ['Drøft akut/subakut intervention (TAVI, SAVR eller ballonvalvuloplastik som bro) med invasivt center', 'Undgå vasodilatatorer og hypovolæmi; NA holder perfusionstrykket'], src: 'ESC/EACTS klapsygdom 2025' } },
  { id: 'fTamp', name: 'Tamponade', st: 1,
    adv: { step: 'Tamponade: perikardiocentese', h: 'Tamponade', b: ['Perikardiocentese', 'Undgå diuretika og vasodilatatorer (preload er afgørende)'], src: 'ESC perikardiesygdom 2015' } },
];

// A finding's tip is an object, or a function of the typed values (to highlight a branch)
const findAdv = (f, i, d) => typeof f.adv === 'function' ? f.adv(i, d) : f.adv || null;

// Bedside signs that feed the profile (NBV Figur 4.1): B-lines make "våd", cool/mottled skin makes "kold".
// st = station in the circulation walk.
const SIGNS = [
  { id: 'cBlines', name: 'B-linjer bilateralt', st: 4, sec: 'echo' },
  { id: 'cCold', name: 'Kølig/marmoreret hud', st: 9, sec: 'pt' },
];

// Tips: reminders from DCS NBV 2026 kap. 4, shown under a value only when that value is off.
// Each is { h: headline, b: branches, hit: which branches the typed values point to, src: NBV section }.
// They are not orders and they do not combine into a diagnosis.
// Tips are fixed decision trees: the same branches always show, so nothing shifts while typing.
// A branch is a string (always plain) or [text, cond]; cond === true marks the branch the typed values point to.
const A = (h, b, src) => { const L = b.filter(Boolean).map(x => Array.isArray(x) ? x : [x, null]); return { h, b: L.map(x => x[0]), hit: L.map(x => x[1] === true), src }; };
const lt_ = (v, x) => v == null ? null : v < x; // tri-state: null when the value is missing
const gt_ = (v, x) => v == null ? null : v > x;
const and_ = (...a) => a.some(x => x === false) ? false : a.every(x => x === true) ? true : null;
const svrOf = (d) => d.map != null && d.cvp != null && d.co ? 80 * (d.map - d.cvp) / d.co : null;
const perfOf = (i, d) => d.hypoperf ? true : (ok(i.lac1) || ok(i.svo2) || ok(i.uMl, i.uH, i.w)) ? false : null; // hypoperfusion: true / false / unknown
const num = (i, k) => ok(i[k]) ? i[k] : null;
const papiOf = (i, d) => ok(i.pasp, i.padp, d.cvp) && d.cvp > 0 ? (i.pasp - i.padp) / d.cvp : null;
// RV dysfunction from TAPSE or PAPi: true / false / unknown
const rvOf = (i, d) => { const t = num(i, 'tapse'), p = papiOf(i, d); return (t != null && t < 17) || (p != null && p < 1.85) ? true : (t != null || p != null) ? false : null; };
const ADVICE = {
  // High NA: the dose alone cannot tell low CO from vasoplegia; CO (echo or PAK) can
  na: (i, d, o) => {
    if (o.v == null || o.v <= 0.5) return null;
    const svr = svrOf(d), lowCi = lt_(d.ci, 2.5);
    return A('NA over NBV-interval: lav CO eller vasoplegi?', [
      ['CO ikke målt: mål CO (LVOT VTI eller PAK), så SVR kan regnes', d.ci == null],
      ['Lav CI: kardiogen komponent. NA alene øger afterload; tilføj inotropi (dobutamin, milrinon)', lowCi],
      'Mål VTI før og efter NA-øgning: falder SV, taler det for inotropi',
      ['Normal CI og lav SVR: vasoplegi (fx sepsis, medicin); overvej vasopressin. Inotropi retter ikke vasoplegi', and_(lowCi === null ? null : !lowCi, lt_(svr, 800))],
      ['Normal CI og SVR: tjek om MAP-målet er sat for højt', and_(lowCi === null ? null : !lowCi, svr == null ? null : svr >= 800)],
      ['Lav CI: drøft overflytning og MCS med invasivt center', lowCi],
      'Ekko for årsag og mekaniske komplikationer',
    ], 'NBV 4.5.3, Tabel 4.2; RH LOP 349c');
  },
  map: (i, d, o) => {
    const lowMap = o.v != null && o.v < 65, lowSbp = ok(i.sbp) && i.sbp < 90;
    if (!lowMap && !lowSbp) return null;
    const perf = perfOf(i, d);
    return A(lowMap ? 'MAP under 65' : 'BT sys under 90', [
      ['Ingen NA: start noradrenalin (førstevalg til MAP-mål)', d.naOn === false],
      ['NA kører, ingen hypoperfusion: øg NA', and_(d.naOn, perf === null ? null : !perf)],
      ['Hypoperfusion: NA sammen med inotropi (dobutamin, dopamin eller milrinon)', perf],
      ['Refraktær vasodilatation (lav SVR trods NA): overvej vasopressin', and_(d.naOn, lt_(svrOf(d), 800))],
      ['NA over NBV-interval og lav CI: refraktært kardiogent shock, drøft MCS og overflytning', and_(gt_(i.naOn === 'nej' ? null : naDoseOf(i), 0.5), lt_(d.ci, 2.5))],
    ], 'NBV 4.5.3, Tabel 4.2');
  },
  ci: (i, d, o) => {
    if (o.v == null || o.v >= 2.5) return null;
    const perf = perfOf(i, d), g = INO[i.inoDrug];
    let dose = 'På inotropi: øg dosis inden for NBV-interval (dobutamin 2–10, milrinon 0,2–0,375 µg/kg/min)', top = null;
    if (g) {
      const v = inoDoseOf(i); top = v == null ? null : v >= g.hi; const nm = g.n.toLowerCase(), rng = `${fmt(g.lo, g.dp, true)}–${fmt(g.hi, g.dp, true)} µg/kg/min`;
      dose = v == null ? `På ${nm}, dosis ukendt: tjek den. NBV-interval for ${nm}: ${rng}`
        : v < g.hi ? `${g.n} ${fmt(v, g.dp, true)} µg/kg/min: dosis kan øges (NBV-interval ${rng})`
        : `${g.n} ${fmt(v, g.dp, true)} µg/kg/min: i toppen af NBV-intervallet` + (g.smpc && v < g.smpc ? `. Produktresuméet tillader ${g.smpcTxt} µg/kg/min (mere arytmi og hypotension), mens MCS drøftes` : '');
    }
    const pcwpHigh = i.cBlines ? true : ok(i.pcwp) ? i.pcwp > 18 : ok(i.ee) ? i.ee > 14 : null, cvpOk = lt_(d.cvp, 12.0001); // stase: B-lines, else PCWP, else E/e′
    return A('Lav CI', [
      ['Ingen hypoperfusion: ingen inotropi (tjek laktat, SvO₂, diurese, perifer kulde)', perf === null ? null : !perf],
      ['CVP ≤12 og ingen lungestase: væskebolus 250–500 mL; ingen effekt, stop', and_(cvpOk, pcwpHigh === null ? null : !pcwpHigh)],
      ['Hypoperfusion: start dobutamin (4 µg/kg/min) eller milrinon; levosimendan helst ikke akut', and_(perf, d.inoOn === true ? false : true)],
      [dose, and_(perf, d.inoOn, top === null ? null : !top || !!(g && g.smpc && inoDoseOf(i) < g.smpc))],
      ['BT sys under 90: inotropi sammen med NA', lt_(num(i, 'sbp'), 90)],
      ['Fortsat lav trods inotropi i toppen af NBV-intervallet: drøft MCS og overflytning', and_(perf, d.inoOn, top)],
    ], 'NBV 4.5.1, 4.5.3, Tabel 4.2');
  },
  cvp: (i, d, o) => o.v != null && o.v > 12 ? A('Højt CVP', [
    'Ingen yderligere volumen',
    'Kongestion: loopdiuretikum (furosemid i.v.)',
    ['Med nedsat RV-funktion (TAPSE eller PAPi): RV-svigt, se RV-tippet', rvOf(i, d)],
  ], 'NBV 4.5.4') : null,
  pcwp: (i, d, o) => {
    if (o.v == null) return null;
    const perf = perfOf(i, d), sbp = num(i, 'sbp');
    if (o.v > 15) return A('Højt fyldningstryk (kongestion)', [
      ['Varm og våd: loopdiuretikum', perf === null ? null : !perf],
      ['BT sys over 110: nitrat kan overvejes', gt_(sbp, 110)],
      ['Kold og våd (hypoperfusion, BT sys under 90): inotropi og loopdiuretikum; MCS hos udvalgte', and_(perf, lt_(sbp, 90))],
    ], 'NBV Figur 4.1, 4.2, 4.5.2');
    if (o.v < 6) return A('Lavt fyldningstryk', [['Med lav CI: volumen kan forsøges', lt_(d.ci, 2.5)]], 'NBV 4.5.3');
    return null;
  },
  ee: (i, d, o) => o.v != null && o.v > 14 ? A('Højt LA-tryk sandsynligt', ['Ved stase: loopdiuretikum'], 'NBV 4.5.1, Figur 4.2') : null,
  svr: (i, d, o) => {
    if (o.v == null) return null;
    if (o.v > 1200) return A('Højt SVR', [
      ['Lav CI (kompensatorisk vasokonstriktion): inodilatator (dobutamin, milrinon) sænker SVR', lt_(d.ci, 2.5)],
      'Vasodilatator kun ved højt BT og tæt BT-kontrol',
    ], 'NBV 4.5.1, Tabel 4.2');
    if (o.v < 800) return A('Lav SVR', [
      'Tænk blandet shock (fx sepsis)',
      'NA til MAP-mål; refraktær: vasopressin',
      ['Inodilatatorer sænker SVR yderligere', d.inoOn],
    ], 'NBV Tabel 4.2');
    return null;
  },
  cpo: (i, d, o) => o.v != null && o.v < 0.6 ? A('CPO under 0,6 W: høj mortalitet', ['Drøft MCS og overflytning tidligt'], 'NBV 4.5.3') : null,
  lac: (i, d, o) => {
    if (o.v == null || o.v < 2) return null;
    const t = o.trend;
    return A('Laktat over mål (under 2)', [
      ['Stigende: utilstrækkelig respons på behandlingen, eskalér', t ? t.dir === 'up' : null],
      ['Faldende: respons på behandlingen, følg op', t ? t.dir === 'down' : null],
      'Ret MAP, CI og SvO₂ mod målene',
    ], 'NBV 4.5.3');
  },
  svo2: (i, d, o) => o.v != null && o.v < 55 ? A('For lidt ilt til vævene: DO₂ utilstrækkelig i forhold til VO₂ (mål >55 %)', [
    'Afhænger af CO, Hb, SaO₂ og VO₂ (feber, kulderystelser, uro)',
    ['Lav CI: lav CO er årsagen, se CI', lt_(d.ci, 2.5)],
    ['SaO₂ under 90: ret oxygeneringen', lt_(num(i, 'sao2'), 90)],
    'Normal Hb og SaO₂: lav CO sandsynlig, se CI',
  ], 'NBV 4.5.3 (mål); Fick-princippet') : null,
  diuh: (i, d, o) => {
    if (o.v == null || o.v >= 100) return null;
    const cong = !!i.cBlines || (d.cvp != null && d.cvp > 12) || (ok(i.pcwp) && i.pcwp > 15) || (ok(i.ee) && i.ee > 14) ? true : (d.cvp != null || ok(i.pcwp) || ok(i.ee)) ? false : null;
    const hypo = (d.map != null && d.map < 65) || (d.ci != null && d.ci < 2.2) ? true : (d.map != null || d.ci != null) ? false : null;
    return A('Diurese under 100 mL/t', [
      ['Kongestion: loopdiuretikum; stadig under 100 mL/t efter 2–6 t: fordobl diuretikadosis', cong],
      ['Hypoperfusion (lav MAP eller CI): ret MAP og CO først', hypo],
    ], 'NBV Figur 4.2');
  },
  papi: (i, d, o) => o.v != null && o.v < 1.85 ? A('Lav PAPi: RV-svigt', [
    ['Volumen kun ved CVP under 12–15', lt_(d.cvp, 12)],
    'Sænk RV-afterload (fx NO); undgå høj PEEP',
    ['Lav CO: inotropi (dobutamin, levosimendan, milrinon) ± NA', lt_(d.ci, 2.5)],
    ['Bradykardi: pacing til 80–100/min', lt_(num(i, 'hr'), 60)],
    'RV-Impella eller VA-ECMO hos udvalgte',
  ], 'NBV 4.5.4') : null,
  rapcwp: (i, d, o) => o.v != null && o.v >= 0.63 ? A('RV-domineret mønster', ['Se RV-svigt (PAPi, CVP)'], 'NBV 4.5.4') : null,
  hrv: (i, d, o) => {
    if (o.v == null) return null;
    const poor = d.hypoperf || (d.ci != null && d.ci < 2.2) || (d.map != null && d.map < 65) ? true : null;
    if (o.v < 60) return A('Bradykardi', [
      ['Med lav CO eller hypoperfusion: temporær pacing', poor],
      ['RV-svigt: pacing til 80–100/min', rvOf(i, d)],
    ], 'NBV 4.5.3, 4.5.4');
    if (o.v > 130) return A('Puls over 130', ['Takyarytmi (ikke sinus)? Ved hæmodynamisk påvirkning: DC-konvertering eller amiodaron'], 'NBV 4.5.3');
    return null;
  },
  tapse: (i, d, o) => o.v != null && o.v < 17 ? A('Nedsat RV-funktion', [
    ['Volumen kun ved CVP under 12–15', lt_(d.cvp, 12)],
    ['RV-svigt med lav CO: inotropi ± NA, sænk RV-afterload', lt_(d.ci, 2.5)],
  ], 'NBV 4.5.4') : null,
  trpg: (i, d, o) => o.v != null && o.v > 46 ? A('PH sandsynlig', ['Vurder RV-funktion', 'Ved RV-svigt: se PAPi og CVP'], 'ESC/ERS 2022; NBV 4.5.4') : null,
};

// Plausibility limits: outside [min,max] the value is NOT used (shown as warning). unit: hint for the commonest unit mistake.
const LIMITS = {
  w: [20, 300], h: [100, 230, (v) => v < 3 ? 'Ser ud som meter: skriv cm' : null], hr: [20, 250],
  sbp: [30, 300], dbp: [10, 200], mapd: [20, 200],
  naDose: [0.001, 5], inoDose: [0.001, 50], naRate: [0, 100], naMg: [0.1, 100], naMl: [1, 1000], inoRate: [0, 200], inoMg: [0.1, 2000], inoMl: [1, 1000],
  lac1: [0.1, 30], lac0: [0.1, 30], uMl: [0, 5000], uH: [0.25, 24],
  cvp: [-5, 40], ivcMm: [3, 40, (v) => v < 3 ? 'Ser ud som cm: skriv mm (fx 18)' : null],
  svo2: [10, 100], sao2: [50, 100], hb: [2, 13, (v) => v > 13 ? 'Ser ud som g/dL eller g/L: Hb skal i mmol/L' : null],
  tapse: [3, 40, (v) => v < 3 ? 'Ser ud som cm: skriv mm (fx 18)' : null], lvef: [5, 85],
  co: [0.5, 20], lvotMm: [12, 35, (v) => v < 5 ? 'Ser ud som cm: skriv mm (fx 21)' : null], vti: [2, 40],
  pcwp: [0, 50], ee: [2, 40], pasp: [5, 150], padp: [0, 80], trpg: [6, 150, (v) => v < 6 ? 'Ser ud som m/s: skriv gradient i mmHg' : null], mpapd: [3, 100],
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
  const bands = m.bandsFn ? m.bandsFn(i, d) : m.bands;
  const normal = m.normalFn ? m.normalFn(i) : m.normal;
  let b = o.v != null && isFinite(o.v) && bands ? band(r(o.v, m.dp), bands) : null;
  // dir: which side of normal a band lies on (display only: 'Markant lav' vs 'Markant høj')
  if (b) { const k = bands.indexOf(b), n = bands.findIndex(x => x.s === 'norm'); b = { ...b, dir: n < 0 || k === n ? null : k < n ? 'low' : 'high' }; }
  const out = { ...o, v: o.v != null && isFinite(o.v) ? o.v : null, b, normal };
  out.adv = ADVICE[m.id] ? ADVICE[m.id](i, d, out) : null;
  return out;
}

const parseNum = (s) => {
  if (s == null) return null;
  s = String(s).trim().replace(',', '.');
  if (s === '' || !/^-?\d*\.?\d+$/.test(s)) return null;
  return parseFloat(s);
};

// Overall assessment for the top of Kredsløb: every row uses all typed values; steps are
// the 2–4 most urgent, in NBV 4.5.3 order (findings, pressure, preload, flow, congestion, escalation).
// Each row: [label, text, status] with status crit / low / norm / '' (unknown).
function assess(i, d) {
  const perf = perfOf(i, d), svr = svrOf(d), ci = d.ci, sbp = num(i, 'sbp'), map = d.map;
  const pc = num(i, 'pcwp'), ee = num(i, 'ee'), papi = papiOf(i, d), rapcwp = d.cvp != null && pc ? d.cvp / pc : null;
  const R = [], S = [];
  const join = (a) => a.filter(Boolean).join(', ');
  // Perfusion signs actually typed
  const lacT = ok(i.lac0, i.lac1) && i.lac0 > 0 ? (i.lac1 - i.lac0) / i.lac0 * 100 : null;
  const ukg = ok(i.uMl, i.uH, i.w) && i.uH > 0 && i.w > 0 ? i.uMl / i.uH / i.w : null;
  const perfWhy = join([i.cCold && 'kølig/marmoreret hud', ok(i.lac1) && i.lac1 > 2 && `laktat ${fmt(i.lac1, 1)}`, ok(i.svo2) && i.svo2 < 55 && `ScvO₂/SvO₂ ${fmt(i.svo2, 0)} %`, ukg != null && ukg < 0.5 && `diurese ${fmt(ukg, 2)} mL/kg/t`]);
  // Congestion: PCWP >18 (else E/e′ >14) or CVP >12
  const wetBy = join([i.cBlines && 'B-linjer bilateralt', pc != null && pc > 18 && `PCWP ${fmt(pc, 0)}`, pc == null && ee != null && ee > 14 && `E/e′ ${fmt(ee, 0)}`, d.cvp != null && d.cvp > 12 && `CVP ${fmt(d.cvp, 0)}`]);
  const wet = wetBy ? true : (pc != null || ee != null || d.cvp != null) ? false : null;
  // 1. Profile (NBV Figur 4.1)
  if (perf == null && wet == null) R.push(['Profil', 'Ukendt: indtast perfusion (laktat, SvO₂, diurese, hud) og fyldning (PCWP, CVP, B-linjer)', '']);
  else {
    const t = `${perf == null ? '?' : perf ? 'Kold' : 'Varm'} og ${wet == null ? '?' : wet ? 'våd' : 'tør'}`;
    R.push(['Profil', t + (perfWhy || wetBy ? ` (${join([perfWhy, wetBy])})` : ''), perf || wet ? 'crit' : perf === false && wet === false ? 'norm' : '']);
  }
  // 2. Which side
  const rv = !!i.fLE || (ok(i.tapse) && i.tapse < 17) || (papi != null && papi < 1.85) || (rapcwp != null && rapcwp >= 0.63);
  const rvKnown = !!i.fLE || ok(i.tapse) || papi != null || rapcwp != null;
  const lv = (ok(i.lvef) && i.lvef < 40) || (pc != null && pc > 18) || (pc == null && ee != null && ee > 14);
  const lvKnown = ok(i.lvef) || pc != null || ee != null;
  const rvWhy = join([i.fLE && 'akut RV-belastning', ok(i.tapse) && i.tapse < 17 && `TAPSE ${fmt(i.tapse, 0)}`, papi != null && papi < 1.85 && `PAPi ${fmt(papi, 2)}`, rapcwp != null && rapcwp >= 0.63 && `RA/PCWP ${fmt(rapcwp, 2)}`]);
  const lvWhy = join([ok(i.lvef) && i.lvef < 40 && `LVEF ${fmt(i.lvef, 0)} %`, pc != null && pc > 18 && `PCWP ${fmt(pc, 0)}`, pc == null && ee != null && ee > 14 && `E/e′ ${fmt(ee, 0)}`]);
  R.push(['Side', rv && lv ? `Biventrikulært (${join([lvWhy, rvWhy])})` : rv ? `RV-domineret (${rvWhy})` : lv ? `LV-domineret (${lvWhy})`
    : rvKnown || lvKnown ? 'Ingen tegn på ventrikelsvigt i de indtastede tal' : 'Ukendt: indtast LVEF, TAPSE eller PCWP', rv || lv ? 'crit' : rvKnown || lvKnown ? 'norm' : '']);
  // 3. Low CO or vasoplegia
  let fl, fs;
  if (ci == null) { fl = 'Ukendt: mål CO (LVOT VTI eller PAK)'; fs = ''; }
  else if (ci < 2.5) {
    fl = svr == null ? `Lav CO (CI ${fmt(ci, 1)}); SVR kræver CVP` : svr < 800 ? `Lav CO og lav SVR (CI ${fmt(ci, 1)}, SVR ${fmt(svr, 0)}): blandet shock` : svr > 1200 ? `Lav CO med kompensatorisk vasokonstriktion (CI ${fmt(ci, 1)}, SVR ${fmt(svr, 0)})` : `Lav CO (CI ${fmt(ci, 1)}, SVR ${fmt(svr, 0)})`;
    fs = 'crit';
  } else if (svr != null && svr < 800) { fl = `Vasoplegi (CI ${fmt(ci, 1)}, SVR ${fmt(svr, 0)})`; fs = 'crit'; }
  else { fl = svr == null ? `CI ${fmt(ci, 1)} er ikke lav; SVR kræver CVP` : `Hverken lav CO eller vasoplegi (CI ${fmt(ci, 1)}, SVR ${fmt(svr, 0)})`; fs = 'norm'; }
  R.push(['Flow', fl, fs]);
  // 4. Perfusion course
  const pparts = join([ok(i.lac1) && (lacT != null ? `laktat ${fmt(i.lac0, 1)} → ${fmt(i.lac1, 1)} (${Math.abs(lacT) < 5 ? 'uændret' : lacT < 0 ? 'fald ' + fmt(-lacT, 0) + ' %' : 'stigning ' + fmt(lacT, 0) + ' %'})` : `laktat ${fmt(i.lac1, 1)}`),
    ok(i.svo2) && `ScvO₂/SvO₂ ${fmt(i.svo2, 0)} %`, ukg != null && `diurese ${fmt(ukg, 2)} mL/kg/t`]);
  const better = lacT != null && lacT <= -5, worse = lacT != null && lacT >= 5;
  R.push(['Perfusion', perf == null ? 'Ukendt: indtast laktat, SvO₂ eller diurese'
    : (perf ? (better ? 'Hypoperfusion, men bedring' : worse ? 'Hypoperfusion, forværring' : 'Hypoperfusion') : 'Ingen tegn på hypoperfusion') + ` (${pparts})`,
    perf == null ? '' : perf ? 'crit' : 'norm']);
  // 5. Support vs NBV Tabel 4.2
  const na = i.naOn === 'nej' ? null : naDoseOf(i), g = INO[i.inoDrug], ino = g ? inoDoseOf(i) : null;
  const naT = d.naOn === false ? 'ingen NA' : na != null ? `NA ${fmt(na, 2)} µg/kg/min (${na > 0.5 ? 'over' : na < 0.01 ? 'under' : 'inden for'} NBV 0,01–0,5)` : d.naOn ? 'NA, dosis ukendt' : null;
  const inoT = i.inoDrug === 'ingen' ? 'ingen inotropi' : g ? (ino != null ? `${g.n.toLowerCase()} ${fmt(ino, g.dp, true)} µg/kg/min (${ino > g.hi ? 'over' : ino < g.lo ? 'under' : 'inden for'} NBV ${fmt(g.lo, g.dp, true)}–${fmt(g.hi, g.dp, true)})` : `${g.n.toLowerCase()}, dosis ukendt`) : null;
  R.push(['Støtte', naT || inoT ? join([naT, inoT]) : 'Ikke angivet', (na != null && na > 0.5) || (g && ino != null && ino > g.hi) ? 'crit' : naT || inoT ? 'norm' : '']);
  // 6. Steps, most urgent first
  for (const f of FINDINGS) { const a = i[f.id] && findAdv(f, i, d); if (!a) continue; const k = Math.max(0, a.hit ? a.hit.indexOf(true) : 0); S.push(a.step || `${a.h}: ${a.b[k].charAt(0).toLowerCase() + a.b[k].slice(1)}`); }
  const lowP = (map != null && map < 65) || (sbp != null && sbp < 90);
  const lowCi = ci != null && ci < 2.5, cpo = map != null && d.co != null ? map * d.co / 451 : null;
  const naHigh = na != null && na > 0.5, inoTop = !!(g && ino != null && ino >= g.hi);
  // Refractory cardiogenic shock: low CI with hypoperfusion or hypotension although support is already
  // high (NA over NBV, inotrope at the top). Escalation then comes before the rest.
  const refractory = lowCi && (perf || lowP) && d.support === true && (naHigh || inoTop);
  if (refractory) {
    const what = join([naHigh && 'NA over NBV-interval', inoTop && `${g.n.toLowerCase()} i toppen af NBV-intervallet`, cpo != null && cpo < 0.6 && `CPO ${fmt(cpo, 2)}`]);
    const room = g && g.smpc && ino != null && ino < g.smpc ? `. Indtil da kan ${g.n.toLowerCase()} øges ud over NBV (produktresumé ${g.smpcTxt} µg/kg/min)` : '';
    S.push(`Refraktært kardiogent shock (CI ${fmt(ci, 1)}; ${what}): drøft MCS og overflytning til invasivt center nu${room}`);
  }
  if (lowP && !refractory) {
    if (d.naOn !== true) S.push('Start noradrenalin til MAP >65');
    else if (ci != null && ci >= 2.5 && svr != null && svr < 800 && naHigh) S.push('Vasoplegi på høj NA: overvej vasopressin');
    else S.push('Øg NA til MAP >65');
  }
  if (lowCi && wet === false && d.cvp != null && d.cvp <= 12) S.push('Væskebolus 250–500 mL; stop ved manglende effekt');
  if (lowCi && perf) {
    if (!d.inoOn) S.push('Start inotropi: dobutamin 4 µg/kg/min eller milrinon');
    else if (g && ino != null && ino < g.hi) S.push(`Øg ${g.n.toLowerCase()} (NBV op til ${fmt(g.hi, g.dp, true)} µg/kg/min)`);
  }
  if (!refractory && ((cpo != null && cpo < 0.6) || (ci != null && ci <= 2.2 && d.support && perf && worse)))
    S.push('Drøft MCS og overflytning til invasivt center tidligt' + (cpo != null && cpo < 0.6 ? ` (CPO ${fmt(cpo, 2)})` : ''));
  if (rv && (lowCi || (d.cvp != null && d.cvp > 12))) S.push('RV-svigt: ingen ekstra volumen ved højt CVP, sænk RV-afterload, inotropi ± NA');
  if (wet) S.push(perf && !S.some(x => /inotropi/i.test(x)) ? 'Kold og våd: inotropi og loopdiuretikum' : 'Loopdiuretikum mod kongestion');
  if (ci == null && (lowP || perf)) S.push('Mål CO (LVOT VTI eller PAK) for at skelne lav CO fra vasoplegi');
  if (worse && S.length < 4) S.push('Laktat stiger: eskalér behandlingen');
  return { rows: R, steps: [...new Set(S)].slice(0, 4), src: 'DCS NBV 2026 kap. 4 (Figur 4.1, 4.5.3, 4.5.4, Tabel 4.2)' };
}

if (typeof module !== 'undefined') module.exports = { findAdv, SIGNS, assess, clean, LIMITS, derive, METRICS, EXTRA, WALKX, TARGETS, ADVICE, FINDINGS, evaluate, fmt, parseNum, dose, INO };
