/**
 * Safe recursive-descent formula evaluator.
 * Grammar: expr = term (( '+' | '-' ) term)*
 *          term = factor (( '*' | '/' ) factor)*
 *          factor = number | name | '(' expr ')' | '-' factor
 * Variables allowed: daily, monthly, exam, max
 * Rejects: __import__, function calls, dot access, etc.
 */
const ALLOWED = new Set(["daily", "monthly", "exam", "max"]);

function tokenize(input) {
  const tokens = [];
  let i = 0;
  const s = String(input || "").trim();
  while (i < s.length) {
    const c = s[i];
    if (c === " " || c === "\t") { i++; continue; }
    if ("+-*/()".includes(c)) { tokens.push({ type: c }); i++; continue; }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      tokens.push({ type: "num", value: parseFloat(s.slice(i, j)) });
      i = j; continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      let j = i;
      while (j < s.length && /[a-zA-Z_0-9]/.test(s[j])) j++;
      const name = s.slice(i, j);
      if (!ALLOWED.has(name)) throw new Error(`متغير غير مسموح: ${name}`);
      tokens.push({ type: "name", value: name });
      i = j; continue;
    }
    throw new Error(`رمز غير مسموح: ${c}`);
  }
  return tokens;
}

function parse(tokens, vars) {
  let pos = 0;
  const peek = () => tokens[pos];
  const eat = (t) => { if (peek()?.type !== t) throw new Error(`متوقع ${t}`); return tokens[pos++]; };

  const parseExpr = () => {
    let left = parseTerm();
    while (peek() && (peek().type === "+" || peek().type === "-")) {
      const op = tokens[pos++].type;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };
  const parseTerm = () => {
    let left = parseFactor();
    while (peek() && (peek().type === "*" || peek().type === "/")) {
      const op = tokens[pos++].type;
      const right = parseFactor();
      if (op === "*") left = left * right;
      else left = right === 0 ? 0 : left / right;
    }
    return left;
  };
  const parseFactor = () => {
    const t = peek();
    if (!t) throw new Error("انتهى التعبير");
    if (t.type === "-") { pos++; return -parseFactor(); }
    if (t.type === "+") { pos++; return parseFactor(); }
    if (t.type === "num") { pos++; return t.value; }
    if (t.type === "name") { pos++; return Number(vars[t.value] ?? 0); }
    if (t.type === "(") { pos++; const v = parseExpr(); eat(")"); return v; }
    throw new Error(`رمز غير متوقع`);
  };

  const result = parseExpr();
  if (pos !== tokens.length) throw new Error("تعبير غير مكتمل");
  return result;
}

export function safeEvalFormula(expr, vars) {
  const tokens = tokenize(expr);
  return parse(tokens, vars);
}

export function validateFormula(expr) {
  try {
    safeEvalFormula(expr, { daily: 10, monthly: 10, exam: 10, max: 100 });
    return { valid: true };
  } catch (e) {
    return { valid: false, error: e.message };
  }
}

/** Compute final grade + color class from grades map + formula OR categories */
export function computeFinal(grades, formula, thresholds, maxScore, categories) {
  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

  // If categories are defined, use weighted sum by category
  if (categories && categories.length > 0) {
    const catGrades = {};
    grades.forEach((g) => {
      if (g.category_id) (catGrades[g.category_id] = catGrades[g.category_id] || []).push(g.score);
    });
    let total = 0;
    let totalWeight = 0;
    const perCat = {};
    categories.forEach((c) => {
      const scores = catGrades[c.id] || [];
      const a = avg(scores);
      const catMax = c.max_score || maxScore || 100;
      const w = Number(c.weight) || 0;
      perCat[c.id] = { avg: a, weight: w, max: catMax };
      // Normalize category score to percentage, then apply weight, then scale to maxScore
      const pct = catMax > 0 ? (a / catMax) : 0;
      total += pct * w;
      totalWeight += w;
    });
    // Final scaled to maxScore
    const finalPct = totalWeight > 0 ? total / totalWeight : 0;
    const final = finalPct * (maxScore || 100);
    // Also compute legacy daily/monthly/exam for backward display
    const daily = avg(grades.filter((g) => g.grade_type === "daily").map((g) => g.score));
    const monthly = avg(grades.filter((g) => g.grade_type === "monthly").map((g) => g.score));
    const exam = avg(grades.filter((g) => g.grade_type === "exam").map((g) => g.score));
    return { daily, monthly, exam, final: Math.round(final * 100) / 100, perCat };
  }

  const daily = avg(grades.filter((g) => g.grade_type === "daily").map((g) => g.score));
  const monthly = avg(grades.filter((g) => g.grade_type === "monthly").map((g) => g.score));
  const exam = avg(grades.filter((g) => g.grade_type === "exam").map((g) => g.score));
  const max = maxScore || 100;
  let final = 0;
  try {
    final = formula ? safeEvalFormula(formula, { daily, monthly, exam, max }) : 0;
  } catch { final = 0; }
  return { daily, monthly, exam, final: Math.round(final * 100) / 100, perCat: {} };
}

export function gradeColorClass(score, thresholds, maxScore) {
  if (score === null || score === undefined || isNaN(score)) return "grade-missing";
  const pct = maxScore ? (score / maxScore) * 100 : score;
  const t = thresholds || { excellent: 90, good: 75, medium: 60, weak: 50 };
  if (pct >= t.excellent) return "grade-excellent";
  if (pct >= t.good) return "grade-good";
  if (pct >= t.medium) return "grade-medium";
  return "grade-weak";
}

export function gradeHexColor(score, thresholds, maxScore) {
  if (score === null || score === undefined || isNaN(score)) return "#E5E7EB";
  const pct = maxScore ? (score / maxScore) * 100 : score;
  const t = thresholds || { excellent: 90, good: 75, medium: 60, weak: 50 };
  if (pct >= t.excellent) return "#D1FAE5"; // emerald-100
  if (pct >= t.good) return "#DBEAFE";      // sky-100
  if (pct >= t.medium) return "#FEF3C7";    // amber-100
  return "#FEE2E2";                          // red-100
}
