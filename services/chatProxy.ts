import { CytoscapeElement } from '../types';

export interface ChatProxyRequest {
  message: string;
  tableHint?: string;
  history?: { role: string; text: string }[];
}

export interface ChatProxyResponse {
  text: string;
  elements?: CytoscapeElement[];
  debug?: any;
}

const getBaseUrl = () => {
  const base = import.meta.env.VITE_API_BASE_URL || '';
  return base.endsWith('/') ? base.slice(0, -1) : base;
};

export const sendChatMessage = async (payload: ChatProxyRequest): Promise<ChatProxyResponse | null> => {
  try {
    const base = getBaseUrl();
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const text = await res.text();
      console.error('[chatProxy] Non-200 response', res.status, text);
      return null;
    }
    const data = await res.json();
    return data;
  } catch (err) {
    console.error('[chatProxy] Error calling backend', err);
    return null;
  }
};
