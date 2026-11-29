import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, query, updateDoc, where, writeBatch } from "firebase/firestore";
import { useAuth } from "../context/AuthContext";
import { db } from "../firebase";

interface NotificationItem {
	id: string;
	title: string;
	message: string;
	link: string;
	read: boolean;
	date: number;
}

interface NotificationCenterProps {
	active: boolean;
	onUnreadCountChange: (count: number) => void;
}

/**
 * Centro de notificaciones del usuario activo.
 * Sirve para mostrar avisos relativos a asignaturas, comentarios o tareas.
 */
export function NotificationCenter({ active, onUnreadCountChange }: NotificationCenterProps) {
	const { profile } = useAuth();
	const [items, setItems] = useState<NotificationItem[]>([]);
	const [status, setStatus] = useState("");
	useEffect(() => {
		if (!profile) return;
		const notificationsQuery = query(collection(db, "notificaciones"), where("usuarioUid", "==", profile.uid));
		return onSnapshot(notificationsQuery, (snapshot) => {
			setItems(snapshot.docs.map((item) => {
				const data = item.data();
				const date = typeof data.fecha?.toDate === "function" ? data.fecha.toDate().getTime() : new Date(data.fecha || 0).getTime();
				return { id: item.id, title: String(data.titulo || "Notificación"), message: String(data.mensaje || ""), link: String(data.link || "#"), read: data.leido === true, date };
			}).sort((first, second) => second.date - first.date));
		}, (error) => { console.error(error); setStatus("No se pudieron cargar las notificaciones."); });
	}, [profile?.uid]);
	const unread = items.filter((item) => !item.read);
	useEffect(() => {
		onUnreadCountChange(unread.length);
	}, [onUnreadCountChange, unread.length]);
	async function markRead(item: NotificationItem) {
		if (item.read) return;
		try { await updateDoc(doc(db, "notificaciones", item.id), { leido: true }); }
		catch (error) { console.error(error); setStatus("No se pudo marcar como leída."); }
	}
	async function markAllRead() {
		if (!unread.length) return;
		try {
			const batch = writeBatch(db);
			unread.forEach((item) => batch.update(doc(db, "notificaciones", item.id), { leido: true }));
			await batch.commit();
		} catch (error) { console.error(error); setStatus("No se pudieron marcar todas como leídas."); }
	}
	if (!active) return null;
	return <section className="notification-list" aria-label="Notificaciones">
		<div className="notification-list-actions"><button className="text-button" type="button" onClick={() => void markAllRead()} disabled={!unread.length}>Marcar leídas</button></div>
		{status && <p className="status" role="alert">{status}</p>}
		{items.length === 0
			? <p className="muted">No tienes notificaciones.</p>
			: <nav aria-label="Lista de notificaciones">
				{items.map((item) => <a className={`student-navigation-item notification-item${item.read ? "" : " is-unread"}`} href={item.link} key={item.id} onClick={() => void markRead(item)}>
					<strong>{item.title}</strong><span>{item.message}</span>
				</a>)}
			</nav>}
	</section>;
}
