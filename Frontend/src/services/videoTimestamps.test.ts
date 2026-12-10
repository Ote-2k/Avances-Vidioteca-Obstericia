import { findDescriptionTimestamps, parseVideoTimestamp } from "./videoTimestamps";

describe("video timestamps", () => {
	it("convierte formatos de minutos y horas a segundos", () => {
		expect(parseVideoTimestamp("02:15")).toBe(135);
		expect(parseVideoTimestamp("01:02:03")).toBe(3723);
	});

	it("extrae marcas temporales e ignora tokens de materiales", () => {
		expect(findDescriptionTimestamps("Inicio [00:30], repaso [1:02:03] y [[Guía prenatal]]")).toEqual([
			{ label: "00:30", seconds: 30 },
			{ label: "1:02:03", seconds: 3723 }
		]);
	});
});
