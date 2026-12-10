/** Dominios institucionales admitidos para el autorregistro de estudiantes. */
export const STUDENT_EMAIL_DOMAINS = ["ucen.cl", "alumnos.ucentral.cl", "ucentral.cl"] as const;

/** Mensaje único compartido entre la validación y los formularios de acceso. */
export const STUDENT_EMAIL_DOMAIN_ERROR =
	"Usa un correo terminado en @ucen.cl, @alumnos.ucentral.cl o @ucentral.cl.";

/** Normaliza y comprueba el dominio del correo sin validar credenciales. */
export function isAllowedStudentEmail(email: string | null | undefined): boolean {
	const normalizedEmail = email?.trim().toLowerCase() || "";
	const separator = normalizedEmail.lastIndexOf("@");
	if (separator < 1) return false;
	const domain = normalizedEmail.slice(separator + 1);
	return STUDENT_EMAIL_DOMAINS.some((allowedDomain) => domain === allowedDomain);
}
