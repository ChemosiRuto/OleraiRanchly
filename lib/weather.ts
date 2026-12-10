export type WeatherIconKey =
  | 'sun'
  | 'moon'
  | 'partly-cloudy'
  | 'partly-cloudy-night'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'storm';

export type WeatherLocationDetails = {
  latitude: number;
  longitude: number;
  coordinatesLabel: string;
  areaName: string;
  subArea: string;
  county: string;
  country: string;
  displayLabel: string;
  shortLabel: string;
  source: 'gps' | 'ip';
  accuracyMeters?: number | null;
};

export type HourlyForecastPoint = {
  timeIso: string;
  hourLabel: string;
  tempC: number;
  rainChance: number;
  weatherCode: number;
  icon: WeatherIconKey;
  condition: string;
};

export type DailyForecastPoint = {
  dateIso: string;
  dayLabel: string;
  minC: number;
  maxC: number;
  rainChance: number;
  rainMm: number;
  uvMax: number;
  weatherCode: number;
  icon: WeatherIconKey;
  condition: string;
};

export type LivestockWeatherAdvisory = {
  thi: number;
  heatStressLevel: 'comfortable' | 'watch' | 'alert';
  heatStressLabel: string;
  herdAdvice: string;
  fieldAdvice: string;
};

export type LiveWeatherPayload = {
  location: WeatherLocationDetails;
  current: {
    tempC: number;
    feelsLikeC: number;
    humidity: number;
    windKmh: number;
    precipitationMm: number;
    rainChance: number;
    weatherCode: number;
    condition: string;
    icon: WeatherIconKey;
    isDay: boolean;
    uvIndexMax: number;
    todayMinC: number;
    todayMaxC: number;
    sunrise: string;
    sunset: string;
  };
  hourly: HourlyForecastPoint[];
  daily: DailyForecastPoint[];
  advisory: LivestockWeatherAdvisory;
  timezone: string;
  fetchedAt: string;
};

export function formatCoordinates(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${latDir}, ${Math.abs(lon).toFixed(4)}°${lonDir}`;
}

export function decodeWmoWeather(
  code: number,
  isDay = true,
): { condition: string; icon: WeatherIconKey } {
  if (code === 0) {
    return { condition: isDay ? 'Clear sky' : 'Clear night', icon: isDay ? 'sun' : 'moon' };
  }
  if (code === 1) {
    return {
      condition: isDay ? 'Mainly clear' : 'Mostly clear',
      icon: isDay ? 'partly-cloudy' : 'partly-cloudy-night',
    };
  }
  if (code === 2) {
    return {
      condition: 'Partly cloudy',
      icon: isDay ? 'partly-cloudy' : 'partly-cloudy-night',
    };
  }
  if (code === 3) {
    return { condition: 'Overcast', icon: 'cloudy' };
  }
  if (code === 45 || code === 48) {
    return { condition: 'Misty / Fog', icon: 'fog' };
  }
  if (code === 51 || code === 53 || code === 55 || code === 56 || code === 57) {
    return { condition: 'Light drizzle', icon: 'drizzle' };
  }
  if (code === 61 || code === 80) {
    return { condition: 'Light rain', icon: 'rain' };
  }
  if (code === 63 || code === 81) {
    return { condition: 'Moderate rain', icon: 'rain' };
  }
  if (code === 65 || code === 66 || code === 67 || code === 82) {
    return { condition: 'Heavy showers', icon: 'heavy-rain' };
  }
  if (code === 95 || code === 96 || code === 99) {
    return { condition: 'Thunderstorm', icon: 'storm' };
  }
  return {
    condition: 'Partly cloudy',
    icon: isDay ? 'partly-cloudy' : 'partly-cloudy-night',
  };
}

/**
 * Computes dairy cattle Temperature-Humidity Index (THI) and practical farm
 * spraying/grazing recommendations from live weather observations.
 */
export function buildLivestockAdvisory({
  tempC,
  humidity,
  rainChance,
  precipitationMm,
  windKmh,
  weatherCode,
}: {
  tempC: number;
  humidity: number;
  rainChance: number;
  precipitationMm: number;
  windKmh: number;
  weatherCode: number;
}): LivestockWeatherAdvisory {
  const clampedRh = Math.max(0, Math.min(100, humidity));
  // Standard NRC (1971) dairy cattle THI formula (uses Fahrenheit scale where <68 comfortable, 68-71 warm, >=72 heat stress)
  const tempF = tempC * 1.8 + 32;
  const rawThi = tempF - (0.55 - 0.0055 * clampedRh) * (tempF - 58);
  const thi = Math.round(rawThi);

  let heatStressLevel: LivestockWeatherAdvisory['heatStressLevel'] = 'comfortable';
  let heatStressLabel = 'Optimal for herd';
  let herdAdvice =
    'Comfortable temperature-humidity balance for dairy milk yield, grazing, and calf comfort.';

  if (thi >= 72) {
    heatStressLevel = 'alert';
    heatStressLabel = 'Heat stress watch';
    herdAdvice =
      'Keep water troughs full and cool, provide shade during peak sun, and move livestock early morning or late afternoon.';
  } else if (thi >= 68) {
    heatStressLevel = 'watch';
    heatStressLabel = 'Warm grazing';
    herdAdvice =
      'Ensure constant access to clean drinking water and shade for high-yielding dairy cows around midday.';
  } else if (tempC <= 13) {
    heatStressLevel = 'watch';
    heatStressLabel = 'Cool / Chilly';
    herdAdvice =
      'Provide dry bedding and wind-protected shelter for young calves, kids, and lambs.';
  }

  let fieldAdvice =
    'Dry, calm window — favorable for acaricide spraying, pasture management, and fodder harvesting.';

  if (weatherCode >= 95) {
    fieldAdvice =
      'Thunderstorm activity nearby — shelter livestock away from tall isolated trees and postpone spraying.';
  } else if (precipitationMm >= 0.4 || rainChance >= 60) {
    fieldAdvice = `High rain likelihood (${Math.round(rainChance)}%) — postpone tick spraying/dipping to prevent wash-off and keep calf pens dry.`;
  } else if (windKmh >= 22) {
    fieldAdvice = `Breezy conditions (${Math.round(windKmh)} km/h) — pause foliar or acaricide spraying to avoid chemical drift.`;
  } else if (rainChance >= 35) {
    fieldAdvice = `Passing showers possible (${Math.round(rainChance)}%) — plan spraying or hay baling earlier in the clear window.`;
  }

  return {
    thi,
    heatStressLevel,
    heatStressLabel,
    herdAdvice,
    fieldAdvice,
  };
}
