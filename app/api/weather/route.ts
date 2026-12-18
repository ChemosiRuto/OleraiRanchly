import { NextResponse, type NextRequest } from 'next/server';
import {
  PRIVATE_NO_STORE_HEADERS,
  checkRateLimit,
  getClientIp,
} from '@/lib/security';
import {
  buildLivestockAdvisory,
  decodeWmoWeather,
  formatCoordinates,
  type DailyForecastPoint,
  type HourlyForecastPoint,
  type LiveWeatherPayload,
  type WeatherLocationDetails,
} from '@/lib/weather';

export const dynamic = 'force-dynamic';

type BigDataCloudResponse = {
  city?: string;
  locality?: string;
  principalSubdivision?: string;
  countryName?: string;
  localityInfo?: {
    administrative?: Array<{
      name?: string;
      adminLevel?: number;
      order?: number;
    }>;
  };
};

type NominatimResponse = {
  address?: {
    village?: string;
    hamlet?: string;
    suburb?: string;
    neighbourhood?: string;
    town?: string;
    city?: string;
    municipality?: string;
    county?: string;
    state_district?: string;
    state?: string;
    region?: string;
    country?: string;
  };
};

type OpenMeteoResponse = {
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    precipitation?: number;
    rain?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    is_day?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation_probability?: number[];
    weather_code?: number[];
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
    precipitation_sum?: number[];
    uv_index_max?: number[];
    sunrise?: string[];
    sunset?: string[];
  };
};

function cleanName(value?: string | null): string {
  if (!value) return '';
  return value.replace(/\s+/g, ' ').trim();
}

