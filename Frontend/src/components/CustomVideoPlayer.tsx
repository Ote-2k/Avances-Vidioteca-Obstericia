import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import type { ResourcePopup } from "../types";
import { PopupTimelineMarkers } from "./PopupTimelineMarkers";

/** Contracto entre el reproductor y su página contenedora. */
interface CustomVideoPlayerProps {
	source: string;
	poster?: string;
	/** Inicio del tramo reproducible; normalmente proviene del recorte guardado. */
	minimumTime?: number;
	/** Fin opcional del tramo reproducible. */
	maximumTime?: number;
	/** Pausa externa activada, por ejemplo, mientras se muestra un pop-up. */
	shouldPause?: boolean;
	videoRef: RefObject<HTMLVideoElement | null>;
	/** Notifica a la página la disponibilidad de metadatos del video. */
	onLoadedMetadata: (video: HTMLVideoElement) => void;
	/** Entrega el elemento para sincronizar pop-ups y otros eventos temporales. */
	onTimeUpdate: (video: HTMLVideoElement) => void;
	onSeeking?: () => void;
	onSeeked?: (video: HTMLVideoElement, wasReversing: boolean) => void;
	timelineMarkers?: ResourcePopup[];
	onTimelineMarkerClick?: (popup: ResourcePopup) => void;
	trimSelection?: {
		start: number;
		end: number;
		onStartChange: (time: number) => void;
		onEndChange: (time: number) => void;
	};
	children?: ReactNode;
}

/** Velocidades visibles en el selector del reproductor. */
const playbackSpeeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
/** Límites comunes del zoom para evitar escalas inutilizables. */
const minimumZoom = 1;
const maximumZoom = 4;

/**
 * Reproductor con búsqueda, cuadro a cuadro, retroceso simulado, zoom,
 * pantalla completa y controles de recorte accesibles por ratón y teclado.
 */
