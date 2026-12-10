/** Representa una marca horaria encontrada en una descripción. */
export interface VideoTimestampReference {
	label: string;
	seconds: number;
}

/** Convierte mm:ss o hh:mm:ss en segundos para el reproductor. */
export function parseVideoTimestamp(label: string): number {
	const parts = label.split(":").map(Number);
	return parts.length === 3
		? parts[0] * 3600 + parts[1] * 60 + parts[2]
		: parts[0] * 60 + parts[1];
}

/** Extrae todas las marcas de tiempo entre corchetes de una descripción. */
export function findDescriptionTimestamps(description: string): VideoTimestampReference[] {
	const tokenPattern = /\[(\d+:[0-5]\d(?::[0-5]\d)?)\]|\[\[([^\]\n]+)\]\]/g;
	const timestamps: VideoTimestampReference[] = [];
	let match: RegExpExecArray | null;
	while ((match = tokenPattern.exec(description))) {
		if (match[1]) timestamps.push({ label: match[1], seconds: parseVideoTimestamp(match[1]) });
	}
	return timestamps;
}