function normalizeCompare(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(county|sub-county|sub county|district|constituency|division|ward)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function buildLocationLabels(parts: {
  latitude: number;
  longitude: number;
  areaName: string;
  subArea: string;
  county: string;
  country: string;
  source: 'gps' | 'ip';
  accuracyMeters?: number | null;
}): WeatherLocationDetails {
  const area = cleanName(parts.areaName);
  const sub = cleanName(parts.subArea);
  const county = cleanName(parts.county);
  const country = cleanName(parts.country);

  const primary = area || sub || county || country || 'Your GPS Location';
  const secondaryCandidate =
    county && normalizeCompare(county) !== normalizeCompare(primary)
      ? county
      : sub && normalizeCompare(sub) !== normalizeCompare(primary)
        ? sub
        : country && normalizeCompare(country) !== normalizeCompare(primary)
          ? country
          : '';

  const displayLabel = secondaryCandidate ? `${primary}, ${secondaryCandidate}` : primary;
  const shortSecondary = secondaryCandidate
    .replace(/\s+county$/i, '')
    .trim();
  const shortLabel =
    shortSecondary && normalizeCompare(shortSecondary) !== normalizeCompare(primary)
      ? `${primary}, ${shortSecondary}`
      : primary;

  return {
    latitude: Number(parts.latitude.toFixed(2)),
    longitude: Number(parts.longitude.toFixed(2)),
    coordinatesLabel: formatCoordinates(parts.latitude, parts.longitude),
    areaName: primary,
    subArea: normalizeCompare(sub) === normalizeCompare(primary) ? '' : sub,
    county,
    country,
    displayLabel,
    shortLabel,
    source: parts.source,
    accuracyMeters: parts.accuracyMeters ?? null,
  };
}

async function reverseGeocode(
  lat: number,
  lon: number,
  source: 'gps' | 'ip',
  accuracyMeters: number | null,
  ipHint?: { city?: string; region?: string; country?: string },
): Promise<WeatherLocationDetails> {
  // Primary: BigDataCloud (fast, reliable, detailed ward/locality + county hierarchy)
  try {
    const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
    const res = await fetch(bdcUrl, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as BigDataCloudResponse;
      const admins = data.localityInfo?.administrative ?? [];
      const countyAdmin =
        admins.find((a) => a.adminLevel === 4)?.name ||
        admins.find((a) => a.adminLevel === 5)?.name ||
        data.principalSubdivision ||
        '';
      const subAdmin =
        admins.find((a) => a.adminLevel === 6)?.name ||
        admins.find((a) => a.adminLevel === 7)?.name ||
        '';
      const wardAdmin =
        admins.find((a) => a.adminLevel === 8)?.name ||
        admins.find((a) => a.adminLevel === 9)?.name ||
        '';

      const areaName = cleanName(data.locality) || cleanName(wardAdmin) || cleanName(data.city) || cleanName(subAdmin);
      const county = cleanName(countyAdmin || data.principalSubdivision);
      const subArea = cleanName(subAdmin || data.city);
      const country = cleanName(data.countryName);

      if (areaName || county) {
        return buildLocationLabels({
          latitude: lat,
          longitude: lon,
          areaName,
          subArea,
          county,
          country,
          source,
          accuracyMeters,
        });
      }
    }
  } catch {
    // Fall through to Nominatim
  }

  // Secondary fallback: OpenStreetMap Nominatim (detailed rural villages, trading centres, estates)
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=14&addressdetails=1`;
    const res = await fetch(nomUrl, {
      signal: AbortSignal.timeout(5000),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'OleraiRanchly/1.0 (https://olerai-ranchly.vercel.app)',
      },
    });
    if (res.ok) {
      const data = (await res.json()) as NominatimResponse;
      const addr = data.address ?? {};
      const areaName =
        cleanName(addr.village) ||
        cleanName(addr.hamlet) ||
        cleanName(addr.neighbourhood) ||
        cleanName(addr.suburb) ||
        cleanName(addr.town) ||
        cleanName(addr.city) ||
        cleanName(addr.municipality);
      const subArea = cleanName(addr.state_district || addr.municipality || addr.town);
      const county = cleanName(addr.county || addr.state || addr.region);
      const country = cleanName(addr.country);

      if (areaName || county) {
        return buildLocationLabels({
          latitude: lat,
          longitude: lon,
          areaName,
          subArea,
          county,
          country,
          source,
          accuracyMeters,
        });
      }
    }
  } catch {
    // Fall through to IP/coordinate labels
  }

  return buildLocationLabels({
    latitude: lat,
    longitude: lon,
    areaName: ipHint?.city || '',
    subArea: '',
    county: ipHint?.region || '',
    country: ipHint?.country || '',
    source,
    accuracyMeters,
  });
}

function formatHourLabel(isoLocal: string): string {
  const timePart = isoLocal.split('T')[1] ?? '';
  const hourNum = Number(timePart.split(':')[0]);
  if (!Number.isFinite(hourNum)) return timePart.slice(0, 5);
  const period = hourNum >= 12 ? 'PM' : 'AM';
  const h12 = hourNum % 12 === 0 ? 12 : hourNum % 12;
  return `${h12} ${period}`;
}

function formatClockLabel(isoLocal?: string): string {
  if (!isoLocal) return '--:--';
  const timePart = isoLocal.split('T')[1] ?? '';
  return timePart.slice(0, 5) || '--:--';
}

function formatDayLabel(dateIso: string, index: number): string {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';
  const parts = dateIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateIso;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  return dt.toLocaleDateString('en-KE', { weekday: 'short', timeZone: 'UTC' });
}

function safeDecodeHeader(value: string | null): string | undefined {
  if (!value) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function GET(request: NextRequest) {
  const clientIp = getClientIp(request);
  const ipLimit = checkRateLimit(`weather:ip:${clientIp}`, 30, 5 * 60 * 1000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { ok: false, code: 'rate_limited', error: 'Too many weather requests. Please wait shortly.' },
      {
        status: 429,
        headers: {
          ...PRIVATE_NO_STORE_HEADERS,
          'Retry-After': String(ipLimit.retryAfterSeconds),
        },
      },
    );
  }

  const { searchParams } = request.nextUrl;
  const rawLat = searchParams.get('lat')?.trim() ?? '';
  const rawLon = searchParams.get('lon')?.trim() ?? '';
  const rawAccuracy = searchParams.get('accuracy')?.trim() ?? '';
  const fallbackMode = searchParams.get('fallback');

  let lat = rawLat !== '' ? Number(rawLat) : Number.NaN;
  let lon = rawLon !== '' ? Number(rawLon) : Number.NaN;
  let source: 'gps' | 'ip' = 'gps';
  let ipHint: { city?: string; region?: string; country?: string } | undefined;
  const accuracyNum = rawAccuracy !== '' ? Number(rawAccuracy) : Number.NaN;
  const accuracyMeters = Number.isFinite(accuracyNum) && accuracyNum > 0 ? Math.round(accuracyNum) : null;

  const hasValidGps =
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180;

  if (!hasValidGps) {
    if (fallbackMode === 'ip') {
      const rawIpLat = request.headers.get('x-vercel-ip-latitude')?.trim() ?? '';
      const rawIpLon = request.headers.get('x-vercel-ip-longitude')?.trim() ?? '';
      const ipLat = rawIpLat !== '' ? Number(rawIpLat) : Number.NaN;
      const ipLon = rawIpLon !== '' ? Number(rawIpLon) : Number.NaN;
      if (
        Number.isFinite(ipLat) &&
        Number.isFinite(ipLon) &&
        ipLat >= -90 &&
        ipLat <= 90 &&
        ipLon >= -180 &&
        ipLon <= 180
      ) {
        lat = ipLat;
        lon = ipLon;
        source = 'ip';
        ipHint = {
          city: safeDecodeHeader(request.headers.get('x-vercel-ip-city')),
          region: safeDecodeHeader(request.headers.get('x-vercel-ip-country-region')),
          country: safeDecodeHeader(request.headers.get('x-vercel-ip-country')),
        };
      } else {
        return NextResponse.json(
          { ok: false, code: 'location_required', error: 'Tap weather to detect your local area forecast.' },
          { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }
    } else {
      return NextResponse.json(
        { ok: false, code: 'invalid_coordinates', error: 'Valid latitude and longitude are required.' },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }
  }

  // Round to 2 decimals (~1.1 km approximate area) for location privacy and cache safety
  lat = Number(lat.toFixed(2));
  lon = Number(lon.toFixed(2));

  try {
    const meteoUrl = new URL('https://api.open-meteo.com/v1/forecast');
    meteoUrl.searchParams.set('latitude', lat.toFixed(2));
    meteoUrl.searchParams.set('longitude', lon.toFixed(2));
    meteoUrl.searchParams.set(
      'current',
      'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m,is_day',
    );
    meteoUrl.searchParams.set('hourly', 'temperature_2m,precipitation_probability,weather_code');
    meteoUrl.searchParams.set(
      'daily',
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset',
    );
    meteoUrl.searchParams.set('forecast_days', '4');
    meteoUrl.searchParams.set('timezone', 'auto');

    const [meteoRes, locationDetails] = await Promise.all([
      fetch(meteoUrl.toString(), {
        signal: AbortSignal.timeout(8000),
        headers: { Accept: 'application/json' },
      }),
      reverseGeocode(lat, lon, source, accuracyMeters, ipHint),
    ]);

    if (!meteoRes.ok) {
      return NextResponse.json(
        { ok: false, code: 'upstream_error', error: 'Weather service temporarily unavailable.' },
        { status: 502 },
      );
    }

    const meteo = (await meteoRes.json()) as OpenMeteoResponse;
    const cur = meteo.current;
    if (!cur || typeof cur.temperature_2m !== 'number') {
      return NextResponse.json(
        { ok: false, code: 'incomplete_data', error: 'Weather reading unavailable for these coordinates.' },
        { status: 502 },
      );
    }
    const currentTempC = cur.temperature_2m;

    const isDay = cur.is_day !== 0;
    const weatherCode = typeof cur.weather_code === 'number' ? cur.weather_code : 2;
    const decoded = decodeWmoWeather(weatherCode, isDay);

    const hourlyTimes = meteo.hourly?.time ?? [];
    const hourlyTemps = meteo.hourly?.temperature_2m ?? [];
    const hourlyRainProbs = meteo.hourly?.precipitation_probability ?? [];
    const hourlyCodes = meteo.hourly?.weather_code ?? [];

    const currentHourPrefix = (cur.time ?? '').slice(0, 13);
    let startIdx = hourlyTimes.findIndex((t) => t.slice(0, 13) >= currentHourPrefix);
    if (startIdx < 0) startIdx = 0;

    const hourly: HourlyForecastPoint[] = [];
    for (let i = startIdx; i < Math.min(startIdx + 8, hourlyTimes.length); i++) {
      const hCode = hourlyCodes[i] ?? weatherCode;
      const hourVal = Number((hourlyTimes[i].split('T')[1] ?? '12').split(':')[0]);
      const hIsDay = hourVal >= 6 && hourVal < 19;
      const hDecoded = decodeWmoWeather(hCode, hIsDay);
      hourly.push({
        timeIso: hourlyTimes[i],
        hourLabel: i === startIdx ? 'Now' : formatHourLabel(hourlyTimes[i]),
        tempC: Math.round(hourlyTemps[i] ?? currentTempC),
        rainChance: Math.round(hourlyRainProbs[i] ?? 0),
        weatherCode: hCode,
        icon: hDecoded.icon,
        condition: hDecoded.condition,
      });
    }

    const dailyTimes = meteo.daily?.time ?? [];
    const dailyCodes = meteo.daily?.weather_code ?? [];
    const dailyMax = meteo.daily?.temperature_2m_max ?? [];
    const dailyMin = meteo.daily?.temperature_2m_min ?? [];
    const dailyRainProb = meteo.daily?.precipitation_probability_max ?? [];
    const dailyRainSum = meteo.daily?.precipitation_sum ?? [];
    const dailyUv = meteo.daily?.uv_index_max ?? [];
    const dailySunrise = meteo.daily?.sunrise ?? [];
    const dailySunset = meteo.daily?.sunset ?? [];

    const daily: DailyForecastPoint[] = dailyTimes.slice(0, 4).map((dateIso, idx) => {
      const dCode = dailyCodes[idx] ?? weatherCode;
      const dDecoded = decodeWmoWeather(dCode, true);
      return {
        dateIso,
        dayLabel: formatDayLabel(dateIso, idx),
        minC: Math.round(dailyMin[idx] ?? currentTempC - 4),
        maxC: Math.round(dailyMax[idx] ?? currentTempC + 3),
        rainChance: Math.round(dailyRainProb[idx] ?? 0),
        rainMm: Number((dailyRainSum[idx] ?? 0).toFixed(1)),
        uvMax: Number((dailyUv[idx] ?? 0).toFixed(1)),
        weatherCode: dCode,
        icon: dDecoded.icon,
        condition: dDecoded.condition,
      };
    });

    const todayRainChance = hourly[0]?.rainChance ?? daily[0]?.rainChance ?? 0;
    const tempC = Math.round(currentTempC);
    const humidity = Math.round(cur.relative_humidity_2m ?? 60);
    const windKmh = Math.round(cur.wind_speed_10m ?? 0);
    const precipitationMm = Number((cur.precipitation ?? cur.rain ?? 0).toFixed(1));

    const payload: LiveWeatherPayload = {
      location: locationDetails,
      current: {
        tempC,
        feelsLikeC: Math.round(cur.apparent_temperature ?? currentTempC),
        humidity,
        windKmh,
        precipitationMm,
        rainChance: Math.max(todayRainChance, daily[0]?.rainChance ?? 0),
        weatherCode,
        condition: decoded.condition,
        icon: decoded.icon,
        isDay,
        uvIndexMax: daily[0]?.uvMax ?? 0,
        todayMinC: daily[0]?.minC ?? tempC - 4,
        todayMaxC: daily[0]?.maxC ?? tempC + 3,
        sunrise: formatClockLabel(dailySunrise[0]),
        sunset: formatClockLabel(dailySunset[0]),
      },
      hourly,
      daily,
      advisory: buildLivestockAdvisory({
        tempC: currentTempC,
        humidity,
        rainChance: Math.max(todayRainChance, daily[0]?.rainChance ?? 0),
        precipitationMm,
        windKmh,
        weatherCode,
      }),
      timezone: meteo.timezone ?? 'Africa/Nairobi',
      fetchedAt: new Date().toISOString(),
    };

    return NextResponse.json(
      { ok: true, data: payload },
      {
        status: 200,
        headers:
          source === 'ip'
            ? PRIVATE_NO_STORE_HEADERS
            : {
                'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
              },
      },
    );
  } catch {
    return NextResponse.json(
      { ok: false, code: 'network_error', error: 'Unable to fetch live weather right now.' },
      { status: 502 },
    );
  }
}
