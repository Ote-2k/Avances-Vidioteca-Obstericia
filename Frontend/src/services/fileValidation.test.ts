import {
	MAX_DOCUMENT_SIZE,
	MAX_ORIGINAL_VIDEO_SIZE,
	MAX_CONVERTED_VIDEO_SIZE,
	validateDocumentFile,
	validateConvertedVideoSize,
	validateVideoSourceFile
} from "./fileValidation";

describe("validateDocumentFile", () => {
	it("acepta documentos permitidos cuyo MIME coincide con la extensión", () => {
		expect(validateDocumentFile(new File(["%PDF-1.7"], "apuntes.pdf", { type: "application/pdf" }))).toBe("PDF");
		expect(validateDocumentFile(new File(["texto"], "apuntes.txt", { type: "text/plain" }))).toBe("TXT");
	});

	it("rechaza extensiones no admitidas y MIME incompatible", () => {
		expect(() => validateDocumentFile(new File(["contenido"], "programa.exe", { type: "application/pdf" })))
			.toThrow("Formato no permitido.");
		expect(() => validateDocumentFile(new File(["contenido"], "imagen.pdf", { type: "image/png" })))
			.toThrow("El tipo del archivo no coincide con su extensión.");
	});

	it("rechaza documentos que superan los 25 MB", () => {
		const file = new File(["texto"], "apuntes.txt", { type: "text/plain" });
		Object.defineProperty(file, "size", { value: MAX_DOCUMENT_SIZE + 1 });

		expect(() => validateDocumentFile(file)).toThrow("El documento supera el límite de 25 MB.");
	});
});

describe("validateVideoSourceFile", () => {
	it("acepta videos comunes y rechaza tipos ajenos a video", () => {
		expect(() => validateVideoSourceFile(new File(["video"], "clase.mp4", { type: "video/mp4" })))
			.not.toThrow();
		expect(() => validateVideoSourceFile(new File(["imagen"], "imagen.png", { type: "image/png" })))
			.toThrow("Selecciona un archivo de video compatible.");
	});

	it("rechaza un archivo que supera el límite original sin asignar memoria de ese tamaño", () => {
		const file = new File(["video"], "clase.mp4", { type: "video/mp4" });
		Object.defineProperty(file, "size", { value: MAX_ORIGINAL_VIDEO_SIZE + 1 });

		expect(() => validateVideoSourceFile(file))
			.toThrow("El video original supera el límite de 250 MB.");
	});

	it("limita el WebM convertido al tamaño que acepta la API", () => {
		expect(() => validateConvertedVideoSize(MAX_CONVERTED_VIDEO_SIZE)).not.toThrow();
		expect(() => validateConvertedVideoSize(MAX_CONVERTED_VIDEO_SIZE + 1))
			.toThrow("El video WebM convertido supera el límite de 300 MB.");
	});
});
