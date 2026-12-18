import { describe, expect, it } from 'vitest';
import sharp from 'sharp';

import { hasFace } from '../faces.js';
import * as images from '../images.js';
import { Secret, loadSettings } from '../config.js';
import { buildPrompt } from '../prompts.js';
import { ANIMAL_FOLDERS, EXPERIENCES, load, peopleAllowed } from '../variations.js';
import { makePhoto } from './helpers.js';

describe('photographs', () => {
  it('refuses images that are not PNG or JPEG, too small, or unreadable', async () => {
    await expect(images.preparePhoto(Buffer.from('nope'))).rejects.toBeInstanceOf(images.InvalidImage);
    await expect(images.preparePhoto(await makePhoto({ width: 100, height: 100 }))).rejects.toThrow('too small');
    const gif = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#fff' } }).gif().toBuffer();
    await expect(images.preparePhoto(gif)).rejects.toBeInstanceOf(images.InvalidImage);
  });

  it('makes a 2:3 mock PNG that is never enlarged', async () => {
    const small = await makePhoto({ width: 300, height: 400 });
    const meta = await sharp(await images.mockResult(small)).metadata();
    expect(meta.format).toBe('png');
    expect(meta.width).toBeLessThanOrEqual(300);
    expect(Math.abs(meta.width / meta.height - 2 / 3)).toBeLessThan(0.01);
  });

  it('checks a result is a 1k 2:3 PNG', async () => {
    await expect(images.checkResult(await makePhoto({ width: 836, height: 1254 }))).resolves.toBeTruthy();
    await expect(images.checkResult(await makePhoto({ width: 836, height: 1254, format: 'jpeg' }))).rejects.toThrow('not_png');
    await expect(images.checkResult(await makePhoto({ width: 1000, height: 1000 }))).rejects.toThrow('wrong_ratio');
    await expect(images.checkResult(await makePhoto({ width: 1707, height: 2560 }))).rejects.toThrow('too_large');
  });
});

describe('face check', () => {
  it('finds no face in a plain picture', async () => {
    expect(await hasFace(await makePhoto({ width: 800, height: 1000 }))).toBe(false);
  });
});

describe('prompts', () => {
  const prompts = load(loadSettings({}, { envFile: null }).promptVariationsPath);

  it('has 60 usable prompts, one per animal and experience', () => {
    expect(prompts.size).toBe(Object.keys(ANIMAL_FOLDERS).length * Object.keys(EXPERIENCES).length);
    expect(new Set(prompts.values()).size).toBe(60);
  });

  it('adds the stated number only for a family', () => {
    expect(buildPrompt(prompts, 'asiaticLion', 'family', 5)).toContain('5 people are');
    expect(buildPrompt(prompts, 'asiaticLion', 'single', 1)).not.toContain('STATED NUMBER');
    expect(() => buildPrompt(prompts, 'nope', 'single', 1)).toThrow();
  });

  it('allows only listed numbers of people', () => {
    expect([peopleAllowed('single', null), peopleAllowed('single', 1), peopleAllowed('single', 2)]).toEqual([1, 1, null]);
    expect([peopleAllowed('duo', null), peopleAllowed('duo', 3)]).toEqual([2, null]);
    expect([peopleAllowed('family', null), peopleAllowed('family', 1), peopleAllowed('family', 2), peopleAllowed('family', 8), peopleAllowed('family', 9)]).toEqual([null, null, 2, 8, null]);
  });
});

describe('settings', () => {
  it('never shows a secret when printed', () => {
    const settings = loadSettings({ wavespeedApiKey: 'abc-SECRET', kioskToken: 'def-SECRET' }, { envFile: null });
    expect(JSON.stringify(settings)).not.toContain('SECRET');
    expect(String(settings.wavespeedApiKey)).not.toContain('SECRET');
    expect(settings.wavespeedApiKey).toBeInstanceOf(Secret);
  });

  it('keeps the paid provider as the default and the switch off', () => {
    const settings = loadSettings({}, { envFile: null });
    expect(settings.aiProvider).toBe('wavespeed');
    expect(settings.paidGenerationEnabled).toBe(false);
    expect(settings.paidReady).toBe(false);
  });

  it('refuses a Supabase address that is not https', () => {
    expect(() => loadSettings({ supabaseUrl: 'http://x.example.test' }, { envFile: null })).toThrow('https');
  });
});
