// ============================================
// CEO TRACKER AI - Main Application
// Design Claude · AI Avansat · PWA Offline
// ============================================

const today = new Date().toISOString().split('T')[0];

// === METRICI STANDARD ===
const STANDARD_METRICS = {
  trezire: { id: 'trezire', name: 'Ora de trezire', emoji: '🌅', type: 'time', group: 'acc-amber', standard: true, direction: 'lower' },
  culcare: { id: 'culcare', name: 'Ora de culcare', emoji: '🛏️', type: 'time', group: 'acc-amber', standard: true, target: '22:30', direction: 'exact' },
  telefon: { id: 'telefon', name: 'Minute telefon (social media)', emoji: '📵', type: 'number', group: 'acc-red', standard: true, target: 60, direction: 'lower' },
  secret: { id: 'secret', name: 'Obicei secret evitat', emoji: '🔒', type: 'yesno', group: 'acc-purple', standard: true },
  idei: { id: 'idei', name: 'Idei aplicate din cărți', emoji: '💡', type: 'number', group: 'acc-blue', standard: true, target: 1, direction: 'higher' },
  pagini: { id: 'pagini', name: 'Pagini citite', emoji: '📚', type: 'number', group: 'acc-blue', standard: true, target: 10, direction: 'higher' },
  skilluri: { id: 'skilluri', name: 'Skill-uri noi învățate', emoji: '⚡', type: 'number', group: 'acc-blue', standard: true, target: 2, direction: 'higher' }
};

const STANDARD_DAYTYPES = {
  lucru: { id: 'lucru', name: 'Lucru', emoji: '💼', trezire: '06:45', culcare: '22:30', standard: true },
  scoala: { id: 'scoala', name: 'Școală', emoji: '🏫', trezire: '06:00', culcare: '22:30', standard: true },
  liber: { id: 'liber', name: 'Acasă', emoji: '🏠', trezire: '08:00', culcare: '22:30', standard: true }
};

const DEFAULT_WEIGHTS = {
  trezire: 0.15, culcare: 0.15, telefon: 0.20, secret: 0.15,
  idei: 0.15, pagini: 0.10, skilluri: 0.10
};

let state = {
  customMetrics: {},
  customDayTypes: {},
  weights: { ...DEFAULT_WEIGHTS },
  goal: '',
  goalText: '',
  lastAIRun: null,
  history: [],
  currentDay: { dayType: null, metrics: {}, secretEvitat: null },
  notifEnabled: false
};

// === SAVE / LOAD ===
function saveState() { localStorage.setItem('ceo_state', JSON.stringify(state)); }
function loadState() {
  const saved = localStorage.getItem('ceo_state');
  if (saved) state = { ...state, ...JSON.parse(saved) };
  const todayData = localStorage.getItem(`day_${today}`);
  if (todayData) state.currentDay = JSON.parse(todayData);
}

function getAllMetrics() { return { ...STANDARD_METRICS, ...state.customMetrics }; }
function getAllDayTypes() { return { ...STANDARD_DAYTYPES, ...state.customDayTypes }; }

// === SCORING ===
function timeToMin(t) { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; }

function scoreTime(value, target, direction = 'exact') {
  if (!value) return { score: 0, msg: '' };
  if (!target) return { score: 0, msg: '' };
  let actualMin = timeToMin(value);
  const targetMin = timeToMin(target);
  if (actualMin === null || targetMin === null) return { score: 0, msg: '' };
  if (direction === 'exact' && target === '22:30' && actualMin < 360) actualMin += 1440;
  const diff = actualMin - targetMin;
  
  if (direction === 'exact') {
    if (Math.abs(diff) <= 15) return { score: 10, msg: 'La timp' };
    if (diff < 0 && diff >= -60) return { score: 9, msg: `Cu ${Math.abs(diff)} min mai devreme` };
    if (diff < -60) return { score: 7, msg: `Prea devreme (${Math.abs(diff)} min)` };
    if (diff <= 30) return { score: 8, msg: `Întârziere mică (+${diff} min)` };
    if (diff <= 60) return { score: 6, msg: `Întârziere (+${diff} min)` };
    if (diff <= 90) return { score: 4, msg: `Întârziere mare (+${diff} min)` };
    if (diff <= 120) return { score: 2, msg: `Foarte târziu (+${diff} min)` };
    return { score: 1, msg: 'Extrem de târziu' };
  }
  if (direction === 'lower') {
    if (diff <= -30) return { score: 10, msg: 'Mult mai devreme!' };
    if (diff <= 0) return { score: 10, msg: 'La target sau mai devreme' };
    if (diff <= 15) return { score: 9, msg: `Aproape (+${diff} min)` };
    if (diff <= 30) return { score: 7, msg: `OK (+${diff} min)` };
    if (diff <= 60) return { score: 5, msg: `Întârziere (+${diff} min)` };
    if (diff <= 120) return { score: 3, msg: `Întârziere mare (+${diff} min)` };
    return { score: 1, msg: 'Foarte târziu' };
  }
  return { score: 5, msg: '' };
}

function scoreNumber(value, target, direction = 'higher') {
  if (value === null || value === '' || isNaN(value)) return { score: 0, msg: '' };
  value = parseFloat(value);
  if (direction === 'higher') {
    if (value >= target * 2) return { score: 10, msg: `SUPER! ${value}` };
    if (value >= target) return { score: 10, msg: `Target atins (${value})` };
    return { score: (value / target) * 10, msg: `${value}/${target}` };
  }
  if (direction === 'lower') {
    if (value === 0) return { score: 10, msg: 'PERFECT! Zero!' };
    if (value <= target * 0.25) return { score: 9.5, msg: `Excelent (${value})` };
    if (value <= target * 0.5) return { score: 9, msg: `Foarte bun (${value})` };
    if (value <= target) return { score: 7.5, msg: `Sub target (${value})` };
    if (value <= target * 1.5) return { score: 6, msg: `Peste (${value})` };
    if (value <= target * 2) return { score: 4, msg: `Mult (${value})` };
    return { score: 1, msg: `Prea mult (${value})` };
  }
  if (direction === 'exact') {
    const diff = Math.abs(value - target);
    if (diff === 0) return { score: 10, msg: 'Exact la target!' };
    if (diff <= target * 0.1) return { score: 9, msg: `Aproape (${value})` };
    return { score: 4, msg: `Departe (${value})` };
  }
  return { score: 5, msg: '' };
}

function scoreYesNo(value) {
  if (value === null || value === undefined) return { score: 0, msg: '' };
  if (value === true) return { score: 10, msg: 'Ai reușit!' };
  return { score: 0, msg: 'Mâine reușești!' };
}

function scoreScale(value) {
  if (value === null || value === undefined) return { score: 0, msg: '' };
  return { score: value, msg: `Auto-evaluare: ${value}/10` };
}

