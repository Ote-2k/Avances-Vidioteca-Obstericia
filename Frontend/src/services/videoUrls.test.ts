import { getVideoEmbedProvider, getYouTubeVideoId, supportsTimedPopups, toEmbedUrl } from "./videoUrls";

describe("toEmbedUrl", () => {
	it("converts YouTube watch URLs to embed URLs and preserves start time", () => {
		expect(toEmbedUrl("https://www.youtube.com/watch?v=video123", 12.8))
			.toBe("https://www.youtube.com/embed/video123?start=12");
		expect(getVideoEmbedProvider("https://youtu.be/video123")).toBe("youtube");
	});

	it("returns no provider for invalid URLs", () => {
		expect(getYouTubeVideoId("not a URL")).toBe("");
		expect(getVideoEmbedProvider("not a URL")).toBeNull();
	});

	it("converts shared Google Drive file URLs to preview URLs", () => {
		const sharedUrl = "https://drive.google.com/file/d/file_123-abc/view?usp=sharing";
		expect(toEmbedUrl(sharedUrl))
			.toBe("https://drive.google.com/file/d/file_123-abc/preview");
		expect(getVideoEmbedProvider(sharedUrl)).toBe("drive");
		expect(supportsTimedPopups(sharedUrl)).toBe(false);
	});

	it("converts Google Drive open links that carry the file ID as a query parameter", () => {
		const sharedUrl = "https://drive.google.com/open?id=file_123-abc";
		expect(toEmbedUrl(sharedUrl))
			.toBe("https://drive.google.com/file/d/file_123-abc/preview");
		expect(getVideoEmbedProvider(sharedUrl)).toBe("drive");
	});

	it("allows timed pop-ups for supported players and direct video URLs", () => {
		expect(supportsTimedPopups("https://www.youtube.com/watch?v=video123")).toBe(true);
		expect(supportsTimedPopups("https://cdn.example.com/video.mp4")).toBe(true);
	});

	it("leaves non-file Drive links unchanged", () => {
		const folderUrl = "https://drive.google.com/drive/folders/folder123";
		expect(toEmbedUrl(folderUrl)).toBe(folderUrl);
	});
});
