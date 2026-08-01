const backendBaseUrl = (
  process.env.LOGISTICS_API_BASE_URL ?? 'http://127.0.0.1:8010'
).replace(/\/$/, '');

export type BackendResult<T = unknown> =
  | { success: true; data: T }
  | {
      success: false;
      error: { code: string; message: string; status?: number };
    };

type BackendErrorBody = {
  detail?: { code?: string; message?: string } | string;
};

export async function callBackend<T>(
  path: string,
  init: RequestInit = {},
  parentSignal?: AbortSignal,
): Promise<BackendResult<T>> {
  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(), 10_000);
  const signal = parentSignal
    ? AbortSignal.any([parentSignal, timeoutController.signal])
    : timeoutController.signal;

  try {
    const response = await fetch(`${backendBaseUrl}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
      signal,
    });
    const body = (await response.json()) as
      | { success: true; data: T }
      | BackendErrorBody;

    if (!response.ok) {
      const detail = 'detail' in body ? body.detail : undefined;
      return {
        success: false,
        error: {
          code:
            typeof detail === 'object' && detail?.code
              ? detail.code
              : `HTTP_${response.status}`,
          message:
            typeof detail === 'object' && detail?.message
              ? detail.message
              : typeof detail === 'string'
                ? detail
                : '後端介面呼叫失敗。',
          status: response.status,
        },
      };
    }

    if (!('success' in body) || body.success !== true) {
      return {
        success: false,
        error: {
          code: 'INVALID_BACKEND_RESPONSE',
          message: '後端介面回傳了無法識別的資料。',
        },
      };
    }
    return body;
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return {
      success: false,
      error: {
        code: aborted ? 'BACKEND_TIMEOUT' : 'BACKEND_UNAVAILABLE',
        message: aborted
          ? '後端介面回應逾時，請稍後再試。'
          : '後端介面暫時無法使用，請稍後再試或轉接專人客服。',
      },
    };
  } finally {
    clearTimeout(timeout);
  }
}
