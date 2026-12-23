// Langitku untuk app Claude: cuaca yang memberi saran, dengan tiga tema.
// Data: Open-Meteo.com (CC BY 4.0), kualitas udara dari CAMS.
const RAIN_PROB = 50, RAIN_MM = 0.2, AQI_BAD = 101, UV_HIGH = 6, HOT = 36, HOURS_AHEAD = 12;
const HOUR = 3600000;
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const P = (light, dark) => ({ light, dark });

// Tiap suasana: [latar, lantai, tinta]
const CUTE = {
  wet: [P("#C5DAF0", "#1B2C45"), P("#A9C7E6", "#24395A"), P("#1F2C47", "#E4EEFA")],
  hot: [P("#FFB27D", "#5A2311"), P("#FF9A5C", "#6E2C15"), P("#431309", "#FFE9DA")],
  night: ["#393565", "#2B2850", "#FFF3DF"],
};
const THEMES = [
  { name: "Kucing", day: [P("#C9EDDB", "#17382B"), P("#A6DDC1", "#1F4A39"), P("#173A2E", "#E6F6EE")], ...CUTE },
  { name: "Mochi", day: [P("#FFD6E2", "#43202F"), P("#FFBDD0", "#55293C"), P("#4D2533", "#FFE6EE")], ...CUTE },
  { name: "Langit", day: [P("#1258A8", "#0B2F5E"), P("#0E4688", "#08244A"), "#FFFFFF"], wet: [P("#3A5876", "#1D3043"), P("#2C455F", "#15242F"), "#FFFFFF"],
    hot: [P("#A8321C", "#5E1A10"), P("#872413", "#45120B"), "#FFFFFF"], night: ["#0F1538", "#0A0E27", "#FFFFFF"] },
];

const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };

// ---------- Cuaca ----------
const isWet = c => c >= 51, isSnow = c => (c >= 71 && c <= 77) || c === 85 || c === 86;
const deg = (v, ctx) => Math.round(ctx.units.temperature === "fahrenheit" ? v * 1.8 + 32 : v) + "°";
const unit = ctx => (ctx.units.temperature === "fahrenheit" ? "F" : "C");
const nowOf = (w, now) => (now - w.at < HOUR ? w : w.hours.filter(h => h.at <= now).pop() ?? w);
const sky = c => (c === 0 || c === 1 ? "Cerah" : c === 2 ? "Berawan sebagian" : c === 3 ? "Mendung" : c < 51 ? "Kabut" : c >= 95 ? "Badai petir" : isSnow(c) ? "Salju" : c < 60 ? "Gerimis" : "Hujan");
function skyIcon(c, day, font, color) {
  const o = { style: "fill", font, color };
  if (c >= 95) return Icon("cloud-lightning", { ...o, label: "Badai petir" });
  if (isSnow(c)) return Icon("cloud-snow", { ...o, label: "Salju" });
  if (isWet(c)) return Icon("cloud-rain", { ...o, label: "Hujan" });
  if (c >= 45) return Icon("cloud-fog", { ...o, label: "Kabut" });
  if (c === 3) return Icon("cloud", { ...o, label: "Mendung" });
  if (c === 2) return day ? Icon("cloud-sun", { ...o, label: "Berawan sebagian" }) : Icon("cloud-moon", { ...o, label: "Berawan sebagian" });
  return day ? Icon("sun", { ...o, label: "Cerah" }) : Icon("moon", { ...o, label: "Cerah" });
}
// Open-Meteo: angka hujan di jam X = total satu jam sebelum X.
function adviceOf(w, now, time) {
  const zone = w.zone, dayName = ms => formatOf("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
  const rain = w.hours.find(h => h.at > now && h.at - HOUR < now + HOURS_AHEAD * HOUR && h.prob >= RAIN_PROB && h.mm >= RAIN_MM);
  const rest = w.hours.filter(h => h.at > now - HOUR && h.at <= now + HOURS_AHEAD * HOUR && dayName(h.at) === dayName(now)), out = [];
  if (rain) out.push({ id: "umbrella", icon: "umbrella", text: rain.at - HOUR <= now ? "Payung" : "Payung " + time(rain.at - HOUR) });
  if (w.aqi >= AQI_BAD) out.push({ id: "mask", icon: "face-mask", text: "Masker" });
  if (rest.some(h => h.uv >= UV_HIGH)) out.push({ id: "uv", icon: "sunglasses", text: "Sunblock" });
  if (rest.some(h => h.feel >= HOT)) out.push({ id: "drink", icon: "drop", text: "Minum" });
  return out.length ? out : [{ id: "ok", icon: "check-circle", text: "Langit aman" }];
}

// ---------- Gambar, semua dalam kotak s x s ----------
const tongue = u => (u < 0.62 ? (u / 0.62) ** 2.2 : ((1 - u) / 0.38) ** 1.4);
function kit(s) {
  return {
    path: (d, fill) => Path({ d, width: s, height: s, fill }),
    pen: (d, stroke, lineWidth) => Path({ d, width: s, height: s, stroke, lineWidth: Math.max(1, lineWidth * s), lineCap: "round" }),
    oval: (x, y, rx, ry, fill) => Ellipse({ width: rx * 2 * s, height: ry * 2 * s, offset: { x: (x - rx) * s, y: (y - ry) * s }, fill }),
  };
}
const smile = (x, y, r, from = 20, to = 160) => [["A", x, y, r, from, to]];

function flames(x, y, r, reach, n, next) {
  const d = [];
  for (let k = 0; k < n; k++) { const tall = reach * (0.55 + next() * 0.45); for (let i = 0; i < 8; i++) { const a = ((k + i / 8) / n) * Math.PI * 2, far = r * (1 + tall * tongue(i / 8)); d.push([d.length ? "L" : "M", x + far * Math.cos(a), y + far * Math.sin(a)]); } }
  return [...d, ["Z"]];
}

function face(k, x, y, g, mood) {
  const dark = "#40303A", out = [];
  for (const side of [-1, 1]) {
    if (mood === "sleep") out.push(k.pen(smile(x + side * g, y - g * 0.1, g * 0.3), dark, g * 0.14));
    else out.push(k.oval(x + side * g, y, g * 0.2, g * 0.26, dark), k.oval(x + side * g + g * 0.07, y - g * 0.1, g * 0.07, g * 0.07, "#FFFFFF"));
    if (mood === "grumpy") out.push(k.pen([["M", x + side * g * 1.3, y - g * 0.6], ["L", x + side * g * 0.75, y - g * 0.38]], dark, g * 0.14));
    out.push(k.oval(x + side * g * 1.45, y + g * 0.45, g * 0.26, g * 0.16, "#FF9DAE"));
  }
  return [...out, k.pen(mood === "grumpy" ? smile(x, y + g * 0.85, g * 0.24, 200, 340) : smile(x, y + g * 0.3, g * 0.26), dark, g * 0.14)];
}

function catArt(s, c) {
  const k = kit(s), fur = "#F5A34D", dark = "#40303A", has = id => c.advice.some(a => a.id === id), rain = has("umbrella"), shades = has("uv") && c.day, asleep = !c.day && !rain, out = [];
  if (rain) out.push(k.pen([["M", 0.88, 0.3], ["L", 0.88, 1]], "#7A4B3A", 0.03), k.path([["M", 0.02, 0.32], ["C", 0.06, -0.08, 0.94, -0.08, 0.98, 0.32], ["Z"]], "#F0566A"), k.path([["M", 0.33, 0.32], ["C", 0.36, -0.08, 0.64, -0.08, 0.67, 0.32], ["Z"]], "#FF97A0"));
  out.push(k.path([["M", 0.3, 0.8], ["C", 0.22, 0.86, 0.2, 0.94, 0.2, 1], ["L", 0.8, 1], ["C", 0.8, 0.94, 0.78, 0.86, 0.7, 0.8], ["Z"]], "#E08A35"));
  out.push(k.path([["M", 0.16, 0.6], ["L", 0.18, 0.24], ["L", 0.4, 0.38], ["Q", 0.5, 0.36, 0.6, 0.38], ["L", 0.82, 0.24], ["L", 0.84, 0.6], ["C", 0.88, 0.82, 0.7, 0.91, 0.5, 0.91], ["C", 0.3, 0.91, 0.12, 0.82, 0.16, 0.6], ["Z"]], fur));
  out.push(k.path([["M", 0.22, 0.42], ["L", 0.225, 0.31], ["L", 0.32, 0.38], ["Z"], ["M", 0.78, 0.42], ["L", 0.775, 0.31], ["L", 0.68, 0.38], ["Z"]], "#FFB9B0"));
  out.push(k.pen([["M", 0.5, 0.4], ["L", 0.5, 0.47], ["M", 0.43, 0.41], ["L", 0.44, 0.46], ["M", 0.57, 0.41], ["L", 0.56, 0.46]], "#D0701F", 0.026));
  out.push(k.oval(0.5, 0.76, 0.15, 0.1, "#FFF1DD"));
  for (const x of [0.35, 0.65]) {
    if (asleep) out.push(k.pen(smile(x, 0.6, 0.05), dark, 0.024));
    else if (!shades) out.push(k.oval(x, 0.61, 0.038, 0.048, dark), k.oval(x + 0.013, 0.593, 0.013, 0.013, "#FFFFFF"));
    out.push(k.oval(x < 0.5 ? 0.25 : 0.75, 0.71, 0.045, 0.027, "#F07F66"));
  }
  if (shades) out.push(k.pen([["M", 0.18, 0.57], ["L", 0.82, 0.57]], "#2B2233", 0.026), k.oval(0.35, 0.61, 0.105, 0.082, "#2B2233"), k.oval(0.65, 0.61, 0.105, 0.082, "#2B2233"), k.pen([["M", 0.31, 0.63], ["L", 0.35, 0.575], ["M", 0.61, 0.63], ["L", 0.65, 0.575]], "#FFFFFF", 0.016));
  if (has("mask")) out.push(k.pen([["M", 0.18, 0.67], ["L", 0.36, 0.72], ["M", 0.82, 0.67], ["L", 0.64, 0.72]], "#FFFFFF", 0.018), k.oval(0.5, 0.78, 0.17, 0.105, "#FFFFFF"), k.pen([["M", 0.42, 0.75], ["L", 0.58, 0.75], ["M", 0.42, 0.8], ["L", 0.58, 0.8]], "#A9C4D8", 0.014));
  else out.push(k.oval(0.5, 0.71, 0.03, 0.021, "#D9525F"), k.pen([...smile(0.462, 0.745, 0.038), ["M", 0.574, 0.758], ...smile(0.538, 0.745, 0.038)], dark, 0.018));
  if (c.mood === "hot") out.push(k.path([["M", 0.1, 0.36], ["C", 0.14, 0.43, 0.15, 0.46, 0.1, 0.47], ["C", 0.05, 0.46, 0.06, 0.43, 0.1, 0.36], ["Z"], ["M", 0.92, 0.44], ["C", 0.96, 0.51, 0.97, 0.54, 0.92, 0.55], ["C", 0.87, 0.54, 0.88, 0.51, 0.92, 0.44], ["Z"]], "#2E9BE0"));
  if (asleep) out.push(k.pen([["M", 0.8, 0.14], ["L", 0.88, 0.14], ["L", 0.8, 0.22], ["L", 0.88, 0.22], ["M", 0.91, 0.01], ["L", 0.98, 0.01], ["L", 0.91, 0.08], ["L", 0.98, 0.08]], "#FFF3DF", 0.02));
  return out;
}

// Matahari, bulan, atau awan. Tema Mochi memberinya wajah.
function skyArt(s, c, cute) {
  const k = kit(s), next = dice(c.seed), code = c.code, out = [], moon = [["M", 0.44, 0.2], ["C", 0.24, 0.25, 0.14, 0.4, 0.14, 0.56], ["C", 0.14, 0.78, 0.32, 0.94, 0.53, 0.94], ["C", 0.7, 0.94, 0.83, 0.84, 0.89, 0.69], ["C", 0.6, 0.78, 0.36, 0.52, 0.44, 0.2], ["Z"]];
  const cloud = (dy, fill) => k.path([["M", 0.22, 0.72 + dy], ["C", 0.08, 0.72 + dy, 0.02, 0.62 + dy, 0.02, 0.54 + dy], ["C", 0.02, 0.44 + dy, 0.1, 0.36 + dy, 0.21, 0.36 + dy], ["C", 0.24, 0.2 + dy, 0.36, 0.12 + dy, 0.49, 0.12 + dy], ["C", 0.63, 0.12 + dy, 0.73, 0.2 + dy, 0.77, 0.33 + dy], ["C", 0.9, 0.33 + dy, 0.98, 0.42 + dy, 0.98, 0.53 + dy], ["C", 0.98, 0.64 + dy, 0.9, 0.72 + dy, 0.78, 0.72 + dy], ["Z"]], fill);
  if (code <= 1) {
    if (!c.day) return cute ? [k.oval(0.5, 0.56, 0.38, 0.38, "#FFEDB8"), k.oval(0.68, 0.33, 0.055, 0.055, "#EFD48C"), k.oval(0.4, 0.29, 0.035, 0.035, "#EFD48C"), ...face(k, 0.5, 0.58, 0.14, "sleep")] : [k.path(moon, "#F4EFD8")];
    if (c.mood === "hot") out.push(k.path(flames(0.5, 0.54, 0.27, 0.66, 11, next), cute ? "#E8431C" : "#FF6A2B"), k.path(flames(0.5, 0.54, 0.27, 0.36, 9, next), "#FFA02E"));
    else out.push(...Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return cute ? k.oval(0.5 + 0.33 * Math.cos(a), 0.54 + 0.33 * Math.sin(a), 0.085, 0.085, "#FF9F5A") : k.pen([["M", 0.5 + 0.37 * Math.cos(a), 0.54 + 0.37 * Math.sin(a)], ["L", 0.5 + 0.44 * Math.cos(a), 0.54 + 0.44 * Math.sin(a)]], "#FFCF4D", 0.045); }));
    return [...out, k.oval(0.5, 0.54, 0.28, 0.28, "#FFCF4D"), ...(cute ? face(k, 0.5, 0.53, 0.11, c.mood === "hot" ? "grumpy" : "happy") : [])];
  }
  const wet = isWet(code), dy = wet ? -0.04 : 0.12;
  if (code === 2) out.push(c.day ? k.oval(0.73, 0.28, 0.2, 0.2, "#FFCF4D") : k.oval(0.73, 0.28, 0.18, 0.18, "#FFEDB8"));
  out.push(cloud(dy, cute ? (c.day ? "#FFFFFF" : "#CBC8EF") : c.day ? "#E8EFF6" : "#A9B4CF"));
  if (cute) out.push(...face(k, 0.5, 0.47 + dy, 0.13, code >= 95 ? "grumpy" : c.day ? "happy" : "sleep"));
  if (isSnow(code)) out.push(...[0.22, 0.42, 0.62, 0.82].map((x, i) => k.oval(x, i % 2 ? 0.92 : 0.8, 0.035, 0.035, "#FFFFFF")));
  else if (wet) out.push(k.pen([0.2, 0.36, 0.52, 0.68, 0.84].flatMap((x, i) => [["M", x, i % 2 ? 0.82 : 0.77], ["L", x - 0.05, i % 2 ? 0.97 : 0.92]]), cute && c.day ? "#2F78C4" : "#9AD8FF", 0.035));
  if (code >= 95) out.push(k.path([["M", 0.56, 0.62], ["L", 0.4, 0.84], ["L", 0.5, 0.84], ["L", 0.45, 1], ["L", 0.64, 0.77], ["L", 0.53, 0.77], ["L", 0.61, 0.62], ["Z"]], "#FFC53D"));
  return out;
}