function calculateMetricScore(metricId, value) {
  const metric = getAllMetrics()[metricId];
  if (!metric) return { score: 0, msg: '' };
  if (metric.type === 'time') {
    let target = metric.target;
    if (metricId === 'trezire') {
      // Folosește tipul zilei sau target default '06:00'
      target = state.currentDay.dayType ? (getAllDayTypes()[state.currentDay.dayType]?.trezire || '06:00') : '06:00';
    }
    if (metricId === 'culcare') {
      target = state.currentDay.dayType ? (getAllDayTypes()[state.currentDay.dayType]?.culcare || '22:30') : '22:30';
    }
    // Safety check pentru target invalid
    if (!target) target = '00:00';
    return scoreTime(value, target, metric.direction || 'exact');
  }
  if (metric.type === 'number') return scoreNumber(value, metric.target, metric.direction || 'higher');
  if (metric.type === 'yesno') return scoreYesNo(value);
  if (metric.type === 'scale') return scoreScale(value);
  return { score: 0, msg: '' };
}

function calculateGrade() {
  const allMetrics = getAllMetrics();
  let totalGrade = 0;
  const breakdown = [];
  for (const metricId in allMetrics) {
    const metric = allMetrics[metricId];
    let value;
    if (metricId === 'secret') value = state.currentDay.secretEvitat;
    else value = state.currentDay.metrics[metricId];
    const result = calculateMetricScore(metricId, value);
    const weight = state.weights[metricId] || (1 / Object.keys(allMetrics).length);
    const contrib = result.score * weight;
    totalGrade += contrib;
    breakdown.push({ ...metric, score: result.score, msg: result.msg, weight, contrib });
  }
  return { grade: totalGrade, breakdown };
}

function getFinalLevel(grade) {
  if (grade >= 9.5) return { emoji: '🔥', text: 'CEO MODE', class: 'l-10' };
  if (grade >= 9) return { emoji: '⭐', text: 'EXCELENT', class: 'l-9' };
  if (grade >= 8) return { emoji: '✨', text: 'FOARTE BUN', class: 'l-8' };
  if (grade >= 7) return { emoji: '✅', text: 'BUN', class: 'l-7' };
  if (grade >= 5) return { emoji: '👍', text: 'ACCEPTABIL', class: 'l-5' };
  if (grade >= 3) return { emoji: '⚠️', text: 'SLAB', class: 'l-3' };
  return { emoji: '💪', text: 'POȚI MAI MULT', class: 'l-1' };
}

// ============================================
// AI ULTRA-POWERFUL ENGINE
// ============================================

function analyzePerformance() {
  const result = {};
  const recent = state.history.slice(0, 14);
  if (recent.length < 1) return result;
  const allMetrics = getAllMetrics();
  for (const id in allMetrics) {
    const scores = [];
    recent.forEach(day => {
      let value;
      if (id === 'secret') value = day.secretEvitat;
      else value = day.metrics?.[id];
      const tmpDayType = state.currentDay.dayType;
      state.currentDay.dayType = day.dayType;
      const s = calculateMetricScore(id, value);
      state.currentDay.dayType = tmpDayType;
      if (value !== undefined && value !== null && value !== '') scores.push(s.score);
    });
    if (scores.length === 0) continue;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    let trend = 0;
    if (scores.length >= 6) {
      const r3 = scores.slice(0, 3).reduce((a, b) => a + b, 0) / 3;
      const o3 = scores.slice(-3).reduce((a, b) => a + b, 0) / 3;
      if (o3 > 0) trend = ((r3 - o3) / o3) * 100;
    }
    const std = Math.sqrt(scores.reduce((sum, s) => sum + Math.pow(s - avg, 2), 0) / scores.length);
    result[id] = { avgScore: avg, trend, count: scores.length, std, scores };
  }
  return result;
}

function detectPatterns() {
  const patterns = [];
  if (state.history.length < 7) return patterns;
  
  // Pattern 1: Performanță pe zilele săptămânii
  const weekdays = ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'];
  const weekdayScores = Array(7).fill(0).map(() => []);
  state.history.forEach(e => {
    const d = new Date(e.data).getDay();
    weekdayScores[d].push(e.grade);
  });
  const weekdayAvgs = weekdayScores.map((s, i) => ({
    day: weekdays[i],
    avg: s.length > 0 ? s.reduce((a, b) => a + b, 0) / s.length : null,
    count: s.length
  })).filter(w => w.count >= 2);
  
  if (weekdayAvgs.length > 0) {
    const sorted = [...weekdayAvgs].sort((a, b) => b.avg - a.avg);
    if (sorted.length >= 2 && sorted[0].avg - sorted[sorted.length-1].avg > 2) {
      patterns.push({
        icon: '📅',
        title: `${sorted[0].day} = ziua ta puternică`,
        desc: `Media ta de ${sorted[0].avg.toFixed(1)}/10, în timp ce ${sorted[sorted.length-1].day} ai doar ${sorted[sorted.length-1].avg.toFixed(1)}/10.`,
        action: `Învață ce faci diferit ${sorted[0].day} și aplică în restul săptămânii.`
      });
    }
  }
  
  // Pattern 2: Streak detection
  let currentStreak = 0;
  for (const e of state.history) {
    if (e.grade >= 7) currentStreak++;
    else break;
  }
  if (currentStreak >= 3) {
    patterns.push({
      icon: '🔥',
      title: `Streak: ${currentStreak} zile peste 7.0!`,
      desc: `Ai un val de momentum pozitiv. Continuă ritmul!`,
      action: `Nu rata mâine — fiecare zi adăugată face streak-ul mai puternic.`
    });
  }
  
  // Pattern 3: Tendință generală
  if (state.history.length >= 10) {
    const last5 = state.history.slice(0, 5).reduce((s, e) => s + e.grade, 0) / 5;
    const prev5 = state.history.slice(5, 10).reduce((s, e) => s + e.grade, 0) / 5;
    const change = ((last5 - prev5) / prev5) * 100;
    if (change > 15) {
      patterns.push({
        icon: '📈',
        title: 'Tendință puternic ascendentă!',
        desc: `Ultimele 5 zile sunt cu ${change.toFixed(0)}% mai bune decât anterior.`,
        action: `Ești pe drumul cel bun — păstrează rutina.`
      });
    } else if (change < -15) {
      patterns.push({
        icon: '📉',
        title: 'Tendință descendentă',
        desc: `Ultimele 5 zile sunt cu ${Math.abs(change).toFixed(0)}% mai slabe.`,
        action: `Identifică ce s-a schimbat și revino la rutina anterioară.`
      });
    }
  }
  
  // Pattern 4: Consistență
  const perf = analyzePerformance();
  for (const id in perf) {
    if (perf[id].count < 5) continue;
    const m = getAllMetrics()[id];
    if (!m) continue;
    if (perf[id].std < 1.5 && perf[id].avgScore >= 8) {
      patterns.push({
        icon: '🎯',
        title: `Consistență excelentă la ${m.emoji} ${m.name}`,
        desc: `Variație foarte mică — ai automatizat acest obicei!`,
        action: `Folosește acest skill ca model pentru alte obiceiuri.`
      });
    }
    if (perf[id].std > 3) {
      patterns.push({
        icon: '⚠️',
        title: `Inconsistență la ${m.emoji} ${m.name}`,
        desc: `Variezi foarte mult de la o zi la alta.`,
        action: `Creează o rutină fixă pentru această metrică.`
      });
    }
  }
  
  return patterns;
}

