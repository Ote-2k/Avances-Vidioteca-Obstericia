export interface VideoTimestampReference {
	label: string;
	seconds: number;
}

export function parseVideoTimestamp(label: string): number {
	const parts = label.split(":").map(Number);
	return parts.length === 3
		? parts[0] * 3600 + parts[1] * 60 + parts[2]
		: parts[0] * 60 + parts[1];
}

export function findDescriptionTimestamps(description: string): VideoTimestampReference[] {
	const tokenPattern = /\[(\d+:[0-5]\d(?::[0-5]\d)?)\]|\[\[([^\]\n]+)\]\]/g;
	const timestamps: VideoTimestampReference[] = [];
	let match: RegExpExecArray | null;
	while ((match = tokenPattern.exec(description))) {
		if (match[1]) timestamps.push({ label: match[1], seconds: parseVideoTimestamp(match[1]) });
	}
	return timestamps;
}
