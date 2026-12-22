import { afterEach, describe, expect, it, vi } from 'vitest';

import { OpenAITTS } from '../index';

describe('OpenAITTS', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the model the caller passed', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new ArrayBuffer(0)));
    vi.stubGlobal('fetch', fetchMock);

    await new OpenAITTS({ OPENAI_API_KEY: 'key' }).create({
      input: 'hello',
      options: { model: 'my-tts', voice: 'alloy' },
    });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      input: 'hello',
      model: 'my-tts',
      voice: 'alloy',
    });
  });

  it('does not fall back to a retired OpenAI model when none is passed', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      new OpenAITTS({ OPENAI_API_KEY: 'key' }).create({
        input: 'hello',
        options: { voice: 'alloy' } as any,
      }),
    ).rejects.toThrow('options.model is required');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('leaves the payload to a custom service URL as is', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new ArrayBuffer(0)));
    vi.stubGlobal('fetch', fetchMock);

    const payload = { input: 'hello', options: { voice: 'alloy' } } as any;
    await new OpenAITTS({ serviceUrl: 'https://example.com/tts' }).create(payload);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.com/tts',
      expect.objectContaining({ body: JSON.stringify(payload) }),
    );
  });
});