function detectCorrelations() {
  const correlations = [];
  if (state.history.length < 7) return correlations;
  
  const allMetrics = getAllMetrics();
  const metricIds = Object.keys(allMetrics);
  
  // Pentru fiecare metrică, calculează corelația cu nota finală
  for (const id of metricIds) {
    const pairs = [];
    state.history.forEach(e => {
      let v;
      if (id === 'secret') v = e.secretEvitat;
      else v = e.metrics?.[id];
      if (v === undefined || v === null || v === '') return;
      
      const tmpDayType = state.currentDay.dayType;
      state.currentDay.dayType = e.dayType;
      const s = calculateMetricScore(id, v);
      state.currentDay.dayType = tmpDayType;
      pairs.push([s.score, e.grade]);
    });
    
    if (pairs.length < 5) continue;
    
    // Calculează coeficient corelație Pearson
    const n = pairs.length;
    const sumX = pairs.reduce((s, p) => s + p[0], 0);
    const sumY = pairs.reduce((s, p) => s + p[1], 0);
    const sumXY = pairs.reduce((s, p) => s + p[0] * p[1], 0);
    const sumX2 = pairs.reduce((s, p) => s + p[0] * p[0], 0);
    const sumY2 = pairs.reduce((s, p) => s + p[1] * p[1], 0);
    const num = (n * sumXY) - (sumX * sumY);
    const den = Math.sqrt(((n * sumX2) - (sumX * sumX)) * ((n * sumY2) - (sumY * sumY)));
    if (den === 0) continue;
    const r = num / den;
    
    const m = allMetrics[id];
    if (!m) continue;
    if (Math.abs(r) > 0.5) {
      correlations.push({
        metric: m,
        r,
        impact: r > 0 ? 'pozitivă' : 'negativă',
        strength: Math.abs(r) > 0.7 ? 'puternică' : 'moderată'
      });
    }
  }
  
  return correlations.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
}

function generatePredictions() {
  if (state.history.length < 7) return null;
  
  const last7 = state.history.slice(0, 7);
  const avg = last7.reduce((s, e) => s + e.grade, 0) / last7.length;
  
  // Predicție pe baza tendinței
  let trend = 0;
  if (state.history.length >= 14) {
    const r7 = avg;
    const p7 = state.history.slice(7, 14).reduce((s, e) => s + e.grade, 0) / 7;
    trend = (r7 - p7) / 7; // creștere/scădere pe zi
  }
  
  const pred30 = Math.max(0, Math.min(10, avg + trend * 30));
  const pred90 = Math.max(0, Math.min(10, avg + trend * 90));
  const pred365 = Math.max(0, Math.min(10, avg + trend * 365));
  
  return {
    current: avg,
    pred30, pred90, pred365,
    trend
  };
}

function generateCoachAdvice() {
  const messages = [];
  const perf = analyzePerformance();
  const today = new Date();
  const weekday = today.getDay();
  const allMetrics = getAllMetrics();
  
  // Mesaj de bun-venit personalizat
  const hour = today.getHours();
  let greeting = 'Bună ziua';
  if (hour < 12) greeting = 'Bună dimineața';
  else if (hour < 18) greeting = 'Bună ziua';
  else greeting = 'Bună seara';
  
  if (state.history.length === 0) {
    messages.push({
      title: `${greeting}! Bine ai venit 👋`,
      text: 'Completează prima ta zi pentru ca AI-ul să înceapă să te cunoască. Cu fiecare zi completată, sfaturile vor deveni mai precise și personalizate.'
    });
    return messages;
  }
  
  // Analiză zi specifică
  const yesterdayDate = new Date(today);
  yesterdayDate.setDate(today.getDate() - 1);
  const yesterdayKey = yesterdayDate.toISOString().split('T')[0];
  const yesterday = state.history.find(e => e.data === yesterdayKey);
  
  if (yesterday) {
    if (yesterday.grade >= 9) {
      messages.push({
        title: `${greeting}! Ieri ai fost extraordinar 🔥`,
        text: `Cu nota de **${yesterday.grade.toFixed(2)}** ai dovedit că poți. Astăzi e despre **consistență** — repetă ce a mers ieri.`
      });
    } else if (yesterday.grade < 5) {
      messages.push({
        title: `${greeting}! Astăzi e o zi nouă 💪`,
        text: `Ieri nu a fost ce-ți doreai (${yesterday.grade.toFixed(2)}), dar asta nu definește azi. **Concentrează-te pe doar UNA** dintre metrici și fă-o foarte bine.`
      });
    }
  }
  
  // Identifică cea mai slabă metrică
  let weakest = null;
  let weakestScore = 11;
  for (const id in perf) {
    if (perf[id].avgScore < weakestScore && perf[id].count >= 3) {
      weakestScore = perf[id].avgScore;
      weakest = id;
    }
  }
  if (weakest && weakestScore < 6) {
    const m = allMetrics[weakest];
    messages.push({
      title: `Focus zilnic: ${m.emoji} ${m.name}`,
      text: `Aceasta e zona ta cea mai vulnerabilă (medie **${weakestScore.toFixed(1)}/10**). Dacă o îmbunătățești cu 2 puncte, nota generală va crește semnificativ.`
    });
  }
  
  // Recomandare bazată pe ziua săptămânii
  const weekdayNames = ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'];
  if (weekday === 1) {
    messages.push({
      title: '🎯 Luni — fundamentul săptămânii',
      text: 'Felul în care începi luni va determina restul săptămânii. **Trezirea la timp + 0 telefon dimineața** = pas decisiv.'
    });
  } else if (weekday === 0) {
    messages.push({
      title: '🧘 Duminică — recapitulare',
      text: 'Analizează săptămâna care a trecut. **Ce a mers?** Ce trebuie schimbat? Planifică următoarea săptămână cu obiective concrete.'
    });
  } else if (weekday === 5) {
    messages.push({
      title: '⚠️ Vineri — capcana relaxării',
      text: 'Multă lume pierde momentul vineri. **Mențină disciplina** — pe sâmbătă vei mulțumi.'
    });
  }
  
  return messages;
}

function getDailySuggestion() {
  if (state.history.length < 3) return null;
  const perf = analyzePerformance();
  const allMetrics = getAllMetrics();
  
  // Găsește prioritatea de azi
  let priority = null;
  let prioScore = 11;
  for (const id in perf) {
    const importance = state.weights[id] || 0.1;
    const opportunityScore = (10 - perf[id].avgScore) * importance;
    if (opportunityScore > prioScore || priority === null) {
      prioScore = opportunityScore;
      priority = { id, ...perf[id] };
    }
  }
  
  if (!priority) return null;
  const m = allMetrics[priority.id];
  if (!m) return null;
  
  return {
    metric: m,
    avgScore: priority.avgScore,
    suggestion: `Concentrează-te azi pe **${m.name}**. Media ta e **${priority.avgScore.toFixed(1)}/10** — dacă atingi 8.0 astăzi, vei vedea diferența imediată în nota finală.`
  };
}

