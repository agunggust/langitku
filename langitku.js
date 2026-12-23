// Langitku: widget cuaca yang kasih saran, bukan cuma angka.
// Jalan di app Scriptable (iOS). Data: Open-Meteo.com
//
// Parameter widget (opsional):
//   (kosong)       ikut lokasi HP, bahasa Indonesia
//   Samarinda      kota manual
//   Tokyo|en       kota manual, bahasa Inggris
//   |en            ikut lokasi HP, bahasa Inggris
//   ||bukit        ikut lokasi HP, tema bukit
//   Tokyo|en|batik kota, bahasa, tema
//
// Tema: langit, bukit, batik, poster, hitam, kucing, mochi
// Tap widget: layar animasi cuaca, lalu menu tema.

const CONFIG = {
  theme: "langit", // dipakai kalau parameter tidak menyebut tema
  windowHours: 12, // seberapa jauh melihat ke depan
  rainProb: 50, // persen
  rainMm: 0.2, // mm per jam
  aqiSensitive: 101, // US AQI, tidak sehat bagi kelompok sensitif
  aqiUnhealthy: 151, // US AQI, tidak sehat
  uvHigh: 6, // UV index kategori tinggi
  heatFeels: 36, // derajat C terasa, pilihan sendiri
  refreshMinutes: 30,
}

const TEXT = {
  id: {
    rainNow: "Hujan jam ini. Bawa payung.",
    rainAt: (h) => `Hujan sekitar ${h}. Bawa payung.`,
    airBad: "Udara tidak sehat. Pakai masker.",
    airSensitive: "Udara kurang baik. Yang sensitif pakai masker.",
    uv: "UV tinggi. Pakai sunscreen.",
    heat: "Panas terik. Bawa minum.",
    clear: "Langit aman. Jalan saja.",
    noAir: "Data udara tidak ada.",
    feels: "Terasa",
    updated: "Data",
    old: "Data lama",
    error: "Data belum bisa diambil. Cek internet, izin lokasi, atau nama kota.",
    here: "Lokasi kamu",
    pickOne: "Tema untuk widget ini",
    pickAll: "Tema untuk semua widget",
    delay: "Widget di Home Screen berganti saat iOS memperbaruinya.",
    close: "Selesai",
    demo: "▶ Contoh animasi",
    demos: { now: "Cuaca sekarang", rain: "Hujan deras", storm: "Badai petir", heat: "Panas terik", night: "Malam cerah" },
  },
  en: {
    rainNow: "Rain this hour. Take an umbrella.",
    rainAt: (h) => `Rain around ${h}. Take an umbrella.`,
    airBad: "Air is unhealthy. Wear a mask.",
    airSensitive: "Air is poor. Mask up if sensitive.",
    uv: "High UV. Wear sunscreen.",
    heat: "Very hot. Bring water.",
    clear: "Sky looks fine. Go out.",
    noAir: "No air data.",
    feels: "Feels",
    updated: "Data",
    old: "Old data",
    error: "Could not load data. Check internet, location access or city name.",
    here: "Your location",
    pickOne: "Theme for this widget",
    pickAll: "Theme for all widgets",
    delay: "The Home Screen widget changes when iOS refreshes it.",
    close: "Done",
    demo: "▶ Animation samples",
    demos: { now: "Weather now", rain: "Heavy rain", storm: "Thunderstorm", heat: "Scorching heat", night: "Clear night" },
  },
}

const THEME_NAMES = ["langit", "bukit", "batik", "poster", "hitam", "kucing", "mochi"]

// ---------- Logika murni (bisa dites di Node) ----------

function parseParam(raw) {
  const [city, lang, theme] = String(raw || "").split("|").map((s) => s.trim())
  const code = (lang || "id").toLowerCase()
  const name = (theme || "").toLowerCase()
  return {
    city: city || "",
    lang: code === "en" ? "en" : "id",
    theme: THEME_NAMES.includes(name) ? name : CONFIG.theme,
  }
}

// Urutan: pilihan untuk widget ini, pilihan untuk semua widget, lalu parameter.
// picks: { all: tema, one: { parameter: tema } }
function chooseTheme(picks, param) {
  const saved = [picks?.one?.[param || ""], picks?.all].find((x) => THEME_NAMES.includes(x))
  return saved || parseParam(param).theme
}

// param null berarti script dijalankan dari app, jadi berlaku untuk semua widget.
function savePick(picks, param, theme) {
  if (param == null) return { all: theme, one: {} }
  return { ...picks, one: { ...picks?.one, [param]: theme } }
}

// Barang yang dipakai kucing, sesuai saran.
function outfit(advice, isDay) {
  const has = (...icons) => advice.some((a) => icons.includes(a.icon))
  const umbrella = has("umbrella.fill")
  return {
    umbrella,
    mask: has("aqi.high", "aqi.medium"),
    glasses: isDay && has("sun.max.fill"),
    asleep: !isDay && !umbrella,
  }
}

// Jam lokal tempat itu, bukan jam HP.
function clock(unix, offset) {
  return new Date((unix + offset) * 1000).toISOString().slice(11, 16)
}

function localDay(unix, offset) {
  return new Date((unix + offset) * 1000).toISOString().slice(0, 10)
}

function buildAdvice(weather, air, now, lang) {
  const t = TEXT[lang]
  const h = weather.hourly
  const offset = weather.utc_offset_seconds
  const end = now + CONFIG.windowHours * 3600
  const today = localDay(now, offset)
  const out = []

  // Open-Meteo: angka hujan di jam X = total satu jam SEBELUM X.
  const i = h.time.findIndex(
    (time, k) =>
      time > now &&
      time - 3600 < end &&
      h.precipitation_probability[k] >= CONFIG.rainProb &&
      h.precipitation[k] >= CONFIG.rainMm
  )
  if (i >= 0) {
    const start = h.time[i] - 3600
    out.push({
      icon: "umbrella.fill",
      text: start <= now ? t.rainNow : t.rainAt(clock(start, offset)),
    })
  }

  const aqi = air && air.current ? air.current.us_aqi : null
  if (aqi == null) out.push({ icon: "questionmark.circle", text: t.noAir, info: true })
  else if (aqi >= CONFIG.aqiUnhealthy) out.push({ icon: "aqi.high", text: t.airBad })
  else if (aqi >= CONFIG.aqiSensitive) out.push({ icon: "aqi.medium", text: t.airSensitive })

  // UV dan panas cukup dilihat untuk sisa hari ini.
  const restOfDay = h.time
    .map((time, k) => ({ time, k }))
    .filter((x) => x.time > now - 3600 && x.time <= end && localDay(x.time, offset) === today)
  const peak = (key) => Math.max(-Infinity, ...restOfDay.map((x) => h[key][x.k] ?? -Infinity))
  if (peak("uv_index") >= CONFIG.uvHigh) out.push({ icon: "sun.max.fill", text: t.uv })
  if (peak("apparent_temperature") >= CONFIG.heatFeels)
    out.push({ icon: "thermometer.sun.fill", text: t.heat })

  if (!out.some((a) => !a.info)) out.unshift({ icon: "checkmark.circle.fill", text: t.clear })
  return out
}

function skyKind(code) {
  if (code >= 95) return "storm"
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow"
  if (code >= 51) return "rain"
  if (code >= 45) return "fog"
  if (code === 3) return "cloud"
  if (code === 2) return "partly"
  return "clear"
}

// 0 kering, 1 ringan, 2 sedang, 3 deras
function rainLevel(code) {
  if (code < 51) return 0
  if (code >= 95 || [65, 67, 75, 82, 86].includes(code)) return 3
  return [55, 57, 63, 73, 81].includes(code) ? 2 : 1
}

function skyIcon(code, isDay) {
  return {
    storm: "cloud.bolt.rain.fill",
    snow: "cloud.snow.fill",
    rain: "cloud.rain.fill",
    fog: "cloud.fog.fill",
    cloud: "cloud.fill",
    partly: isDay ? "cloud.sun.fill" : "cloud.moon.fill",
    clear: isDay ? "sun.max.fill" : "moon.stars.fill",
  }[skyKind(code)]
}

// Suasana langit untuk gambar latar.
// progress: 0 sampai 1, dari terbit ke terbenam (siang) atau terbenam ke terbit (malam).
function skyScene(weather, now) {
  const { sunrise, sunset } = weather.daily
  const isDay = weather.current.is_day === 1
  const near = (times) => times.some((x) => Math.abs(now - x) < 45 * 60)
  const phase = near(sunrise) ? "dawn" : near(sunset) ? "dusk" : isDay ? "day" : "night"

  let from = sunrise[0]
  let to = sunset[0]
  if (!isDay) {
    const beforeDawn = now < sunrise[0]
    from = beforeDawn ? sunset[0] - 86400 : sunset[0]
    to = beforeDawn ? sunrise[0] : sunrise[1]
  }
  const raw = (now - from) / (to - from)
  const progress = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0.5
  const code = weather.current.weather_code
  const kind = skyKind(code)
  // Panas terik dilihat dari suhu terasa saat ini, bukan puncak hari ini.
  const hot =
    isDay &&
    ["clear", "partly"].includes(kind) &&
    weather.current.apparent_temperature >= CONFIG.heatFeels
  return { kind, phase, isDay, progress, rain: rainLevel(code), hot, seed: Math.floor(now / 60) }
}

