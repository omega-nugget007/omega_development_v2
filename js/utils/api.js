export const API_BASE_URL = ["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? window.location.origin
    : "https://omega-tunnel.onrender.com/omegadevsite";

export function apiUrl(path) {
    return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function apiRequest(url, options = {}) {
    const { csrfToken, body, ...requestOptions } = options;
    const headers = new Headers(requestOptions.headers || {});
    if (body !== undefined) {
        headers.set("Content-Type", "application/json");
    }
    if (csrfToken) {
        headers.set("X-CSRF-Token", csrfToken);
    }

    const response = await fetch(apiUrl(url), {
        ...requestOptions,
        headers,
        credentials: "include",
        body: body === undefined ? undefined : JSON.stringify(body)
    });

    if (response.status === 204) {
        return null;
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload.error || "La requête a échoué. Réessayez.");
    }
    return payload;
}
