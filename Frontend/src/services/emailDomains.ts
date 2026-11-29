export const STUDENT_EMAIL_DOMAINS = ["ucen.cl", "alumnos.ucentral.cl", "ucentral.cl"] as const;

export const STUDENT_EMAIL_DOMAIN_ERROR =
	"Usa un correo terminado en @ucen.cl, @alumnos.ucentral.cl o @ucentral.cl.";

export function isAllowedStudentEmail(email: string | null | undefined): boolean {
	const normalizedEmail = email?.trim().toLowerCase() || "";
	const separator = normalizedEmail.lastIndexOf("@");
	if (separator < 1) return false;
	const domain = normalizedEmail.slice(separator + 1);
	return STUDENT_EMAIL_DOMAINS.some((allowedDomain) => domain === allowedDomain);
}
