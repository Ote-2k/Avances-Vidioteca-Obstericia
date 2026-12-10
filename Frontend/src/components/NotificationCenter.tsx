import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";

/** Estructura de una notificación en memoria; aún no se sincroniza con una API. */
interface NotificationItem {
	id: string;
	title: string;
	message: string;
	link: string;
	read: boolean;
	date: number;
}

/** Estado de apertura y callback para comunicar el total sin leer. */
interface NotificationCenterProps {
	active: boolean;
	onUnreadCountChange: (count: number) => void;
}

/**
 * Centro de notificaciones en memoria. Aún no tiene almacenamiento ni API,
 * por lo que cambiar el estado leído solo afecta la sesión actual.
 */
export function NotificationCenter({ active, onUnreadCountChange }: NotificationCenterProps) {
	const { profile } = useAuth();
	const [items, setItems] = useState<NotificationItem[]>([]);

	useEffect(() => {
		if (!profile) setItems([]);
	}, [profile?.uid]);

	const unread = items.filter((item) => !item.read);

	useEffect(() => {
		onUnreadCountChange(unread.length);
	}, [onUnreadCountChange, unread.length]);

	/** Marca un elemento como leído sin cambiar los demás. */
	function markRead(item: NotificationItem) {
		if (item.read) return;
		setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, read: true } : entry)));
	}

	/** Marca todas las notificaciones cargadas en memoria como leídas. */
	function markAllRead() {
		if (!unread.length) return;
		setItems((current) => current.map((entry) => ({ ...entry, read: true })));
	}

	if (!active) return null;

	return (
		<section className="notification-list" aria-label="Notificaciones">
			<div className="notification-list-actions">
				<button className="text-button" type="button" onClick={markAllRead} disabled={!unread.length}>
					Marcar leídas
				</button>
			</div>
			{items.length === 0 ? (
				<p className="muted">No tienes notificaciones.</p>
			) : (
				<nav aria-label="Lista de notificaciones">
					{items.map((item) => (
						<a
							className={`student-navigation-item notification-item${item.read ? "" : " is-unread"}`}
							href={item.link}
							key={item.id}
							onClick={() => markRead(item)}
						>
							<strong>{item.title}</strong>
							<span>{item.message}</span>
						</a>
					))}
				</nav>
			)}
		</section>
	);
}
