// Jalankan: node --test
const test = require("node:test")
const assert = require("node:assert")
const { CONFIG, parseParam, clock, buildAdvice, skyIcon, skyScene, chooseTheme, savePick, outfit, demoWeather, livePage } = require("./langitku.js")

const WIB = 7 * 3600
const NOW = Date.UTC(2026, 11, 23, 2, 10) / 1000 // 09.10 WIB
const HOUR0 = Date.UTC(2026, 11, 22, 17) / 1000 // 00.00 WIB

function weather(change = {}) {
  const fill = (v) => Array(48).fill(v)
  const hourly = {
    time: fill(0).map((_, i) => HOUR0 + i * 3600),
    precipitation_probability: fill(0),
    precipitation: fill(0),
    apparent_temperature: fill(30),
    uv_index: fill(0),
  }
  for (const [key, hours] of Object.entries(change))
    for (const [hour, value] of Object.entries(hours)) hourly[key][hour] = value
  return { utc_offset_seconds: WIB, hourly }
}
const air = (us_aqi) => ({ current: { us_aqi } })
const texts = (w, a, now = NOW) => buildAdvice(w, a, now, "id").map((x) => x.text)

test("parameter", () => {
  const theme = CONFIG.theme
  assert.deepEqual(parseParam(null), { city: "", lang: "id", theme })
  assert.deepEqual(parseParam("Tokyo|en"), { city: "Tokyo", lang: "en", theme })
  assert.deepEqual(parseParam("|EN"), { city: "", lang: "en", theme })
  assert.deepEqual(parseParam("||Batik"), { city: "", lang: "id", theme: "batik" })
  assert.equal(parseParam("||salah").theme, theme)
})

test("suasana langit", () => {
  const rise = HOUR0 + 5.5 * 3600
  const set = HOUR0 + 18 * 3600
  const at = (hour, is_day) =>
    skyScene(
      {
        current: { weather_code: 61, is_day },
        daily: { sunrise: [rise, rise + 86400], sunset: [set, set + 86400] },
      },
      HOUR0 + hour * 3600
    )
  const { seed, ...noon } = at(11.75, 1)
  assert.deepEqual(noon, { kind: "rain", phase: "day", isDay: true, progress: 0.5, rain: 1, hot: false })
  assert.equal(at(5.6, 1).phase, "dawn")
  assert.equal(at(17.8, 1).phase, "dusk")
  assert.equal(at(23.75, 0).phase, "night")
  assert.equal(at(23.75, 0).progress, 0.5)
  assert.ok(at(3, 0).progress > 0.5)
})

test("jam ikut zona waktu tempat", () => {
  assert.equal(clock(NOW, WIB), "09:10")
  assert.equal(clock(NOW, 8 * 3600), "10:10")
})

test("cuaca aman", () => {
  assert.deepEqual(texts(weather(), air(40)), ["Langit aman. Jalan saja."])
})

test("data hujan jam 17 berarti mulai jam 16", () => {
  const w = weather({ precipitation_probability: { 17: 80 }, precipitation: { 17: 3 } })
  assert.deepEqual(texts(w, air(40)), ["Hujan sekitar 16:00. Bawa payung."])
})

test("hujan jam ini", () => {
  const w = weather({ precipitation_probability: { 10: 80 }, precipitation: { 10: 1 } })
  assert.deepEqual(texts(w, air(40)), ["Hujan jam ini. Bawa payung."])
})

test("hujan di luar 12 jam diabaikan", () => {
  const w = weather({ precipitation_probability: { 30: 90 }, precipitation: { 30: 5 } })
  assert.deepEqual(texts(w, air(40)), ["Langit aman. Jalan saja."])
})

test("batas AQI", () => {
  assert.deepEqual(texts(weather(), air(100)), ["Langit aman. Jalan saja."])
  assert.deepEqual(texts(weather(), air(101)), ["Udara kurang baik. Yang sensitif pakai masker."])
  assert.deepEqual(texts(weather(), air(151)), ["Udara tidak sehat. Pakai masker."])
})

test("data udara kosong tidak dianggap udara bagus", () => {
  assert.ok(texts(weather(), null).includes("Data udara tidak ada."))
})