// === AI WEIGHT CALCULATION ===
function runAI(goalKey, goalText) {
  const allMetrics = getAllMetrics();
  const metricIds = Object.keys(allMetrics);
  const baseWeights = {};
  
  const goalProfiles = {
    ceo: { trezire: 1.3, culcare: 1.3, telefon: 1.5, secret: 1.2, idei: 1.4, pagini: 1.3, skilluri: 1.4 },
    slabit: { trezire: 1.1, culcare: 1.2, telefon: 1.0, secret: 1.0, idei: 0.8, pagini: 0.7, skilluri: 0.8 },
    citit: { trezire: 0.9, culcare: 1.0, telefon: 1.3, secret: 0.9, idei: 1.3, pagini: 1.5, skilluri: 1.2 },
    productiv: { trezire: 1.4, culcare: 1.4, telefon: 1.6, secret: 1.2, idei: 1.0, pagini: 0.9, skilluri: 1.0 },
    sportiv: { trezire: 1.5, culcare: 1.3, telefon: 0.8, secret: 1.0, idei: 0.7, pagini: 0.6, skilluri: 0.8 },
    disciplina: { trezire: 1.3, culcare: 1.3, telefon: 1.4, secret: 1.5, idei: 0.9, pagini: 0.9, skilluri: 0.9 }
  };
  
  let profile = goalProfiles[goalKey] || {};
  
  if (goalKey === 'custom' && goalText) {
    profile = {};
    const lower = goalText.toLowerCase();
    if (/(ceo|antreprenor|afac|business|firm|companie)/i.test(lower)) {
      profile.idei = 1.4; profile.skilluri = 1.4; profile.telefon = 1.5; profile.trezire = 1.3;
    }
    if (/(citi|carte|cărți|book|read)/i.test(lower)) {
      profile.pagini = 1.6; profile.idei = 1.3; profile.skilluri = 1.2;
    }
    if (/(slăb|grăs|greut|kg|kilogr|burtă)/i.test(lower)) {
      profile.trezire = 1.2; profile.culcare = 1.2;
    }
    if (/(sport|sală|fitness|alergat|musc)/i.test(lower)) {
      profile.trezire = 1.4; profile.culcare = 1.3;
    }
    if (/(telefon|social|instagram|tiktok|facebook|youtube)/i.test(lower)) {
      profile.telefon = 1.8;
    }
    if (/(disciplin|consecvent|obicei|rutin)/i.test(lower)) {
      profile.secret = 1.5; profile.telefon = 1.3; profile.trezire = 1.3; profile.culcare = 1.3;
    }
    if (/(productiv|eficient|timp|focus|concentr)/i.test(lower)) {
      profile.telefon = 1.6; profile.trezire = 1.3;
    }
    if (/(învăț|skill|abilit|stud|școal|examen)/i.test(lower)) {
      profile.skilluri = 1.5; profile.pagini = 1.3; profile.idei = 1.3;
    }
  }
  
  for (const id of metricIds) {
    const standardBase = DEFAULT_WEIGHTS[id] || (1 / metricIds.length);
    baseWeights[id] = standardBase * (profile[id] || 1);
  }
  
  const performanceData = analyzePerformance();
  const performanceAdjustments = {};
  const explanationParts = [];
  
  if (state.history.length >= 3) {
    for (const id of metricIds) {
      const perf = performanceData[id];
      if (!perf) continue;
      if (perf.avgScore < 5) {
        performanceAdjustments[id] = 1.4;
        explanationParts.push(`📈 **${getAllMetrics()[id].emoji} ${getAllMetrics()[id].name}**: pondere mărită cu 40% (scor mediu doar ${perf.avgScore.toFixed(1)}/10)`);
      } else if (perf.avgScore < 7) {
        performanceAdjustments[id] = 1.15;
        explanationParts.push(`📊 **${getAllMetrics()[id].emoji} ${getAllMetrics()[id].name}**: pondere mărită cu 15%`);
      } else if (perf.avgScore >= 9) {
        performanceAdjustments[id] = 0.75;
        explanationParts.push(`✅ **${getAllMetrics()[id].emoji} ${getAllMetrics()[id].name}**: redusă cu 25% (excelent: ${perf.avgScore.toFixed(1)}/10)`);
      } else if (perf.avgScore >= 8) {
        performanceAdjustments[id] = 0.9;
      } else {
        performanceAdjustments[id] = 1.0;
      }
      if (perf.trend < -10) {
        performanceAdjustments[id] = (performanceAdjustments[id] || 1) * 1.2;
        explanationParts.push(`⚠️ **${getAllMetrics()[id].emoji} ${getAllMetrics()[id].name}**: în scădere cu ${Math.abs(perf.trend).toFixed(0)}%`);
      }
    }
  }
  
  const finalWeights = {};
  for (const id of metricIds) finalWeights[id] = baseWeights[id] * (performanceAdjustments[id] || 1);
  const sum = Object.values(finalWeights).reduce((a, b) => a + b, 0);
  for (const id of metricIds) finalWeights[id] = finalWeights[id] / sum;
  
  const goalNames = {
    ceo: 'CEO/Antreprenor', slabit: 'Slăbit/Sănătate', citit: 'Citit mai mult',
    productiv: 'Productivitate', sportiv: 'Sportiv/Fitness', disciplina: 'Disciplină personală',
    custom: 'obiectiv personalizat'
  };
  
  let explanation = `**🤖 Analiza AI completă**\n\n`;
  explanation += `**🎯 Obiectiv:** ${goalNames[goalKey]}\n`;
  if (goalKey === 'custom' && goalText) explanation += `*"${goalText}"*\n`;
  explanation += `\n**📊 Date analizate:** ${state.history.length} zile\n\n`;
  
  if (explanationParts.length > 0) {
    explanation += `**🔍 Ajustări pe baza performanței:**\n\n`;
    explanation += explanationParts.join('\n\n') + '\n\n';
  } else {
    explanation += `*Mai puțin de 3 zile în istoric — completează datele zilnic pentru ca AI-ul să devină mai precis.*\n\n`;
  }
  
  const sorted = Object.entries(finalWeights).sort((a, b) => b[1] - a[1]).slice(0, 3);
  explanation += `**🎯 Top 3 priorități acum:**\n`;
  sorted.forEach((entry, i) => {
    const m = getAllMetrics()[entry[0]];
    explanation += `${i+1}. ${m.emoji} ${m.name} — **${(entry[1]*100).toFixed(1)}%**\n`;
  });
  
  return { weights: finalWeights, explanation };
}

