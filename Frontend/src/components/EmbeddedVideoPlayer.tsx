import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { getVideoEmbedProvider, getYouTubeVideoId, toEmbedUrl } from "../services/videoUrls";
import type { ResourcePopup } from "../types";
import { PopupTimelineMarkers } from "./PopupTimelineMarkers";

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
	timelineMarkers?: ResourcePopup[];
	timelineDuration?: number;
	onTimelineMarkerClick?: (popup: ResourcePopup) => void;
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
	function EmbeddedVideoPlayer({ source, title, initialTime = 0, overlay, onTimeUpdate, onSeeked, onDurationChange, timelineMarkers = [], timelineDuration = 0, onTimelineMarkerClick }, ref) {
		const provider = getVideoEmbedProvider(source);
		const videoId = provider === "youtube" ? getYouTubeVideoId(source) : "";
		const playerHostRef = useRef<HTMLDivElement | null>(null);
		const frameRef = useRef<HTMLIFrameElement | null>(null);
		const playerRef = useRef<YouTubePlayer | null>(null);
		const playerReadyRef = useRef(false);
		const playerLastTimeRef = useRef<number | null>(null);
		const callbacksRef = useRef({ onTimeUpdate, onSeeked, onDurationChange });
		const [playerError, setPlayerError] = useState("");

		useEffect(() => {
			callbacksRef.current = { onTimeUpdate, onSeeked, onDurationChange };
		}, [onDurationChange, onSeeked, onTimeUpdate]);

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
					callbacksRef.current.onSeeked(seconds);
					if (frameRef.current) {
						const embedUrl = new URL(frameRef.current.src);
						embedUrl.searchParams.set("start", String(seconds));
						frameRef.current.src = embedUrl.toString();
					}
				}
			},
			play() {
				if (provider === "youtube") playerRef.current?.playVideo();
			},
			pause() {
				if (provider === "youtube") playerRef.current?.pauseVideo();
			},
			scrollIntoView() {
				playerHostRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
				frameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
			}
		}), [provider]);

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

		return <div className="embedded-video">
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
			{onTimelineMarkerClick && !playerError && <PopupTimelineMarkers
				markers={timelineMarkers}
				duration={timelineDuration}
				className="embedded-video-timeline-markers"
				onSelect={onTimelineMarkerClick}
			/>}
			{playerError && <p className="embedded-video-error" role="status">{playerError} El video seguirá disponible, pero los pop-ups sincronizados no funcionarán.</p>}
		</div>;
	}
);
