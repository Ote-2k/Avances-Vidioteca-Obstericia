import { assertApiSuccessPayload, formatApiErrorMessage } from "./apiErrors";

describe("formatApiErrorMessage", () => {
	it("muestra los errores de validación devueltos por Django REST Framework", () => {
		expect(formatApiErrorMessage(400, {
			timestamp: ["El segundo se solapa con otro pop-up."],
			non_field_errors: ["Revisa los datos."]
		})).toBe("timestamp: El segundo se solapa con otro pop-up. Revisa los datos.");
	});

	it("mantiene el detalle del servidor y no muestra páginas HTML de proxy", () => {
		expect(formatApiErrorMessage(403, { detail: "La sesión ha caducado." }))
			.toBe("La sesión ha caducado.");
		expect(formatApiErrorMessage(502, "<html>Bad Gateway</html>"))
			.toBe("La solicitud a la API falló (502).");
	});

	it("detecta respuestas exitosas que no contienen JSON de la API", () => {
		expect(() => assertApiSuccessPayload(200, "<html>Videoteca</html>"))
			.toThrow("La API devolvió una respuesta inesperada (200); se esperaba JSON.");
		expect(() => assertApiSuccessPayload(201, { id: 12 })).not.toThrow();
		expect(() => assertApiSuccessPayload(204, undefined)).not.toThrow();
	});
});