// Hujan atau api di belakang gambar, hanya di daerah tanpa tulisan.
function weatherField(w, h, c, cute) {
  const next = dice(c.seed + 3), paint = { width: w, height: h };
  if (isWet(c.code) && !isSnow(c.code)) {
    const d = []; for (let i = 0; i < Math.min(46, Math.round((w * h) / 300)); i++) { const x = 0.06 + next() * 0.9, y = next() * 0.86, l = 0.05 + next() * 0.08; d.push(["M", x, y], ["L", x - (l * h * 0.25) / w, y + l]); }
    return Path({ d, ...paint, stroke: cute && c.day ? P("#4F86C080", "#8FB8E680") : "#CFE6FF80", lineWidth: 1.5, lineCap: "round" });
  }
  if (c.mood !== "hot") return null;
  const fire = (tall, fill) => { const d = [["M", 0, 1]], n = 7; for (let j = 0; j < n; j++) { const high = tall * (0.5 + next() * 0.5) * Math.min(1, (j + 1) / 3); for (let i = 0; i < 8; i++) d.push(["L", (j + i / 8) / n, 1 - high * tongue(i / 8)]); } return Path({ d: [...d, ["L", 1, 1], ["Z"]], ...paint, fill }); };
  return ZStack(paint, fire(0.6, cute ? P("#FF8A3D", "#A8401A") : P("#D9501F", "#94301A")), fire(0.34, cute ? P("#F2662B", "#C95522") : P("#F58A2E", "#C2591F")));
}