function recalculateAI() {
  const goalKey = document.getElementById('goalSelect').value;
  const goalText = document.getElementById('goalCustom').value;
  if (!goalKey) { alert('Alege un obiectiv mai întâi!'); return; }
  if (goalKey === 'custom' && !goalText.trim()) { alert('Scrie obiectivul tău personalizat!'); return; }
  
  const result = runAI(goalKey, goalText);
  state.weights = result.weights;
  state.goal = goalKey;
  state.goalText = goalText;
  state.lastAIRun = new Date().toISOString();
  saveState();
  
  document.getElementById('aiExplanation').style.display = 'block';
  document.getElementById('aiExplanation').innerHTML = result.explanation.replace(/\n/g, '<br>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  
  renderAIPage();
  render();
}

function onGoalChange() {
  const val = document.getElementById('goalSelect').value;
  document.getElementById('goalCustom').style.display = val === 'custom' ? 'block' : 'none';
}

function checkAutoRecalculate() {
  if (!state.goal) return;
  const now = new Date();
  if (now.getDay() !== 0) return;
  if (state.lastAIRun) {
    const last = new Date(state.lastAIRun);
    if (Math.floor((now - last) / (1000 * 60 * 60 * 24)) < 7) return;
  }
  if (state.history.length >= 3) {
    const result = runAI(state.goal, state.goalText);
    state.weights = result.weights;
    state.lastAIRun = new Date().toISOString();
    saveState();
    showNotification('🤖 AI a recalculat ponderile', 'Verifică noile priorități în secțiunea AI.');
  }
}

// ============================================
// RENDER
// ============================================
function renderDayTypeSwitch() {
  const container = document.getElementById('daytypeSwitch');
  const types = getAllDayTypes();
  container.innerHTML = Object.values(types).map(t => `
    <button class="day-btn ${state.currentDay.dayType === t.id ? 'active' : ''}" onclick="setDayType('${t.id}')">
      <span class="emoji">${t.emoji}</span>
      <span class="label">${t.name}</span>
      <span class="time">${t.trezire}</span>
    </button>
  `).join('');
}

function renderMetricInputs() {
  const container = document.getElementById('metricsContainer');
  const metrics = getAllMetrics();
  let html = '';
  for (const id in metrics) {
    const m = metrics[id];
    const weight = ((state.weights[id] || (1/Object.keys(metrics).length)) * 100).toFixed(0);
    let value;
    if (id === 'secret') value = state.currentDay.secretEvitat;
    else value = state.currentDay.metrics[id];
    
    let targetText = '';
    if (id === 'trezire' && state.currentDay.dayType) targetText = `Target: ${getAllDayTypes()[state.currentDay.dayType]?.trezire}`;
    else if (id === 'culcare') targetText = `Target: ${m.target || '22:30'}`;
    else if (m.target !== undefined && m.target !== null) targetText = `Target: ${m.target} (${m.direction === 'lower' ? 'cât mai puțin' : m.direction === 'higher' ? 'cât mai mult' : 'exact'})`;
    
    const result = calculateMetricScore(id, value);
    
    html += `<div class="input-block ${m.group || 'acc-accent'}">`;
    html += `<div class="input-row"><span class="input-name">${m.emoji} ${m.name}</span><span class="input-weight">${weight}%</span></div>`;
    if (targetText) html += `<div class="input-target">${targetText}</div>`;
    if (m.type === 'time') {
      html += `<input type="time" id="m_${id}" value="${value || ''}" onchange="updateMetric('${id}', this.value)">`;
    } else if (m.type === 'number') {
      html += `<input type="number" id="m_${id}" value="${value || ''}" placeholder="ex: ${m.target || 0}" min="0" oninput="updateMetric('${id}', this.value)">`;
    } else if (m.type === 'yesno') {
      html += `<div class="yn-row">
        <button class="yn-btn ${value === true ? 'active yes' : ''}" onclick="updateMetric('${id}', true)">✅ DA</button>
        <button class="yn-btn ${value === false ? 'active no' : ''}" onclick="updateMetric('${id}', false)">❌ NU</button>
      </div>`;
    } else if (m.type === 'scale') {
      html += `<div class="scale-row">`;
      for (let i = 1; i <= 10; i++) html += `<button class="scale-btn ${value === i ? 'active' : ''}" onclick="updateMetric('${id}', ${i})">${i}</button>`;
      html += `</div>`;
    }
    if (result.msg) html += `<div class="feedback">${result.msg} · ${result.score.toFixed(1)}/10</div>`;
    html += `</div>`;
  }
  container.innerHTML = html;
}

function updateMetric(id, value) {
  if (id === 'secret') state.currentDay.secretEvitat = value;
  else state.currentDay.metrics[id] = value;
  render();
}

function setDayType(typeId) {
  state.currentDay.dayType = typeId;
  render();
}

function renderCoach() {
  const container = document.getElementById('coachContainer');
  const messages = generateCoachAdvice();
  const sugg = getDailySuggestion();
  let html = '';
  messages.forEach(m => {
    html += `<div class="coach-msg"><strong>${m.title}</strong><br>${m.text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</div>`;
  });
  if (sugg) {
    html += `<div class="coach-msg" style="border-left-color:#4ade80"><strong>🎯 Sugestie pentru azi</strong><br>${sugg.suggestion.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</div>`;
  }
  container.innerHTML = html;
}

function render() {
  renderDayTypeSwitch();
  renderMetricInputs();
  renderCoach();
  
  const { grade, breakdown } = calculateGrade();
  const level = getFinalLevel(grade);
  
  document.getElementById('gradeValue').textContent = grade > 0 ? grade.toFixed(2) : '—';
  document.getElementById('gradeText').textContent = level.text;
  document.getElementById('gradeCard').className = 'grade-hero ' + level.class;
  
  const breakdownHTML = breakdown.map(b => {
    const bg = b.score >= 7 ? 'rgba(74,222,128,0.15)' : b.score >= 5 ? 'rgba(251,191,36,0.15)' : 'rgba(239,68,68,0.15)';
    const txt = b.score >= 7 ? '#86efac' : b.score >= 5 ? '#fcd34d' : '#fca5a5';
    return `<div class="brk-item"><span class="brk-name">${b.emoji} ${b.name} <span style="color:var(--text-tertiary);font-size:11px">(${(b.weight*100).toFixed(0)}%)</span></span><span class="brk-score" style="background:${bg};color:${txt}">${b.score.toFixed(1)} → ${b.contrib.toFixed(2)}</span></div>`;
  }).join('');
  document.getElementById('breakdownList').innerHTML = breakdownHTML;
  
  const dayTypes = getAllDayTypes();
  const dayLabel = state.currentDay.dayType ? `${dayTypes[state.currentDay.dayType].emoji} ${dayTypes[state.currentDay.dayType].name}` : '—';
  let journal = `📊 NOTA: ${grade.toFixed(2)}/10.00 ${level.emoji}\n`;
  journal += `📋 Tip zi: ${dayLabel}\n`;
  breakdown.forEach(b => {
    let v;
    if (b.id === 'secret') v = state.currentDay.secretEvitat;
    else v = state.currentDay.metrics[b.id];
    if (v !== undefined && v !== null && v !== '') {
      const dv = b.type === 'yesno' ? (v ? '✅' : '❌') : v;
      journal += `${b.emoji} ${b.name}: ${dv}\n`;
    }
  });
  journal += `Nivel: ${level.text}`;
  document.getElementById('journalText').textContent = journal;
  
  document.getElementById('dateDisplay').textContent = new Date().toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
}

function saveData() {
  const { grade } = calculateGrade();
  const entry = {
    data: today, grade,
    dayType: state.currentDay.dayType,
    metrics: { ...state.currentDay.metrics },
    secretEvitat: state.currentDay.secretEvitat
  };
  localStorage.setItem(`day_${today}`, JSON.stringify(state.currentDay));
  state.history = state.history.filter(e => e.data !== today);
  state.history.unshift(entry);
  state.history = state.history.slice(0, 365);
  saveState();
  
  document.getElementById('savedMsg').textContent = `✅ Nota ${grade.toFixed(2)} salvată`;
  setTimeout(() => document.getElementById('savedMsg').textContent = '', 3000);
  renderStats();
}

function copyJournal() {
  const text = document.getElementById('journalText').textContent;
  navigator.clipboard.writeText(text).then(() => alert('✅ Copiat!')).catch(() => {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); alert('✅ Copiat!');
  });
}