// Cuaca pura-pura untuk melihat contoh animasi.
function demoWeather(data, name) {
  const { weather } = data
  const change = {
    rain: { weather_code: 65, is_day: 1, temperature_2m: 25, apparent_temperature: 28 },
    storm: { weather_code: 95, is_day: 0, temperature_2m: 24, apparent_temperature: 27 },
    heat: { weather_code: 0, is_day: 1, temperature_2m: 36, apparent_temperature: 42 },
    night: { weather_code: 0, is_day: 0, temperature_2m: 25, apparent_temperature: 27 },
  }[name]
  if (!change) return data
  const wet = name === "rain" || name === "storm"
  const h = weather.hourly
  const hourly = {
    time: h.time,
    precipitation_probability: h.time.map(() => (wet ? 90 : 0)),
    precipitation: h.time.map(() => (wet ? 6 : 0)),
    apparent_temperature: h.time.map(() => change.apparent_temperature),
    uv_index: h.time.map(() => (name === "heat" ? 11 : 0)),
  }
  return { ...data, weather: { ...weather, hourly, current: { ...weather.current, ...change } } }
}

function weatherUrl(lat, lon) {
  return (
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    "&current=temperature_2m,apparent_temperature,weather_code,is_day" +
    "&hourly=precipitation_probability,precipitation,apparent_temperature,uv_index" +
    "&daily=sunrise,sunset&timezone=auto&timeformat=unixtime&forecast_days=2"
  )
}

function airUrl(lat, lon) {
  return (
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    "&current=us_aqi,pm2_5&timezone=auto&timeformat=unixtime"
  )
}

// ---------- Bagian Scriptable ----------

async function getJSON(url) {
  const req = new Request(url)
  req.timeoutInterval = 10
  const data = await req.loadJSON()
  if (data.error) throw new Error(data.reason || "API error")
  return data
}

function cachePath(city, lang) {
  const fm = FileManager.local()
  const key = encodeURIComponent(`${city.toLowerCase() || "gps"}-${lang}`)
  return fm.joinPath(fm.cacheDirectory(), `langitku-${key}.json`)
}

function readCache(path) {
  const fm = FileManager.local()
  try {
    return fm.fileExists(path) ? JSON.parse(fm.readString(path)) : null
  } catch (e) {
    return null
  }
}

function picksPath() {
  const fm = FileManager.local()
  return fm.joinPath(fm.documentsDirectory(), "langitku-tema.json")
}

async function findPlace(city, lang, cached) {
  if (city) {
    const url =
      "https://geocoding-api.open-meteo.com/v1/search?count=1" +
      `&language=${lang}&name=${encodeURIComponent(city)}`
    const hit = ((await getJSON(url)).results || [])[0]
    if (!hit) throw new Error(`City not found: ${city}`)
    return { name: hit.name, lat: hit.latitude, lon: hit.longitude }
  }
  try {
    Location.setAccuracyToKilometer()
    const loc = await Location.current()
    // Dibulatkan (sekitar 1 km) supaya titik persis tidak dikirim ke server cuaca.
    const lat = Number(loc.latitude.toFixed(2))
    const lon = Number(loc.longitude.toFixed(2))
    let name = TEXT[lang].here
    try {
      const geo = (await Location.reverseGeocode(lat, lon, lang))[0]
      name = geo.locality || geo.subAdministrativeArea || name
    } catch (e) {}
    return { name, lat, lon }
  } catch (e) {
    if (cached) return cached.place // GPS gagal, pakai lokasi terakhir
    throw e
  }
}

async function loadData(city, lang) {
  const path = cachePath(city, lang)
  const cached = readCache(path)
  try {
    const place = await findPlace(city, lang, cached)
    const [weather, air] = await Promise.all([
      getJSON(weatherUrl(place.lat, place.lon)),
      getJSON(airUrl(place.lat, place.lon)).catch(() => null),
    ])
    const data = { place, weather, air, savedAt: Math.floor(Date.now() / 1000) }
    FileManager.local().writeString(path, JSON.stringify(data))
    return { ...data, stale: false }
  } catch (e) {
    console.error(String(e))
    // Ramalan lama lebih dari 6 jam tidak dipakai lagi.
    if (cached && Date.now() / 1000 - cached.savedAt < 6 * 3600) return { ...cached, stale: true }
    return null
  }
}

// ---------- Alat gambar ----------

function dot(ctx, x, y, r, color) {
  ctx.setFillColor(color)
  ctx.fillEllipse(new Rect(x - r, y - r, r * 2, r * 2))
}

function polygon(ctx, points, color) {
  const path = new Path()
  points.forEach(([x, y], i) => (i ? path.addLine(new Point(x, y)) : path.move(new Point(x, y))))
  path.closeSubpath()
  ctx.addPath(path)
  ctx.setFillColor(color)
  ctx.fillPath()
}

function line(ctx, points, color, width) {
  const path = new Path()
  points.forEach(([x, y], i) => (i ? path.addLine(new Point(x, y)) : path.move(new Point(x, y))))
  ctx.addPath(path)
  ctx.setStrokeColor(color)
  ctx.setLineWidth(width)
  ctx.strokePath()
}

// DrawContext tidak punya gradasi, jadi dibuat dari garis setinggi 1 pt.
function gradient(ctx, W, H, hexes) {
  const rgb = hexes.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))
  for (let y = 0; y < H; y++) {
    const p = (y / (H - 1)) * (rgb.length - 1)
    const i = Math.min(Math.floor(p), rgb.length - 2)
    const mix = rgb[i].map((v, k) => Math.round(v + (rgb[i + 1][k] - v) * (p - i)))
    ctx.setFillColor(new Color("#" + mix.map((v) => v.toString(16).padStart(2, "0")).join("")))
    ctx.fillRect(new Rect(0, y, W, 1))
  }
}

function glow(ctx, x, y, r, hex) {
  for (let i = 24; i >= 1; i--) dot(ctx, x, y, r * (1 + i * 0.05), new Color(hex, 0.014))
}

function crescent(ctx, x, y, r, hex) {
  const cut = r * 0.86 // lingkaran yang memotong bulan
  const d = r * 0.5
  const tilt = -0.6
  const a = Math.acos((r * r + d * d - cut * cut) / (2 * r * d))
  const b = Math.acos((cut * cut + d * d - r * r) / (2 * cut * d))
  const cx = x + d * Math.cos(tilt)
  const cy = y + d * Math.sin(tilt)
  const points = []
  for (let i = 0; i <= 40; i++) {
    const t = tilt + a + ((2 * Math.PI - 2 * a) * i) / 40
    points.push([x + r * Math.cos(t), y + r * Math.sin(t)])
  }
  for (let i = 0; i <= 40; i++) {
    const t = tilt + Math.PI + b - (2 * b * i) / 40
    points.push([cx + cut * Math.cos(t), cy + cut * Math.sin(t)])
  }
  polygon(ctx, points, new Color(hex))
}

// Lebar awan = 2 x s, titik (x, y) di tengah dasar awan.
function cloud(ctx, x, y, s, hex) {
  const color = new Color(hex)
  dot(ctx, x - s * 0.62, y - s * 0.3, s * 0.3, color)
  dot(ctx, x - s * 0.18, y - s * 0.56, s * 0.44, color)
  dot(ctx, x + s * 0.34, y - s * 0.44, s * 0.36, color)
  dot(ctx, x + s * 0.7, y - s * 0.26, s * 0.26, color)
  ctx.fillRect(new Rect(x - s * 0.62, y - s * 0.4, s * 1.32, s * 0.4))
}

function stars(ctx, W, H, count) {
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < count; i++)
    dot(ctx, next() * W, next() * H, 0.4 + next() * 0.8, new Color("#ffffff", 0.3 + next() * 0.5))
}

const isWet = (scene) => ["rain", "storm", "snow"].includes(scene.kind)
const isGloomy = (scene) => isWet(scene) || ["cloud", "fog"].includes(scene.kind)

// Hujan, petir, atau salju di bawah awan.
function fallFrom(ctx, x, y, s, scene, hex) {
  for (let i = 0; i < 6; i++) {
    const px = x - s * 0.6 + i * s * 0.25
    const py = y + s * (i % 2 ? 0.3 : 0.14)
    if (scene.kind === "snow") dot(ctx, px, py + s * 0.1, s * 0.055, new Color(hex))
    else line(ctx, [[px, py], [px - s * 0.12, py + s * 0.3]], new Color(hex, 0.9), s * 0.05)
  }
  if (scene.kind === "storm") {
    const bolt = [[0.12, -0.12], [-0.16, 0.3], [0.02, 0.3], [-0.1, 0.66], [0.26, 0.16], [0.06, 0.16], [0.2, -0.12]]
    polygon(ctx, bolt.map(([a, b]) => [x + a * s, y + b * s]), new Color("#ffd451"))
  }
}