// ---------- Susunan tulisan ----------
const system = (ground, ink, gray) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    round: (icon, label, action, o) => Button({ action }, Icon(icon, { label, font: 17, color: ink, width: 32, height: 32, background: ground, clip: "circle", border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o })) };
};

widget = {
  layout: 2,
  initialState: { w: null, place: "", err: "", theme: 0 },
  refreshMinutes: 30,
  async load(ctx) {
    let here;
    try { here = await location.current({ maxAge: 600, place: true }); } catch (e) { if (!ctx.state.w) throw e; ctx.state.w = null; ctx.state.place = ""; ctx.state.err = "location"; return; }
    const at = "latitude=" + here.latitude.toFixed(2) + "&longitude=" + here.longitude.toFixed(2) + "&timezone=auto&timeformat=unixtime";
    const [r, a] = await Promise.all([
      fetch("https://api.open-meteo.com/v1/forecast?" + at + "&current=temperature_2m,apparent_temperature,weather_code,is_day&hourly=temperature_2m,apparent_temperature,weather_code,is_day,precipitation_probability,precipitation,uv_index&daily=temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset&forecast_days=7"),
      fetch("https://air-quality-api.open-meteo.com/v1/air-quality?" + at + "&current=us_aqi").then(x => (x.ok ? x.json() : null)).catch(() => null),
    ]);
    if (!r.ok) throw new Error("HTTP " + r.status + " for weather: " + (await r.text()).slice(0, 200));
    const d = await r.json(), h = d.hourly, n = d.current;
    ctx.state.w = { zone: d.timezone, at: ctx.now, temp: n.temperature_2m, feel: n.apparent_temperature, code: n.weather_code, day: n.is_day === 1, aqi: a?.current?.us_aqi ?? null,
      hours: h.time.slice(0, 60).map((x, i) => ({ at: x * 1000, temp: h.temperature_2m[i], feel: h.apparent_temperature[i], code: h.weather_code[i], day: h.is_day[i] === 1, prob: h.precipitation_probability[i], mm: h.precipitation[i], uv: h.uv_index[i] })),
      days: d.daily.time.map((x, i) => ({ at: x * 1000, hi: d.daily.temperature_2m_max[i], lo: d.daily.temperature_2m_min[i], code: d.daily.weather_code[i], rise: d.daily.sunrise[i] * 1000, set: d.daily.sunset[i] * 1000 })) };
    ctx.state.place = here.place?.city ?? here.place?.name ?? ""; ctx.state.err = "";
  },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    nextTheme(ctx) { ctx.state.theme = ((ctx.state.theme ?? 0) + 1) % THEMES.length; },
  },
  leftOut: { small: ["refresh"] },
  timeline(ctx) { const first = Math.ceil((ctx.now + 1000) / HOUR) * HOUR; return Array.from({ length: 6 }, (_, i) => ({ at: first + i * HOUR, state: {} })); },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const w = ctx.state.w; return w ? VStack({ spacing: 0 }, skyIcon(nowOf(w, ctx.now).code, nowOf(w, ctx.now).day, 17), Text(deg(nowOf(w, ctx.now).temp, ctx), { font: 17, weight: "semibold", lineLimit: 1, minScale: 0.6 })) : Icon("cloud-sun", { font: 28, label: "Cuaca" }); },
    rectangular: ctx => { const v = view(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(v ? deg(v.now.temp, ctx) + unit(ctx) + " " + v.place : "Langitku", { font: 15, weight: "semibold", lineLimit: 1 }), Text(v ? v.advice[0].text : "Mencari cuaca", { font: 15, lineLimit: 1 }), v ? Text("Terasa " + deg(v.now.feel, ctx), { font: 15, color: "secondary", lineLimit: 1 }) : null); },
    inline: ctx => { const v = view(ctx); return Text(v ? deg(v.now.temp, ctx) + " " + v.advice[0].text : "Mencari cuaca"); },
  },
  render(ctx) {
    const W = ctx.width, H = ctx.height, f = ctx.family, v = view(ctx), n = (ctx.state.theme ?? 0) % THEMES.length, cute = n < 2;
    const c = v ?? { code: 2, day: true, mood: "day", seed: 5, advice: [] };
    const [ground, floor, ink] = THEMES[n][c.mood], gray = { color: ink, opacity: 0.8 }, { t, second, round } = system(ground, ink, gray);
    const base = { containerBackground: { linear: [ground, ground] }, tint: ink, color: ink, lineGap: 3, ...FULL }, digits = { monospacedDigit: true };
    const theme = o => round("palette", "Ganti tema", "nextTheme", o), again = o => round("arrow-clockwise", "Muat ulang", "refresh", o);
    const big = f !== "small" && f !== "medium", wide = f === "extraWide", half = wide ? W / 2 : W, FLOOR = 188;
    const s = f === "small" ? 58 : f === "medium" ? 84 : 126, bottom = big ? FLOOR : H, fieldW = f === "small" ? 84 : f === "medium" ? 92 : 150, fieldTop = f === "small" ? 104 : 56;
    const art = ZStack({ align: "topLeading", width: s, height: s, frameAlign: "topLeading", offset: { x: half - s - (f === "small" ? 12 : big ? 20 : 6), y: bottom - s - (n === 0 ? 0 : big ? 8 : f === "small" ? 10 : 12) } }, n === 0 ? catArt(s, c) : skyArt(s, c, cute));
    const field = weatherField(fieldW, bottom - fieldTop, c, cute);
    const scene = (...kids) => ZStack({ ...base, fullBleed: true, padding: 0 },
      ZStack({ align: "topLeading", ...FULL, frameAlign: "topLeading" }, big ? Rectangle({ fill: floor, width: W, height: H - FLOOR, offset: { x: 0, y: FLOOR } }) : null, wide ? Rectangle({ fill: floor, width: W - half, height: FLOOR + 1, offset: { x: half, y: 0 } }) : null,
        field ? ZStack({ width: fieldW, height: bottom - fieldTop, offset: { x: half - fieldW, y: fieldTop } }, field) : null, art),
      kids);
    const page = (...kids) => VStack({ align: "leading", spacing: 0, padding: 20, ...FULL, frameAlign: "topLeading" }, kids);
    const place = (font, width) => t(v?.place || (v ? "Di sini" : "Langitku"), font, "semibold", { width, frameAlign: "leading", minScale: 0.75 });
    const keys = HStack({ spacing: 8, margin: { top: -4, trailing: -4 } }, theme(), again());
    if (!v) return scene(page(place(15, 104), Text(ctx.loadError || ctx.state.err ? "Belum ada data" : "Mencari cuaca", { font: 13, color: gray, lineLimit: 2, width: f === "small" ? 122 : 150, frameAlign: "leading", padding: { top: 4 } }), Spacer(), f === "small" ? theme({ offset: { x: -4, y: 4 } }) : null),
      f === "small" ? null : VStack({ align: "trailing", padding: 20, ...FULL, frameAlign: "topTrailing" }, keys));

    const temp = font => t(deg(v.now.temp, ctx) + unit(ctx), font, "bold", { contentTransition: "numericText", accentable: true });
    const tip = (a, font, width) => HStack({ spacing: 6, width, frameAlign: "leading" }, Icon(a.icon, { style: "fill", font: 17, color: ink }), t(a.text, font, "semibold"));
    const tips = (font, w1, w2, gap) => VStack({ align: "leading", spacing: gap }, [0, 2].map(i => HStack({ spacing: big ? 8 : 2, height: big ? 20 : 18 }, v.advice[i] ? tip(v.advice[i], font, w1) : Spacer({ minLength: 0 }), v.advice[i + 1] ? tip(v.advice[i + 1], font, w2) : null)));
    const sunTimes = font => HStack({ spacing: 8 }, HStack({ spacing: 4 }, Icon("sun", { style: "fill", font: 17, color: ink, label: "Matahari terbit" }), second(v.time(v.today.rise), font, digits)), HStack({ spacing: 4 }, Icon("moon", { style: "fill", font: 17, color: ink, label: "Matahari terbenam" }), second(v.time(v.today.set), font, digits)));
    const feels = second("Terasa " + deg(v.now.feel, ctx), 15), air = second("AQI " + (ctx.state.w.aqi == null ? "tidak ada" : Math.round(ctx.state.w.aqi)), 15);

    if (f === "small") return scene(page(place(13, 122), temp(34), tip(v.advice[0], 13, 122), Spacer({ minLength: 0 }), theme({ offset: { x: -4, y: 4 } })));
    if (f === "medium") return scene(page(place(15, 206), Spacer({ minLength: 0 }), HStack({ spacing: 10 }, temp(28), feels), Spacer({ minLength: 0 }), tips(15, 128, 102, 7), Spacer({ minLength: 7 }), HStack({ spacing: 10, height: 18 }, air, sunTimes(15))),
      VStack({ padding: 20, ...FULL, frameAlign: "topTrailing" }, keys));

    const strip = HStack({ spacing: 0, width: half - 40 }, v.next.map((h, i) => [i ? Spacer({ minLength: 0 }) : null, VStack({ spacing: 4, width: 42 }, second(v.time(h.at), 13, { fixedSize: true }), skyIcon(h.code, h.day, 17, ink), t(deg(h.temp, ctx), 13, "semibold", digits))]));
    const day = (d, h) => HStack({ spacing: 10, height: h, maxWidth: "infinity" }, t(d.at <= ctx.now ? "Hari ini" : formatOf("id-ID", { weekday: "long", timeZone: v.zone }).format(new Date(d.at + 12 * HOUR)), 15, "semibold", { width: 66, frameAlign: "leading" }),
      HStack({ width: 22 }, skyIcon(d.code, true, 17, ink)), second(sky(d.code), 15, { ...LEFT, minScale: 0.8 }), second(deg(d.lo, ctx), 15, { ...digits, width: 32, frameAlign: "trailing" }), t(deg(d.hi, ctx), 15, "semibold", { ...digits, width: 32, frameAlign: "trailing" }));
    const top = VStack({ align: "leading", spacing: 0, width: half - 40, height: FLOOR - 32, frameAlign: "topLeading" }, place(17, half - 40 - 84), Spacer({ minLength: 0 }), temp(48), Spacer({ height: 2, minLength: 0 }), HStack({ spacing: 12 }, feels, air), Spacer({ minLength: 0 }), sunTimes(15));
    const main = VStack({ align: "leading", spacing: 0, padding: 20, width: half, height: H, frameAlign: "topLeading" }, top, Spacer({ height: 28, minLength: 0 }), tips(15, 145, 145, 8), Spacer({ minLength: 0 }), strip,
      f === "extraLarge" ? [Spacer({ height: 14, minLength: 0 }), List({ id: "days", spacing: 0, height: 190 }, v.days.slice(1, 6).map(d => day(d, 38)))] : null);
    const corner = HStack({ width: W, height: H, padding: 20, frameAlign: "topTrailing" }, keys);
    return scene(ZStack({ align: "topLeading", ...FULL, frameAlign: "topLeading" }, main, wide ? VStack({ spacing: 0, padding: 20, width: W - half, height: H, offset: { x: half, y: 0 } }, List({ id: "week", spacing: 0 }, Header({ height: 32, padding: { trailing: 80 } }, t("7 hari", 17, "semibold", LEFT)), v.days.map(d => day(d, 40)))) : null, corner));
  },
};

