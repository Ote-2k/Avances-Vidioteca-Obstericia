import { isAllowedStudentEmail } from "./emailDomains";

describe("isAllowedStudentEmail", () => {
	it("acepta dominios institucionales ignorando espacios y mayúsculas", () => {
		expect(isAllowedStudentEmail("  ALUMNA@UCEN.CL ")).toBe(true);
		expect(isAllowedStudentEmail("alumno@alumnos.ucentral.cl")).toBe(true);
		expect(isAllowedStudentEmail("persona@ucentral.cl")).toBe(true);
	});

	it("rechaza direcciones incompletas y dominios parecidos no autorizados", () => {
		expect(isAllowedStudentEmail("")).toBe(false);
		expect(isAllowedStudentEmail("sin-arroba")).toBe(false);
		expect(isAllowedStudentEmail("@ucen.cl")).toBe(false);
		expect(isAllowedStudentEmail("persona@ucen.cl.example.com")).toBe(false);
		expect(isAllowedStudentEmail(undefined)).toBe(false);
	});
});
