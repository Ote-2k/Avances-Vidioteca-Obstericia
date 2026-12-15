/** Convierte errores DRF y respuestas de proxy en mensajes útiles para la interfaz. */
export function formatApiErrorMessage(status: number, data: unknown): string {
	if (typeof data === "string" && data.trim() && !data.trimStart().startsWith("<")) {
		return data.trim();
	}

	if (typeof data === "object" && data !== null) {
		if ("detail" in data && typeof data.detail === "string") return data.detail;

		const messages = Object.entries(data).flatMap(([field, value]) => {
			const fieldMessages = typeof value === "string"
				? [value]
				: Array.isArray(value)
					? value.filter((message): message is string => typeof message === "string")
					: [];
			const prefix = field === "non_field_errors" ? "" : `${field}: `;
			return fieldMessages.map((message) => `${prefix}${message}`);
		});
		if (messages.length) return messages.join(" ");
	}

	return `La solicitud a la API falló (${status}).`;
}

/** Rechaza respuestas 2xx de Vercel que sean HTML/texto en lugar de JSON de la API. */
export function assertApiSuccessPayload(status: number, data: unknown): void {
	if (status !== 204 && (data === undefined || data === null || typeof data === "string")) {
		throw new Error(`La API devolvió una respuesta inesperada (${status}); se esperaba JSON.`);
	}
}
