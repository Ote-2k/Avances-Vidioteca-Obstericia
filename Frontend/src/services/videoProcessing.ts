/**
 * Procesamiento de videos en el navegador antes de subirlos al backend.
 *
 * FFmpeg.wasm convierte los videos en el navegador antes de guardarlos en
 * R2 mediante la API de Django.
 */
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile } from "@ffmpeg/util";
import {
	validateConvertedVideoSize,
	validateVideoSourceFile
} from "./fileValidation";
import coreURL from "@ffmpeg/core?url";
import wasmURL from "@ffmpeg/core/wasm?url";

let ffmpegPromise: Promise<FFmpeg> | null = null;
let ffmpegInstance: FFmpeg | null = null;

function createAbortError(): DOMException {
	return new DOMException("El procesamiento del video fue cancelado.", "AbortError");
}

function terminateFFmpeg(instance?: FFmpeg): void {
	const ffmpeg = instance || ffmpegInstance;
	if (!ffmpeg) return;
	if (ffmpegInstance === ffmpeg) {
		ffmpegInstance = null;
		ffmpegPromise = null;
	}
	ffmpeg.terminate();
}

/**
 * Genera una miniatura JPEG de un archivo local o URL reproducible.
 * YouTube usa su miniatura pública porque el navegador no permite capturar
 * un iframe de otro origen en un canvas.
 */