// ============================================
// STATS PAGE
// ============================================
function renderStats() {
  const hist = state.history;
  if (hist.length > 0) {
    const last7 = hist.slice(0, 7);
    document.getElementById('avg7Days').textContent = (last7.reduce((s, e) => s + e.grade, 0) / last7.length).toFixed(2);
    const best = hist.reduce((max, e) => e.grade > max.grade ? e : max, hist[0]);
    document.getElementById('bestGrade').textContent = best.grade.toFixed(2);
    document.getElementById('bestGradeDate').textContent = new Date(best.data).toLocaleDateString('ro-RO');
    let streak = 0;
    for (const e of hist) { if (e.grade >= 7) streak++; else break; }
    document.getElementById('streakValue').textContent = streak;
    document.getElementById('totalDays').textContent = hist.length;
    if (hist.length >= 6) {
      const r3 = hist.slice(0, 3).reduce((s, e) => s + e.grade, 0) / 3;
      const p3 = hist.slice(3, 6).reduce((s, e) => s + e.grade, 0) / 3;
      if (p3 > 0) {
        const diff = ((r3 - p3) / p3) * 100;
        const dir = diff > 5 ? 'up' : diff < -5 ? 'down' : null;
        const trendEl = document.getElementById('trendBadge');
        trendEl.innerHTML = dir ? `<span class="trend-pill ${dir}">${dir === 'up' ? '▲' : '▼'} ${diff.toFixed(1)}%</span>` : '';
      }
    }
  }
  
  setTimeout(() => {
    drawGradesChart();
    drawLevelsChart();
    drawWeekdayChart();
  }, 50);
  
  const colors = {'l-1':'#475569','l-3':'#6b7280','l-5':'#3b82f6','l-7':'#10b981','l-8':'#f59e0b','l-9':'#ef4444','l-10':'#fbbf24'};
  const historyHTML = hist.slice(0, 30).map(e => {
    const lvl = getFinalLevel(e.grade);
    const dt = e.dayType ? getAllDayTypes()[e.dayType] : null;
    return `<div class="hist-row">
      <span class="hist-date">${dt ? dt.emoji : ''} ${new Date(e.data).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}</span>
      <span class="hist-grade" style="background:${colors[lvl.class]}">${e.grade.toFixed(2)}</span>
    </div>`;
  }).join('');
  document.getElementById('historyList').innerHTML = historyHTML || '<p style="color:var(--text-tertiary);font-size:12px;text-align:center;padding:20px">Niciun istoric încă</p>';
}

function drawGradesChart() {
  const canvas = document.getElementById('chartGrades');
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.offsetWidth, h = 200;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const hist = state.history.slice(0, 30).reverse();
  if (hist.length === 0) {
    ctx.fillStyle = '#737373'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Niciun istoric încă', w/2, h/2);
    return;
  }
  const pad = 30, chartW = w - pad*2, chartH = h - pad*2;
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i += 2) {
    const y = pad + chartH - (i/10)*chartH;
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w-pad, y); ctx.stroke();
    ctx.fillStyle = '#737373'; ctx.font = '10px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(i, pad-4, y+3);
  }
  ctx.strokeStyle = '#D97757'; ctx.lineWidth = 2; ctx.beginPath();
  hist.forEach((e, i) => {
    const x = pad + (i/Math.max(hist.length-1, 1))*chartW;
    const y = pad + chartH - (e.grade/10)*chartH;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  const colors = {'l-1':'#475569','l-3':'#6b7280','l-5':'#3b82f6','l-7':'#10b981','l-8':'#f59e0b','l-9':'#ef4444','l-10':'#fbbf24'};
  hist.forEach((e, i) => {
    const x = pad + (i/Math.max(hist.length-1, 1))*chartW;
    const y = pad + chartH - (e.grade/10)*chartH;
    const lvl = getFinalLevel(e.grade);
    ctx.fillStyle = colors[lvl.class];
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI*2); ctx.fill();
  });
}

function drawLevelsChart() {
  const canvas = document.getElementById('chartLevels');
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.offsetWidth, h = 200;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const hist = state.history;
  if (hist.length === 0) return;
  const counts = { 'CEO MODE': 0, 'EXCELENT': 0, 'FOARTE BUN': 0, 'BUN': 0, 'ACCEPTABIL': 0, 'SLAB': 0, 'POȚI MAI MULT': 0 };
  hist.forEach(e => counts[getFinalLevel(e.grade).text]++);
  const colors = { 'CEO MODE': '#fbbf24', 'EXCELENT': '#ef4444', 'FOARTE BUN': '#f59e0b', 'BUN': '#10b981', 'ACCEPTABIL': '#3b82f6', 'SLAB': '#6b7280', 'POȚI MAI MULT': '#475569' };
  const labels = Object.keys(counts).filter(k => counts[k] > 0);
  if (labels.length === 0) return;
  const max = Math.max(...labels.map(l => counts[l]));
  const barW = (w - 40) / labels.length;
  labels.forEach((l, i) => {
    const bh = (counts[l]/max) * (h-60);
    const x = 20 + i*barW;
    const y = h-30-bh;
    ctx.fillStyle = colors[l];
    ctx.fillRect(x+4, y, barW-8, bh);
    ctx.fillStyle = '#f5f5f5'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(counts[l], x+barW/2, y-4);
    ctx.fillStyle = '#737373'; ctx.font = '9px sans-serif';
    ctx.fillText(l.substring(0, 7), x+barW/2, h-15);
  });
}

function drawWeekdayChart() {
  const canvas = document.getElementById('chartWeekday');
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.offsetWidth, h = 200;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const hist = state.history;
  if (hist.length < 1) return;
  const days = ['Du', 'Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ'];
  const scores = Array(7).fill(0).map(() => []);
  hist.forEach(e => scores[new Date(e.data).getDay()].push(e.grade));
  const avgs = scores.map(s => s.length > 0 ? s.reduce((a,b) => a+b, 0)/s.length : 0);
  const pad = 30, chartW = w - pad*2, chartH = h - pad*2;
  const barW = chartW / 7;
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i += 2) {
    const y = pad + chartH - (i/10)*chartH;
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w-pad, y); ctx.stroke();
  }
  avgs.forEach((avg, i) => {
    if (avg === 0) return;
    const x = pad + i*barW;
    const bh = (avg/10) * chartH;
    const y = pad + chartH - bh;
    const lvl = getFinalLevel(avg);
    const colors = {'l-1':'#475569','l-3':'#6b7280','l-5':'#3b82f6','l-7':'#10b981','l-8':'#f59e0b','l-9':'#ef4444','l-10':'#fbbf24'};
    ctx.fillStyle = colors[lvl.class];
    ctx.fillRect(x+6, y, barW-12, bh);
    ctx.fillStyle = '#f5f5f5'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(avg.toFixed(1), x+barW/2, y-3);
    ctx.fillStyle = '#a3a3a3'; ctx.font = '10px sans-serif';
    ctx.fillText(days[i], x+barW/2, h-10);
  });
}

