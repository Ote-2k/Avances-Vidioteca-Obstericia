/** Convierte enlaces públicos de YouTube y Google Drive a sus reproductores embebidos. */
export type VideoEmbedProvider = "youtube" | "drive";

export function getYouTubeVideoId(url: string): string {
	try {
		const parsed = new URL(url);
		if (parsed.hostname.includes("youtube.com")) {
			return parsed.searchParams.get("v") || parsed.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1] || "";
		}
		if (parsed.hostname === "youtu.be") {
			return parsed.pathname.slice(1).split("/")[0] || "";
		}
	} catch { return ""; }
	return "";
}

export function getVideoEmbedProvider(url: string): VideoEmbedProvider | null {
	try {
		const parsed = new URL(url);
		if (getYouTubeVideoId(url)) return "youtube";
		if (parsed.hostname === "drive.google.com" || parsed.hostname === "www.drive.google.com") {
			const fileId = parsed.pathname.match(/^\/file\/d\/([^/]+)/)?.[1] || parsed.searchParams.get("id") || "";
			if (/^[A-Za-z0-9_-]+$/.test(fileId)) return "drive";
		}
	} catch { return null; }
	return null;
}

export function supportsTimedPopups(url: string): boolean {
	return getVideoEmbedProvider(url) !== "drive";
}

export function toEmbedUrl(url: string, startTime?: number): string {
	const youtubeVideoId = getYouTubeVideoId(url);
	if (youtubeVideoId) {
		const embedUrl = new URL(`https://www.youtube.com/embed/${youtubeVideoId}`);
		if (startTime !== undefined) embedUrl.searchParams.set("start", String(Math.floor(startTime)));
		return embedUrl.toString();
	}

	if (getVideoEmbedProvider(url) === "drive") {
		const parsed = new URL(url);
		const fileId = parsed.pathname.match(/^\/file\/d\/([^/]+)/)?.[1] || parsed.searchParams.get("id") || "";
		return `https://drive.google.com/file/d/${fileId}/preview`;
	}

	return url;
}
