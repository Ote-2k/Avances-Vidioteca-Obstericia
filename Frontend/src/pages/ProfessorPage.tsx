import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { createAssignment, deleteAssignment, listAssignments, renameAssignment } from "../services/courses";
import type { CourseSummary } from "../types";

export function ProfessorPage() {
	const { profile } = useAuth();
	const navigate = useNavigate();
	const [courses, setCourses] = useState<CourseSummary[]>([]);
	const [title, setTitle] = useState("");
	const [status, setStatus] = useState("Cargando asignaturas...");
	const [busy, setBusy] = useState(false);
	const refresh = async () => {
		if (!profile) return;
		const items = await listAssignments("profesor", profile.uid);
		setCourses(items);
		setStatus(items.length ? "" : "Todavía no tienes asignaturas.");
	};
	useEffect(() => { void refresh().catch(() => setStatus("No se pudieron cargar las asignaturas.")); }, [profile]);
	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!profile || !title.trim()) return;
		setBusy(true);
		try {
			const id = await createAssignment(title.trim(), profile.uid);
			setTitle("");
			await refresh();
			navigate(`/profesor/asignaturas/${id}`);
		} catch (error) {
			console.error(error);
			setStatus("No se pudo crear la asignatura. Revisa la conexión y las reglas de Firestore.");
		} finally { setBusy(false); }
	}
	async function rename(course: CourseSummary) {
		const nextTitle = window.prompt("Nuevo nombre de la asignatura", course.title)?.trim();
		if (!nextTitle) return;
		try { await renameAssignment(course.id, nextTitle); await refresh(); }
		catch (error) { console.error(error); setStatus("No se pudo cambiar el nombre."); }
	}
	async function remove(course: CourseSummary) {
		if (!window.confirm(`¿Eliminar “${course.title}” y sus recursos?`)) return;
		try { await deleteAssignment(course.id); await refresh(); }
		catch (error) { console.error(error); setStatus("No se pudo eliminar la asignatura."); }
	}
	return <WorkspaceLayout title="Mis asignaturas">
		<form className="inline-form" onSubmit={submit}><label className="visually-hidden" htmlFor="new-course">Nueva asignatura</label><input id="new-course" maxLength={80} placeholder="Nombre de la asignatura" value={title} onChange={(event) => setTitle(event.target.value)} required /><button className="button button-primary" disabled={busy}>{busy ? "Creando..." : "Crear asignatura"}</button></form>
		{status && <p className="status" role="status">{status}</p>}
		<div className="management-list">{courses.map((course) => <article className="management-row" key={course.id}><Link to={`/profesor/asignaturas/${course.id}`}>{course.title}</Link><div><button className="button button-quiet" onClick={() => void rename(course)}>Renombrar</button><button className="button button-danger" onClick={() => void remove(course)}>Eliminar</button></div></article>)}</div>
	</WorkspaceLayout>;
}
