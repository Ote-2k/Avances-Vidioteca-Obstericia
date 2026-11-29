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

<<<<<<< Updated upstream
=======
/**
 * Centro de notificaciones del usuario activo.
 * Sirve para mostrar avisos relativos a asignaturas, comentarios o tareas.
 */
>>>>>>> Stashed changes
export function NotificationCenter() {
	const { profile } = useAuth();
	const [items, setItems] = useState<NotificationItem[]>([]);
	const [open, setOpen] = useState(false);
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
	return <section className="notification-center">
		<button className="button button-quiet" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>Notificaciones{unread.length > 0 ? ` (${unread.length})` : ""}</button>
		{open && <div className="notification-panel"><header><strong>Notificaciones</strong><button className="text-button" type="button" onClick={() => void markAllRead()} disabled={!unread.length}>Marcar leídas</button></header>
			{status && <p className="status">{status}</p>}
			{items.length === 0 ? <p className="muted">No tienes notificaciones.</p> : items.map((item) => <a className={`notification-item${item.read ? "" : " is-unread"}`} href={item.link} key={item.id} onClick={() => void markRead(item)}><strong>{item.title}</strong><span>{item.message}</span></a>)}
		</div>}
	</section>;
}
<<<<<<< Updated upstream
=======

/**
 * Vista principal del estudiante.
 * Muestra todas las asignaturas disponibles para el estudiante.
 */
>>>>>>> Stashed changes
