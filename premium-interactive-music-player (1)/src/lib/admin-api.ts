interface CallOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
}

const FALLBACK = "سرور جواب نداد. دوباره امتحان کن.";

/** Fetches JSON and throws the server's own message when something goes wrong. */
export async function call<T>(url: string, { method = "GET", body }: CallOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error(FALLBACK);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? FALLBACK);
  return data as T;
}

/** XMLHttpRequest because fetch cannot report upload progress. */
export function upload(kind: "audio" | "cover", file: File, onProgress?: (part: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `/api/upload/${kind}`);
    request.responseType = "json";
    request.upload.onprogress = (event) => event.lengthComputable && onProgress?.(event.loaded / event.total);
    request.onload = () =>
      request.status === 200 ? resolve(request.response.url) : reject(new Error(request.response?.error ?? FALLBACK));
    request.onerror = () => reject(new Error(FALLBACK));
    const form = new FormData();
    form.append("file", file);
    request.send(form);
  });
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : FALLBACK);
