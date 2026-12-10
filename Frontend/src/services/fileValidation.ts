/** Límites aplicados antes de enviar archivos al backend. */
export const MAX_DOCUMENT_SIZE = 25 * 1024 * 1024;
export const MAX_ORIGINAL_VIDEO_SIZE = 250 * 1024 * 1024;
export const MAX_CONVERTED_VIDEO_SIZE = 300 * 1024 * 1024;

/** Tipo esperado por extensión; la API verifica además el contenido real. */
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

/** Valida extensión y MIME declarado para dar feedback antes de subir. */
export function validateDocumentFile(file: File): string {
	if (file.size > MAX_DOCUMENT_SIZE) throw new Error("El documento supera el límite de 25 MB.");
	const extension = file.name.split(".").pop()?.toLowerCase() || "";
	const expectedType = TYPE_BY_EXTENSION[extension];
	if (!expectedType) {
		throw new Error("Formato no permitido. Usa PDF, Office, texto, PNG o JPEG.");
	}
	if (file.type && file.type !== "application/octet-stream" && file.type !== expectedType) {
		throw new Error("El tipo del archivo no coincide con su extensión.");
	}
	return extension.toUpperCase() || "Archivo";
}

const COMMON_VIDEO_EXTENSIONS = new Set([
	"mp4", "webm", "mov", "avi", "mkv", "m4v", "mpeg", "mpg", "ogv", "3gp"
]);

/** Rechaza archivos evidentemente ajenos al video antes de generar miniaturas. */
export function validateVideoSourceFile(file: File): void {
	if (file.size > MAX_ORIGINAL_VIDEO_SIZE) {
		throw new Error("El video original supera el límite de 250 MB.");
	}
	const extension = file.name.split(".").pop()?.toLowerCase() || "";
	const hasVideoMime = file.type.startsWith("video/");
	const hasGenericMime = !file.type || file.type === "application/octet-stream";
	if ((!hasVideoMime && !hasGenericMime) || (!hasVideoMime && !COMMON_VIDEO_EXTENSIONS.has(extension))) {
		throw new Error("Selecciona un archivo de video compatible.");
	}
}

/** Rechaza una conversión que exceda el tamaño que recibe la API. */
export function validateConvertedVideoSize(size: number): void {
	if (size > MAX_CONVERTED_VIDEO_SIZE) {
		throw new Error("El video WebM convertido supera el límite de 300 MB.");
	}
}