// Titik tengah gambar di bagian yang kosong dari teks:
// kanan atas untuk medium, kanan bawah untuk small dan large.
function artSpot(W, H, family) {
  if (family === "small") return { x: W * 0.8, y: H * 0.83, s: 20 }
  if (family === "large") return { x: W * 0.7, y: H * 0.68, s: 80 }
  return { x: W * 0.81, y: H * 0.29, s: 40 }
}

// ---------- Efek cuaca ----------

// Acak yang bisa diulang. Benihnya ganti tiap menit, jadi gambar beda tiap refresh.
function random(seed) {
  let n = (seed % 2147483646) + 1
  return () => (n = (n * 16807) % 2147483647) / 2147483647
}

// Hujan atau salju di seluruh latar. floor = tinggi permukaan tempat air jatuh.
function downpour(ctx, W, H, scene, hex, floor) {
  if (!isWet(scene)) return
  const next = random(scene.seed)
  const count = Math.round(((W * H) / 1500) * [0.7, 0.7, 1.2, 1.9][scene.rain])
  for (let i = 0; i < count; i++) {
    const x = next() * (W + 20)
    const y = next() * floor
    const near = next()
    // Lebih samar di kiri, supaya teks tetap terbaca.
    const alpha = (0.2 + near * 0.45) * (x < W * 0.68 ? 0.45 : 1)
    if (scene.kind === "snow") dot(ctx, x, y, 0.8 + near * 1.6, new Color(hex, alpha + 0.15))
    else {
      const long = Math.min(7 + near * 15, floor - y)
      line(ctx, [[x, y], [x - long * 0.28, y + long]], new Color(hex, alpha), 0.6 + near * 0.9)
    }
  }
  if (scene.kind === "snow") return
  // Riak dan cipratan
  for (let i = 0; i < Math.round((W / 26) * (0.6 + scene.rain * 0.3)); i++) {
    const x = next() * W
    const y = floor + next() * (H - floor)
    const r = 4 + next() * 10
    line(ctx, arcPoints(x, y, r, r * 0.28, 0, Math.PI * 2), new Color(hex, 0.3), 0.8)
    for (const side of [-1, 0, 1])
      dot(ctx, x + side * r * 0.5, y - 3 - next() * 5, 0.8, new Color(hex, 0.55))
  }
}

// Satu lidah api, u dari 0 sampai 1. Ujungnya condong ke satu sisi.
const tongue = (u) => (u < 0.62 ? (u / 0.62) ** 2.2 : ((1 - u) / 0.38) ** 1.4)

function flameRing(ctx, x, y, r, reach, count, next, hex) {
  const points = []
  const turn = next() * 6
  for (let k = 0; k < count; k++) {
    const tall = reach * (0.45 + next() * 0.55)
    for (let i = 0; i < 10; i++) {
      const t = turn + ((k + i / 10) / count) * Math.PI * 2
      const far = r * (1 + tall * tongue(i / 10))
      points.push([x + far * Math.cos(t), y + far * Math.sin(t)])
    }
  }
  polygon(ctx, points, new Color(hex))
}

function burningSun(ctx, x, y, r, scene) {
  const next = random(scene.seed)
  glow(ctx, x, y, r * 1.25, "#ffb347")
  flameRing(ctx, x, y, r, 0.75, 13, next, "#ff5a1f")
  flameRing(ctx, x, y, r * 0.95, 0.5, 11, next, "#ff9a2b")
  dot(ctx, x, y, r * 0.9, new Color("#ffd04a"))
  dot(ctx, x, y, r * 0.62, new Color("#fff0b3"))
}

// Api menjalar dari dasar, base = garis bawah api.
function groundFire(ctx, W, base, tall, scene, layers) {
  const next = random(scene.seed + 5)
  for (const [hex, alpha, scale] of layers) {
    const points = [[0, base]]
    let x = -next() * 20
    while (x < W) {
      const wide = 16 + next() * 22
      const high = tall * scale * (0.35 + next() * 0.65)
      for (let i = 0; i < 10; i++)
        points.push([x + (wide * i) / 10, base - high * tongue(i / 10) - tall * scale * 0.12])
      x += wide
    }
    points.push([W, base])
    polygon(ctx, points, new Color(hex, alpha))
  }
}

// Udara bergelombang karena panas
function heatWaves(ctx, W, H, scene, hex) {
  const next = random(scene.seed + 9)
  for (let i = 0; i < 9; i++) {
    const x = W * (0.08 + next() * 0.9)
    const y = H * (0.3 + next() * 0.45)
    const points = []
    for (let k = 0; k <= 24; k++) points.push([x + Math.sin(k * 0.62) * 2.6, y - k * 1.4])
    line(ctx, points, new Color(hex, 0.16), 1.6)
  }
}

// ---------- Tema ----------

function langitSky(scene) {
  if (scene.hot) return ["#6e1a1c", "#b33a1c", "#cf5a1a"]
  const gloomy = isGloomy(scene)
  return {
    dawn: gloomy ? ["#3a4058", "#6b6076", "#8a6a6c"] : ["#35387a", "#8a5089", "#bf6358"],
    day: gloomy ? ["#2f4a66", "#54728c"] : ["#1258a8", "#2f80c0"],
    dusk: gloomy ? ["#2e3048", "#62506a", "#855a5c"] : ["#292a68", "#8a3f74", "#c25a42"],
    night: gloomy ? ["#10151f", "#2c3546"] : ["#070d26", "#252c62"],
  }[scene.phase]
}

function paintLangit(ctx, W, H, scene, family) {
  const gloomy = isGloomy(scene)
  gradient(ctx, W, H, langitSky(scene))
  downpour(ctx, W, H, scene, "#cfe6ff", H * 0.87)
  if (scene.hot) {
    heatWaves(ctx, W, H, scene, "#ffe2aa")
    groundFire(ctx, W, H, H * 0.3, scene, [["#e2521a", 0.55, 1], ["#a92a12", 0.9, 0.62]])
  }

  const { x, y, s } = artSpot(W, H, family)
  if (!scene.isDay && !gloomy) stars(ctx, W, H * 0.8, 60)
  if (scene.kind !== "cloud" && scene.kind !== "fog") {
    const covered = scene.kind !== "clear"
    const r = s * (covered ? 0.48 : 0.62)
    const sx = covered ? x + s * 0.5 : x
    const sy = covered ? y - s * 0.52 : y
    if (!scene.hot) glow(ctx, sx, sy, r, scene.isDay ? "#ffd970" : "#cfd8ff")
    if (scene.hot) burningSun(ctx, sx, sy, r, scene)
    else if (scene.isDay) dot(ctx, sx, sy, r, new Color("#ffcf4d"))
    else crescent(ctx, sx, sy, r, "#f4efd8")
  }
  if (scene.kind === "clear") return
  const [back, front] = scene.isDay
    ? gloomy ? ["#a9b9c8", "#e3eaf0"] : ["#cfe2f3", "#ffffff"]
    : ["#5a6684", "#97a3c0"]
  if (gloomy) cloud(ctx, x - s * 0.62, y - s * 0.12, s * 0.62, back)
  cloud(ctx, x, y + s * 0.3, s * 0.9, front)
  if (isWet(scene)) fallFrom(ctx, x, y + s * 0.3, s * 0.9, scene, "#cfe6ff")
  if (scene.kind === "fog")
    for (let i = 0; i < 3; i++)
      line(ctx, [[x - s * (0.9 - i * 0.15), y + s * (0.5 + i * 0.2)], [x + s * (0.7 + i * 0.1), y + s * (0.5 + i * 0.2)]], new Color("#ffffff", 0.6), 2)
}