// ============================================
// AI PAGE
// ============================================
function renderAIPage() {
  renderWeights();
  renderPerformanceAnalysis();
  renderPatterns();
  renderCorrelations();
  renderPredictions();
  renderCoachAdvice();
}

function renderWeights() {
  const container = document.getElementById('weightsDisplay');
  const metrics = getAllMetrics();
  const sorted = Object.entries(state.weights).sort((a, b) => b[1] - a[1]);
  container.innerHTML = sorted.map(([id, w]) => {
    const m = metrics[id];
    if (!m) return '';
    return `<div class="brk-item"><span class="brk-name">${m.emoji} ${m.name}</span><span class="brk-score" style="background:var(--accent-soft);color:var(--accent)">${(w*100).toFixed(1)}%</span></div>`;
  }).join('');
}

function renderPerformanceAnalysis() {
  const container = document.getElementById('performanceAnalysis');
  if (state.history.length < 1) {
    container.innerHTML = '<p style="font-size:12px;color:var(--text-tertiary);text-align:center;padding:20px">Nu există încă date. Completează cel puțin 3 zile.</p>';
    return;
  }
  const perf = analyzePerformance();
  const metrics = getAllMetrics();
  let html = '';
  for (const id in perf) {
    const p = perf[id];
    const m = metrics[id];
    if (!m) continue;
    let trendIcon = '→', trendColor = '#737373';
    if (p.trend > 5) { trendIcon = '▲'; trendColor = '#4ade80'; }
    if (p.trend < -5) { trendIcon = '▼'; trendColor = '#ef4444'; }
    html += `<div class="brk-item" style="flex-direction:column;align-items:stretch;gap:6px;padding:12px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:13px;font-weight:600">${m.emoji} ${m.name}</span>
        <span style="font-size:12px;color:${trendColor}">${trendIcon} ${p.trend > 0 ? '+' : ''}${p.trend.toFixed(0)}%</span>
      </div>
      <div style="font-size:11px;color:var(--text-tertiary)">
        Scor mediu: <strong style="color:var(--text-primary)">${p.avgScore.toFixed(1)}/10</strong> · ${p.count} zile · variație: ${p.std.toFixed(1)}
      </div>
    </div>`;
  }
  container.innerHTML = html;
}

function renderPatterns() {
  const container = document.getElementById('patternsContainer');
  const patterns = detectPatterns();
  if (patterns.length === 0) {
    container.innerHTML = '<p style="font-size:12px;color:var(--text-tertiary);text-align:center;padding:20px">Mai puține de 7 zile — AI-ul nu poate detecta pattern-uri încă.</p>';
    return;
  }
  container.innerHTML = patterns.map(p => `
    <div class="coach-msg">
      <strong>${p.icon} ${p.title}</strong><br>
      ${p.desc}<br>
      <span style="color:var(--accent);font-size:12px;margin-top:6px;display:block">→ ${p.action}</span>
    </div>
  `).join('');
}

function renderCorrelations() {
  const container = document.getElementById('correlationsContainer');
  const corrs = detectCorrelations();
  if (corrs.length === 0) {
    container.innerHTML = '<p style="font-size:12px;color:var(--text-tertiary);text-align:center;padding:20px">Necesită minim 7 zile pentru analiză corelații.</p>';
    return;
  }
  container.innerHTML = corrs.slice(0, 5).map(c => {
    const color = c.r > 0 ? '#4ade80' : '#ef4444';
    return `<div class="brk-item" style="flex-direction:column;align-items:stretch;gap:4px;padding:12px">
      <div style="display:flex;justify-content:space-between">
        <span style="font-size:13px;font-weight:600">${c.metric.emoji} ${c.metric.name}</span>
        <span style="font-size:12px;color:${color}">r = ${c.r.toFixed(2)}</span>
      </div>
      <div style="font-size:11px;color:var(--text-tertiary)">
        Corelație ${c.strength} ${c.impact} cu nota finală
      </div>
    </div>`;
  }).join('');
}

function renderPredictions() {
  const container = document.getElementById('predictionsContainer');
  const pred = generatePredictions();
  if (!pred) {
    container.innerHTML = '<p style="font-size:12px;color:var(--text-tertiary);text-align:center;padding:20px">Necesită minim 7 zile pentru predicții.</p>';
    return;
  }
  container.innerHTML = `
    <div class="brk-item" style="flex-direction:column;align-items:stretch;gap:8px;padding:14px">
      <div style="font-size:11px;color:var(--text-tertiary)">Nota actuală: <strong style="color:var(--text-primary)">${pred.current.toFixed(2)}</strong> · Tendință: ${(pred.trend * 7).toFixed(2)}/săptămână</div>
    </div>
    <div class="brk-item"><span class="brk-name">📅 În 30 zile</span><span class="brk-score" style="background:var(--accent-soft);color:var(--accent)">${pred.pred30.toFixed(2)}</span></div>
    <div class="brk-item"><span class="brk-name">📅 În 90 zile</span><span class="brk-score" style="background:var(--accent-soft);color:var(--accent)">${pred.pred90.toFixed(2)}</span></div>
    <div class="brk-item"><span class="brk-name">📅 În 1 an</span><span class="brk-score" style="background:var(--accent-soft);color:var(--accent)">${pred.pred365.toFixed(2)}</span></div>
  `;
}

function renderCoachAdvice() {
  const container = document.getElementById('coachAdvice');
  const messages = generateCoachAdvice();
  container.innerHTML = messages.map(m => `
    <div class="coach-msg"><strong>${m.title}</strong><br>${m.text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</div>
  `).join('');
}

// ============================================
// SETTINGS
// ============================================
function renderMetricsListSettings() {
  const container = document.getElementById('metricsListSettings');
  const all = getAllMetrics();
  container.innerHTML = Object.values(all).map(m => `
    <div class="list-item">
      <div class="list-item-content">${m.emoji} ${m.name}<small>Tip: ${m.type} ${m.standard ? '· Standard' : '· Custom'}</small></div>
      ${!m.standard ? `<button class="btn btn-small btn-danger" style="width:auto;margin:0" onclick="deleteMetric('${m.id}')">🗑️</button>` : ''}
    </div>
  `).join('');
}

function renderDayTypesListSettings() {
  const container = document.getElementById('dayTypesListSettings');
  const all = getAllDayTypes();
  container.innerHTML = Object.values(all).map(t => `
    <div class="list-item">
      <div class="list-item-content">${t.emoji} ${t.name}<small>Trezire: ${t.trezire} ${t.standard ? '· Standard' : '· Custom'}</small></div>
      ${!t.standard ? `<button class="btn btn-small btn-danger" style="width:auto;margin:0" onclick="deleteDayType('${t.id}')">🗑️</button>` : ''}
    </div>
  `).join('');
}

