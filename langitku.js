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
// Tema: langit, bukit, batik, poster, hitam
// Jalankan script di dalam app untuk mencoba semua tema.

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
    pickTheme: "Pilih tema untuk dicoba",
    close: "Selesai",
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
    pickTheme: "Pick a theme to try",
    close: "Done",
  },
}

const THEME_NAMES = ["langit", "bukit", "batik", "poster", "hitam"]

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
  return { kind: skyKind(weather.current.weather_code), phase, isDay, progress }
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

// ---------- Tema ----------

function paintLangit(ctx, W, H, scene, family) {
  const gloomy = isGloomy(scene)
  const sky = {
    dawn: gloomy ? ["#3a4058", "#6b6076", "#8a6a6c"] : ["#35387a", "#8a5089", "#bf6358"],
    day: gloomy ? ["#2f4a66", "#54728c"] : ["#1258a8", "#2f80c0"],
    dusk: gloomy ? ["#2e3048", "#62506a", "#855a5c"] : ["#292a68", "#8a3f74", "#c25a42"],
    night: gloomy ? ["#10151f", "#2c3546"] : ["#070d26", "#252c62"],
  }[scene.phase]
  gradient(ctx, W, H, sky)

  const { x, y, s } = artSpot(W, H, family)
  if (!scene.isDay && !gloomy) stars(ctx, W, H * 0.8, 60)
  if (scene.kind !== "cloud" && scene.kind !== "fog") {
    const covered = scene.kind !== "clear"
    const r = s * (covered ? 0.48 : 0.62)
    const sx = covered ? x + s * 0.5 : x
    const sy = covered ? y - s * 0.52 : y
    glow(ctx, sx, sy, r, scene.isDay ? "#ffd970" : "#cfd8ff")
    if (scene.isDay) dot(ctx, sx, sy, r, new Color("#ffcf4d"))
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
  }[scene.phase]
  gradient(ctx, W, H, p.sky)
  if (scene.phase === "night") stars(ctx, W, H * 0.45, 40)
  const spot = artSpot(W, H, family)
  // Large: cakram muncul dari balik bukit yang lebih rendah.
  const { x, y, s } = family === "large" ? { ...spot, y: H * 0.56, s: 60 } : spot
  const drop = family === "medium" ? 0 : 0.17
  // Small terlalu sempit untuk cakram, cukup warna langit dan bukit.
  if (family !== "small") {
    glow(ctx, x, y, s * 0.7, p.disc)
    if (scene.isDay) dot(ctx, x, y, s * 0.7, new Color(p.disc))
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
  if (isWet(scene))
    for (let i = 0; i < 34; i++) {
      const px = W * 0.66 + ((i * 47) % (W * 0.36))
      const py = (i * 31) % (H * 0.62)
      if (scene.kind === "snow") dot(ctx, px, py, 1.3, new Color("#ffffff", 0.7))
      else line(ctx, [[px, py], [px - 4, py + 11]], new Color("#ffffff", 0.35), 1)
    }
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

function drawWidget(data, lang, family, themeName) {
  const t = TEXT[lang]
  const w = new ListWidget()
  w.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60000)
  w.setPadding(14, 14, 12, 14)

  if (!data) {
    const scene = { kind: "clear", phase: "night", isDay: false, progress: 0.5 }
    const theme = getTheme(themeName, scene)
    w.backgroundImage = paintBackground(theme, scene, family)
    addText(w, "Langitku", theme.title(14), theme)
    w.addSpacer()
    addText(w, t.error, theme.body(12), theme)
    return w
  }

  const small = family === "small"
  const { weather, air, place } = data
  const c = weather.current
  const offset = weather.utc_offset_seconds
  const now = Date.now() / 1000
  const scene = skyScene(weather, now)
  const theme = getTheme(themeName, scene)
  w.backgroundImage = paintBackground(theme, scene, family)

  const max = small ? 2 : family === "large" ? 5 : 3
  const advice = buildAdvice(weather, air, now, lang).slice(0, max)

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

async function main() {
  const { city, lang, theme } = parseParam(args.widgetParameter)
  const data = await loadData(city, lang)
  if (config.runsInWidget) {
    Script.setWidget(drawWidget(data, lang, config.widgetFamily || "medium", theme))
  } else {
    await tryThemes(data, lang)
  }
  Script.complete()
}

// Di dalam app: pilih tema, lihat, tutup, lalu pilih lagi.
async function tryThemes(data, lang) {
  while (true) {
    const menu = new Alert()
    menu.title = "Langitku"
    menu.message = TEXT[lang].pickTheme
    for (const name of THEME_NAMES) menu.addAction(name)
    menu.addCancelAction(TEXT[lang].close)
    const pick = await menu.presentSheet()
    if (pick < 0) return
    await drawWidget(data, lang, "medium", THEME_NAMES[pick]).presentMedium()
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
    weatherUrl,
    airUrl,
  }
