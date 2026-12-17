import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../src/localization/en.js';
import gu from '../src/localization/gu.js';
import hi from '../src/localization/hi.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const job = (status, extra = {}) => json({ id: 'job-1', status, error: null, placeholder: false, ...extra });
const portrait = () => new Response(new Blob(['portrait'], { type: 'image/png' }));
const photo = () => ({ blob: new Blob(['photo-bytes'], { type: 'image/png' }) });
const transform = (service, item, signal = new AbortController().signal) =>
  service.transformPhoto({ photo: item, templateId: 'asiaticLion', experience: 'single', people: 1, signal });

// Loads the service as built for the given mode
async function load(mode) {
  vi.resetModules();
  vi.stubEnv('VITE_AI_MODE', mode);
  vi.stubEnv('VITE_API_BASE_URL', '');
  return {
    service: await import('../src/services/transformService.js'),
    session: await import('../src/services/sessionResources.js'),
    config: (await import('../src/data/eventConfig.js')).EVENT_CONFIG,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', { sessionStorage: { clear() {} } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('api mode', () => {
  it('sends only the photo and template ID, polls, and returns the image', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(job('processing'))
      .mockResolvedValueOnce(job('processing'))
      .mockResolvedValueOnce(job('succeeded'))
      .mockResolvedValueOnce(portrait());
    vi.stubGlobal('fetch', fetch);
    const { service } = await load('api');
    const item = photo();

    const pending = transform(service, item);
    await vi.advanceTimersByTimeAsync(5000);
    const result = await pending;

    expect(await result.blob.text()).toBe('portrait');
    expect(result).toMatchObject({ isPlaceholder: false, templateId: 'asiaticLion' });
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('/api/generations');
    expect(options.body).toBe(item.blob);
    expect(Object.keys(options.headers).sort()).toEqual(['Content-Type', 'X-Experience', 'X-People-Count', 'X-Request-Id', 'X-Session-Id', 'X-Template-Id']);
    expect(fetch.mock.calls.map((call) => call[0]).slice(1)).toEqual([
      '/api/generations/job-1',
      '/api/generations/job-1',
      '/api/generations/job-1/image',
    ]);
  });

  it('reuses the request ID when the visitor tries again', async () => {
    const fetch = vi.fn().mockImplementation(async () => job('failed', { error: 'failed' }));
    vi.stubGlobal('fetch', fetch);
    const { service } = await load('api');
    const item = photo();

    await expect(transform(service, item)).rejects.toMatchObject({ code: 'provider' });
    await expect(transform(service, item)).rejects.toMatchObject({ code: 'provider' });
    await expect(transform(service, photo())).rejects.toMatchObject({ code: 'provider' });

    const ids = fetch.mock.calls.map((call) => call[1].headers['X-Request-Id']);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it.each(['limit', 'unavailable'])('passes on the "%s" error', async (code) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ detail: { code } }, 429)));
    const { service } = await load('api');
    await expect(transform(service, photo())).rejects.toMatchObject({ code });
  });

  it.each([
    ['the backend is not running', () => new Response('', { status: 502 }), 'offline'],
    ['a proxy has no backend', () => new Response('<html>', { status: 503 }), 'offline'],
    ['the gateway timed out', () => new Response('', { status: 504 }), 'timeout'],
    ['the tablet is not paired', () => json({ detail: { code: 'unavailable' } }, 401), 'unpaired'],
    ['AI is switched off', () => json({ detail: { code: 'unavailable' } }, 503), 'unavailable'],
    ['the photo shows nobody', () => json({ detail: { code: 'no_face' } }, 422), 'noFace'],
    ['the backend itself errs', () => new Response('', { status: 500 }), 'failed'],
    ['the AI provider fails', () => job('failed', { error: 'failed' }), 'provider'],
    ['a demo sample fails', () => job('failed', { error: 'failed', placeholder: true }), 'failed'],
    ['the server gives up', () => job('failed', { error: 'timeout' }), 'timeout'],
  ])('when %s the message is "%s"', async (_, reply, code) => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => reply()));
    const { service } = await load('api');
    await expect(transform(service, photo())).rejects.toMatchObject({ code });
    expect(en.processing.errors[code]).toBeTruthy();
  });

  it('reports no connection as the backend being unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const { service } = await load('api');
    await expect(transform(service, photo())).rejects.toMatchObject({ code: 'offline' });
  });

  it('gives up after the time limit', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => job('processing')));
    const { service, config } = await load('api');

    const pending = expect(transform(service, photo())).rejects.toMatchObject({ code: 'timeout' });
    await vi.advanceTimersByTimeAsync(config.processing.timeoutMs + 1);
    await pending;
  });

  it('stops polling when the visitor leaves the screen', async () => {
    const fetch = vi.fn().mockImplementation(async () => job('processing'));
    vi.stubGlobal('fetch', fetch);
    const { service } = await load('api');
    const controller = new AbortController();

    const pending = expect(transform(service, photo(), controller.signal)).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(4100);
    controller.abort();
    await pending;
    const calls = fetch.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10000);
    expect(fetch.mock.calls.length).toBe(calls);
  });

  it('asks the server to delete the result when the visit ends', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(job('succeeded'))
      .mockResolvedValueOnce(portrait())
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    const { service, session } = await load('api');

    await transform(service, photo());
    session.endSession();

    expect(fetch.mock.calls.at(-1)).toEqual(['/api/generations/job-1', { method: 'DELETE', keepalive: true }]);
  });

  it('refuses a result that is not a PNG', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(job('succeeded')).mockResolvedValueOnce(new Response('x')),
    );
    const { service } = await load('api');
    await expect(transform(service, photo())).rejects.toMatchObject({ code: 'failed' });
  });
});

