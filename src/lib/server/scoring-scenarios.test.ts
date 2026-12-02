import { describe, it, expect } from 'vitest';
import { calculateWithDetails, evaluateInFlight, type WeatherData } from './scoring';
import { scoreLabel } from '#lib/score.js';

/**
 * Reference skies with the label each should get. These pin the overall
 * calibration of the model (SCORING_VERSION 3), so a change that moves a sky
 * into another band is deliberate, not a side effect.
 */
const mild = {
  humidity: 55, aod: 0.12, solarAltitudeDeg: -2, windSpeed10mMs: 3, pressureTrendHpa: 0.5,
  dewPointSpreadC: 9, visibilityM: 25000, precipitationProbability: 5, precipitationMmPerHour: 0, totalCloud: 0,
};
const canvas = { highCloud: 55, midCloud: 30, lowCloud: 5, totalCloud: 65 };

const ground: Array<[string, Partial<WeatherData>, ReturnType<typeof scoreLabel>]> = [
  ['clear sky, clean air', { highCloud: 0, midCloud: 0, lowCloud: 0 }, 'Great'],
  ['clear sky, still and hazy air', { highCloud: 0, midCloud: 0, lowCloud: 0, windSpeed10mMs: 0.5, dewPointSpreadC: 3, humidity: 80 }, 'Good'],
  ['ideal canvas', { ...canvas }, 'Great'],
  ['good canvas', { highCloud: 35, midCloud: 15, lowCloud: 10, totalCloud: 45 }, 'Great'],
  ['thick mid deck', { highCloud: 20, midCloud: 90, lowCloud: 10, totalCloud: 92 }, 'Great'],
  ['solid cirrus', { highCloud: 100, midCloud: 0, lowCloud: 0, totalCloud: 100 }, 'Great'],
  ['low cloud 50%', { highCloud: 50, midCloud: 20, lowCloud: 50, totalCloud: 80 }, 'Great'],
  ['low cloud 70%', { highCloud: 50, midCloud: 20, lowCloud: 70, totalCloud: 85 }, 'Fair'],
  ['overcast low cloud', { highCloud: 60, midCloud: 40, lowCloud: 95, totalCloud: 100 }, 'Poor'],
  ['rain', { humidity: 92, precipitationProbability: 85, precipitationMmPerHour: 2, highCloud: 40, midCloud: 60, lowCloud: 70, totalCloud: 98, visibilityM: 4000, dewPointSpreadC: 1 }, 'Poor'],
  // Known limits of v3: clouds toward the sun aren't scored, and heavy aerosols aren't penalized.
  ['ideal canvas, horizon 90% blocked', { ...canvas, horizonCloud: 90 }, 'Great'],
  ['smoke or haze', { aod: 0.9, pm25UgM3: 80, visibilityM: 6000, highCloud: 30, midCloud: 10, lowCloud: 0, totalCloud: 40 }, 'Great'],
];

describe('ground model reference skies', () => {
  it.each(ground)('%s → %s', (_name, overrides, label) => {
    const score = calculateWithDetails({ ...mild, ...overrides } as WeatherData).score;
    expect(scoreLabel(score)).toBe(label);
  });

  it('a clear evening reaches the alert threshold (80)', () => {
    const score = calculateWithDetails({ ...mild, highCloud: 0, midCloud: 0, lowCloud: 0 } as WeatherData).score;
    expect(score).toBeGreaterThanOrEqual(80);
  });
});

describe('in-flight model reference skies', () => {
  const flight = (o: Partial<WeatherData>) => scoreLabel(evaluateInFlight({ ...mild, ...o } as WeatherData, true).score);

  it('rates a clear sky and a high-cloud canvas Great', () => {
    expect(flight({ highCloud: 0, midCloud: 0, lowCloud: 0 })).toBe('Great');
    expect(flight({ ...canvas })).toBe('Great');
  });

  it('treats low cloud below the plane as a carpet, not a blocker', () => {
    expect(flight({ highCloud: 60, midCloud: 40, lowCloud: 95, totalCloud: 100 })).toBe('Great');
  });
});
