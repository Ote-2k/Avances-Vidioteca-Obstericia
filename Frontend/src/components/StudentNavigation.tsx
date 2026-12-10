import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import { Link } from "react-router-dom";
import { NotificationCenter } from "./NotificationCenter";
import {
	loadStudentNavigation,
	recordStudentVisit,
	removeStudentFavorite,
	saveStudentFavorite,
	type StudentNavigationItem
} from "../services/studentNavigation";

interface StudentNavigationContextValue {
	favorites: StudentNavigationItem[];
	history: StudentNavigationItem[];
	loading: boolean;
	error: string;
	panelOpen: boolean;
	togglePanel: () => void;
	toggleFavorite: (item: StudentNavigationItem) => Promise<void>;
	recordVisit: (item: StudentNavigationItem) => Promise<void>;
}

const StudentNavigationContext = createContext<StudentNavigationContextValue | null>(null);

/** Carga datos de navegación del usuario y expone acciones al árbol de páginas. */
export function StudentNavigationProvider({ uid, children }: PropsWithChildren<{ uid: string }>) {
	const [favorites, setFavorites] = useState<StudentNavigationItem[]>([]);
	const [history, setHistory] = useState<StudentNavigationItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [panelOpen, setPanelOpen] = useState(false);

	useEffect(() => {
		let active = true;
		setLoading(true);
		setError("");
		void loadStudentNavigation(uid).then((navigation) => {
			if (!active) return;
			setFavorites(navigation.favorites);
			setHistory(navigation.history);
		}).catch((loadError: unknown) => {
			console.error("No se pudieron cargar favoritos e historial:", loadError);
			if (active) setError("No se pudieron cargar favoritos e historial.");
		}).finally(() => {
			if (active) setLoading(false);
		});
		return () => { active = false; };
	}, [uid]);

	/** Alterna el favorito y cambia el estado visible solo tras confirmar la API. */
	const toggleFavorite = useCallback(async (item: StudentNavigationItem) => {
		setError("");
		try {
			const existingFavorite = favorites.find((favorite) => favorite.key === item.key);
			if (existingFavorite) {
				await removeStudentFavorite(uid, existingFavorite);
				setFavorites((current) => current.filter((favorite) => favorite.key !== item.key));
			} else {
				const savedFavorite = await saveStudentFavorite(uid, item);
				setFavorites((current) => [savedFavorite, ...current.filter((favorite) => favorite.key !== item.key)]);
			}
		} catch (saveError) {
			console.error("No se pudo actualizar el favorito:", saveError);
			setError("No se pudo actualizar el favorito. Inténtalo de nuevo.");
		}
	}, [favorites, uid]);

	/** Registra una visita en el servidor y reemplaza la lista con su orden actual. */
	const recordVisit = useCallback(async (item: StudentNavigationItem) => {
		setError("");
		try {
			const updatedHistory = await recordStudentVisit(uid, item);
			setHistory(updatedHistory);
		} catch (historyError) {
			console.error("No se pudo guardar la visita en el historial:", historyError);
			setError("No se pudo actualizar el historial.");
		}
	}, [uid]);

	const togglePanel = useCallback(() => setPanelOpen((open) => !open), []);

	const value = useMemo(() => ({
		favorites,
		history,
		loading,
		error,
		panelOpen,
		togglePanel,
		toggleFavorite,
		recordVisit
	}), [favorites, history, loading, error, panelOpen, togglePanel, toggleFavorite, recordVisit]);

	return <StudentNavigationContext.Provider value={value}>{children}</StudentNavigationContext.Provider>;
}

/** Devuelve el contexto de navegación o null si la vista no tiene proveedor. */
export function useStudentNavigation() {
	return useContext(StudentNavigationContext);
}

/** Botón accesible que refleja y alterna el estado de favorito del destino. */
export function FavoriteButton({ item }: { item: StudentNavigationItem }) {
	const navigation = useStudentNavigation();
	if (!navigation) return null;
	const isFavorite = navigation.favorites.some((favorite) => favorite.key === item.key);
	return <button
		className="button button-quiet icon-button favorite-toggle"
		type="button"
		aria-label={isFavorite ? "Quitar de favoritos" : "Guardar en favoritos"}
		title={isFavorite ? "Quitar de favoritos" : "Guardar en favoritos"}
		aria-pressed={isFavorite}
		onClick={() => void navigation.toggleFavorite(item)}
	><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 2.8 5.7 6.3.9-4.55 4.43 1.07 6.25L12 17.13 6.38 20.1l1.07-6.25L2.9 9.4l6.3-.9L12 2.8z" /></svg></button>;
}

/** Panel lateral de historial y favoritos; conserva notificaciones desactivadas en UI. */
export function StudentNavigationPanel({ collapsed = false }: { collapsed?: boolean }) {
	const navigation = useStudentNavigation();
	const [section, setSection] = useState<"history" | "favorites" | "notifications" | null>(null);
	const [unreadCount, setUnreadCount] = useState(0);
	if (!navigation) return null;

	const items = section === "favorites" ? navigation.favorites : navigation.history;
	const sectionTitle = section === "history" ? "Historial" : section === "favorites" ? "Favoritos" : "Notificaciones";
	return <aside className={`student-navigation${collapsed ? " is-collapsed" : ""}`} aria-label="Navegación personal" aria-hidden={collapsed}>
		{section === null
			? <>
				<h2>Panel rápido</h2>
				<nav className="student-navigation-menu" aria-label="Opciones del panel rápido">
					<button type="button" onClick={() => setSection("history")}><span>Historial</span><span className="student-navigation-chevron" aria-hidden="true">›</span></button>
					<button type="button" onClick={() => setSection("favorites")}><span>Favoritos</span><span className="student-navigation-chevron" aria-hidden="true">›</span></button>
					<button hidden type="button" onClick={() => setSection("notifications")}><span>Notificaciones{unreadCount > 0 ? ` (${unreadCount})` : ""}</span><span className="student-navigation-chevron" aria-hidden="true">›</span></button>
				</nav>
			</>
			: <>
				<header className="student-navigation-section-header">
					<button className="student-navigation-back" type="button" onClick={() => setSection(null)}><span aria-hidden="true">‹</span> Panel rápido</button>
					<h2>{sectionTitle}</h2>
				</header>
				{navigation.error && section !== "notifications" && <p className="status" role="alert">{navigation.error}</p>}
				{section !== "notifications" && (navigation.loading
					? <p className="muted" role="status">Cargando...</p>
					: items.length
						? <nav className="student-navigation-list" aria-label={section === "favorites" ? "Favoritos guardados" : "Últimas entradas"}>
							{items.map((item) => <Link className="student-navigation-item" key={item.key} to={item.href}>
								<strong>{item.title}</strong>
								<span>{item.type}{item.assignmentTitle && item.type !== "asignatura" ? ` · ${item.assignmentTitle}` : ""}</span>
							</Link>)}
						</nav>
						: <p className="muted">{section === "favorites" ? "Todavía no tienes favoritos." : "Todavía no hay entradas recientes."}</p>)}
			</>}
		<NotificationCenter active={section === "notifications"} onUnreadCountChange={setUnreadCount} />
	</aside>;
}