describe('output frame', () => {
  it.each([
    [1920, 1080, 720, 1080],
    [1080, 1920, 836, 1254],
    [3000, 4000, 836, 1254],
    [300, 400, 266, 399],
  ])('fits %ix%i into a 2:3 PNG of %ix%i', async (w, h, width, height) => {
    const { outputFrame } = await import('../src/services/outputFormat.js');
    const frame = outputFrame(w, h);
    expect([frame.width, frame.height]).toEqual([width, height]);
    // Taken from inside the photo, and never enlarged
    expect(frame.sx).toBeGreaterThanOrEqual(0);
    expect(frame.sy).toBeGreaterThanOrEqual(0);
    expect(frame.width).toBeLessThanOrEqual(frame.sw);
    expect(frame.height).toBeLessThanOrEqual(frame.sh);
  });
});

describe('mock mode', () => {
  it('sends nothing over the network', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('not in node')));
    const { service, config } = await load('mock');

    const pending = expect(transform(service, photo())).rejects.toMatchObject({ code: 'failed' });
    await vi.advanceTimersByTimeAsync(config.processing.mockDelayMs);
    await pending;
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('visits and demo results', () => {
  it('keeps one visit ID until the visit ends', async () => {
    const fetch = vi.fn().mockImplementation(async () => job('failed', { error: 'failed' }));
    vi.stubGlobal('fetch', fetch);
    const { service, session } = await load('api');
    const send = () => expect(transform(service, photo())).rejects.toThrow();

    await send();
    await send();
    session.endSession();
    await send();

    const starts = fetch.mock.calls.filter(([url]) => url === '/api/generations');
    const ids = starts.map(([, options]) => options.headers['X-Session-Id']);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it.each([
    [{ placeholder: true }, true],
    [{ placeholder: undefined }, true],
    [{ placeholder: false }, false],
  ])('treats %o as a sample: %s', async (extra, sample) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(job('succeeded', extra)).mockResolvedValueOnce(portrait()));
    const { service } = await load('api');
    expect((await transform(service, photo())).isPlaceholder).toBe(sample);
  });

  it('labels the result with the template the server used', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(job('succeeded', { template: 'indianLeopard' })).mockResolvedValueOnce(portrait()),
    );
    const { service } = await load('api');
    expect(await transform(service, photo())).toMatchObject({ templateId: 'indianLeopard', jobId: 'job-1' });
  });

  it('can never be a mock in a production build', async () => {
    vi.resetModules();
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_AI_MODE', 'mock');
    expect((await import('../src/services/apiConfig.js')).AI_MODE).toBe('api');
  });

  it('uses the backend unless a demo is asked for', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_AI_MODE', '');
    expect((await import('../src/services/apiConfig.js')).AI_MODE).toBe('api');
  });
});

describe('booth status', () => {
  it.each([
    [{ provider: 'mock', paid_generation: false, paired: true }, 'demo'],
    [{ provider: 'wavespeed', paid_generation: true, paired: true }, 'ai'],
    [{ provider: 'wavespeed', paid_generation: false, paired: true }, 'unavailable'],
    [{ provider: 'wavespeed', paid_generation: true, paired: false }, 'unpaired'],
  ])('reads %o as %s', async (health, status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(health)));
    await load('api');
    const { fetchBoothStatus } = await import('../src/services/boothStatus.js');
    expect(await fetchBoothStatus()).toBe(status);
  });

  it('is offline when the backend does not answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')));
    await load('api');
    const { fetchBoothStatus } = await import('../src/services/boothStatus.js');
    expect(await fetchBoothStatus()).toBe('offline');
  });
});

