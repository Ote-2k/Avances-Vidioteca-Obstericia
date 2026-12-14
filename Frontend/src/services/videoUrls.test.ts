import { toEmbedUrl } from "./videoUrls";

describe("toEmbedUrl", () => {
	it("converts YouTube watch URLs to embed URLs and preserves start time", () => {
		expect(toEmbedUrl("https://www.youtube.com/watch?v=video123", 12.8))
			.toBe("https://www.youtube.com/embed/video123?start=12");
	});

	it("converts shared Google Drive file URLs to preview URLs", () => {
		expect(toEmbedUrl("https://drive.google.com/file/d/file_123-abc/view?usp=sharing"))
			.toBe("https://drive.google.com/file/d/file_123-abc/preview");
	});

	it("converts Google Drive open links that carry the file ID as a query parameter", () => {
		expect(toEmbedUrl("https://drive.google.com/open?id=file_123-abc"))
			.toBe("https://drive.google.com/file/d/file_123-abc/preview");
	});

	it("leaves non-file Drive links unchanged", () => {
		const folderUrl = "https://drive.google.com/drive/folders/folder123";
		expect(toEmbedUrl(folderUrl)).toBe(folderUrl);
	});
});
