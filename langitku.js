// Langitku: widget cuaca yang kasih saran, bukan cuma angka.
// Jalan di app Scriptable (iOS). Data: Open-Meteo.com
//
// Parameter widget (opsional):
//   (kosong)       ikut lokasi HP, bahasa Indonesia
//   Samarinda      kota manual
//   Tokyo|en       kota manual, bahasa Inggris
//   |en            ikut lokasi HP, bahasa Inggris

const CONFIG = {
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
  },
}

// ---------- Logika murni (bisa dites di Node) ----------

function parseParam(raw) {
  const [city, lang] = String(raw || "").split("|").map((s) => s.trim())
  const code = (lang || "id").toLowerCase()
  return { city: city || "", lang: code === "en" ? "en" : "id" }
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

function skyIcon(code, isDay) {
  if (code >= 95) return "cloud.bolt.rain.fill"
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "cloud.snow.fill"
  if (code >= 51) return "cloud.rain.fill"
  if (code >= 45) return "cloud.fog.fill"
  if (code === 3) return "cloud.fill"
  if (code === 2) return isDay ? "cloud.sun.fill" : "cloud.moon.fill"
  return isDay ? "sun.max.fill" : "moon.stars.fill"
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

function addIcon(stack, name, size) {
  const symbol = SFSymbol.named(name) || SFSymbol.named("cloud.fill")
  const img = stack.addImage(symbol.image)
  img.imageSize = new Size(size, size)
  img.tintColor = Color.white()
}

function addText(stack, text, font, opacity = 1) {
  const el = stack.addText(text)
  el.font = font
  el.textColor = Color.white()
  el.textOpacity = opacity
  el.minimumScaleFactor = 0.7
  return el
}

function background(isDay) {
  const g = new LinearGradient()
  g.colors = (isDay ? ["#1d5f9e", "#2f7fb5"] : ["#0d1530", "#2a2f5b"]).map((c) => new Color(c))
  g.locations = [0, 1]
  return g
}

function drawWidget(data, lang, family) {
  const t = TEXT[lang]
  const w = new ListWidget()
  w.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60000)
  w.setPadding(14, 14, 12, 14)

  if (!data) {
    w.backgroundGradient = background(false)
    addText(w, "Langitku", Font.boldSystemFont(14))
    w.addSpacer(6)
    addText(w, t.error, Font.systemFont(12), 0.9)
    return w
  }

  const small = family === "small"
  const { weather, air, place } = data
  const c = weather.current
  const offset = weather.utc_offset_seconds
  w.backgroundGradient = background(c.is_day === 1)

  const head = w.addStack()
  head.centerAlignContent()
  addText(head, place.name, Font.semiboldSystemFont(13)).lineLimit = 1
  head.addSpacer()
  addIcon(head, skyIcon(c.weather_code, c.is_day === 1), 20)

  const temp = w.addStack()
  temp.bottomAlignContent()
  addText(temp, `${Math.round(c.temperature_2m)}°`, Font.boldSystemFont(small ? 30 : 34))
  if (!small) {
    temp.addSpacer(8)
    const aqi = air && air.current ? air.current.us_aqi : null
    const extra = [`${t.feels} ${Math.round(c.apparent_temperature)}°`]
    if (aqi != null) extra.push(`AQI ${Math.round(aqi)}`)
    addText(temp, extra.join("  ·  "), Font.systemFont(12), 0.85)
  }
  w.addSpacer(6)

  const max = small ? 2 : family === "large" ? 5 : 3
  for (const a of buildAdvice(weather, air, Date.now() / 1000, lang).slice(0, max)) {
    const row = w.addStack()
    row.centerAlignContent()
    addIcon(row, a.icon, 13)
    row.addSpacer(6)
    addText(row, a.text, Font.mediumSystemFont(small ? 11 : 13)).lineLimit = small ? 2 : 1
    w.addSpacer(3)
  }

  w.addSpacer()
  const foot = w.addStack()
  const label = `${data.stale ? t.old : t.updated} ${clock(data.savedAt, offset)}`
  addText(foot, label, Font.systemFont(10), 0.75)
  if (!small) {
    foot.addSpacer()
    const sun = `↑ ${clock(weather.daily.sunrise[0], offset)}  ↓ ${clock(weather.daily.sunset[0], offset)}`
    addText(foot, sun, Font.systemFont(10), 0.75)
  }
  return w
}

async function main() {
  const { city, lang } = parseParam(args.widgetParameter)
  const family = config.widgetFamily || "medium"
  const widget = drawWidget(await loadData(city, lang), lang, family)
  if (config.runsInWidget) Script.setWidget(widget)
  else await widget.presentMedium()
  Script.complete()
}

if (typeof ListWidget !== "undefined") main()
else module.exports = { CONFIG, TEXT, parseParam, clock, buildAdvice, skyIcon, weatherUrl, airUrl }
