/** Convierte enlaces públicos de YouTube y Google Drive a sus reproductores embebidos. */
export function toEmbedUrl(url: string, startTime?: number): string {
	try {
		const parsed = new URL(url);
		if (parsed.hostname.includes("youtube.com")) {
			const videoId = parsed.searchParams.get("v") || parsed.pathname.match(/^\/embed\/([^/]+)/)?.[1] || "";
			if (!videoId) return url;
			const embedUrl = new URL(`https://www.youtube.com/embed/${videoId}`);
			if (startTime !== undefined) embedUrl.searchParams.set("start", String(Math.floor(startTime)));
			return embedUrl.toString();
		}
		if (parsed.hostname === "youtu.be") {
			const embedUrl = new URL(`https://www.youtube.com/embed/${parsed.pathname.slice(1)}`);
			if (startTime !== undefined) embedUrl.searchParams.set("start", String(Math.floor(startTime)));
			return embedUrl.toString();
		}
		if (parsed.hostname === "drive.google.com" || parsed.hostname === "www.drive.google.com") {
			const fileId = parsed.pathname.match(/^\/file\/d\/([^/]+)/)?.[1] || parsed.searchParams.get("id") || "";
			if (/^[A-Za-z0-9_-]+$/.test(fileId)) {
				return `https://drive.google.com/file/d/${fileId}/preview`;
			}
		}
	} catch { return url; }
	return url;
}