function paintBukit(ctx, W, H, scene, family) {
  const p = {
    dawn: { sky: ["#4a3f78", "#b8626a"], hills: ["#7d4668", "#543459", "#2f2342"], disc: "#ffd9a0" },
    day: { sky: ["#175a68", "#37847f"], hills: ["#25706a", "#17534f", "#0d3737"], disc: "#ffe08a" },
    dusk: { sky: ["#44295c", "#c0553f"], hills: ["#85384a", "#572742", "#2f1830"], disc: "#ffbf69" },
    night: { sky: ["#0b1430", "#27406b"], hills: ["#1f3358", "#142441", "#0a1529"], disc: "#f3efda" },
    hot: { sky: ["#7d231c", "#c4501f"], hills: ["#a13a1c", "#6c2318", "#3a1311"], disc: "#ffd04a" },
  }[scene.hot ? "hot" : scene.phase]
  gradient(ctx, W, H, p.sky)
  if (scene.phase === "night") stars(ctx, W, H * 0.45, 40)
  const spot = artSpot(W, H, family)
  // Large: cakram muncul dari balik bukit yang lebih rendah.
  const { x, y, s } = family === "large" ? { ...spot, y: H * 0.56, s: 60 } : spot
  const drop = family === "medium" ? 0 : 0.17
  // Small terlalu sempit untuk cakram, cukup warna langit dan bukit.
  if (family !== "small") {
    if (!scene.hot) glow(ctx, x, y, s * 0.7, p.disc)
    if (scene.hot) burningSun(ctx, x, y, s * 0.6, scene)
    else if (scene.isDay) dot(ctx, x, y, s * 0.7, new Color(p.disc))
    else crescent(ctx, x, y, s * 0.7, p.disc)
    if (isGloomy(scene) || scene.kind === "partly")
      cloud(ctx, x - s * 0.3, y + s * 0.45, s * 0.7, scene.isDay ? "#e9eee9" : "#8794b3")
  }

  // [tinggi dasar, tinggi gelombang, panjang gelombang, geser]
  const ridges = [[0.47, 0.07, 1.3, 2.6], [0.6, 0.06, 1.7, 0.4], [0.8, 0.05, 1.1, 3.9]]
  ridges.forEach(([base, amp, waves, shift], i) => {
    const points = [[0, H]]
    for (let px = 0; px <= W; px += 2) {
      const t = (px / W) * Math.PI * 2 * waves + shift
      points.push([px, H * (base + drop * (1.2 - base) + amp * Math.sin(t) + amp * 0.35 * Math.sin(t * 2.3))])
    }
    points.push([W, H])
    polygon(ctx, points, new Color(p.hills[i]))
  })
  if (scene.hot) heatWaves(ctx, W, H, scene, "#ffe2aa")
  downpour(ctx, W, H, scene, "#ffffff", H * 0.88)
}

// Motif kawung: empat kelopak mengelilingi satu titik.
function paintBatik(ctx, W, H, scene, family) {
  gradient(ctx, W, H, scene.isDay ? ["#4a2412", "#2c140b"] : ["#16233f", "#0c1428"])
  const cell = 34
  const petal = (cx, cy, angle, alpha) => {
    const L = cell * 0.62
    const points = []
    for (let i = 0; i <= 32; i++) {
      const t = (i / 32) * Math.PI * 2
      const a = L * 0.5 + L * 0.44 * Math.cos(t)
      const b = L * 0.25 * Math.sin(t)
      points.push([cx + a * Math.cos(angle) - b * Math.sin(angle), cy + a * Math.sin(angle) + b * Math.cos(angle)])
    }
    polygon(ctx, points, new Color("#e0a84e", alpha))
    const p = (k) => [cx + L * k * Math.cos(angle), cy + L * k * Math.sin(angle)]
    line(ctx, [p(0.28), p(0.72)], new Color("#2c140b", alpha), 1.4)
  }
  for (let cy = 0; cy <= H + cell; cy += cell)
    for (let cx = W; cx >= -cell; cx -= cell) {
      // Terang di sisi kanan yang kosong, hampir hilang di belakang teks.
      const far = {
        small: Math.hypot((W - cx) / 75, (H - cy) / 50),
        large: Math.hypot((W - cx) / 230, (H * 0.68 - cy) / 95),
      }[family] ?? Math.hypot((W - cx) / 145, cy / 105)
      const alpha = Math.max(0.05, 0.95 - far * 0.95)
      for (let k = 0; k < 4; k++) petal(cx, cy, Math.PI / 4 + (k * Math.PI) / 2, alpha)
      dot(ctx, cx, cy, 1.8, new Color("#f6dfae", alpha))
    }
}

function posterColors(scene) {
  if (!scene.isDay) return { paper: "#1c2050", disc: "#f3e3b5", ink: "#fff6e0", mark: "#ff8a5c" }
  if (isGloomy(scene)) return { paper: "#bcd0e6", disc: "#ff7a52", ink: "#14203c", mark: "#14203c" }
  return { paper: "#ffc933", disc: "#ff6b3d", ink: "#1d1a38", mark: "#1d1a38" }
}

function paintPoster(ctx, W, H, scene, family) {
  const c = posterColors(scene)
  ctx.setFillColor(new Color(c.paper))
  ctx.fillRect(new Rect(0, 0, W, H))
  const { r, x, y } = {
    small: { r: 34, x: W - 20, y: H - 18 },
    large: { r: 104, x: W - 92, y: H * 0.65 },
  }[family] || { r: 75, x: W - 54, y: 46 }
  if (scene.isDay) dot(ctx, x, y, r, new Color(c.disc))
  else crescent(ctx, x - r * 0.1, y + r * 0.05, r * 0.85, c.disc)
  if (isWet(scene)) {
    // Garis hujan tebal yang memotong matahari.
    for (let i = 0; i < 5; i++) {
      const px = x - r * 0.5 + i * r * 0.3
      const top = y - r * 0.5 + (i % 3) * r * 0.22
      if (scene.kind === "snow") dot(ctx, px, top + r * 0.3, r * 0.07, new Color("#ffffff"))
      else line(ctx, [[px, top], [px - r * 0.2, top + r * 0.55]], new Color("#ffffff"), r * 0.06)
    }
  } else if (isGloomy(scene) || scene.kind === "partly") {
    cloud(ctx, x - r * 0.25, y + r * 0.6, r * 0.62, "#ffffff")
  }
}

// Busur perjalanan matahari (siang) atau bulan (malam).
function paintHitam(ctx, W, H, scene, family) {
  ctx.setFillColor(new Color("#000000"))
  ctx.fillRect(new Rect(0, 0, W, H))
  const small = family === "small"
  const r = small ? 24 : family === "large" ? 100 : 46
  const x = W - r - 20
  const y = small ? H - 18 : family === "large" ? H * 0.82 : r + 22
  const hex = scene.isDay ? "#ffc53d" : "#b9c4ff"
  const arc = (to) => {
    const points = []
    for (let i = 0; i <= 48; i++) {
      const t = Math.PI * (1 + (to * i) / 48)
      points.push([x + r * Math.cos(t), y + r * Math.sin(t)])
    }
    return points
  }
  line(ctx, [[x - r - 8, y], [x + r + 8, y]], new Color("#3a3a3f"), 1)
  line(ctx, arc(1), new Color("#3a3a3f"), 3)
  if (scene.progress > 0) line(ctx, arc(scene.progress), new Color(hex), 3)
  const [px, py] = arc(scene.progress)[48]
  dot(ctx, px, py, small ? 8 : 11, new Color("#000000"))
  if (scene.isDay) dot(ctx, px, py, small ? 5 : 7.5, new Color(hex))
  else crescent(ctx, px, py, small ? 6 : 9, hex)
}

// ---------- Tema lucu ----------

function oval(ctx, x, y, rx, ry, hex, alpha = 1) {
  ctx.setFillColor(new Color(hex, alpha))
  ctx.fillEllipse(new Rect(x - rx, y - ry, rx * 2, ry * 2))
}

function arcPoints(x, y, rx, ry, from, to) {
  const points = []
  for (let i = 0; i <= 24; i++) {
    const t = from + ((to - from) * i) / 24
    points.push([x + rx * Math.cos(t), y + ry * Math.sin(t)])
  }
  return points
}

// Mata, pipi, dan mulut. s = jarak mata dari tengah.
function face(ctx, x, y, s, mood) {
  const dark = "#40303a"
  const pen = new Color(dark)
  for (const side of [-1, 1]) {
    const ex = x + side * s
    if (mood === "sleep") line(ctx, arcPoints(ex, y, s * 0.28, s * 0.22, 0.2, Math.PI - 0.2), pen, s * 0.12)
    else {
      oval(ctx, ex, y, s * 0.2, s * 0.25, dark)
      oval(ctx, ex + s * 0.07, y - s * 0.09, s * 0.07, s * 0.07, "#ffffff")
    }
    if (mood === "grumpy")
      line(ctx, [[ex + side * s * 0.32, y - s * 0.55], [ex - side * s * 0.22, y - s * 0.32]], pen, s * 0.12)
    oval(ctx, x + side * s * 1.42, y + s * 0.42, s * 0.27, s * 0.16, "#ff8fa3", 0.7)
  }
  if (mood === "grumpy") line(ctx, arcPoints(x, y + s * 0.62, s * 0.22, s * 0.18, Math.PI, Math.PI * 2), pen, s * 0.12)
  else line(ctx, arcPoints(x, y + s * 0.3, s * 0.24, s * 0.24, 0.1, Math.PI - 0.1), pen, s * 0.12)
}

