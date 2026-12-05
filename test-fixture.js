/* マイ天気: テスト用の Open-Meteo 風レスポンス生成
   地点は緯度（latitude の値）で見分ける（自宅だけ標高固定で別リクエストになるため、
   並び順ではなく座標でキャラクターが決まる）。
   profile ごとの振る舞い:
     0 自宅    : 晴れ・降水10%・風3m/s  -> 傘なし / 🚲自転車OK（標高 339m）
     1 天王寺  : 雨・降水80%            -> ☔傘
     2 西九条  : 晴れ
     3 大阪    : 強風 12m/s             -> 💨強風
     4 鳳      : 晴れ（風 7.5m/s -> 「風」バッジ）
     5 関空    : 強風 14m/s + 雨
     6 以降    : 晴れ
*/
const BASE_DATE = '2026-11-23';
const CURRENT_HOUR = '09:00';

/* 地点は「どのリクエストにまとまるか」で並びが変わるので、緯度（4桁）からキャラクターを決める。
   これで標高固定の自宅だけ別リクエストになっても、各地点の雨・強風などの見た目は変わらない。 */
const PROFILE_BY_LAT = {
  '34.7700': 0, /* 自宅（代表地点の座標） */
  '34.6473': 1, /* 天王寺 */
  '34.6828': 2, /* 西九条 */
  '34.7025': 3, /* 大阪 */
  '34.5342': 4, /* 鳳 */
  '34.4347': 5, /* 関西空港 */
  '34.2323': 6, /* 和歌山 */
  '34.9858': 7, /* 京都 */
  '34.7050': 8  /* 現在地（テストのモック位置） */
};
const FALLBACK_PROFILE = 6;   /* 知らない座標（検索で追加した地点など）は晴れ */

function profileFor(lat) {
  const key = typeof lat === 'number' ? lat.toFixed(4) : String(lat);
  return Object.prototype.hasOwnProperty.call(PROFILE_BY_LAT, key) ? PROFILE_BY_LAT[key] : FALLBACK_PROFILE;
}

function pad(n) { return (n < 10 ? '0' : '') + n; }

function times(days) {
  const out = [];
  for (let d = 0; d < days; d++) {
    const day = new Date(Date.UTC(2026, 10, 23 + d));
    const ds = day.getUTCFullYear() + '-' + pad(day.getUTCMonth() + 1) + '-' + pad(day.getUTCDate());
    for (let h = 0; h < 24; h++) out.push(ds + 'T' + pad(h) + ':00');
  }
  return out;
}

function buildOne(i) {
  const t = times(7);
  const n = t.length;
  const profile = i % 9;
  const isRain = (profile === 1 || profile === 5);
  const wind = profile === 3 ? 12 : profile === 5 ? 14 : profile === 4 ? 7.5 : 3;
  const pop = isRain ? 80 : profile === 5 ? 70 : 10;
  const code = isRain ? (profile === 5 ? 82 : 63) : 1;

  const hum = 62 + (i * 3) % 30;

  return {
    latitude: 34.7 - i * 0.05,
    longitude: 135.2 + i * 0.02,
    timezone: 'Asia/Tokyo',
    utc_offset_seconds: 32400,
    elevation: i === 0 ? 339 : 20 + i * 30,
    current_units: { temperature_2m: '°C', wind_speed_10m: 'm/s', relative_humidity_2m: '%' },
    current: {
      time: BASE_DATE + 'T' + CURRENT_HOUR,
      interval: 900,
      temperature_2m: 12 + i,
      weather_code: code,
      wind_speed_10m: wind,
      apparent_temperature: 11 + i,
      precipitation: isRain ? 0.4 : 0,
      relative_humidity_2m: hum
    },
    hourly_units: { temperature_2m: '°C', wind_speed_10m: 'm/s', precipitation: 'mm', precipitation_probability: '%' },
    hourly: {
      time: t,
      temperature_2m: t.map((x, k) => 8 + (k % 12) * 0.6 + i),
      precipitation_probability: t.map((x, k) => (k >= 9 && k <= 20 ? pop : Math.max(0, pop - 40))),
      precipitation: t.map((x, k) => (isRain && k >= 9 && k <= 20 ? 0.6 : 0)),
      weather_code: t.map((x, k) => (isRain && k >= 9 && k <= 20 ? code : 1)),
      wind_speed_10m: t.map((x, k) => (k >= 9 && k <= 14 ? wind : 2)),
      relative_humidity_2m: t.map((x, k) => 45 + (k % 10) * 4 + (i % 3))
    },
    daily_units: { temperature_2m_max: '°C', temperature_2m_min: '°C', precipitation_probability_max: '%', wind_speed_10m_max: 'm/s' },
    daily: {
      time: [0, 1, 2, 3, 4, 5, 6].map(d => {
        const dt = new Date(Date.UTC(2026, 10, 23 + d));
        return dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
      }),
      weather_code: [0, 1, 2, 3, 61, 0, 1].map((c, k) => (isRain && k < 3 ? code : c)),
      temperature_2m_max: [15, 16, 17, 14, 13, 15, 16].map(v => v + i * 0.5),
      temperature_2m_min: [5, 6, 7, 4, 3, 5, 6].map(v => v + i * 0.5),
      precipitation_probability_max: [pop, pop, 30, 20, 60, 10, 20],
      wind_speed_10m_max: [wind, wind, 4, 3, 5, 2, 3],
      sunrise: [0, 1, 2, 3, 4, 5, 6].map(() => BASE_DATE + 'T06:41'),
      sunset: [0, 1, 2, 3, 4, 5, 6].map(() => BASE_DATE + 'T16:51')
    }
  };
}

function buildFixture(arg) {
  /* 緯度の配列（リクエストの latitude= そのまま）か、地点数を受け取る */
  const lats = Array.isArray(arg) ? arg : null;
  const n = lats ? lats.length : arg;
  const out = [];
  for (let i = 0; i < n; i++) out.push(buildOne(lats ? profileFor(lats[i]) : i));
  return out;
}

/* レーダーの風・気圧面（格子点）用。latitude/longitude を格子状に返す */
function buildField(count) {
  const cols = 8;
  const out = [];
  for (let i = 0; i < count; i++) {
    const j = Math.floor(i / cols), k = i % cols;
    out.push({
      latitude: +(35.3 - j * 0.22).toFixed(3),
      longitude: +(134.3 + k * 0.36).toFixed(3),
      timezone: 'Asia/Tokyo',
      current: {
        time: BASE_DATE + 'T' + CURRENT_HOUR,
        wind_speed_10m: +(1.5 + (i % 9) * 1.4).toFixed(1),
        wind_direction_10m: (i * 27) % 360,
        pressure_msl: +(1002 + (i % 11) * 2.6).toFixed(1)
      }
    });
  }
  return out;
}

module.exports = { buildFixture, buildField, profileFor, BASE_DATE, CURRENT_HOUR };
