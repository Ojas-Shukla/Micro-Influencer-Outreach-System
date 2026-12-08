export async function api(path, options = {}) {
  const response = await fetch(`/api/${path.replace(/^\/+/, "")}`, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body instanceof File
        ? { "Content-Type": "text/csv" }
        : options.body !== undefined && !(options.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status}).`;
    const text = await response.text();
    if (text) {
      try {
        const error = JSON.parse(text);
        detail = error.detail || text;
      } catch {
        detail = text;
      }
    }
    throw new Error(detail);
  }
  return response;
}

export async function requestJson(path, options = {}) {
  const response = await api(path, {
    ...options,
    body:
      options.body !== undefined && typeof options.body !== "string"
        ? JSON.stringify(options.body)
        : options.body,
  });
  const contentType = response.headers.get("content-type") || "";
  if (
    !contentType.includes("application/json") &&
    !contentType.includes("+json")
  ) {
    throw new Error(
      `Expected JSON from /api/${path}, received ${contentType || "no content type"} (HTTP ${response.status}). Check Vercel API routing and API_BASE_URL.`,
    );
  }
  return response.json();
}

export async function downloadCsv(path, filename) {
  const response = await api(path);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