test("UV dan panas", () => {
  const w = weather({ uv_index: { 12: 9 }, apparent_temperature: { 13: 38 } })
  assert.deepEqual(texts(w, air(40)), ["UV tinggi. Pakai sunscreen.", "Panas terik. Bawa minum."])
})

test("UV besok tidak muncul malam ini", () => {
  const w = weather({ uv_index: { 33: 9 } })
  assert.deepEqual(texts(w, air(40), NOW + 13 * 3600), ["Langit aman. Jalan saja."])
})

test("ikon", () => {
  assert.equal(skyIcon(0, false), "moon.stars.fill")
  assert.equal(skyIcon(61, true), "cloud.rain.fill")
  assert.equal(skyIcon(95, true), "cloud.bolt.rain.fill")
})

test("pilihan tema", () => {
  assert.equal(chooseTheme(null, null), CONFIG.theme)
  assert.equal(chooseTheme(null, "||batik"), "batik")
  // Pilihan lewat tap hanya untuk widget itu, dan mengalahkan parameternya.
  const one = savePick(null, "||batik", "kucing")
  assert.equal(chooseTheme(one, "||batik"), "kucing")
  assert.equal(chooseTheme(one, "Tokyo||poster"), "poster")
  // Widget tanpa parameter juga bisa punya pilihan sendiri.
  assert.equal(chooseTheme(savePick(one, "", "mochi"), null), "mochi")
  // Pilihan dari app berlaku untuk semua widget.
  const all = savePick(one, null, "hitam")
  assert.equal(chooseTheme(all, "||batik"), "hitam")
  assert.equal(chooseTheme({ all: "sudah-dihapus" }, "||batik"), "batik")
})

test("kucing memakai barang sesuai saran", () => {
  const icons = (...names) => names.map((icon) => ({ icon }))
  const none = { umbrella: false, mask: false, glasses: false, asleep: false }
  assert.deepEqual(outfit([], true), none)
  assert.deepEqual(outfit([], false), { ...none, asleep: true })
  assert.deepEqual(outfit(icons("umbrella.fill"), false), { ...none, umbrella: true })
  assert.deepEqual(outfit(icons("aqi.high", "sun.max.fill"), true), { ...none, mask: true, glasses: true })
})

const full = (current) => ({
  place: { name: "Jakarta" },
  air: air(40),
  weather: {
    ...weather(),
    current: { temperature_2m: 30, apparent_temperature: 30, weather_code: 0, is_day: 1, ...current },
    daily: { sunrise: [HOUR0 + 20000, HOUR0 + 106400], sunset: [HOUR0 + 65000, HOUR0 + 151400] },
  },
})

test("panas terik hanya siang, cerah, dan terasa minimal 36", () => {
  const hot = (current) => skyScene(full(current).weather, NOW).hot
  assert.equal(hot({ apparent_temperature: 36 }), true)
  assert.equal(hot({ apparent_temperature: 35.9 }), false)
  assert.equal(hot({ apparent_temperature: 40, is_day: 0 }), false)
  assert.equal(hot({ apparent_temperature: 40, weather_code: 61 }), false)
})

test("tingkat hujan", () => {
  const rain = (weather_code) => skyScene(full({ weather_code }).weather, NOW).rain
  assert.deepEqual([0, 3, 61, 63, 65, 82, 95].map(rain), [0, 0, 1, 2, 3, 3, 3])
})

test("contoh cuaca tidak mengubah data asli", () => {
  const data = full()
  const before = JSON.stringify(data)
  assert.equal(skyScene(demoWeather(data, "heat").weather, NOW).hot, true)
  assert.equal(skyScene(demoWeather(data, "storm").weather, NOW).kind, "storm")
  assert.equal(demoWeather(data, "now"), data)
  assert.equal(JSON.stringify(data), before)
})

test("nama tempat tidak bisa menyisipkan script", () => {
  const data = full()
  data.place.name = "</script><script>alert(1)</script>"
  const page = livePage(data, "id", NOW)
  assert.equal(page.split("</script>").length, 2)
  assert.ok(page.includes("30°"))
})
