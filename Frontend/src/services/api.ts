/** URL base compartida; en Vercel la API se sirve desde el mismo origen. */
const DEFAULT_API_URL = "https://avances-vidioteca-obstericia.onrender.com";

/** Origen del backend sin barras finales para construir rutas coherentes. */
export const API_BASE_URL = (
	import.meta.env.PROD
		? ""
		: import.meta.env.VITE_API_URL?.trim() || DEFAULT_API_URL
).replace(/\/+$/, "");

/** Error HTTP tipado que conserva código y cuerpo de la respuesta del servidor. */
export class ApiError extends Error {
	readonly status: number;
	readonly data: unknown;

	/** Prefiere el detalle de DRF y conserva la respuesta para diagnóstico. */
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

/** Lee respuestas vacías, JSON o texto sin asumir un formato único del backend. */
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

/** Obtiene una cookie/token CSRF antes de enviar operaciones que cambian datos. */
async function getCsrfToken(): Promise<string> {
	const response = await fetch(`${API_BASE_URL}/api/usuarios/csrf/`, {
		credentials: "include",
		headers: { Accept: "application/json" },
	});
	const data = await readResponseBody(response);

	if (!response.ok) throw new ApiError(response.status, data);
	if (
		typeof data !== "object"
		|| data === null
		|| !("csrfToken" in data)
		|| typeof data.csrfToken !== "string"
		|| !data.csrfToken
	) {
		throw new Error("La API no devolvió un token CSRF válido.");
	}
	return data.csrfToken;
}

/**
 * Cliente HTTP común: envía cookies de sesión, CSRF y JSON, y convierte
 * respuestas no exitosas en ApiError para que la interfaz pueda mostrarlas.
 */
export async function apiRequest<T>(
	path: string,
	options: RequestInit = {},
): Promise<T> {
	const normalizedPath = path.startsWith("/") ? path : `/${path}`;
	const headers = new Headers(options.headers);
	const method = (options.method || "GET").toUpperCase();
	if (!headers.has("Accept")) headers.set("Accept", "application/json");
	if (
		typeof options.body === "string"
		&& !headers.has("Content-Type")
	) {
		headers.set("Content-Type", "application/json");
	}
	if (!["GET", "HEAD", "OPTIONS", "TRACE"].includes(method)) {
		headers.set("X-CSRFToken", await getCsrfToken());
	}

	const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
		...options,
		credentials: options.credentials ?? "include",
		headers,
	});
	const data = await readResponseBody(response);

	if (!response.ok) throw new ApiError(response.status, data);
	return data as T;
}
