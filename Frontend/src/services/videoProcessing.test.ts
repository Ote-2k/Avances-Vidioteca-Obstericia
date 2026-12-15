import { waitFor } from "@testing-library/react";
import { transcodeVideo } from "./videoProcessing";

let mockRejectExec: ((reason: Error) => void) | undefined;
const mockFfmpeg = {
	loaded: false,
	load: jest.fn(),
	on: jest.fn(),
	off: jest.fn(),
	writeFile: jest.fn(),
	exec: jest.fn(),
	readFile: jest.fn(),
	deleteFile: jest.fn(),
	terminate: jest.fn()
};

jest.mock("@ffmpeg/ffmpeg", () => ({
	FFmpeg: jest.fn().mockImplementation(() => mockFfmpeg)
}));
jest.mock("@ffmpeg/util", () => ({
	fetchFile: jest.fn().mockResolvedValue(new Uint8Array([1]))
}));
jest.mock("@ffmpeg/core?url", () => "core-url", { virtual: true });
jest.mock("@ffmpeg/core/wasm?url", () => "wasm-url", { virtual: true });

describe("transcodeVideo cancellation", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		mockRejectExec = undefined;
		mockFfmpeg.loaded = false;
		mockFfmpeg.load.mockImplementation(async () => {
			mockFfmpeg.loaded = true;
			return true;
		});
		mockFfmpeg.writeFile.mockResolvedValue(true);
		mockFfmpeg.exec.mockImplementation(() => new Promise((_resolve, reject) => {
			mockRejectExec = reject;
		}));
		mockFfmpeg.readFile.mockResolvedValue(new Uint8Array([1]));
		mockFfmpeg.deleteFile.mockResolvedValue(true);
		mockFfmpeg.terminate.mockImplementation(() => {
			mockFfmpeg.loaded = false;
			mockRejectExec?.(new Error("called FFmpeg.terminate()"));
		});
	});

	it("terminates FFmpeg and rejects with AbortError when its signal is aborted", async () => {
		const controller = new AbortController();
		const file = new File(["video"], "recording.mp4", { type: "video/mp4" });
		const conversion = transcodeVideo(file, undefined, controller.signal);

		await waitFor(() => expect(mockFfmpeg.exec).toHaveBeenCalled());
		controller.abort();

		await expect(conversion).rejects.toMatchObject({ name: "AbortError" });
		expect(mockFfmpeg.terminate).toHaveBeenCalledTimes(1);
		expect(mockFfmpeg.readFile).not.toHaveBeenCalled();

		mockFfmpeg.exec.mockResolvedValue(0);
		await expect(transcodeVideo(file)).resolves.toBeInstanceOf(Blob);
		expect(mockFfmpeg.load).toHaveBeenCalledTimes(2);
	});

	it("does not initialize FFmpeg when already aborted", async () => {
		const controller = new AbortController();
		controller.abort();
		const file = new File(["video"], "recording.mp4", { type: "video/mp4" });

		await expect(transcodeVideo(file, undefined, controller.signal))
			.rejects.toMatchObject({ name: "AbortError" });
		expect(mockFfmpeg.load).not.toHaveBeenCalled();
	});
});
