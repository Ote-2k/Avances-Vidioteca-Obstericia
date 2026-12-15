import type { ResourcePopup } from "../types";

interface PopupTimelineMarkersProps {
	markers: ResourcePopup[];
	duration: number;
	start?: number;
	className?: string;
	onSelect: (popup: ResourcePopup) => void;
}

export function PopupTimelineMarkers({ markers, duration, start = 0, className = "", onSelect }: PopupTimelineMarkersProps) {
	if (!Number.isFinite(duration) || duration <= 0) return null;
	const end = start + duration;
	const visibleMarkers = markers.filter((popup) => Number.isFinite(popup.timestamp) && popup.timestamp >= start && popup.timestamp <= end);
	if (visibleMarkers.length === 0) return null;

	return <div className={`popup-timeline-markers ${className}`} role="group" aria-label="Pop-ups en la línea de tiempo">
		{visibleMarkers.map((popup) => {
			const position = ((popup.timestamp - start) / duration) * 100;
			const label = `Editar pop-up ${popup.title || "sin título"} en ${popup.timestamp} segundos`;
			return <button
				className="popup-timeline-marker"
				key={popup.id}
				type="button"
				style={{ left: `${position}%` }}
				aria-label={label}
				title={label}
				onPointerDown={(event) => event.stopPropagation()}
				onClick={(event) => {
					event.preventDefault();
					event.stopPropagation();
					onSelect(popup);
				}}
			/>;
		})}
	</div>;
}
