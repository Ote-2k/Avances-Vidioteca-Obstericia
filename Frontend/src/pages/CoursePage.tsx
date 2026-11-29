import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { CommentThread } from "../components/CommentThread";
import { FavoriteButton, useStudentNavigation } from "../components/StudentNavigation";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { addCourseComment, createResource, deleteResource, getCourse, updateCourse } from "../services/courses";
import { assignmentNavigationItem, resourceNavigationItem, unitNavigationItem } from "../services/studentNavigation";
import type { CourseView } from "../services/courses";
import type { CourseComment } from "../types";

export function CoursePage() {
	const { assignmentId } = useParams();
	const { profile } = useAuth();
	const location = useLocation();
	const navigation = useStudentNavigation();
	const [course, setCourse] = useState<CourseView | null>(null);
	const [status, setStatus] = useState("Cargando asignatura...");
	const [resourceUnitId, setResourceUnitId] = useState("");
	const [newUnit, setNewUnit] = useState("");
	const [commentText, setCommentText] = useState("");
	const [editMode, setEditMode] = useState(false);
	const [collapsedUnits, setCollapsedUnits] = useState<Set<string>>(() => new Set());
	const recordedVisit = useRef("");
	const lastObservedUnit = useRef("");
	const navigate = useNavigate();
	const isTeacher = profile?.role === "profesor";
	const isStudent = profile?.role === "alumno";
	const load = async () => {
		if (!assignmentId || !profile) return;
		const loaded = await getCourse(assignmentId, profile.role, profile.email);
		setCourse(loaded);
		setStatus(loaded ? "" : "No se encontró la asignatura o no está publicada.");
	};
	useEffect(() => {
		setEditMode(false);
		setCollapsedUnits(new Set());
		void load().catch((error: unknown) => { console.error(error); setStatus("No se pudo cargar la asignatura."); });
	}, [assignmentId, profile]);
	useEffect(() => {
		if (!isStudent || !assignmentId || !course || course.id !== assignmentId) return;
		const visitKey = `${location.key}:${location.hash}`;
		if (recordedVisit.current === visitKey) return;
		const unit = course.units.find((item) => location.hash === `#unit-${encodeURIComponent(item.id)}`);
		const entry = unit
			? unitNavigationItem(assignmentId, course.title, unit.id, unit.name)
			: assignmentNavigationItem(assignmentId, course.title);
		recordedVisit.current = visitKey;
		lastObservedUnit.current = unit?.id || "";
		if (unit) {
			setCollapsedUnits((current) => {
				if (!current.has(unit.id)) return current;
				const expanded = new Set(current);
				expanded.delete(unit.id);
				return expanded;
			});
			document.getElementById(`unit-${unit.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
		}
		void navigation?.recordVisit(entry);
	}, [assignmentId, course, isStudent, location.hash, location.key, navigation?.recordVisit]);
	useEffect(() => {
		if (!isStudent || !assignmentId || !course || course.id !== assignmentId || !("IntersectionObserver" in window)) return;
		const observer = new IntersectionObserver((entries) => {
			const visibleSection = entries
				.filter((entry) => entry.isIntersecting)
				.sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
			if (!visibleSection) return;
			const unit = course.units.find((item) => `unit-${item.id}` === visibleSection.target.id);
			if (!unit || lastObservedUnit.current === unit.id) return;
			lastObservedUnit.current = unit.id;
			void navigation?.recordVisit(unitNavigationItem(assignmentId, course.title, unit.id, unit.name));
		}, { threshold: [0.2, 0.5] });
		course.units.forEach((unit) => {
			const section = document.getElementById(`unit-${unit.id}`);
			if (section) observer.observe(section);
		});
		return () => observer.disconnect();
	}, [assignmentId, course, isStudent, navigation?.recordVisit]);
	async function createNewResource(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!assignmentId || !course) return;
		const unit = course.units.find((item) => item.id === resourceUnitId) || course.units[0];
		if (!unit) return;
		try {
			setStatus("Creando borrador del recurso...");
			const id = await createResource(assignmentId, unit, "Nuevo recurso");
			navigate(`/profesor/asignaturas/${assignmentId}/recursos/${id}`, { state: { startInEdit: true } });
		} catch (error) {
			console.error("No se pudo crear el borrador del recurso:", error);
			setStatus(error instanceof Error ? `No se pudo crear el recurso: ${error.message}` : "No se pudo crear el recurso.");
		}
	}
	async function addUnit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!assignmentId || !course || !newUnit.trim()) return;
		const units = [...course.units, { id: `unidad-${crypto.randomUUID()}`, name: newUnit.trim() }];
		try { await updateCourse(assignmentId, { units }); setNewUnit(""); await load(); }
		catch (error) { console.error(error); setStatus("No se pudo agregar la unidad."); }
	}
	async function removeUnit(unitId: string) {
		if (!assignmentId || !course || unitId === "unidad-principal") return;
		if (course.resources.some((resource) => resource.unitId === unitId)) {
			setStatus("Mueve o elimina sus recursos antes de borrar esta unidad.");
			return;
		}
		try {
			await updateCourse(assignmentId, { units: course.units.filter((unit) => unit.id !== unitId) });
			setResourceUnitId((current) => current === unitId ? course.units[0]?.id || "" : current);
			await load();
		}
		catch (error) { console.error(error); setStatus("No se pudo eliminar la unidad."); }
	}
	async function addComment(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!assignmentId || !profile || !commentText.trim()) return;
		const comment: CourseComment = { id: crypto.randomUUID(), authorUid: profile.uid, author: profile.displayName, authorEmail: profile.email, text: commentText.trim(), createdAt: new Date().toISOString() };
		try { await addCourseComment(assignmentId, comment); setCommentText(""); await load(); }
		catch (error) { console.error(error); setStatus("No se pudo guardar el comentario."); }
	}
	async function replyToCourseComment(parentId: string, text: string) {
		if (!assignmentId || !profile) return;
		const reply: CourseComment = { id: crypto.randomUUID(), parentId, authorUid: profile.uid, author: profile.displayName, authorEmail: profile.email, text, createdAt: new Date().toISOString() };
		try { await addCourseComment(assignmentId, reply); await load(); }
		catch (error) { console.error(error); setStatus("No se pudo enviar la respuesta."); throw error; }
	}
	async function removeResource(resourceId: string, title: string) {
		if (!assignmentId || !window.confirm(`¿Eliminar “${title}”?`)) return;
		try {
			await deleteResource(assignmentId, resourceId);
			const localKey = course?.resources.find((resource) => resource.id === resourceId)?.videoLocalKey;
			if (localKey) {
				const { deleteLocalVideo } = await import("../services/videoFiles");
				await deleteLocalVideo(localKey).catch((error: unknown) => console.warn("El recurso se eliminó, pero no se pudo borrar su video local.", error));
			}
			await load();
		}
		catch (error) { console.error(error); setStatus("No se pudo eliminar el recurso."); }
	}
	function toggleUnit(unitId: string) {
		setCollapsedUnits((current) => {
			const updated = new Set(current);
			if (updated.has(unitId)) updated.delete(unitId);
			else updated.add(unitId);
			return updated;
		});
	}
	return <WorkspaceLayout title={course?.title || "Asignatura"} bannerUrl={course?.coverUrl} bannerLocalKey={course?.coverLocalKey} backHref={isTeacher ? "/profesor" : "/alumno"} backLabel={isTeacher ? "← Mis asignaturas" : "← Asignaturas"}>
		{status && <p className="status" role="status">{status}</p>}
		{course && <>
			{isStudent && <div className="course-mode-actions"><FavoriteButton item={assignmentNavigationItem(course.id, course.title)} /></div>}
			{course.description && <p className="course-description">{course.description}</p>}
			{isTeacher && <div className="course-mode-actions"><button className="button button-quiet" type="button" aria-pressed={editMode} onClick={() => setEditMode((enabled) => !enabled)}>{editMode ? "Finalizar edición" : "Editar contenido"}</button></div>}
			{isTeacher && editMode && <><form className="resource-create-form" onSubmit={createNewResource}><select aria-label="Unidad del recurso" value={resourceUnitId || course.units[0]?.id || ""} onChange={(event) => setResourceUnitId(event.target.value)} required>{course.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</select><button className="button button-primary">Crear recurso</button></form><form className="inline-form" onSubmit={addUnit}><input aria-label="Nombre de la unidad" placeholder="Nueva unidad" value={newUnit} onChange={(event) => setNewUnit(event.target.value)} required /><button className="button button-quiet">Agregar unidad</button></form></>}
			{course.units.map((unit) => {
				const unitResources = course.resources.filter((resource) => resource.unitId === unit.id);
				const isUnitCollapsed = collapsedUnits.has(unit.id);
				return <section className="unit-block" id={`unit-${unit.id}`} key={unit.id}>
					<header>
						<h2><button className="unit-title-toggle" type="button" aria-expanded={!isUnitCollapsed} aria-controls={`unit-resources-${unit.id}`} onClick={() => toggleUnit(unit.id)}>
							<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" /></svg>
							{unit.name}
						</button></h2>
						<span>{unitResources.length} recursos</span>
						{isStudent && <FavoriteButton item={unitNavigationItem(course.id, course.title, unit.id, unit.name)} />}
						{isTeacher && editMode && unit.id !== "unidad-principal" && <button className="button button-quiet" onClick={() => void removeUnit(unit.id)}>Eliminar unidad</button>}
					</header>
					<div id={`unit-resources-${unit.id}`} hidden={isUnitCollapsed}>{!isUnitCollapsed && <div className="resource-grid">{unitResources.map((resource) => <article className="resource-card" key={resource.id}>
						<Link to={`/profesor/asignaturas/${assignmentId}/recursos/${resource.id}`}>
							<div className={`resource-card-thumbnail${resource.thumbnailUrl ? "" : " has-no-thumbnail"}`}>{resource.thumbnailUrl && <img src={resource.thumbnailUrl} alt="" />}</div>
							<div className="resource-card-info"><h3>{resource.title}</h3>{resource.description && <p className="resource-card-description">{resource.description}</p>}{resource.duration && <small>{resource.duration}</small>}</div>
						</Link>
						{isStudent && <FavoriteButton item={resourceNavigationItem(course.id, course.title, resource.id, resource.title)} />}
						{isTeacher && editMode && <button className="button button-danger" onClick={() => void removeResource(resource.id, resource.title)}>Eliminar</button>}
					</article>)}</div>}</div>
				</section>;
			})}
			{!course.resources.length && <p className="empty-state">Todavía no hay recursos disponibles.</p>}
			<section className="comments-section"><h2>Comentarios</h2>{profile && <CommentThread comments={course.comments} profile={profile} onReply={replyToCourseComment} />}<form className="inline-form" onSubmit={addComment}><input aria-label="Escribe un comentario" placeholder="Escribe un comentario" value={commentText} onChange={(event) => setCommentText(event.target.value)} required /><button className="button button-primary">Comentar</button></form></section>
		</>}
	</WorkspaceLayout>;
}