export function CustomVideoPlayer({ source, poster, minimumTime = 0, maximumTime, shouldPause = false, videoRef, onLoadedMetadata, onTimeUpdate, onSeeking, onSeeked, timelineMarkers = [], onTimelineMarkerClick, trimSelection, children }: CustomVideoPlayerProps) {
	const playerRef = useRef<HTMLDivElement | null>(null);
	const frameDuration = useRef(1 / 30);
	const onTimeUpdateRef = useRef(onTimeUpdate);
	const keyboardHandlerRef = useRef<(event: KeyboardEvent) => void>(() => {});
	const wheelHandlerRef = useRef<(event: WheelEvent) => void>(() => {});
	const controlsHideTimeout = useRef<number | null>(null);
	const zoomRef = useRef({ scale: 1, x: 0, y: 0 });
	const zoomControlsOpenRef = useRef(false);
	const dragRef = useRef<{ pointerId: number; startX: number; startY: number; startOffsetX: number; startOffsetY: number } | null>(null);
	const [duration, setDuration] = useState(0);
	const [currentTime, setCurrentTime] = useState(0);
	const [volume, setVolume] = useState(1);
	const [muted, setMuted] = useState(false);
	const [playing, setPlaying] = useState(false);
	const [reversing, setReversing] = useState(false);
	const [speed, setSpeed] = useState(1);
	const [fullscreen, setFullscreen] = useState(false);
	const [controlsVisible, setControlsVisible] = useState(true);
	const [zoom, setZoom] = useState({ scale: 1, x: 0, y: 0 });
	const [zoomControlsOpen, setZoomControlsOpen] = useState(false);
	const [isDragging, setIsDragging] = useState(false);
	const [error, setError] = useState("");

	useEffect(() => {
		controlsHideTimeout.current = window.setTimeout(() => {
			if (!dragRef.current) setControlsVisible(false);
			controlsHideTimeout.current = null;
		}, 3000);
		return () => {
			if (controlsHideTimeout.current !== null) window.clearTimeout(controlsHideTimeout.current);
		};
	}, []);

	useEffect(() => {
		onTimeUpdateRef.current = onTimeUpdate;
	}, [onTimeUpdate]);

	useEffect(() => {
		// La referencia evita reinstalar el listener cuando cambia el callback.
		const updateFullscreenState = () => setFullscreen(document.fullscreenElement === playerRef.current);
		document.addEventListener("fullscreenchange", updateFullscreenState);
		return () => document.removeEventListener("fullscreenchange", updateFullscreenState);
	}, []);

	useEffect(() => {
		// El listener global solo delega; la función vigente se guarda en una ref.
		const handleKeyDown = (event: KeyboardEvent) => keyboardHandlerRef.current(event);
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, []);

	useEffect(() => {
		const player = playerRef.current;
		if (!player) return;
		// Se instala como listener nativo para poder cancelar el scroll del navegador.
		const handleWheel = (event: WheelEvent) => wheelHandlerRef.current(event);
		player.addEventListener("wheel", handleWheel, { passive: false });
		return () => player.removeEventListener("wheel", handleWheel);
	}, []);

	useEffect(() => {
		const video = videoRef.current;
		if (!video) return;
		video.playbackRate = speed;
	}, [source, speed, videoRef]);

	useEffect(() => {
		const video = videoRef.current;
		if (!video) return;
		frameDuration.current = 1 / 30;
		if (typeof video.requestVideoFrameCallback !== "function") return;
		let callbackId = 0;
		let previousFrame: { mediaTime: number; presentedFrames: number } | null = null;
		/** Estima el tiempo por cuadro para que el avance cuadro a cuadro respete el video. */
		const measureFrameDuration = (_now: number, metadata: VideoFrameCallbackMetadata) => {
			if (previousFrame) {
				const frameCount = metadata.presentedFrames - previousFrame.presentedFrames;
				const mediaDelta = metadata.mediaTime - previousFrame.mediaTime;
				const measuredDuration = mediaDelta / Math.max(frameCount, 1);
				if (measuredDuration >= 1 / 240 && measuredDuration <= 0.12) frameDuration.current = measuredDuration;
			}
			previousFrame = { mediaTime: metadata.mediaTime, presentedFrames: metadata.presentedFrames };
			callbackId = video.requestVideoFrameCallback(measureFrameDuration);
		};
		callbackId = video.requestVideoFrameCallback(measureFrameDuration);
		return () => video.cancelVideoFrameCallback(callbackId);
	}, [source, videoRef]);

	useEffect(() => {
		if (!shouldPause) return;
		videoRef.current?.pause();
		setReversing(false);
	}, [shouldPause, videoRef]);

	useEffect(() => {
		const video = videoRef.current;
		if (!reversing || !video || !duration) return;
		video.pause();
		setPlaying(false);
		let previousUpdate = performance.now();
		let animationFrame = 0;
		const lowerBound = Math.max(0, Math.min(minimumTime, duration));
		/** Simula reproducción inversa desplazando currentTime con requestAnimationFrame. */
		const updateReversePlayback = (now: number) => {
			const elapsedMs = now - previousUpdate;
			if (elapsedMs >= Math.max(16, frameDuration.current * 1000)) {
				previousUpdate = now;
				const nextTime = Math.max(lowerBound, video.currentTime - (elapsedMs / 1000) * speed);
				video.currentTime = nextTime;
				setCurrentTime(nextTime);
				onTimeUpdateRef.current(video);
				if (nextTime <= lowerBound) {
					setReversing(false);
					return;
				}
			}
			animationFrame = requestAnimationFrame(updateReversePlayback);
		};
		animationFrame = requestAnimationFrame(updateReversePlayback);
		return () => cancelAnimationFrame(animationFrame);
	}, [duration, minimumTime, reversing, source, speed, videoRef]);

	/** Alterna reproducción y cancela el modo inverso antes de avanzar. */
	function togglePlayback() {
		const video = videoRef.current;
		if (!video) return;
		if (reversing) setReversing(false);
		if (video.paused) {
			video.playbackRate = speed;
			void video.play().catch((playError: unknown) => {
				console.error("No se pudo reproducir el video:", playError);
				setError("No se pudo reproducir el video.");
			});
		} else {
			video.pause();
		}
	}

	/** Busca una posición limitada al tramo visible del video. */
	function seekTo(time: number) {
		const video = videoRef.current;
		if (!video || !Number.isFinite(time)) return;
		setReversing(false);
		const targetTime = Math.max(lowerBound, Math.min(upperBound, time));
		video.currentTime = targetTime;
		setCurrentTime(targetTime);
		onTimeUpdateRef.current(video);
	}

	/** Desplaza la posición actual una cantidad relativa de segundos. */
	function seekBy(seconds: number) {
		const video = videoRef.current;
		if (video) seekTo(video.currentTime + seconds);
	}

	/** Pausa y avanza o retrocede exactamente un cuadro estimado. */
	function stepFrame(direction: -1 | 1) {
		const video = videoRef.current;
		if (!video || !displayedDuration) return;
		video.pause();
		setReversing(false);
		setPlaying(false);
		const lowerBound = Math.max(0, Math.min(minimumTime, displayedDuration));
		const upperBound = Math.max(lowerBound, Math.min(maximumTime ?? displayedDuration, displayedDuration));
		seekTo(Math.max(lowerBound, Math.min(upperBound, video.currentTime + direction * frameDuration.current)));
	}

	/** Inicia o detiene el retroceso simulado sin cruzar el límite inferior. */
	function toggleReverse() {
		const video = videoRef.current;
		if (!video || !displayedDuration) return;
		if (reversing) {
			setReversing(false);
			return;
		}
		if (video.currentTime <= Math.max(0, Math.min(minimumTime, displayedDuration))) return;
		video.pause();
		setPlaying(false);
		setError("");
		setReversing(true);
	}

	/** Sincroniza el volumen del elemento de video con el control de rango. */
	function changeVolume(value: string) {
		const nextVolume = Number(value);
		const video = videoRef.current;
		if (!video || !Number.isFinite(nextVolume)) return;
		video.volume = nextVolume;
		if (nextVolume > 0) video.muted = false;
		setVolume(nextVolume);
		setMuted(video.muted);
	}

	/** Alterna el silencio nativo del elemento de video. */
	function toggleMute() {
		const video = videoRef.current;
		if (!video) return;
		video.muted = !video.muted;
		setMuted(video.muted);
	}

	/** Muestra controles y reinicia el temporizador para ocultarlos después. */
	function showControls() {
		setControlsVisible(true);
		if (controlsHideTimeout.current !== null) window.clearTimeout(controlsHideTimeout.current);
		controlsHideTimeout.current = window.setTimeout(() => {
			if (!dragRef.current) setControlsVisible(false);
			controlsHideTimeout.current = null;
		}, 3000);
	}

	/** Oculta controles salvo que el usuario esté arrastrando el video ampliado. */
	function hideControls() {
		if (dragRef.current) return;
		setControlsVisible(false);
		if (controlsHideTimeout.current !== null) window.clearTimeout(controlsHideTimeout.current);
		controlsHideTimeout.current = null;
	}

	/** Usa la rueda para acercar o alejar solo cuando el panel de zoom está activo. */
	function handleZoomWheel(event: WheelEvent) {
		showControls();
		if (!zoomControlsOpenRef.current) return;
		if (event.ctrlKey || event.metaKey || event.deltaY === 0) return;
		if (event.target instanceof Element && event.target.closest(".custom-video-controls")) return;
		event.preventDefault();
		changeZoom(event.deltaY < 0 ? 1 : -1, event.clientX, event.clientY);
	}

	/** Inicia el arrastre del video si el zoom permite desplazamiento. */
	function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
		showControls();
		if (!zoomControlsOpenRef.current || event.target !== videoRef.current || zoomRef.current.scale <= minimumZoom) return;
		event.preventDefault();
		dragRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			startOffsetX: zoomRef.current.x,
			startOffsetY: zoomRef.current.y
		};
		setIsDragging(true);
		event.currentTarget.setPointerCapture(event.pointerId);
	}

	/** Desplaza el video ampliado y limita el movimiento a sus bordes visibles. */
	function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
		showControls();
		const drag = dragRef.current;
		const player = playerRef.current;
		if (!drag || drag.pointerId !== event.pointerId || !player) return;
		event.preventDefault();
		const bounds = player.getBoundingClientRect();
		const maxOffsetX = (bounds.width * (zoomRef.current.scale - 1)) / 2;
		const maxOffsetY = (bounds.height * (zoomRef.current.scale - 1)) / 2;
		const nextZoom = {
			...zoomRef.current,
			x: Math.max(-maxOffsetX, Math.min(maxOffsetX, drag.startOffsetX + event.clientX - drag.startX)),
			y: Math.max(-maxOffsetY, Math.min(maxOffsetY, drag.startOffsetY + event.clientY - drag.startY))
		};
		zoomRef.current = nextZoom;
		setZoom(nextZoom);
	}

	/** Finaliza el arrastre y devuelve el control de puntero al navegador. */
	function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
		const drag = dragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		dragRef.current = null;
		setIsDragging(false);
		if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
		if (playerRef.current?.matches(":hover")) showControls();
		else hideControls();
	}

	/** Cambia la escala alrededor del puntero y recentra al volver al zoom base. */
	function changeZoom(direction: -1 | 1, clientX?: number, clientY?: number) {
		const player = playerRef.current;
		if (!player) return;
		const previousZoom = zoomRef.current;
		const nextScale = Math.max(minimumZoom, Math.min(maximumZoom, previousZoom.scale * (direction > 0 ? 1.15 : 1 / 1.15)));
		if (nextScale === previousZoom.scale) return;
		const bounds = player.getBoundingClientRect();
		const pointerX = clientX === undefined ? 0 : clientX - bounds.left - bounds.width / 2;
		const pointerY = clientY === undefined ? 0 : clientY - bounds.top - bounds.height / 2;
		const scaleRatio = nextScale / previousZoom.scale;
		const maxOffsetX = (bounds.width * (nextScale - 1)) / 2;
		const maxOffsetY = (bounds.height * (nextScale - 1)) / 2;
		const nextZoom = nextScale === minimumZoom
			? { scale: minimumZoom, x: 0, y: 0 }
			: {
				scale: nextScale,
				x: Math.max(-maxOffsetX, Math.min(maxOffsetX, (1 - scaleRatio) * pointerX + scaleRatio * previousZoom.x)),
				y: Math.max(-maxOffsetY, Math.min(maxOffsetY, (1 - scaleRatio) * pointerY + scaleRatio * previousZoom.y))
			};
		zoomRef.current = nextZoom;
		setZoom(nextZoom);
	}

	/** Cambia el estado que habilita rueda y arrastre para el zoom. */
	function toggleZoomControls() {
		const isOpen = !zoomControlsOpenRef.current;
		zoomControlsOpenRef.current = isOpen;
		setZoomControlsOpen(isOpen);
	}

	/** Entra o sale de pantalla completa y presenta errores del navegador. */
	async function toggleFullscreen() {
		const player = playerRef.current;
		if (!player) return;
		try {
			if (document.fullscreenElement === player) {
				await document.exitFullscreen();
			} else {
				await player.requestFullscreen();
			}
		} catch (fullscreenError: unknown) {
			console.error("No se pudo cambiar el modo de pantalla completa:", fullscreenError);
			setError("No se pudo cambiar el modo de pantalla completa.");
		}
	}

	const displayedDuration = Number.isFinite(duration) ? duration : 0;
	const lowerBound = Math.max(0, Math.min(minimumTime, displayedDuration));
	const upperBound = Math.max(lowerBound, Math.min(maximumTime ?? displayedDuration, displayedDuration));
	const segmentDuration = upperBound - lowerBound;
	const relativeCurrentTime = Math.max(0, Math.min(segmentDuration, currentTime - lowerBound));
	const progressDisabled = !displayedDuration || segmentDuration <= 0;
	const trimStart = trimSelection ? Math.max(lowerBound, Math.min(trimSelection.start, upperBound)) : lowerBound;
	const trimEnd = trimSelection ? Math.max(trimStart, Math.min(trimSelection.end, upperBound)) : upperBound;
	const trimStartPosition = segmentDuration > 0 ? ((trimStart - lowerBound) / segmentDuration) * 100 : 0;
	const trimEndPosition = segmentDuration > 0 ? ((trimEnd - lowerBound) / segmentDuration) * 100 : 0;

	/** Convierte la posición del puntero en un tiempo válido para cada extremo. */
	function updateTrimHandleFromPointer(handle: "start" | "end", event: ReactPointerEvent<HTMLButtonElement>) {
		if (!trimSelection || segmentDuration <= 0) return;
		const track = event.currentTarget.parentElement;
		if (!track) return;
		const bounds = track.getBoundingClientRect();
		if (!bounds.width) return;
		const ratio = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
		const value = Math.max(lowerBound, Math.min(upperBound, Math.round((lowerBound + ratio * segmentDuration) * 100) / 100));
		if (handle === "start") trimSelection.onStartChange(Math.min(value, Math.max(lowerBound, trimEnd - 0.1)));
		else trimSelection.onEndChange(Math.max(value, Math.min(upperBound, trimStart + 0.1)));
	}

	/** Permite ajustar el recorte con flechas, Home y End además del ratón. */
	function handleTrimKeyDown(handle: "start" | "end", event: ReactKeyboardEvent<HTMLButtonElement>) {
		if (!trimSelection) return;
		const minimum = handle === "start" ? lowerBound : Math.min(upperBound, trimStart + 0.1);
		const maximum = handle === "start" ? Math.max(lowerBound, trimEnd - 0.1) : upperBound;
		const current = handle === "start" ? trimStart : trimEnd;
		const step = event.shiftKey ? 1 : 0.1;
		let next: number | undefined;
		if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = current - step;
		else if (event.key === "ArrowRight" || event.key === "ArrowUp") next = current + step;
		else if (event.key === "Home") next = minimum;
		else if (event.key === "End") next = maximum;
		if (next === undefined) return;
		event.preventDefault();
		next = Math.max(minimum, Math.min(maximum, Math.round(next * 100) / 100));
		if (handle === "start") trimSelection.onStartChange(next);
		else trimSelection.onEndChange(next);
	}

	useEffect(() => {
		wheelHandlerRef.current = handleZoomWheel;
	});

	/** Mantiene accesos por teclado ligados al reproductor y evita capturar formularios. */
	useEffect(() => {
		keyboardHandlerRef.current = (event: KeyboardEvent) => {
			const player = playerRef.current;
			if (!player || (!player.contains(document.activeElement) && !player.matches(":hover"))) return;
			showControls();
			if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
			if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable='true']")) return;

			const key = event.key.toLowerCase();
			if (!/^[0-9]$/.test(key) && ![" ", ",", ".", "arrowleft", "arrowright", "arrowup", "arrowdown", "h", "j", "k", "l", "m"].includes(key)) return;
			if (event.repeat && key === "k") return;
			event.preventDefault();

			switch (key) {
				case ",":
					stepFrame(-1);
					break;
				case ".":
					stepFrame(1);
					break;
				case "arrowleft":
					seekBy(-5);
					break;
				case "arrowright":
					seekBy(5);
					break;
				case "arrowup":
				case "arrowdown": {
					const video = videoRef.current;
					if (!video) break;
					const currentVolume = video.muted ? 0 : video.volume;
					const adjustment = key === "arrowup" ? 0.05 : -0.05;
					changeVolume(String(Math.round(Math.max(0, Math.min(1, currentVolume + adjustment)) * 100) / 100));
					break;
				}
				case "j":
					seekBy(-10);
					break;
				case "h":
					toggleReverse();
					break;
				case "k":
				case " ":
					togglePlayback();
					break;
				case "l":
					seekBy(10);
					break;
				case "m":
					toggleMute();
					break;
				default:
					seekTo((Number(key) / 10) * displayedDuration);
			}
		};
	});

	return <div className={`player-shell custom-video-player${controlsVisible ? "" : " controls-hidden"}${zoomControlsOpen ? " zoom-mode" : ""}${isDragging ? " is-dragging" : ""}`} ref={playerRef} role="group" tabIndex={0} aria-label="Reproductor de video. Atajos disponibles: coma y punto para fotogramas, flechas para buscar y volumen, H para reversa, J y L para saltar 10 segundos, K o espacio para pausar, M para silenciar y los números para buscar por porcentaje." onPointerMove={handlePointerMove} onPointerDown={handlePointerDown} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} onLostPointerCapture={handlePointerUp} onFocusCapture={showControls} onMouseEnter={showControls} onMouseLeave={hideControls}>
		<video
			ref={videoRef}
			className="resource-player"
			src={source}
			poster={poster}
			style={{ transform: `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.scale})`, transformOrigin: "center center" }}
			aria-label="Reproductor de video"
			playsInline
			onClick={() => { if (!zoomControlsOpenRef.current) togglePlayback(); }}
			onLoadedMetadata={(event) => {
				const video = event.currentTarget;
				setDuration(Number.isFinite(video.duration) ? video.duration : 0);
				onLoadedMetadata(video);
				setCurrentTime(video.currentTime);
				setError("");
			}}
			onTimeUpdate={(event) => {
				const video = event.currentTarget;
				setCurrentTime(video.currentTime);
				onTimeUpdate(video);
			}}
			onSeeking={onSeeking}
			onSeeked={(event) => onSeeked?.(event.currentTarget, reversing)}
			onPlay={() => { setPlaying(true); setError(""); }}
			onPause={() => setPlaying(false)}
			onEnded={() => setPlaying(false)}
		/>
		{children}
		{error && <p className="custom-player-error" role="alert">{error}</p>}
		<div className="custom-video-controls">
			<div className="custom-video-progress-wrap">
				<input
					className="custom-video-progress"
					type="range"
					min="0"
					max={segmentDuration}
					step="0.1"
					value={relativeCurrentTime}
					aria-label="Posición del video"
					aria-valuetext={`${formatVideoTime(relativeCurrentTime)} de ${formatVideoTime(segmentDuration)}`}
					disabled={progressDisabled}
					onChange={(event) => seekTo(lowerBound + Number(event.target.value))}
				/>
				{onTimelineMarkerClick && <PopupTimelineMarkers
					markers={timelineMarkers}
					start={lowerBound}
					duration={segmentDuration}
					className="custom-video-timeline-markers"
					onSelect={onTimelineMarkerClick}
				/>}
			</div>
			{trimSelection && segmentDuration >= 0.1 && <div className="custom-video-trim-selector" role="group" aria-label="Tramo visible del video">
				<div className="custom-video-trim-track" />
				<div className="custom-video-trim-selected" style={{ left: `${trimStartPosition}%`, width: `${trimEndPosition - trimStartPosition}%` }} />
				<button
					className="custom-video-trim-handle"
					type="button"
					role="slider"
					aria-label="Inicio del tramo visible"
					aria-valuemin={lowerBound}
					aria-valuemax={Math.max(lowerBound, trimEnd - 0.1)}
					aria-valuenow={trimStart}
					aria-valuetext={`Inicio: ${formatVideoTime(trimStart)}`}
					title={`Inicio: ${formatVideoTime(trimStart)}`}
					style={{ left: `${trimStartPosition}%` }}
					onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); updateTrimHandleFromPointer("start", event); }}
					onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) updateTrimHandleFromPointer("start", event); }}
					onKeyDown={(event) => handleTrimKeyDown("start", event)}
				/>
				<button
					className="custom-video-trim-handle"
					type="button"
					role="slider"
					aria-label="Fin del tramo visible"
					aria-valuemin={Math.min(upperBound, trimStart + 0.1)}
					aria-valuemax={upperBound}
					aria-valuenow={trimEnd}
					aria-valuetext={`Fin: ${formatVideoTime(trimEnd)}`}
					title={`Fin: ${formatVideoTime(trimEnd)}`}
					style={{ left: `${trimEndPosition}%` }}
					onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); updateTrimHandleFromPointer("end", event); }}
					onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) updateTrimHandleFromPointer("end", event); }}
					onKeyDown={(event) => handleTrimKeyDown("end", event)}
				/>
			</div>}
			<div className="custom-video-control-row">
				<button className={`custom-video-button${reversing ? " is-active" : ""}`} type="button" aria-label={reversing ? `Detener reproducción inversa a x-${speed.toFixed(1)}` : `Reproducir en reversa a x-${speed.toFixed(1)}`} aria-pressed={reversing} title={reversing ? `Detener reversa x-${speed.toFixed(1)}` : `Reversa x-${speed.toFixed(1)}`} disabled={!displayedDuration || (!reversing && currentTime <= Math.max(0, Math.min(minimumTime, displayedDuration)))} onClick={toggleReverse}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14" /><path fill="currentColor" d="m20 5-12 7 12 7z" /></svg>
				</button>
				<button className="custom-video-button" type="button" aria-label={reversing ? "Reproducir hacia delante" : playing ? "Pausar video" : "Reproducir video"} onClick={togglePlayback}>
					{playing
						? <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 5h4v14H7zM15 5h4v14h-4z" /></svg>
						: <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m8 5 12 7-12 7z" /></svg>}
				</button>
				<button className="custom-video-button" type="button" aria-label="Retroceder un fotograma" title="Retroceder un fotograma (,)" disabled={!displayedDuration} onClick={() => stepFrame(-1)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14" /><path fill="currentColor" d="m19 5-11 7 11 7z" /></svg>
				</button>
				<button className="custom-video-button" type="button" aria-label="Avanzar un fotograma" title="Avanzar un fotograma (.)" disabled={!displayedDuration} onClick={() => stepFrame(1)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14" /><path fill="currentColor" d="m5 5 11 7-11 7z" /></svg>
				</button>
				<span className="custom-video-time">{formatVideoTime(relativeCurrentTime)} / {formatVideoTime(segmentDuration)}</span>
				<span className="custom-video-spacer" />
				<div className="custom-video-zoom-group">
					{zoomControlsOpen && <>
						<button className="custom-video-button custom-video-zoom-step" type="button" aria-label="Acercar video" title="Acercar" disabled={zoom.scale >= maximumZoom} onClick={() => changeZoom(1)}>+</button>
						<button className="custom-video-button custom-video-zoom-step" type="button" aria-label="Alejar video" title="Alejar" disabled={zoom.scale <= minimumZoom} onClick={() => changeZoom(-1)}>−</button>
					</>}
					<button className={`custom-video-button${zoomControlsOpen ? " is-active" : ""}`} type="button" aria-label={zoomControlsOpen ? "Ocultar controles de zoom" : "Mostrar controles de zoom"} aria-expanded={zoomControlsOpen} title="Controles de zoom" onClick={toggleZoomControls}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></svg>
					</button>
				</div>
				<select className="custom-video-speed" aria-label="Velocidad de reproducción" value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
					{playbackSpeeds.map((playbackSpeed) => <option key={playbackSpeed} value={playbackSpeed}>{reversing ? `x-${playbackSpeed.toFixed(1)}` : `x${playbackSpeed.toFixed(1)}`}</option>)}
				</select>
				<button className="custom-video-button" type="button" aria-label={muted || volume === 0 ? "Activar sonido" : "Silenciar"} onClick={toggleMute}>
					{muted || volume === 0
						? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4zM17 9l5 6m0-6-5 6" /></svg>
						: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4zM17 9a5 5 0 0 1 0 6m2-9a9 9 0 0 1 0 12" /></svg>}
				</button>
				<input
					className="custom-video-volume"
					type="range"
					min="0"
					max="1"
					step="0.05"
					value={muted ? 0 : volume}
					aria-label="Volumen"
					onChange={(event) => changeVolume(event.target.value)}
				/>
				<button className="custom-video-button" type="button" aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"} onClick={() => void toggleFullscreen()}>
					{fullscreen
						? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v5H3m13-5v5h5M3 16h5v5m8 0v-5h5" /></svg>
						: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6" /></svg>}
				</button>
			</div>
		</div>
	</div>;
}

/** Formatea segundos como mm:ss o hh:mm:ss para el indicador de progreso. */
function formatVideoTime(seconds: number): string {
	if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
	const wholeSeconds = Math.floor(seconds);
	const minutes = Math.floor(wholeSeconds / 60);
	const remainingSeconds = String(wholeSeconds % 60).padStart(2, "0");
	if (minutes < 60) return `${minutes}:${remainingSeconds}`;
	const hours = Math.floor(minutes / 60);
	return `${hours}:${String(minutes % 60).padStart(2, "0")}:${remainingSeconds}`;
}