export async function generateVideoThumbnail(source: Blob | string, signal?: AbortSignal): Promise<string> {
	if (signal?.aborted) throw createAbortError();
	if (typeof source === "string") {
		try {
			const url = new URL(source);
			const youtubeId = url.hostname === "youtu.be"
				? url.pathname.slice(1)
				: url.hostname.endsWith("youtube.com") ? url.searchParams.get("v") : null;
			if (youtubeId) return `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
		} catch {
			throw new Error("La URL del video no es válida.");
		}
	}

	const objectUrl = source instanceof Blob ? URL.createObjectURL(source) : "";
	const video = document.createElement("video");
	video.preload = "metadata";
	video.muted = true;
	video.playsInline = true;
	if (!objectUrl) video.crossOrigin = "anonymous";
	video.src = objectUrl || source as string;
	try {
		await new Promise<void>((resolve, reject) => {
			const timeout = window.setTimeout(() => {
				cleanup();
				reject(new Error("No se pudo cargar el video para generar la miniatura."));
			}, 15000);
			/** Retira listeners y timeout en todos los caminos de finalización. */
			const cleanup = () => {
				window.clearTimeout(timeout);
				video.removeEventListener("loadedmetadata", onMetadata);
				video.removeEventListener("loadeddata", onLoadedData);
				video.removeEventListener("seeked", onSeeked);
				video.removeEventListener("error", onError);
				signal?.removeEventListener("abort", onAbort);
			};
			/** Rechaza cargas con errores de decodificación del navegador. */
			const onError = () => {
				cleanup();
				reject(new Error("No se pudo leer el video para generar la miniatura. Sube un archivo de video compatible."));
			};
			const onAbort = () => {
				cleanup();
				reject(createAbortError());
			};
			/** Completa la espera cuando el video alcanza el cuadro solicitado. */
			const onSeeked = () => {
				cleanup();
				resolve();
			};
			/** Usa el primer cuadro disponible cuando no hay duración aprovechable. */
			const onLoadedData = () => {
				cleanup();
				resolve();
			};
			/** Busca un cuadro cercano al inicio después de conocer la duración. */
			const onMetadata = () => {
				const captureAt = Number.isFinite(video.duration) && video.duration > 0.5
					? Math.min(1, video.duration / 2)
					: 0;
				if (captureAt === 0) {
					if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) onLoadedData();
					else video.addEventListener("loadeddata", onLoadedData);
				} else {
					video.currentTime = captureAt;
				}
			};
			video.addEventListener("loadedmetadata", onMetadata);
			video.addEventListener("seeked", onSeeked);
			video.addEventListener("error", onError);
			signal?.addEventListener("abort", onAbort, { once: true });
			if (signal?.aborted) {
				onAbort();
				return;
			}
			video.load();
		});
		if (signal?.aborted) throw createAbortError();
		const canvas = document.createElement("canvas");
		canvas.width = 480;
		canvas.height = 270;
		const context = canvas.getContext("2d");
		if (!context || !video.videoWidth || !video.videoHeight) throw new Error("No se pudo generar la miniatura del video.");
		const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
		const width = video.videoWidth * scale;
		const height = video.videoHeight * scale;
		context.drawImage(video, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
		try {
			return canvas.toDataURL("image/jpeg", 0.78);
		} catch {
			throw new Error("El video externo no permite generar una miniatura. Sube el archivo de video para continuar.");
		}
	} catch (error) {
		if (signal?.aborted) throw createAbortError();
		if (source instanceof Blob) return await generateVideoThumbnailWithFFmpeg(source, signal);
		throw error;
	} finally {
		video.removeAttribute("src");
		video.load();
		if (objectUrl) URL.revokeObjectURL(objectUrl);
	}
}

/** Alternativa FFmpeg para archivos locales que el navegador no pudo capturar. */
async function generateVideoThumbnailWithFFmpeg(source: Blob, signal?: AbortSignal): Promise<string> {
	if (signal?.aborted) throw createAbortError();
	let ffmpeg: FFmpeg | null = null;
	const handleAbort = () => terminateFFmpeg(ffmpeg || undefined);
	signal?.addEventListener("abort", handleAbort, { once: true });
	if (signal?.aborted) handleAbort();
	const inputName = `thumbnail-${crypto.randomUUID()}`;
	const outputName = `thumbnail-${crypto.randomUUID()}.jpg`;
	try {
		ffmpeg = await getFFmpeg();
		if (signal?.aborted) throw createAbortError();
		await ffmpeg.writeFile(inputName, await fetchFile(source));
		const result = await ffmpeg.exec([
			"-ss", "0",
			"-i", inputName,
			"-frames:v", "1",
			"-vf", "scale=480:270:force_original_aspect_ratio=increase,crop=480:270",
			"-an",
			outputName
		]);
		if (signal?.aborted) throw createAbortError();
		if (result !== 0) throw new Error("FFmpeg no pudo generar la miniatura del video.");
		const image = await ffmpeg.readFile(outputName);
		if (signal?.aborted) throw createAbortError();
		const bytes = typeof image === "string" ? new TextEncoder().encode(image) : Uint8Array.from(image);
		let binary = "";
		for (const byte of bytes) binary += String.fromCharCode(byte);
		return `data:image/jpeg;base64,${btoa(binary)}`;
	} catch (error) {
		if (signal?.aborted) throw createAbortError();
		throw error;
	} finally {
		signal?.removeEventListener("abort", handleAbort);
		if (ffmpeg) {
			await Promise.all([inputName, outputName].map((name) => ffmpeg?.deleteFile(name).catch(() => {})));
		}
	}
}

/** Inicializa FFmpeg una sola vez; permite reintentar si la carga falla. */
async function getFFmpeg(): Promise<FFmpeg> {
	if (!ffmpegPromise) {
		const ffmpeg = new FFmpeg();
		ffmpegInstance = ffmpeg;
		ffmpegPromise = ffmpeg.load({ coreURL, wasmURL })
			.then(() => ffmpeg)
			.catch((error: unknown) => {
				if (ffmpegInstance === ffmpeg) {
					ffmpegInstance = null;
					ffmpegPromise = null;
				}
				throw error;
			});
	}
	return ffmpegPromise;
}

/**
 * Convierte un video a WebM en el navegador para subirlo al backend.
 * Informa progreso, conserva una cola breve de logs para errores y elimina
 * archivos temporales al finalizar.
 */
export async function transcodeVideo(
	file: File,
	onProgress?: (progress: number) => void,
	signal?: AbortSignal
): Promise<Blob> {
	validateVideoSourceFile(file);
	if (signal?.aborted) throw createAbortError();
	onProgress?.(0);
	let ffmpeg: FFmpeg | null = null;
	const handleAbort = () => terminateFFmpeg(ffmpeg || undefined);
	signal?.addEventListener("abort", handleAbort, { once: true });
	if (signal?.aborted) handleAbort();
	const inputName = `input-${crypto.randomUUID()}.${file.name.split(".").pop() || "video"}`;
	const outputName = `output-${crypto.randomUUID()}.webm`;
	/** Limita el progreso expuesto a un porcentaje entero entre 0 y 100. */
	const handleProgress = ({ progress }: { progress: number }) => {
		if (!signal?.aborted) onProgress?.(Math.min(100, Math.max(0, Math.round(progress * 100))));
	};
	const ffmpegLogs: string[] = [];
	/** Conserva solo los últimos mensajes para diagnosticar fallos de conversión. */
	const handleLog = ({ message }: { message: string }) => {
		ffmpegLogs.push(message);
		if (ffmpegLogs.length > 20) ffmpegLogs.shift();
	};
	try {
		ffmpeg = await getFFmpeg();
		if (signal?.aborted) throw createAbortError();
		ffmpeg.on("progress", handleProgress);
		ffmpeg.on("log", handleLog);
		await ffmpeg.writeFile(inputName, await fetchFile(file));
		let result: number;
		try {
			result = await ffmpeg.exec([
				"-threads", "1",
				"-i", inputName,
				"-c:v", "libvpx",
				"-crf", "30",
				"-b:v", "0",
				"-deadline", "realtime",
				"-cpu-used", "4",
				"-pix_fmt", "yuv420p",
				"-c:a", "libvorbis",
				"-q:a", "4",
				"-threads", "1",
				outputName
			]);
		} catch (error) {
			if (signal?.aborted) throw createAbortError();
			console.error("Falló la conversión WebM. Salida de FFmpeg:", ffmpegLogs.slice(-8));
			const message = error && typeof error === "object" && "message" in error && typeof error.message === "string"
				? error.message
				: String(error);
			throw new Error(message);
		}
		if (result !== 0) {
			console.error("FFmpeg no pudo convertir el archivo a WebM:", ffmpegLogs.slice(-5));
			throw new Error("FFmpeg no pudo convertir el archivo a WebM.");
		}
		if (signal?.aborted) throw createAbortError();
		const output = await ffmpeg.readFile(outputName);
		if (signal?.aborted) throw createAbortError();
		const videoBytes = typeof output === "string" ? new TextEncoder().encode(output) : Uint8Array.from(output);
		const video = new Blob([videoBytes.buffer as ArrayBuffer], { type: "video/webm" });
		validateConvertedVideoSize(video.size);
		return video;
	} catch (error) {
		if (signal?.aborted) throw createAbortError();
		throw error;
	} finally {
		signal?.removeEventListener("abort", handleAbort);
		if (ffmpeg) {
			await Promise.all([inputName, outputName].map((name) => ffmpeg?.deleteFile(name).catch(() => {})));
			ffmpeg.off("progress", handleProgress);
			ffmpeg.off("log", handleLog);
		}
	}
}
