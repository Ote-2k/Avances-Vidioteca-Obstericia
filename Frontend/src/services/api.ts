const rawBaseUrl = import.meta.env.VITE_API_URL || "https://avances-vidioteca-obstericia.onrender.com";
export const API_BASE_URL = rawBaseUrl.replace(/\/$/, "");

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
	const headers = new Headers(options.headers || {});
	if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
		headers.set("Content-Type", "application/json");
	}

	const response = await fetch(`${API_BASE_URL}${path}`, {
		...options,
		headers,
		credentials: "include"
	});

	if (!response.ok) {
		let message = `Error ${response.status}`;
		try {
			const errorData = await response.json();
			if (errorData?.detail) message = errorData.detail;
		} catch {
			// Ignora si la respuesta no es JSON
		}
		throw new Error(message);
	}

	if (response.status === 204) {
		return undefined as T;
	}

	return response.json() as Promise<T>;
}