// Semua yang dibaca tampilan, dihitung sekali dari data dan jam sekarang.
function view(ctx) {
  const w = ctx.state.w; if (!w) return null;
  const is12 = ctx.units.hours === 12, time = ms => formatOf(is12 ? "en-US" : "en-GB", is12 ? { hour: "numeric", minute: "2-digit", hour12: true, timeZone: w.zone } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: w.zone }).format(new Date(ms)).replace(/:00(?= )/, "").replace(/\s/g, "");
  const days = w.days.filter(d => d.at + 24 * HOUR > ctx.now), today = days[0] ?? w.days[w.days.length - 1], now = nowOf(w, ctx.now), day = ctx.now >= today.rise && ctx.now < today.set, code = now.code;
  const mood = !day ? "night" : isWet(code) || code >= 3 ? "wet" : now.feel >= HOT ? "hot" : "day";
  return { zone: w.zone, time, now, day, code, mood, today, days: days.length ? days : [today], advice: adviceOf(w, ctx.now, time), next: w.hours.filter(h => h.at > ctx.now).slice(0, 6), seed: (Math.floor(ctx.now / HOUR) % 100000) + 7,
    place: ctx.state.place.replace(/^(Kota Administrasi|Kabupaten Administrasi|Kota|Kabupaten)\s+/, "") };
}
