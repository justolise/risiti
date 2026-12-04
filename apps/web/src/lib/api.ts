const BASE = import.meta.env.VITE_API_URL;
if (!BASE) {
  throw new Error('VITE_API_URL must be configured in .env');
}
const TOKEN_KEY = 'risiti.token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const SESSION_EXPIRED_EVENT = 'risiti:session-expired';

export function handleUnauthorizedStatus(status: number, path: string, withAuth: boolean): void {
  if (
    status === 401 &&
    withAuth &&
    path !== '/auth/login' &&
    path !== '/auth/register' &&
    Boolean(tokenStore.get())
  ) {
    tokenStore.clear();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    }
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}, withAuth = true): Promise<T> {
  const headers = new Headers(init.headers);
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (withAuth) {
    const token = tokenStore.get();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    handleUnauthorizedStatus(res.status, path, withAuth);
    const msg = Array.isArray(data?.message) ? data.message.join('. ') : data?.message;
    throw new ApiError(res.status, msg ?? 'Something went wrong. Try again.', data);
  }
  return data as T;
}

export function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  return requestJson<T>(path, init, true);
}

export function publicApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  return requestJson<T>(path, init, false);
}

function uploadRequest<T>(
  path: string,
  formData: FormData,
  withAuth: boolean,
  onProgress?: (percent: number) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}${path}`);

    if (withAuth) {
      const token = tokenStore.get();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
      } else {
        handleUnauthorizedStatus(xhr.status, path, withAuth);
        const msg =
          typeof data === 'object' && data !== null && 'message' in data
            ? Array.isArray((data as { message?: unknown }).message)
              ? ((data as { message: string[] }).message).join('. ')
              : String((data as { message: string }).message)
            : 'Upload failed. Try again.';
        reject(new ApiError(xhr.status, msg, data));
      }
    };

    xhr.onerror = () => {
      reject(new ApiError(0, 'Cannot reach the server. Check your connection and try again.'));
    };

    xhr.send(formData);
  });
}

export function apiUpload<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
): Promise<T> {
  return uploadRequest<T>(path, formData, true, onProgress);
}

export function publicApiUpload<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
): Promise<T> {
  return uploadRequest<T>(path, formData, false, onProgress);
}

async function openProtectedBinaryOrSignedUrl(path: string, fallbackFileName: string): Promise<void> {
  const headers = new Headers();
  const token = tokenStore.get();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${BASE}${path}`, { headers });
  if (!res.ok) {
    handleUnauthorizedStatus(res.status, path, true);
    let msg = 'Could not open document.';
    try {
      const errData = (await res.json()) as { message?: string };
      if (errData?.message) msg = errData.message;
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(res.status, msg);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const json = (await res.json()) as { url: string };
    window.open(json.url, '_blank', 'noopener,noreferrer');
    return;
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const popup = window.open(objectUrl, '_blank', 'noopener,noreferrer');
  if (!popup) {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fallbackFileName;
    link.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

export async function openAttachment(attachmentId: string, fileName: string): Promise<void> {
  return openProtectedBinaryOrSignedUrl(`/attachments/${attachmentId}/url`, fileName);
}

export async function openVoucherPdf(voucherId: string, voucherNumber: string): Promise<void> {
  return openProtectedBinaryOrSignedUrl(`/vouchers/${voucherId}/pdf`, `${voucherNumber}.pdf`);
}
