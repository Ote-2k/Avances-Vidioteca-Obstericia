import type { ReactNode } from "react";
import { parseVideoTimestamp } from "../services/videoTimestamps";

/** Convierte marcas [mm:ss] del texto en controles que buscan el video. */
export function VideoTimestampText({ text, onSeek }: { text: string; onSeek: (seconds: number) => void }) {
	const timestampPattern = /\[(\d+:[0-5]\d(?::[0-5]\d)?)\]/g;
	const content: ReactNode[] = [];
	let lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = timestampPattern.exec(text))) {
		if (match.index > lastIndex) content.push(text.slice(lastIndex, match.index));
		const seconds = parseVideoTimestamp(match[1]);
		content.push(<button className="description-inline-link" type="button" key={`time-${match.index}`} onClick={() => onSeek(seconds)}>{match[1]}</button>);
		lastIndex = timestampPattern.lastIndex;
	}
	if (lastIndex < text.length) content.push(text.slice(lastIndex));
	return <>{content}</>;
}
