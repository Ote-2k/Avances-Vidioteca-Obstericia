import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { getVideoEmbedProvider, getYouTubeVideoId, toEmbedUrl } from "../services/videoUrls";

interface YouTubePlayer {
	getCurrentTime(): number;
	getDuration(): number;
	getIframe(): HTMLIFrameElement;
	getPlayerState(): number;
	seekTo(seconds: number, allowSeekAhead: boolean): void;
	playVideo(): void;
	pauseVideo(): void;
	destroy(): void;
}

interface YouTubeApi {
	Player: new (
		target: HTMLElement,
		options: {
			videoId: string;
			playerVars: Record<string, number | string>;
			events: {
				onReady: (event: { target: YouTubePlayer }) => void;
				onStateChange: (event: { target: YouTubePlayer }) => void;
				onError: (event: { data: number }) => void;
			};
		}
	) => YouTubePlayer;
	PlayerState: { PLAYING: number };
}

declare global {
	interface Window {
		YT?: YouTubeApi;
		onYouTubeIframeAPIReady?: () => void;
	}
}

export interface EmbeddedVideoPlayerHandle {
	seekTo(seconds: number): void;
	play(): void;
	pause(): void;
	scrollIntoView(): void;
}

interface EmbeddedVideoPlayerProps {
	source: string;
	title: string;
	initialTime?: number;
	overlay?: ReactNode;
	onTimeUpdate: (currentTime: number, isPlaying: boolean) => void;
	onSeeked: (currentTime: number) => void;
	onDurationChange: (duration: number) => void;
}

let youtubeApiPromise: Promise<YouTubeApi> | null = null;

function loadYouTubeApi(): Promise<YouTubeApi> {
	if (window.YT?.Player) return Promise.resolve(window.YT);
	if (!youtubeApiPromise) {
		youtubeApiPromise = new Promise((resolve, reject) => {
			window.onYouTubeIframeAPIReady = () => {
				if (window.YT) resolve(window.YT);
				else reject(new Error("La API de YouTube no inicializó el reproductor."));
			};
			let script = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
			if (!script) {
				script = document.createElement("script");
				script.src = "https://www.youtube.com/iframe_api";
				script.onerror = () => {
					youtubeApiPromise = null;
					reject(new Error("No se pudo cargar el reproductor de YouTube."));
				};
				document.head.append(script);
			}
		});
	}
	return youtubeApiPromise;
}

