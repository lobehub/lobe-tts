import qs from 'query-string';
import { v4 as uuidv4 } from 'uuid';

import { genSendContent } from '../utils/genSendContent';
import { genSSML, type SsmlOptions } from '../utils/genSSML';
import { getHeadersAndData } from '../utils/getHeadersAndData';

export interface EdgeSpeechPayload {
  /**
   * @title 语音合成的文本
   */
  input: string;
  /**
   * @title SSML 语音合成的配置
   */
  options: Pick<SsmlOptions, 'voice'>;
}

const EDGE_SPEECH_URL =
  'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1';
const EDGE_API_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const EDGE_VERSION = '1-132.0.2957.140';
const WINDOWS_FILE_TIME_EPOCH = BigInt('11644473600');

const configContent = JSON.stringify({
  context: {
    synthesis: {
      audio: {
        metadataoptions: { sentenceBoundaryEnabled: false, wordBoundaryEnabled: true },
        outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
      },
    },
  },
});

const genHeader = (connectId: string) => {
  const date = new Date().toString();
  const configHeader = {
    'Content-Type': 'application/json; charset=utf-8',
    'Path': 'speech.config',
    'X-Timestamp': date,
  };
  const contentHeader = {
    'Content-Type': 'application/ssml+xml',
    'Path': 'ssml',
    'X-RequestId': connectId,
    'X-Timestamp': date,
  };
  return {
    configHeader,
    contentHeader,
  };
};

export interface CreateEdgeSpeechCompletionOptions {
  payload: EdgeSpeechPayload;
}

export async function generateSecMsGecToken() {
  const ticks =
    BigInt(Math.floor(Date.now() / 1000 + Number(WINDOWS_FILE_TIME_EPOCH))) * BigInt('10000000');
  const roundedTicks = ticks - (ticks % BigInt('3000000000'));
  const strToHash = roundedTicks + EDGE_API_TOKEN;
  const crypto = await import('../utils/getSHA256');
  const hash = crypto.hash(strToHash);
  return hash.toUpperCase();
}

export const createEdgeSpeech = async (
  { payload }: CreateEdgeSpeechCompletionOptions,
  { proxyUrl, token }: { proxyUrl?: string; token?: string } = {},
): Promise<Response> => {
  const { input, options } = payload;

  const connectId = uuidv4().replaceAll('-', '');
  const url = qs.stringifyUrl({
    query: {
      'ConnectionId': connectId,
      'Sec-MS-GEC': token ? token : await generateSecMsGecToken(),
      'Sec-MS-GEC-Version': token ? token : EDGE_VERSION,
      'TrustedClientToken': token ? token : EDGE_API_TOKEN,
    },
    url: proxyUrl ? proxyUrl : EDGE_SPEECH_URL,
  });

  const { configHeader, contentHeader } = genHeader(connectId);
  const config = genSendContent(configHeader, configContent);
  const content = genSendContent(contentHeader, genSSML(input, options));

  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    const onOpen = () => {
      ws.send(config);
      ws.send(content);
    };
    let audioData = new ArrayBuffer(0);
    const onMessage = async (event: MessageEvent<any>) => {
      if (typeof event.data === 'string') {
        const { headers } = getHeadersAndData(event.data);
        switch (headers['Path']) {
          case 'turn.end': {
            ws.close();
            if (!audioData.byteLength) {
              reject(new Error('No audio data received.'));
              return;
            }
            const res = new Response(audioData);
            resolve(res);
            break;
          }
        }
      } else if (event.data instanceof ArrayBuffer) {
        const dataview = new DataView(event.data);
        const headerLength = dataview.getInt16(0);
        if (event.data.byteLength > headerLength + 2) {
          const newBody = event.data.slice(2 + headerLength);
          const newAudioData = new ArrayBuffer(audioData.byteLength + newBody.byteLength);
          const mergedUint8Array = new Uint8Array(newAudioData);
          mergedUint8Array.set(new Uint8Array(audioData), 0);
          mergedUint8Array.set(new Uint8Array(newBody), audioData.byteLength);
          audioData = newAudioData;
        }
      }
    };
    const onError = () => {
      reject(new Error('WebSocket error occurred.'));
      ws.close();
    };
    ws.addEventListener('open', onOpen);
    ws.addEventListener('message', onMessage);
    ws.addEventListener('error', onError);
  });
};