describe('camera capture', () => {
  it.each([
    [1920, 1080, 720, 600],
    [1080, 1920, 1080, 0],
  ])('keeps the middle 2:3 of a %ix%i frame', async (videoWidth, videoHeight, width, left) => {
    const drawImage = vi.fn();
    const canvas = { getContext: () => ({ drawImage }), toBlob: (done) => done(new Blob(['png'])) };
    vi.stubGlobal('document', { createElement: () => canvas });
    const { capturePhoto } = await import('../src/services/cameraService.js');
    const taken = await capturePhoto({ videoWidth, videoHeight });
    expect([taken.width, taken.height]).toEqual([width, videoHeight]);
    expect(drawImage.mock.calls[0][1]).toBe(left);
  });
});

describe('network access to /api', () => {
  const request = async (url, remoteAddress) => {
    const { apiGuard } = await import('../dev/localApiOnly.js');
    const res = { statusCode: 200, setHeader() {}, end: vi.fn() };
    const next = vi.fn();
    apiGuard({ url, socket: { remoteAddress } }, res, next);
    return { status: res.statusCode, passed: next.mock.calls.length === 1 };
  };

  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1'])('allows this computer (%s)', async (address) => {
    expect(await request('/api/generations', address)).toEqual({ status: 200, passed: true });
  });

  it.each(['192.168.1.20', '::ffff:192.168.1.20', '10.0.0.5', 'fe80::1', undefined])(
    'refuses another device (%s)',
    async (address) => {
      expect(await request('/api/generations', address)).toEqual({ status: 403, passed: false });
    },
  );

  it('leaves the app itself reachable', async () => {
    expect((await request('/index.html', '192.168.1.20')).passed).toBe(true);
  });
});

describe('translations', () => {
  const keys = (node, prefix = '') =>
    Object.entries(node).flatMap(([key, value]) =>
      typeof value === 'object' ? keys(value, `${prefix}${key}.`) : [`${prefix}${key}`],
    );

  it('has the same keys in all three languages', () => {
    expect(keys(gu).sort()).toEqual(keys(en).sort());
    expect(keys(hi).sort()).toEqual(keys(en).sort());
  });
});

describe('number of people', () => {
  it('is sent with the photo when the visitor has chosen it', async () => {
    const fetch = vi.fn().mockImplementation(async () => job('failed', { error: 'failed' }));
    vi.stubGlobal('fetch', fetch);
    const { service } = await load('api');
    const request = { photo: photo(), templateId: 'asiaticLion', experience: 'family', people: 3, signal: new AbortController().signal };

    await expect(service.transformPhoto(request)).rejects.toMatchObject({ code: 'provider' });

    expect(fetch.mock.calls[0][1].headers['X-People-Count']).toBe('3');
    expect(fetch.mock.calls[0][1].headers['X-Experience']).toBe('family');
  });

  it.each([
    ['single', 1],
    ['duo', 2],
  ])('is sent with %s as %i, and the experience with it', async (experience, people) => {
    const fetch = vi.fn().mockImplementation(async () => job('failed', { error: 'failed' }));
    vi.stubGlobal('fetch', fetch);
    const { service } = await load('api');
    const request = { photo: photo(), templateId: 'nilgai', experience, people, signal: new AbortController().signal };

    await expect(service.transformPhoto(request)).rejects.toMatchObject({ code: 'provider' });

    const headers = fetch.mock.calls[0][1].headers;
    expect(headers['X-Experience']).toBe(experience);
    expect(headers['X-People-Count']).toBe(String(people));
    expect(headers['X-Template-Id']).toBe('nilgai');
    // Nothing that looks like a prompt leaves the browser
    expect(Object.keys(headers).join(' ').toLowerCase()).not.toContain('prompt');
  });

  it('uses a new request ID when the same photo is sent with another experience', async () => {
    const fetch = vi.fn().mockImplementation(async () => job('failed', { error: 'failed' }));
    vi.stubGlobal('fetch', fetch);
    const { service } = await load('api');
    const shared = photo();
    const base = { photo: shared, templateId: 'asiaticLion', signal: new AbortController().signal };

    await expect(service.transformPhoto({ ...base, experience: 'single', people: 1 })).rejects.toBeTruthy();
    await expect(service.transformPhoto({ ...base, experience: 'duo', people: 2 })).rejects.toBeTruthy();

    const ids = fetch.mock.calls.map((call) => call[1].headers['X-Request-Id']);
    expect(ids[0]).not.toBe(ids[1]);
  });
});