export const EmbeddedVideoPlayer = forwardRef<EmbeddedVideoPlayerHandle, EmbeddedVideoPlayerProps>(
	function EmbeddedVideoPlayer({ source, title, initialTime = 0, overlay, onTimeUpdate, onSeeked, onDurationChange }, ref) {
		const provider = getVideoEmbedProvider(source);
		const videoId = provider === "youtube" ? getYouTubeVideoId(source) : "";
		const playerHostRef = useRef<HTMLDivElement | null>(null);
		const frameRef = useRef<HTMLIFrameElement | null>(null);
		const playerRef = useRef<YouTubePlayer | null>(null);
		const playerReadyRef = useRef(false);
		const playerLastTimeRef = useRef<number | null>(null);
		const driveClockOriginRef = useRef(0);
		const driveElapsedRef = useRef(0);
		const callbacksRef = useRef({ onTimeUpdate, onSeeked, onDurationChange });
		const [playerError, setPlayerError] = useState("");
		const [driveClockRunning, setDriveClockRunning] = useState(false);
		const [driveElapsed, setDriveElapsed] = useState(0);
		const [driveTimeInput, setDriveTimeInput] = useState("0");

		useEffect(() => {
			callbacksRef.current = { onTimeUpdate, onSeeked, onDurationChange };
		}, [onDurationChange, onSeeked, onTimeUpdate]);

		function updateDriveTime(seconds: number) {
			driveElapsedRef.current = seconds;
			setDriveElapsed(seconds);
			setDriveTimeInput(String(Number(seconds.toFixed(1))));
		}

		function seekDriveClock(seconds: number) {
			updateDriveTime(seconds);
			if (driveClockRunning) driveClockOriginRef.current = performance.now() - seconds * 1000;
			callbacksRef.current.onSeeked(seconds);
		}

		function pauseDriveClock() {
			if (!driveClockRunning) return;
			const seconds = Math.max(0, (performance.now() - driveClockOriginRef.current) / 1000);
			updateDriveTime(seconds);
			setDriveClockRunning(false);
			callbacksRef.current.onTimeUpdate(seconds, false);
		}

		function startDriveClock() {
			driveClockOriginRef.current = performance.now() - driveElapsedRef.current * 1000;
			setDriveClockRunning(true);
			callbacksRef.current.onTimeUpdate(driveElapsedRef.current, true);
		}

		useImperativeHandle(ref, () => ({
			seekTo(seconds) {
				if (provider === "youtube") {
					if (playerRef.current && playerReadyRef.current) {
						playerRef.current.seekTo(seconds, true);
						playerLastTimeRef.current = seconds;
						callbacksRef.current.onSeeked(seconds);
					}
					return;
				}
				if (provider === "drive") {
					seekDriveClock(seconds);
					if (frameRef.current) {
						const embedUrl = new URL(frameRef.current.src);
						embedUrl.searchParams.set("start", String(seconds));
						frameRef.current.src = embedUrl.toString();
					}
				}
			},
			play() {
				if (provider === "youtube") playerRef.current?.playVideo();
				if (provider === "drive") startDriveClock();
			},
			pause() {
				if (provider === "youtube") playerRef.current?.pauseVideo();
				if (provider === "drive") pauseDriveClock();
			},
			scrollIntoView() {
				playerHostRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
				frameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
			}
		}), [driveClockRunning, provider]);

		useEffect(() => {
			if (provider !== "youtube" || !videoId || !playerHostRef.current) return;
			let cancelled = false;
			let timerId: number | null = null;
			let player: YouTubePlayer | null = null;
			setPlayerError("");
			playerReadyRef.current = false;
			playerLastTimeRef.current = null;

			void loadYouTubeApi().then((api) => {
				if (cancelled || !playerHostRef.current) return;
				player = new api.Player(playerHostRef.current, {
					videoId,
					playerVars: {
						controls: 1,
						enablejsapi: 1,
						origin: window.location.origin,
						playsinline: 1,
						rel: 0,
						start: Math.max(0, Math.floor(initialTime))
					},
					events: {
						onReady: ({ target }) => {
							if (cancelled) return;
							playerRef.current = target;
							playerReadyRef.current = true;
							target.getIframe().className = "resource-player";
							target.getIframe().title = title;
							const duration = target.getDuration();
							if (duration > 0) callbacksRef.current.onDurationChange(duration);
							const currentTime = target.getCurrentTime();
							playerLastTimeRef.current = currentTime;
							callbacksRef.current.onSeeked(currentTime);
							timerId = window.setInterval(() => {
								if (!playerReadyRef.current || !playerRef.current) return;
								const current = playerRef.current.getCurrentTime();
								const duration = playerRef.current.getDuration();
								if (duration > 0) callbacksRef.current.onDurationChange(duration);
								const previous = playerLastTimeRef.current;
								playerLastTimeRef.current = current;
								if (previous !== null && Math.abs(current - previous) > 1.5) {
									callbacksRef.current.onSeeked(current);
								} else {
									callbacksRef.current.onTimeUpdate(current, playerRef.current.getPlayerState() === api.PlayerState.PLAYING);
								}
							}, 250);
						},
						onStateChange: ({ target }) => {
							if (!playerReadyRef.current) return;
							const current = target.getCurrentTime();
							const previous = playerLastTimeRef.current;
							playerLastTimeRef.current = current;
							if (previous !== null && Math.abs(current - previous) > 1.5) callbacksRef.current.onSeeked(current);
							else callbacksRef.current.onTimeUpdate(current, target.getPlayerState() === api.PlayerState.PLAYING);
						},
						onError: ({ data }) => {
							console.error("El reproductor de YouTube devolvió un error:", data);
							setPlayerError("No se pudo activar la sincronización de pop-ups de YouTube.");
						}
					}
				});
				playerRef.current = player;
			}).catch((error: unknown) => {
				if (cancelled) return;
				console.error("No se pudo cargar la API de YouTube:", error);
				setPlayerError("No se pudo activar la sincronización de pop-ups de YouTube.");
			});

			return () => {
				cancelled = true;
				playerReadyRef.current = false;
				playerRef.current = null;
				if (timerId !== null) window.clearInterval(timerId);
				player?.destroy();
			};
		}, [initialTime, provider, title, videoId]);

		useEffect(() => {
			if (provider !== "drive" || !driveClockRunning) return;
			const timerId = window.setInterval(() => {
				const seconds = Math.max(0, (performance.now() - driveClockOriginRef.current) / 1000);
				updateDriveTime(seconds);
				callbacksRef.current.onTimeUpdate(seconds, true);
			}, 200);
			return () => window.clearInterval(timerId);
		}, [driveClockRunning, provider]);

		useEffect(() => {
			if (provider !== "drive") return;
			driveClockOriginRef.current = 0;
			driveElapsedRef.current = 0;
			setDriveClockRunning(false);
			setDriveElapsed(0);
			setDriveTimeInput("0");
			callbacksRef.current.onSeeked(0);
		}, [provider, source]);

		function syncDriveClock() {
			const seconds = Number(driveTimeInput);
			if (!Number.isFinite(seconds) || seconds < 0) return;
			seekDriveClock(seconds);
		}

		function resetDriveClock() {
			seekDriveClock(0);
			if (driveClockRunning) driveClockOriginRef.current = performance.now();
		}

		return <div className="embedded-video">
			{provider === "drive" && <div className="drive-sync-controls">
				<p>Sincronización aproximada: inicia y pausa este reloj junto con el video de Drive.</p>
				<div>
					<span>Reloj: {driveElapsed.toFixed(1)} s</span>
					<button className="button button-quiet" type="button" onClick={driveClockRunning ? pauseDriveClock : startDriveClock}>
						{driveClockRunning ? "Pausar reloj" : driveElapsed > 0 ? "Reanudar reloj" : "Iniciar reloj"}
					</button>
					<label>Segundo actual<input aria-label="Segundo actual del reloj de Drive" type="number" min="0" step="0.1" value={driveTimeInput} onChange={(event) => setDriveTimeInput(event.target.value)} /></label>
					<button className="button button-quiet" type="button" onClick={syncDriveClock}>Sincronizar</button>
					<button className="button button-quiet" type="button" onClick={resetDriveClock}>Reiniciar</button>
				</div>
			</div>}
			<div className="player-shell embedded-video-shell">
				{provider === "youtube" && !playerError
					? <div className="resource-player" ref={playerHostRef} />
					: <iframe
						ref={frameRef}
						className="resource-player"
						src={toEmbedUrl(source, initialTime)}
						title={title}
						allowFullScreen
					/>}
				{overlay && <div className="embedded-video-overlay">{overlay}</div>}
			</div>
			{playerError && <p className="embedded-video-error" role="status">{playerError} El video seguirá disponible, pero los pop-ups sincronizados no funcionarán.</p>}
		</div>;
	}
);
