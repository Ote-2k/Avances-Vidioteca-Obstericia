const DEFAULT_API_BASE_URL = "http://localhost:8000/api";

export const API_BASE_URL = (
	import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

export class ApiError extends Error {
	readonly status: number;
	readonly data: unknown;

	constructor(status: number, data: unknown) {
		const detail = (
			typeof data === "object"
			&& data !== null
			&& "detail" in data
			&& typeof data.detail === "string"
		)
			? data.detail
			: typeof data === "string"
				? data
				: `La solicitud a la API falló (${status}).`;
		super(detail);
		this.name = "ApiError";
		this.status = status;
		this.data = data;
	}
}

async function readResponseBody(response: Response): Promise<unknown> {
	if (response.status === 204) return undefined;
	const body = await response.text();
	if (!body) return undefined;

	try {
		return JSON.parse(body) as unknown;
	} catch {
		return body;
	}
}

export async function apiRequest<T>(
	path: string,
	options: RequestInit = {},
): Promise<T> {
	const normalizedPath = path.replace(/^\/+/, "");
	const headers = new Headers(options.headers);
	if (!headers.has("Accept")) headers.set("Accept", "application/json");

	const response = await fetch(`${API_BASE_URL}/${normalizedPath}`, {
		...options,
		credentials: options.credentials ?? "include",
		headers,
	});
	const data = await readResponseBody(response);

	if (!response.ok) throw new ApiError(response.status, data);
	return data as T;
}