function cuteColors(scene) {
  if (scene.hot) return { paper: "#ffb27d", ground: "#ec7445", ink: "#4a1710", mark: "#a32313" }
  if (!scene.isDay) return { paper: "#393565", ground: "#28254c", ink: "#fff3df", mark: "#ffc9d6" }
  if (isGloomy(scene)) return { paper: "#c5daf0", ground: "#95b6d8", ink: "#27344f", mark: "#27344f" }
  if (scene.phase !== "day") return { paper: "#ffc9b5", ground: "#f09f8e", ink: "#4d2533", mark: "#4d2533" }
  return { paper: "#c9eddb", ground: "#8ecfae", ink: "#1f4437", mark: "#1f4437" }
}

function umbrella(ctx, x, y, r) {
  line(ctx, [[x + r * 0.62, y], [x + r * 0.62, y + r * 1.75]], new Color("#7a4b3a"), r * 0.07)
  polygon(ctx, arcPoints(x, y, r, r * 0.72, Math.PI, Math.PI * 2), new Color("#ff6f7d"))
  polygon(ctx, arcPoints(x, y, r * 0.36, r * 0.72, Math.PI, Math.PI * 2), new Color("#ff97a0"))
  dot(ctx, x, y - r * 0.74, r * 0.06, new Color("#7a4b3a"))
}

// Keringat menetes dari dahi
function sweat(ctx, x, y, r) {
  for (const [dx, dy, k] of [[-0.98, -0.42, 1], [1.02, -0.3, 0.85], [1.22, 0.12, 0.65]]) {
    const [px, py, s] = [x + dx * r, y + dy * r, r * 0.13 * k]
    polygon(ctx, [[px, py - s * 2.3], [px + s * 0.9, py - s * 0.4], [px - s * 0.9, py - s * 0.4]], new Color("#4fb4f0"))
    dot(ctx, px, py, s, new Color("#4fb4f0"))
  }
}

// x, y = tengah kepala. r = tinggi setengah kepala.
function cat(ctx, x, y, r, wear) {
  const fur = "#f5a34d"
  const shade = "#d97f2e"
  const dark = new Color("#40303a")
  if (wear.umbrella) umbrella(ctx, x, y - r * 0.85, r * 1.42)
  oval(ctx, x, y + r * 1.35, r * 0.85, r, fur)
  for (const side of [-1, 1]) {
    const ear = (k) => [[1.02, -0.1], [0.92, -1.2], [0.22, -0.8]].map(([a, b]) => [
      x + side * r * (0.62 + (a - 0.62) * k),
      y + r * (-0.62 + (b + 0.62) * k),
    ])
    polygon(ctx, ear(1), new Color(fur))
    polygon(ctx, ear(0.55), new Color("#ffb9b0"))
  }
  oval(ctx, x, y, r * 1.12, r * 0.92, fur)
  for (const k of [-1, 0, 1])
    line(ctx, [[x + k * r * 0.2, y - r * 0.84], [x + k * r * 0.17, y - r * (k ? 0.6 : 0.5)]], new Color(shade), r * 0.09)
  oval(ctx, x, y + r * 0.38, r * 0.46, r * 0.32, "#fff1dd")

  const s = r * 0.5
  for (const side of [-1, 1]) {
    const ex = x + side * s
    const ey = y - r * 0.02
    if (wear.asleep) line(ctx, arcPoints(ex, ey, r * 0.16, r * 0.12, 0.2, Math.PI - 0.2), dark, r * 0.07)
    else if (!wear.glasses) {
      oval(ctx, ex, ey, r * 0.12, r * 0.15, "#40303a")
      oval(ctx, ex + r * 0.04, ey - r * 0.06, r * 0.045, r * 0.045, "#ffffff")
    }
    oval(ctx, x + side * r * 0.76, y + r * 0.27, r * 0.15, r * 0.09, "#ff7f7f", 0.6)
    for (const k of [0, 1])
      line(ctx, [[x + side * r * 0.86, y + r * (0.36 + k * 0.14)], [x + side * r * 1.32, y + r * (0.28 + k * 0.24)]], new Color("#ffffff", 0.85), r * 0.035)
  }
  if (wear.glasses) {
    line(ctx, [[x - r * 0.95, y - r * 0.12], [x + r * 0.95, y - r * 0.12]], new Color("#2b2233"), r * 0.08)
    for (const side of [-1, 1]) {
      oval(ctx, x + side * s, y, r * 0.33, r * 0.26, "#2b2233")
      line(ctx, [[x + side * s - r * 0.14, y + r * 0.06], [x + side * s, y - r * 0.12]], new Color("#ffffff", 0.7), r * 0.05)
    }
  }
  if (wear.mask) {
    for (const k of [0.24, 0.6])
      line(ctx, [[x - r * 0.96, y + r * 0.2], [x - r * 0.4, y + r * k], [x + r * 0.4, y + r * k], [x + r * 0.96, y + r * 0.2]], new Color("#ffffff"), r * 0.045)
    oval(ctx, x, y + r * 0.45, r * 0.52, r * 0.33, "#ffffff")
    for (const k of [0.36, 0.5])
      line(ctx, [[x - r * 0.26, y + r * k], [x + r * 0.26, y + r * k]], new Color("#b9cfe0"), r * 0.04)
  } else {
    oval(ctx, x, y + r * 0.23, r * 0.09, r * 0.065, "#e2616f")
    for (const side of [-1, 1])
      line(ctx, arcPoints(x + side * r * 0.12, y + r * 0.34, r * 0.12, r * 0.12, 0.1, Math.PI - 0.1), dark, r * 0.055)
  }
}

// Kucing mengintip dari balik meja dan memakai barang yang disarankan.
function paintKucing(ctx, W, H, scene, family) {
  const c = cuteColors(scene)
  ctx.setFillColor(new Color(c.paper))
  ctx.fillRect(new Rect(0, 0, W, H))
  const { x, y, r, table } = {
    small: { x: 143, y: 131, r: 14, table: 146 },
    large: { x: 250, y: 280, r: 56, table: 340 },
  }[family] || { x: 302, y: 104, r: 32, table: 138 }
  if (!scene.isDay) stars(ctx, W, table, family === "large" ? 60 : 30)
  downpour(ctx, W, H, scene, scene.kind === "snow" ? "#ffffff" : scene.isDay ? "#4f86c0" : "#9fb0ff", table)
  if (scene.hot) {
    heatWaves(ctx, W, H, scene, "#ffffff")
    groundFire(ctx, W, table + 1, H * 0.16, scene, [["#ff8a3d", 0.75, 1], [c.ground, 1, 0.6]])
  }
  cat(ctx, x, y, r, scene.wear)
  if (scene.hot) sweat(ctx, x, y, r)
  if (scene.wear.asleep)
    for (const [i, k] of [0.2, 0.28, 0.36].entries()) {
      const zx = x + r * (0.95 + i * 0.13)
      const zy = y - r * (1.05 + i * 0.48)
      const z = r * k
      line(ctx, [[zx, zy], [zx + z, zy], [zx, zy + z], [zx + z, zy + z]], new Color(c.ink), r * 0.07)
    }
  ctx.setFillColor(new Color(c.ground))
  ctx.fillRect(new Rect(0, table, W, H - table))
  for (const side of [-1, 1]) oval(ctx, x + side * r * 0.62, table, r * 0.27, r * 0.19, "#fff1dd")
}

// Matahari, awan, atau bulan berwajah.
function paintMochi(ctx, W, H, scene, family) {
  const c = cuteColors(scene)
  const paper = scene.isDay && !isGloomy(scene) && !scene.hot && scene.phase === "day" ? "#ffd6e2" : c.paper
  ctx.setFillColor(new Color(paper))
  ctx.fillRect(new Rect(0, 0, W, H))
  for (let row = 0; row * 17 < H + 17; row++)
    for (let px = row % 2 ? 17 : 0; px < W + 17; px += 34)
      dot(ctx, px, row * 17, 2.2, new Color("#ffffff", scene.isDay ? 0.35 : 0.07))

  downpour(ctx, W, H, scene, scene.kind === "snow" ? "#ffffff" : scene.isDay ? "#4f86c0" : "#9fb0ff", H * 0.88)
  if (scene.hot) {
    heatWaves(ctx, W, H, scene, "#ffffff")
    groundFire(ctx, W, H, H * 0.2, scene, [["#ff9a52", 0.8, 1], ["#ffcb8a", 0.8, 0.6]])
  }
  const { x, y, r } = {
    small: { x: 136, y: 136, r: 19 },
    large: { x: 245, y: 256, r: 68 },
  }[family] || { x: 300, y: 62, r: 36 }
  if (scene.kind !== "clear") {
    const cy = y + r * 0.55
    if (scene.kind === "partly") dot(ctx, x + r * 0.62, y - r * 0.55, r * 0.55, new Color(scene.isDay ? "#ffc845" : "#ffedb8"))
    cloud(ctx, x, cy, r * 1.25, scene.isDay ? "#ffffff" : "#c9c6ee")
    face(ctx, x, cy - r * 0.55, r * 0.34, scene.kind === "storm" ? "grumpy" : scene.isDay ? "happy" : "sleep")
    if (isWet(scene)) fallFrom(ctx, x, cy, r * 1.05, scene, scene.isDay ? "#4f8fd6" : "#9fb0ff")
    return
  }
  if (scene.hot) {
    burningSun(ctx, x, y, r * 0.85, scene)
    face(ctx, x, y - r * 0.05, r * 0.32, "grumpy")
    sweat(ctx, x, y, r * 0.75)
  } else if (scene.isDay) {
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * Math.PI * 2
      dot(ctx, x + r * Math.cos(t), y + r * Math.sin(t), r * 0.19, new Color("#ff9f5a"))
    }
    dot(ctx, x, y, r * 0.9, new Color("#ffcf4d"))
    face(ctx, x, y - r * 0.05, r * 0.36, "happy")
  } else {
    stars(ctx, W, H * 0.8, 30)
    dot(ctx, x, y, r * 0.95, new Color("#ffedb8"))
    dot(ctx, x + r * 0.45, y - r * 0.55, r * 0.14, new Color("#efd48c"))
    dot(ctx, x - r * 0.2, y - r * 0.68, r * 0.09, new Color("#efd48c"))
    face(ctx, x, y, r * 0.36, "sleep")
  }
}

