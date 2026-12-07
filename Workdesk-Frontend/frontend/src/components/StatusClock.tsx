import { useEffect, useState } from 'react';
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Moon, Snowflake, Sun } from 'lucide-react';

// The myHE topbar's weather + clock glance, ported from the shared hub (StatusClock + useLocalWeather).
// Weather is read straight from Open-Meteo — the same provider myHE proxies — because paydesk has no
// myHE API token to reach myHE's /api/weather, and paydesk serves no restrictive CSP so the browser
// may call it directly. Data is identical to what the hub shows.
// ponytail: glance only (no 7-day/calendar dropdown panels); add those if the team wants them.

type Weather = { temperature: number; code: number; isDay: boolean; timezone: string };
type Coord = { lat: number; lon: number };

const COORD_KEY = 'paydesk.wx.coord';

// WMO weather codes -> icon + label (same buckets myHE uses).
function weatherIcon(code: number, isDay: boolean) {
  if (code === 0) return { Icon: isDay ? Sun : Moon, label: 'Clear' };
  if (code <= 2) return { Icon: isDay ? CloudSun : Cloud, label: 'Partly cloudy' };
  if (code === 3) return { Icon: Cloud, label: 'Cloudy' };
  if (code <= 48) return { Icon: CloudFog, label: 'Fog' };
  if (code <= 57) return { Icon: CloudDrizzle, label: 'Drizzle' };
  if (code <= 67) return { Icon: CloudRain, label: 'Rain' };
  if (code <= 77) return { Icon: Snowflake, label: 'Snow' };
  if (code <= 82) return { Icon: CloudRain, label: 'Showers' };
  if (code <= 86) return { Icon: Snowflake, label: 'Snow showers' };
  return { Icon: CloudLightning, label: 'Thunderstorm' };
}

function readCachedCoord(): Coord | null {
  try {
    const c = JSON.parse(localStorage.getItem(COORD_KEY) || 'null') as Coord | null;
    return c && typeof c.lat === 'number' && typeof c.lon === 'number' ? c : null;
  } catch { return null; }
}

async function fetchWeather({ lat, lon }: Coord): Promise<Weather> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
    + `&current=temperature_2m,weather_code,is_day&timezone=auto`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`weather ${r.status}`);
  const j = await r.json();
  return {
    temperature: j.current.temperature_2m,
    code: j.current.weather_code,
    isDay: j.current.is_day === 1,
    timezone: j.timezone,
  };
}

export function StatusClock() {
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState<Weather | null>(null);

  // Tick on the minute (display is hour+minute), re-armed to the next boundary so it flips on time.
  useEffect(() => {
    let id: number;
    const arm = () => { id = window.setTimeout(tick, 60_000 - (Date.now() % 60_000)); };
    const tick = () => { setNow(new Date()); arm(); };
    arm();
    return () => window.clearTimeout(id);
  }, []);

  // Locate once (seeded from last fix), then poll weather every 15 min — matching myHE's cadence.
  useEffect(() => {
    let stop = false;
    let poll: number;

    const load = (coord: Coord) => {
      const run = () => fetchWeather(coord).then((w) => { if (!stop) setWeather(w); }).catch(() => {});
      run();
      poll = window.setInterval(run, 15 * 60_000);
    };

    const cached = readCachedCoord();
    if (cached) load(cached);
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          try { localStorage.setItem(COORD_KEY, JSON.stringify(c)); } catch { /* private mode */ }
          if (!cached && !stop) load(c);
        },
        () => { /* denied — a cached fix (if any) is already loading */ },
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 30 * 60_000 },
      );
    }
    return () => { stop = true; window.clearInterval(poll); };
  }, []);

  const tz = weather?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const at = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts }).format(now);
  const time = at({ hour: '2-digit', minute: '2-digit', hour12: false });
  const date = at({ weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div className="flex select-none items-center gap-2.5">
      {weather && (() => {
        const { Icon, label } = weatherIcon(weather.code, weather.isDay);
        return (
          <>
            <div
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-1"
              title={`${label} · ${Math.round(weather.temperature)}°C`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden />
              <div className="text-left leading-[1.15]">
                <div className="text-[13px] font-medium tabular-nums text-ink">{Math.round(weather.temperature)}°C</div>
                <div className="max-w-[7rem] truncate text-[11px] text-ink-muted">{label}</div>
              </div>
            </div>
            <span className="hidden h-7 w-px bg-line sm:block" />
          </>
        );
      })()}

      <div className="hidden px-2 py-1 text-right leading-[1.15] sm:block">
        <div className="text-[13px] font-medium tabular-nums text-ink">{time}</div>
        <div className="whitespace-nowrap text-[11px] text-ink-muted">{date}</div>
      </div>
    </div>
  );
}
