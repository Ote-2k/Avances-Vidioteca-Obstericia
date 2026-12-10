/** Debe coincidir con el límite de subida validado por el backend. */
const MAX_DOCUMENT_SIZE = 25 * 1024 * 1024;

/** MIME types permitidos para documentos y material de apoyo. */
const ALLOWED_DOCUMENT_TYPES = new Set([
	"application/pdf",
	"application/msword",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"application/vnd.ms-powerpoint",
	"application/vnd.openxmlformats-officedocument.presentationml.presentation",
	"application/vnd.ms-excel",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	"text/plain",
	"image/png",
	"image/jpeg"
]);

/** Alternativa cuando el navegador no entrega un MIME type fiable. */
const TYPE_BY_EXTENSION: Record<string, string> = {
	pdf: "application/pdf",
	doc: "application/msword",
	docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	ppt: "application/vnd.ms-powerpoint",
	pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
	xls: "application/vnd.ms-excel",
	xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	txt: "text/plain",
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg"
};

/** Valida tamaño y formato antes de subir; devuelve una etiqueta de formato. */
export function validateDocumentFile(file: File): string {
	if (file.size > MAX_DOCUMENT_SIZE) throw new Error("El documento supera el límite de 25 MB.");
	const extension = file.name.split(".").pop()?.toLowerCase() || "";
	const contentType = ALLOWED_DOCUMENT_TYPES.has(file.type) ? file.type : TYPE_BY_EXTENSION[extension];
	if (!contentType || !ALLOWED_DOCUMENT_TYPES.has(contentType)) {
		throw new Error("Formato no permitido. Usa PDF, Office, texto, PNG o JPEG.");
	}
	return extension.toUpperCase() || "Archivo";
}