// Warna ikon saran khusus tema hitam.
const ICON_COLORS = {
  "umbrella.fill": "#5ab8ff",
  "aqi.high": "#ff6b6b",
  "aqi.medium": "#ff9f43",
  "sun.max.fill": "#ffc53d",
  "thermometer.sun.fill": "#ff7a45",
  "checkmark.circle.fill": "#4cd98a",
}

// Tiap tema: cara melukis latar, warna, dan huruf.
function getTheme(name, scene) {
  const base = {
    paint: paintLangit,
    ink: "#ffffff",
    temp: "#ffffff",
    icon: () => "#ffffff",
    sun: "#ffd75e",
    moon: "#e6eaff",
    skyIcon: true,
    shadow: false,
    keepClear: 0, // lebar kanan (medium) yang tidak boleh kena teks saran
    big: (n) => Font.boldRoundedSystemFont(n),
    title: (n) => Font.semiboldRoundedSystemFont(n),
    body: (n) => Font.mediumRoundedSystemFont(n),
  }
  if (name === "bukit") return { ...base, paint: paintBukit, shadow: true }
  if (name === "batik")
    return {
      ...base,
      paint: paintBatik,
      ink: "#fbeed3",
      temp: "#f2c268",
      icon: () => "#f2c268",
      shadow: true,
      big: (n) => new Font("Palatino-Bold", n),
      title: (n) => new Font("Palatino-Bold", n),
      body: (n) => Font.mediumSystemFont(n),
    }
  if (name === "poster") {
    const c = posterColors(scene)
    return {
      ...base,
      paint: paintPoster,
      ink: c.ink,
      temp: c.ink,
      icon: () => c.mark,
      sun: scene.isDay ? c.ink : "#ffd75e",
      moon: c.ink,
      big: (n) => Font.blackSystemFont(n),
      title: (n) => Font.heavySystemFont(n),
      body: (n) => Font.semiboldSystemFont(n),
    }
  }
  if (name === "kucing" || name === "mochi") {
    const c = cuteColors(scene)
    return {
      ...base,
      paint: name === "kucing" ? paintKucing : paintMochi,
      ink: c.ink,
      temp: c.ink,
      icon: () => c.mark,
      sun: scene.isDay ? c.ink : "#ffd75e",
      moon: c.ink,
      keepClear: 86,
    }
  }
  if (name === "hitam")
    return {
      ...base,
      paint: paintHitam,
      temp: scene.isDay ? "#ffc53d" : "#b9c4ff",
      icon: (symbol) => ICON_COLORS[symbol] || "#ffffff",
    }
  // langit: cuaca sudah digambar besar, jadi ikon kecilnya tidak perlu
  return { ...base, skyIcon: false, shadow: true }
}

function paintBackground(theme, scene, family) {
  const [W, H] = { small: [170, 170], large: [364, 382] }[family] || [364, 170]
  const ctx = new DrawContext()
  ctx.size = new Size(W, H)
  ctx.opaque = true
  ctx.respectScreenScale = true
  theme.paint(ctx, W, H, scene, family)
  return ctx.getImage()
}

// ---------- Susunan widget ----------

function addIcon(stack, name, size, hex) {
  const symbol = SFSymbol.named(name) || SFSymbol.named("cloud.fill")
  const img = stack.addImage(symbol.image)
  img.imageSize = new Size(size, size)
  img.tintColor = new Color(hex)
}

function addText(stack, text, font, theme, { opacity = 1, color = theme.ink } = {}) {
  const el = stack.addText(text)
  el.font = font
  el.textColor = new Color(color)
  el.textOpacity = opacity
  el.minimumScaleFactor = 0.7
  if (theme.shadow) {
    el.shadowColor = new Color("#000000", 0.35)
    el.shadowRadius = 2
    el.shadowOffset = new Point(0, 1)
  }
  return el
}

function drawWidget(data, lang, family, themeName, tapUrl) {
  const t = TEXT[lang]
  const w = new ListWidget()
  w.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60000)
  w.setPadding(14, 14, 12, 14)
  if (tapUrl) w.url = tapUrl

  if (!data) {
    const scene = { kind: "clear", phase: "night", isDay: false, progress: 0.5, rain: 0, hot: false, seed: 1, wear: outfit([], false) }
    const theme = getTheme(themeName, scene)
    w.backgroundImage = paintBackground(theme, scene, family)
    addText(w, "Langitku", theme.title(14), theme)
    w.addSpacer(6)
    const row = w.addStack()
    addText(row, t.error, theme.body(12), theme)
    if (family === "medium") row.addSpacer(110) // jangan menimpa gambar
    w.addSpacer()
    return w
  }

  const small = family === "small"
  const { weather, air, place } = data
  const c = weather.current
  const offset = weather.utc_offset_seconds
  const now = Date.now() / 1000
  const scene = skyScene(weather, now)
  const max = small ? 2 : family === "large" ? 5 : 3
  const advice = buildAdvice(weather, air, now, lang).slice(0, max)
  scene.wear = outfit(advice, scene.isDay)
  const theme = getTheme(themeName, scene)
  w.backgroundImage = paintBackground(theme, scene, family)

  const head = w.addStack()
  head.centerAlignContent()
  if (theme.skyIcon) {
    addIcon(head, skyIcon(c.weather_code, scene.isDay), 16, theme.icon("sky"))
    head.addSpacer(6)
  }
  addText(head, place.name, theme.title(13), theme).lineLimit = 1
  // Ruang kosong di kanan supaya nama panjang tidak menimpa gambar.
  if (family === "medium") head.addSpacer(100)

  const temp = w.addStack()
  temp.centerAlignContent()
  // Tiga saran butuh tempat, jadi angka suhu mengecil.
  const tempSize = small ? 32 : family === "large" ? 56 : advice.length > 2 ? 34 : 44
  addText(temp, `${Math.round(c.temperature_2m)}°`, theme.big(tempSize), theme, { color: theme.temp })
  if (!small) {
    temp.addSpacer(8)
    const aqi = air && air.current ? air.current.us_aqi : null
    const extra = temp.addStack()
    extra.layoutVertically()
    addText(extra, `${t.feels} ${Math.round(c.apparent_temperature)}°`, theme.body(12), theme)
    if (aqi != null) addText(extra, `AQI ${Math.round(aqi)}`, theme.body(12), theme)
  }
  w.addSpacer(small ? 6 : 4)

  for (const a of advice) {
    const row = w.addStack()
    row.centerAlignContent()
    addIcon(row, a.icon, 14, theme.icon(a.icon))
    row.addSpacer(6)
    addText(row, a.text, theme.body(small ? 11 : 13), theme).lineLimit = small ? 2 : 1
    if (small && theme.keepClear) row.addSpacer(24)
    if (family === "medium" && theme.keepClear) row.addSpacer(theme.keepClear)
    w.addSpacer(3)
  }

  w.addSpacer()
  const foot = w.addStack()
  foot.centerAlignContent()
  const label = `${data.stale ? t.old : t.updated} ${clock(data.savedAt, offset)}`
  addText(foot, label, theme.body(10), theme, { opacity: 0.85 })
  if (!small) {
    foot.addSpacer()
    addIcon(foot, "sun.max.fill", 12, theme.sun)
    foot.addSpacer(4)
    addText(foot, clock(weather.daily.sunrise[0], offset), theme.body(10), theme)
    foot.addSpacer(10)
    addIcon(foot, "moon.fill", 11, theme.moon)
    foot.addSpacer(4)
    addText(foot, clock(weather.daily.sunset[0], offset), theme.body(10), theme)
  }
  return w
}

// ---------- Layar animasi (WebView) ----------

