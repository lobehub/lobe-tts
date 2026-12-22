import urlJoin from 'url-join';

import { OPENAI_BASE_URL } from '@/core/const/api';
import { arrayBufferConvert } from '@/core/utils/arrayBufferConvert';

import voiceList, { getOpenaiVoiceOptions } from './voiceList';

export type OpenaiVoice = 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer';

export interface OpenAITTSPayload {
  /**
   * @title 语音合成的文本
   */
  input: string;
  options: {
    /**
     * @title 语音合成的模型名称
     * @description 必填。OpenAI 于 2027-01-06 下线 tts-1、tts-1-hd 和 gpt-4o-mini-tts，
     * 官方替代模型不支持 /audio/speech，因此不再提供默认模型，请填写你的服务端实际提供的 TTS 模型。
     */
    model: string;
    /**
     * @title 语音合成的声音名称
     */
    voice: OpenaiVoice;
  };
}

export interface OpenAITTSAPI {
  headers?: Headers;
  OPENAI_API_KEY?: string;
  OPENAI_PROXY_URL?: string;
  serviceUrl?: string;
}

/**
 * OpenAI shuts down tts-1, tts-1-hd and gpt-4o-mini-tts on 2027-01-06, and the listed
 * replacement can't run on /audio/speech, so there is no OpenAI model left to fall back to.
 * Fail before the request with a message that says what to pass, instead of sending a
 * retired model and surfacing the upstream "model not found".
 */
const requireModel = (model: string | undefined): string => {
  if (model) return model;

  throw new TypeError(
    'OpenAITTS: options.model is required. OpenAI retires tts-1, tts-1-hd and gpt-4o-mini-tts on 2027-01-06; pass a text-to-speech model your /audio/speech endpoint serves.',
  );
};

export class OpenAITTS {
  private OPENAI_BASE_URL: string;
  private OPENAI_API_KEY: string | undefined;
  private serviceUrl: string | undefined;
  private headers?: Headers;

  constructor(api: OpenAITTSAPI = {}) {
    this.OPENAI_BASE_URL = api.OPENAI_PROXY_URL || OPENAI_BASE_URL;
    this.OPENAI_API_KEY = api.OPENAI_API_KEY;
    this.serviceUrl = api.serviceUrl;
    this.headers = api.headers;
  }

  get voiceOptions() {
    return getOpenaiVoiceOptions();
  }

  static voiceList = voiceList;

  fetch = async (payload: OpenAITTSPayload) => {
    const url = urlJoin(this.OPENAI_BASE_URL, 'audio/speech');
    const model = payload.options?.model;
    return this.serviceUrl
      ? fetch(this.serviceUrl, {
          body: JSON.stringify(payload),
          headers: this.headers,
          method: 'POST',
        })
      : fetch(url, {
          body: JSON.stringify({
            input: payload.input,
            model: requireModel(model),
            voice: payload.options.voice,
          }),
          headers: new Headers({
            'Authorization': `Bearer ${this.OPENAI_API_KEY}`,
            'Content-Type': 'application/json',
          }),
          method: 'POST',
        });
  };

  create = async (payload: OpenAITTSPayload): Promise<Response> => {
    const response = await this.fetch(payload);

    return response;
  };

  createAudio = async (payload: OpenAITTSPayload): Promise<AudioBuffer> => {
    const response = await this.create(payload);

    const arrayBuffer = await response.arrayBuffer();
    return await arrayBufferConvert(arrayBuffer);
  };
}
