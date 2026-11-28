export async function apiRequest(url, options = {}) {
    const { csrfToken, body, ...requestOptions } = options;
    const headers = new Headers(requestOptions.headers || {});
    if (body !== undefined) {
        headers.set("Content-Type", "application/json");
    }
    if (csrfToken) {
        headers.set("X-CSRF-Token", csrfToken);
    }

    const response = await fetch(url, {
        ...requestOptions,
        headers,
        credentials: "same-origin",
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