const ADVICE_EMOJI = {
  "umbrella.fill": "☂️",
  "aqi.high": "😷",
  "aqi.medium": "😷",
  "sun.max.fill": "🧴",
  "thermometer.sun.fill": "🥤",
  "checkmark.circle.fill": "✅",
}

function livePage(data, lang, now) {
  const t = TEXT[lang]
  const { weather, air, place } = data
  const c = weather.current
  const offset = weather.utc_offset_seconds
  const scene = skyScene(weather, now)
  const aqi = air && air.current ? air.current.us_aqi : null
  const info = {
    ...scene,
    gloomy: isGloomy(scene),
    sky: langitSky(scene),
    text: {
      place: place.name,
      temp: `${Math.round(c.temperature_2m)}°`,
      extra:
        `${t.feels} ${Math.round(c.apparent_temperature)}°` +
        (aqi == null ? "" : `  ·  AQI ${Math.round(aqi)}`),
      advice: buildAdvice(weather, air, now, lang)
        .map((a) => `${ADVICE_EMOJI[a.icon] || "ℹ️"}  ${a.text}`)
        .join("\n"),
      sun: `☀️ ${clock(weather.daily.sunrise[0], offset)}   🌙 ${clock(weather.daily.sunset[0], offset)}`,
    },
  }
  // Tanda < diamankan supaya nama tempat tidak bisa menutup tag script.
  const json = JSON.stringify(info).replace(/</g, "\\u003c")
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>
html,body{margin:0;height:100%;overflow:hidden;background:${info.sky[0]}}
canvas{position:fixed;inset:0;width:100%;height:100%}
main{position:relative;padding:calc(env(safe-area-inset-top) + 68px) 26px 0;color:#fff;
font-family:ui-rounded,-apple-system,"Segoe UI",sans-serif;text-shadow:0 1px 5px rgba(0,0,0,.45)}
#place{font-size:20px;font-weight:600}
#temp{font-size:104px;font-weight:700;line-height:1.05}
#extra{font-size:18px;font-weight:500;white-space:pre-wrap}
#advice{margin-top:20px;font-size:18px;font-weight:600;line-height:1.6;white-space:pre-line}
#sun{margin-top:6px;font-size:16px;font-weight:500;white-space:pre}
</style></head><body><canvas id="sky"></canvas>
<main><div id="place"></div><div id="temp"></div><div id="extra"></div><div id="sun"></div><div id="advice"></div></main>
<script>(${animateSky.toString()})(${json})</script></body></html>`
}

// Fungsi ini dikirim sebagai teks ke WebView. Jangan pakai apa pun dari luar fungsi.
function animateSky(info) {
  for (const id of Object.keys(info.text)) document.getElementById(id).textContent = info.text[id]
  const canvas = document.getElementById("sky")
  const g = canvas.getContext("2d")
  const between = (a, b) => a + Math.random() * (b - a)
  const many = (n, make) => Array.from({ length: n }, make)
  const wet = ["rain", "storm"].includes(info.kind)
  let W, H, sky
  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 2)
    W = window.innerWidth
    H = window.innerHeight
    canvas.width = W * scale
    canvas.height = H * scale
    g.setTransform(scale, 0, 0, scale, 0, 0)
    sky = g.createLinearGradient(0, 0, 0, H)
    info.sky.forEach((hex, i) => sky.addColorStop(i / (info.sky.length - 1), hex))
  }
  resize()
  window.addEventListener("resize", resize)

  // Bola cahaya lembut, digambar sekali lalu dipakai berulang.
  function softBall(rgb) {
    const ball = document.createElement("canvas")
    ball.width = ball.height = 64
    const b = ball.getContext("2d")
    const fade = b.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, `rgba(${rgb},1)`)
    fade.addColorStop(1, `rgba(${rgb},0)`)
    b.fillStyle = fade
    b.fillRect(0, 0, 64, 64)
    return ball
  }
  const balls = { young: softBall("255,214,90"), mid: softBall("255,122,28"), old: softBall("200,38,16"), pale: softBall("255,240,200") }
  function ball(kind, x, y, r, alpha) {
    g.globalAlpha = Math.max(0, Math.min(1, alpha))
    g.drawImage(balls[kind], x - r, y - r, r * 2, r * 2)
    g.globalAlpha = 1
  }
  function circle(x, y, r, color) {
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }

  const speed = [1, 1, 1.15, 1.35][info.rain]
  const drops = many(wet ? [0, 130, 230, 360][info.rain] : 0, () => ({ x: Math.random(), y: Math.random(), near: Math.random() }))
  const flakes = many(info.kind === "snow" ? 150 : 0, () => ({ x: Math.random(), y: Math.random(), near: Math.random(), sway: between(0, 6) }))
  const stars = many(!info.isDay && !info.gloomy ? 110 : 0, () => ({ x: Math.random(), y: Math.random() * 0.8, r: between(0.5, 1.7), beat: between(0, 6) }))
  const cloudCount = { clear: 0, partly: 3, cloud: 7, fog: 5, rain: 7, storm: 8, snow: 6 }[info.kind]
  const clouds = many(cloudCount, (_, i) => ({ x: between(-0.2, 1.1), y: info.gloomy ? 0.1 + (i % 5) * 0.08 : 0.64 + (i % 3) * 0.05, s: info.gloomy ? between(0.34, 0.6) : between(0.18, 0.28), v: between(0.006, 0.02), back: i % 2 }))
  const flames = many(info.hot ? 230 : 0, () => ({ life: Math.random() * -1 }))
  const embers = many(info.hot ? 46 : 0, () => ({ x: Math.random(), y: Math.random(), v: between(0.06, 0.2), beat: between(0, 6) }))
  const ripples = []
  let time = 0
  let flash = 0
  let nextFlash = 1.5
  let bolt = []

  function drawSun(x, y, r) {
    if (!info.isDay) {
      ball("pale", x, y, r * 2.4, 0.3 + 0.05 * Math.sin(time))
      circle(x, y, r * 0.9, "#f4efd8")
      circle(x - r * 0.3, y - r * 0.25, r * 0.16, "#ded6b4")
      circle(x + r * 0.3, y + r * 0.2, r * 0.22, "#ded6b4")
      circle(x - r * 0.12, y + r * 0.45, r * 0.1, "#ded6b4")
      return
    }
    ball(info.hot ? "mid" : "young", x, y, r * (2.9 + 0.15 * Math.sin(time * 2)), 0.75)
    if (info.hot) {
      for (const [color, size, reach, count, spin] of [["#ff4a17", 1, 0.8, 13, 0.25], ["#ff9226", 0.96, 0.5, 11, -0.35]]) {
        g.fillStyle = color
        g.beginPath()
        for (let k = 0; k < count; k++)
          for (let i = 0; i < 10; i++) {
            const u = i / 10
            const curl = u < 0.62 ? Math.pow(u / 0.62, 2.2) : Math.pow((1 - u) / 0.38, 1.4)
            const tall = reach * (0.62 + 0.38 * Math.sin(time * 5 + k * 2.4))
            const a = ((k + u) / count) * Math.PI * 2 + time * spin
            const far = r * size * (1 + tall * curl)
            g.lineTo(x + far * Math.cos(a), y + far * Math.sin(a))
          }
        g.fill()
      }
    } else {
      g.save()
      g.translate(x, y)
      g.rotate(time * 0.12)
      g.fillStyle = "rgba(255,224,130,.35)"
      for (let i = 0; i < 12; i++) {
        g.rotate(Math.PI / 6)
        const long = r * (1.55 + 0.12 * Math.sin(time * 2 + i))
        g.beginPath()
        g.moveTo(r * 1.1, -r * 0.09)
        g.lineTo(long, 0)
        g.lineTo(r * 1.1, r * 0.09)
        g.fill()
      }
      g.restore()
    }
    circle(x, y, r * 0.92, "#ffcf4d")
    if (info.hot) ball("pale", x, y, r * 0.95, 0.95)
  }

  function drawCloud(c) {
    const s = c.s * W
    const x = c.x * W
    const y = c.y * H
    g.fillStyle = info.isDay ? (info.gloomy ? (c.back ? "#46607a" : "#587189") : "#ffffff") : info.gloomy ? (c.back ? "#1d2433" : "#2c3548") : "#69769a"
    g.globalAlpha = info.kind === "fog" ? 0.55 : 0.96
    g.beginPath()
    for (const [dx, dy, r] of [[-0.62, -0.3, 0.3], [-0.18, -0.56, 0.44], [0.34, -0.44, 0.36], [0.7, -0.26, 0.26]]) {
      g.moveTo(x + (dx + r) * s, y + dy * s)
      g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2)
    }
    g.rect(x - s * 0.62, y - s * 0.4, s * 1.32, s * 0.4)
    g.fill()
    g.globalAlpha = 1
  }

  function lightning(dt) {
    nextFlash -= dt
    if (nextFlash <= 0) {
      // Satu kilat pelan tiap beberapa detik, tidak berkedip cepat.
      flash = 1
      nextFlash = between(4, 8)
      let x = W * between(0.3, 0.8)
      bolt = [[x, H * 0.4]]
      for (let y = 0.45; y < 0.95; y += 0.05) bolt.push([(x += between(-26, 26)), H * y])
    }
    if (flash <= 0) return
    g.fillStyle = `rgba(214,226,255,${flash * 0.3})`
    g.fillRect(0, 0, W, H)
    g.strokeStyle = `rgba(255,244,190,${flash})`
    g.lineWidth = 3.5
    g.beginPath()
    bolt.forEach(([x, y]) => g.lineTo(x, y))
    g.stroke()
    flash -= dt * 1.6
  }

  function rainfall(dt) {
    const ground = H * 0.9
    g.fillStyle = "rgba(12,24,42,.28)"
    g.fillRect(0, ground, W, H - ground)
    g.lineCap = "round"
    for (const d of drops) {
      d.y += dt * speed * (0.9 + d.near * 0.9)
      d.x -= dt * 0.16
      const stop = (ground + d.near * (H - ground)) / H
      if (d.y > stop) {
        if (ripples.length < 90) ripples.push({ x: d.x * W, y: stop * H, age: 0, r: 5 + d.near * 13 })
        d.y = between(-0.2, 0)
        d.x = between(0, 1.25)
      }
      const long = 12 + d.near * 24
      g.strokeStyle = `rgba(205,226,255,${0.18 + d.near * 0.45})`
      g.lineWidth = 0.8 + d.near * 1.3
      g.beginPath()
      g.moveTo(d.x * W, d.y * H)
      g.lineTo(d.x * W + long * 0.17, d.y * H - long)
      g.stroke()
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const p = ripples[i]
      p.age += dt * 2.2
      if (p.age >= 1) {
        ripples.splice(i, 1)
        continue
      }
      g.strokeStyle = `rgba(205,226,255,${0.6 * (1 - p.age)})`
      g.lineWidth = 1.2
      g.beginPath()
      g.ellipse(p.x, p.y, p.r * p.age, p.r * p.age * 0.3, 0, 0, Math.PI * 2)
      g.stroke()
      const jump = Math.sin(p.age * Math.PI) * p.r * 0.8
      for (const side of [-1, 1]) circle(p.x + side * p.r * p.age * 0.7, p.y - jump, 1.1, `rgba(225,238,255,${0.8 * (1 - p.age)})`)
    }
  }

  function fire(dt) {
    // Udara bergelombang
    g.lineWidth = 3
    for (let i = 0; i < 9; i++) {
      const rise = (time * 0.12 + i / 9) % 1
      const x = W * (((i * 0.37) % 1) * 0.9 + 0.05)
      g.strokeStyle = `rgba(255,226,170,${0.2 * Math.sin(rise * Math.PI)})`
      g.beginPath()
      for (let k = 0; k <= 30; k++) g.lineTo(x + Math.sin(k * 0.4 + time * 4) * 6, H * (0.95 - rise * 0.6) - k * 4)
      g.stroke()
    }
    g.globalCompositeOperation = "lighter"
    for (const f of flames) {
      f.life += dt * (f.fade || 1)
      if (f.life < 0) continue
      if (!f.fade || f.life >= 1) Object.assign(f, { x: between(-10, W + 10), y: H + 24, v: H * between(0.14, 0.42), r: between(24, 56), fade: between(0.6, 1.3), life: 0, beat: between(0, 6) })
      f.y -= f.v * dt
      f.x += Math.sin(time * 5 + f.beat) * 24 * dt
      const age = f.life
      ball(age < 0.25 ? "young" : age < 0.6 ? "mid" : "old", f.x, f.y, f.r * (1.1 - age * 0.75), (1 - age) * 0.42)
    }
    for (const e of embers) {
      e.y -= e.v * dt
      if (e.y < 0.2) Object.assign(e, { y: 1.02, x: Math.random() })
      ball("young", e.x * W + Math.sin(time * 2 + e.beat) * 14, e.y * H, 4, (e.y - 0.2) * 1.5)
    }
    g.globalCompositeOperation = "source-over"
  }

  function frame(dt) {
    time += dt
    g.fillStyle = sky
    g.fillRect(0, 0, W, H)
    for (const s of stars) circle(s.x * W, s.y * H, s.r, `rgba(255,255,255,${0.55 + 0.4 * Math.sin(time * 1.6 + s.beat)})`)
    if (["clear", "partly"].includes(info.kind)) drawSun(W * 0.62, H * 0.6 + Math.sin(time * 0.7) * 4, Math.min(W * 0.2, H * 0.12))
    for (const c of clouds) {
      c.x += c.v * dt
      if (c.x > 1.4) c.x = -0.4
      drawCloud(c)
    }
    if (info.kind === "storm") lightning(dt)
    if (wet) rainfall(dt)
    for (const f of flakes) {
      f.y = f.y > 1.02 ? -0.02 : f.y + dt * (0.05 + f.near * 0.09)
      circle(f.x * W + Math.sin(time + f.sway) * 14, f.y * H, 1.2 + f.near * 2.6, `rgba(255,255,255,${0.4 + f.near * 0.5})`)
    }
    if (info.hot) fire(dt)
  }

  // Ikuti setelan Reduce Motion di iPhone: satu gambar diam saja.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    for (let i = 0; i < 90; i++) frame(1 / 30)
    return
  }
  let last = performance.now()
  function loop(now) {
    frame(Math.min(0.05, Math.max(0, (now - last) / 1000)))
    last = now
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}

// Tap widget membuka script ini lagi, sambil membawa parameter dan ukurannya.
function tapUrl(param, family) {
  const url = URLScheme.forRunningScript()
  const query = `param=${encodeURIComponent(param || "")}&family=${family}`
  return url + (url.includes("?") ? "&" : "?") + query
}

async function main() {
  if (config.runsInWidget) {
    const param = args.widgetParameter
    const family = config.widgetFamily || "medium"
    const { city, lang } = parseParam(param)
    const theme = chooseTheme(readCache(picksPath()), param)
    const data = await loadData(city, lang)
    Script.setWidget(drawWidget(data, lang, family, theme, tapUrl(param, family)))
  } else {
    const query = args.queryParameters || {}
    const param = query.param ?? args.widgetParameter ?? null
    const { city, lang } = parseParam(param)
    const loading = loadData(city, lang)
    if (param != null) await showLive(await loading, lang)
    await themeMenu(param, query.family || "medium", loading)
  }
  Script.complete()
}

async function showLive(data, lang) {
  if (!data) return
  const web = new WebView()
  await web.loadHTML(livePage(data, lang, Date.now() / 1000))
  await web.present(true)
}

async function presentWidget(widget, family) {
  if (family === "small") await widget.presentSmall()
  else if (family === "large") await widget.presentLarge()
  else await widget.presentMedium()
}

// Tampilkan animasi contoh, lalu widget dengan cuaca yang sama.
async function demoMenu(data, lang, family, theme) {
  if (!data) return
  const names = Object.keys(TEXT[lang].demos)
  const menu = new Alert()
  menu.title = TEXT[lang].demo
  for (const name of names) menu.addAction(TEXT[lang].demos[name])
  menu.addCancelAction(TEXT[lang].close)
  const pick = await menu.presentSheet()
  if (pick < 0) return
  const sample = demoWeather(data, names[pick])
  await showLive(sample, lang)
  await presentWidget(drawWidget(sample, lang, family, theme), family)
}

// Pilihan langsung disimpan, lalu contohnya ditampilkan. Tutup contoh untuk memilih lagi.
async function themeMenu(param, family, loading) {
  const { lang } = parseParam(param)
  const t = TEXT[lang]
  while (true) {
    const picks = readCache(picksPath())
    const current = chooseTheme(picks, param)
    const menu = new Alert()
    menu.title = param == null ? t.pickAll : t.pickOne
    menu.message = t.delay
    for (const name of THEME_NAMES) menu.addAction(name === current ? `✓ ${name}` : name)
    menu.addAction(t.demo)
    menu.addCancelAction(t.close)
    const pick = await menu.presentSheet()
    if (pick < 0) return
    if (pick === THEME_NAMES.length) {
      await demoMenu(await loading, lang, family, current)
      continue
    }
    const theme = THEME_NAMES[pick]
    FileManager.local().writeString(picksPath(), JSON.stringify(savePick(picks, param, theme)))
    await presentWidget(drawWidget(await loading, lang, family, theme), family)
  }
}

if (typeof ListWidget !== "undefined") main()
else
  module.exports = {
    CONFIG,
    TEXT,
    THEME_NAMES,
    parseParam,
    clock,
    buildAdvice,
    skyIcon,
    skyScene,
    chooseTheme,
    savePick,
    outfit,
    demoWeather,
    livePage,
    weatherUrl,
    airUrl,
  }