function openMetricModal() {
  document.getElementById('metricModal').classList.add('active');
  document.getElementById('newMetricName').value = '';
  document.getElementById('newMetricEmoji').value = '';
  document.getElementById('newMetricTarget').value = '';
}
function closeMetricModal() { document.getElementById('metricModal').classList.remove('active'); }

function addCustomMetric() {
  const name = document.getElementById('newMetricName').value.trim();
  const emoji = document.getElementById('newMetricEmoji').value.trim() || '📊';
  const type = document.getElementById('newMetricType').value;
  const target = document.getElementById('newMetricTarget').value;
  const direction = document.getElementById('newMetricDirection').value;
  if (!name) { alert('Scrie un nume!'); return; }
  const id = 'custom_' + Date.now();
  state.customMetrics[id] = {
    id, name, emoji, type,
    target: type === 'time' ? target : parseFloat(target) || null,
    direction, group: 'acc-accent'
  };
  const allMetrics = getAllMetrics();
  const newWeight = 1 / Object.keys(allMetrics).length;
  const total = 1 + newWeight;
  for (const k in state.weights) state.weights[k] = state.weights[k] / total;
  state.weights[id] = newWeight / total;
  saveState();
  closeMetricModal();
  renderMetricsListSettings();
  render();
}

function deleteMetric(id) {
  if (!confirm('Sigur vrei să ștergi această metrică?')) return;
  delete state.customMetrics[id];
  delete state.weights[id];
  const sum = Object.values(state.weights).reduce((a, b) => a + b, 0);
  for (const k in state.weights) state.weights[k] = state.weights[k] / sum;
  saveState();
  renderMetricsListSettings();
  render();
}

function openDayTypeModal() { document.getElementById('dayTypeModal').classList.add('active'); }
function closeDayTypeModal() { document.getElementById('dayTypeModal').classList.remove('active'); }

function addCustomDayType() {
  const name = document.getElementById('newDayName').value.trim();
  const emoji = document.getElementById('newDayEmoji').value.trim() || '📅';
  const trezire = document.getElementById('newDayTrezire').value;
  const culcare = document.getElementById('newDayCulcare').value;
  if (!name) { alert('Scrie un nume!'); return; }
  const id = 'day_' + Date.now();
  state.customDayTypes[id] = { id, name, emoji, trezire, culcare };
  saveState();
  closeDayTypeModal();
  renderDayTypesListSettings();
  renderDayTypeSwitch();
}

function deleteDayType(id) {
  if (!confirm('Sigur vrei să ștergi acest tip de zi?')) return;
  delete state.customDayTypes[id];
  saveState();
  renderDayTypesListSettings();
  renderDayTypeSwitch();
}

// ============================================
// EXPORT/IMPORT
// ============================================
function exportData() {
  const data = { version: 2, exportDate: new Date().toISOString(), state, days: {} };
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key.startsWith('day_')) data.days[key] = JSON.parse(localStorage.getItem(key));
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `ceo-tracker-backup-${today}.json`; a.click();
  URL.revokeObjectURL(url);
  alert('✅ Backup descărcat!');
}

function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (!confirm('⚠️ Importul va înlocui toate datele actuale! Continui?')) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (data.state) {
        state = data.state;
        localStorage.setItem('ceo_state', JSON.stringify(state));
      }
      if (data.days) for (const k in data.days) localStorage.setItem(k, JSON.stringify(data.days[k]));
      alert('✅ Date importate!');
      location.reload();
    } catch (err) { alert('❌ Eroare: ' + err.message); }
  };
  reader.readAsText(file);
}

function resetData() {
  if (!confirm('🚨 SIGUR vrei să ștergi TOATE datele?')) return;
  if (!confirm('Confirmă din nou: TOATE datele vor fi pierdute.')) return;
  localStorage.clear();
  location.reload();
}

// ============================================
// NOTIFICATIONS
// ============================================
async function enableNotifications() {
  if (!('Notification' in window)) { alert('Browser-ul nu suportă notificări.'); return; }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    state.notifEnabled = true;
    saveState();
    showNotification('✅ Notificări activate!', 'Vei primi memento-uri zilnice.');
    scheduleNotifications();
    updateNotifStatus();
  } else {
    alert('Notificările au fost respinse. Activează-le din setările browser-ului.');
  }
}

function showNotification(title, body) {
  if (!state.notifEnabled || Notification.permission !== 'granted') return;
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.ready.then(reg => {
      reg.showNotification(title, { body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'ceo-tracker' });
    });
  } else {
    new Notification(title, { body, icon: 'icon-192.png' });
  }
}

function scheduleNotifications() {
  // Notificare seara la 22:00
  setInterval(() => {
    const now = new Date();
    if (now.getHours() === 22 && now.getMinutes() === 0) {
      showNotification('🌙 Notează ziua de azi', 'Completează datele și vezi nota ta.');
    }
    if (now.getHours() === 7 && now.getMinutes() === 0) {
      showNotification('☀️ Bună dimineața!', 'Notează ora trezirii în aplicație.');
    }
    if (now.getDay() === 0 && now.getHours() === 10 && now.getMinutes() === 0) {
      showNotification('🤖 AI a recalculat ponderile', 'Verifică noile priorități pentru săptămâna.');
    }
  }, 60000);
}

function updateNotifStatus() {
  const status = document.getElementById('notifStatus');
  if (!('Notification' in window)) {
    status.textContent = 'Status: nu este suportat de browser';
  } else {
    const perm = Notification.permission;
    status.textContent = `Status: ${perm === 'granted' ? '✅ Activate' : perm === 'denied' ? '❌ Respinse' : '⚠️ Neactivate'}`;
  }
}

// ============================================
// TABS
// ============================================
function switchTab(tab, btn) {
  document.querySelectorAll('.nav-btn').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('page-' + tab).classList.add('active');
  if (tab === 'stats') renderStats();
  if (tab === 'ai') renderAIPage();
  if (tab === 'settings') { renderMetricsListSettings(); renderDayTypesListSettings(); updateNotifStatus(); }
  window.scrollTo(0, 0);
}

// ============================================
// PWA INSTALL
// ============================================
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.getElementById('installBanner').style.display = 'flex';
});
document.getElementById('installBtn')?.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  if (outcome === 'accepted') document.getElementById('installBanner').style.display = 'none';
  deferredPrompt = null;
});

// Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => console.log('SW error:', err));
  });
}

// ============================================
// INIT
// ============================================
loadState();
checkAutoRecalculate();
render();
renderStats();
if (state.goal) {
  document.getElementById('goalSelect').value = state.goal;
  if (state.goal === 'custom') {
    document.getElementById('goalCustom').style.display = 'block';
    document.getElementById('goalCustom').value = state.goalText || '';
  }
}
if (state.notifEnabled && Notification.permission === 'granted') {
  scheduleNotifications();
}
