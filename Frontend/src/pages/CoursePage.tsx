import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CommentThread } from "../components/CommentThread";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
<<<<<<< Updated upstream
import { addCourseComment, createResource, deleteResource, getCourse, updateCourse, updateCourseStudents } from "../services/courses";
=======
import { addCourseComment, createResource, deleteResource, getCourse, updateCourse } from "../services/courses";
>>>>>>> Stashed changes
import type { CourseView } from "../services/courses";
import type { CourseComment } from "../types";

export function CoursePage() {
	const { assignmentId } = useParams();
	const { profile } = useAuth();
	const [course, setCourse] = useState<CourseView | null>(null);
	const [status, setStatus] = useState("Cargando asignatura...");
<<<<<<< Updated upstream
	const [resourceTitle, setResourceTitle] = useState("");
	const [newUnit, setNewUnit] = useState("");
	const [commentText, setCommentText] = useState("");
	const [editTitle, setEditTitle] = useState("");
	const [editDescription, setEditDescription] = useState("");
	const [studentEmail, setStudentEmail] = useState("");
	const [enrollmentBusy, setEnrollmentBusy] = useState(false);
=======
	const [resourceUnitId, setResourceUnitId] = useState("");
	const [newUnit, setNewUnit] = useState("");
	const [commentText, setCommentText] = useState("");
	const [editMode, setEditMode] = useState(false);
>>>>>>> Stashed changes
	const navigate = useNavigate();
	const isTeacher = profile?.role === "profesor";
	const load = async () => {
		if (!assignmentId || !profile) return;
<<<<<<< Updated upstream
		const loaded = await getCourse(assignmentId, profile.role, profile.email);
		setCourse(loaded);
		setEditTitle(loaded?.title || "");
		setEditDescription(loaded?.description || "");
		setStatus(loaded ? "" : "No se encontró la asignatura o no está publicada.");
	};
	useEffect(() => { void load().catch((error: unknown) => { console.error(error); setStatus("No se pudo cargar la asignatura."); }); }, [assignmentId, profile]);
	async function createNewResource(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!assignmentId || !course || !resourceTitle.trim()) return;
		try {
			const id = await createResource(assignmentId, course.units[0], resourceTitle.trim());
			await load();
			navigate(`/profesor/asignaturas/${assignmentId}/recursos/${id}`);
		} catch (error) { console.error(error); setStatus("No se pudo crear el recurso."); }
	}
	async function saveCourse(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!assignmentId) return;
		try {
			await updateCourse(assignmentId, { title: editTitle.trim(), description: editDescription.trim() });
			await load();
			setStatus("Cambios guardados.");
		} catch (error) { console.error(error); setStatus("No se pudieron guardar los cambios."); }
	}
	async function addStudent(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!assignmentId || !course) return;
		const email = studentEmail.trim().toLowerCase();
		if (!email || course.estudiantesInscritos?.includes(email)) return;
		setEnrollmentBusy(true);
		try {
			await updateCourseStudents(assignmentId, [...(course.estudiantesInscritos || []), email]);
			setStudentEmail("");
			await load();
			setStatus("Alumno inscrito en la asignatura.");
		} catch (error) {
			console.error(error);
			setStatus("No se pudo inscribir al alumno.");
		} finally { setEnrollmentBusy(false); }
	}
	async function removeStudent(email: string) {
		if (!assignmentId || !course) return;
		try {
			await updateCourseStudents(assignmentId, (course.estudiantesInscritos || []).filter((studentEmail) => studentEmail !== email));
			await load();
			setStatus("Alumno retirado de la asignatura.");
		} catch (error) {
			console.error(error);
			setStatus("No se pudo retirar al alumno.");
=======
		const loaded = await getCourse(assignmentId, profile.role);
		setCourse(loaded);
		setStatus(loaded ? "" : "No se encontró la asignatura o no está publicada.");
	};
	useEffect(() => {
		setEditMode(false);
		void load().catch((error: unknown) => { console.error(error); setStatus("No se pudo cargar la asignatura."); });
	}, [assignmentId, profile]);
	async function createNewResource(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!assignmentId || !course) return;
		const unit = course.units.find((item) => item.id === resourceUnitId) || course.units[0];
		if (!unit) return;
		try {
			setStatus("Creando borrador del recurso...");
			const id = await createResource(assignmentId, unit);
			navigate(`/profesor/asignaturas/${assignmentId}/recursos/${id}`, { state: { startInEdit: true } });
		} catch (error) {
			console.error("No se pudo crear el borrador del recurso:", error);
			setStatus(error instanceof Error ? `No se pudo crear el recurso: ${error.message}` : "No se pudo crear el recurso.");
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
		try { await updateCourse(assignmentId, { units: course.units.filter((unit) => unit.id !== unitId) }); await load(); }
=======
		try {
			await updateCourse(assignmentId, { units: course.units.filter((unit) => unit.id !== unitId) });
			setResourceUnitId((current) => current === unitId ? course.units[0]?.id || "" : current);
			await load();
		}
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
		try { await deleteResource(assignmentId, resourceId); await load(); }
		catch (error) { console.error(error); setStatus("No se pudo eliminar el recurso."); }
	}
	return <WorkspaceLayout title={course?.title || "Asignatura"}>
		<nav className="breadcrumbs"><Link to={isTeacher ? "/profesor" : "/alumno"}>{isTeacher ? "Mis asignaturas" : "Asignaturas"}</Link><span>/</span><span>{course?.title || assignmentId}</span></nav>
		{status && <p className="status" role="status">{status}</p>}
		{course && <>
			{isTeacher ? <form className="course-edit-form" onSubmit={saveCourse}><label>Título<input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} required /></label><label>Descripción<textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} rows={3} /></label><button className="button button-primary">Guardar asignatura</button></form> : course.description && <p className="course-description">{course.description}</p>}
			{isTeacher && <section className="enrollment-section"><h2>Alumnos inscritos</h2><form className="inline-form" onSubmit={addStudent}><input type="email" aria-label="Correo del alumno" placeholder="correo@institucion.cl" value={studentEmail} onChange={(event) => setStudentEmail(event.target.value)} required /><button className="button button-quiet" disabled={enrollmentBusy}>{enrollmentBusy ? "Guardando..." : "Inscribir alumno"}</button></form>{course.estudiantesInscritos?.length ? <ul className="enrollment-list">{course.estudiantesInscritos.map((email) => <li key={email}><span>{email}</span><button className="text-button" type="button" onClick={() => void removeStudent(email)} aria-label={`Retirar a ${email}`}>Retirar</button></li>)}</ul> : <p className="muted">Aún no hay alumnos inscritos.</p>}</section>}
			{isTeacher && <><form className="inline-form" onSubmit={createNewResource}><input aria-label="Título del nuevo recurso" placeholder="Título del nuevo recurso" value={resourceTitle} onChange={(event) => setResourceTitle(event.target.value)} required /><button className="button button-primary">Crear recurso</button></form><form className="inline-form" onSubmit={addUnit}><input aria-label="Nombre de la unidad" placeholder="Nueva unidad" value={newUnit} onChange={(event) => setNewUnit(event.target.value)} required /><button className="button button-quiet">Agregar unidad</button></form></>}
			{course.units.map((unit) => <section className="unit-block" key={unit.id}><header><h2>{unit.name}</h2><span>{course.resources.filter((resource) => resource.unitId === unit.id).length} recursos</span>{isTeacher && unit.id !== "unidad-principal" && <button className="button button-quiet" onClick={() => void removeUnit(unit.id)}>Eliminar unidad</button>}</header><div className="resource-list">{course.resources.filter((resource) => resource.unitId === unit.id).map((resource) => <article className="resource-row" key={resource.id}><Link to={`/profesor/asignaturas/${assignmentId}/recursos/${resource.id}`}><span>{resource.title}</span><small>{resource.duration || "Video educativo"}</small></Link>{isTeacher && <button className="button button-danger" onClick={() => void removeResource(resource.id, resource.title)}>Eliminar</button>}</article>)}</div></section>)}
			{!course.resources.length && <p className="empty-state">Todavía no hay recursos disponibles.</p>}
			<section className="comments-section"><h2>Comentarios de la asignatura</h2>{profile && <CommentThread comments={course.comments} profile={profile} onReply={replyToCourseComment} />}<form className="inline-form" onSubmit={addComment}><input aria-label="Escribe un comentario" placeholder="Escribe un comentario" value={commentText} onChange={(event) => setCommentText(event.target.value)} required /><button className="button button-primary">Comentar</button></form></section>
		</>}
	</WorkspaceLayout>;
}
=======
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
	return <WorkspaceLayout title={course?.title || "Asignatura"} bannerUrl={course?.coverUrl} bannerLocalKey={course?.coverLocalKey} backHref={isTeacher ? "/profesor" : "/alumno"} backLabel={isTeacher ? "← Mis asignaturas" : "← Asignaturas"}>
		{status && <p className="status" role="status">{status}</p>}
		{course && <>
			{course.description && <p className="course-description">{course.description}</p>}
			{isTeacher && <div className="course-mode-actions"><button className="button button-quiet" type="button" aria-pressed={editMode} onClick={() => setEditMode((enabled) => !enabled)}>{editMode ? "Finalizar edición" : "Editar contenido"}</button></div>}
			{isTeacher && editMode && <><form className="resource-create-form" onSubmit={createNewResource}><select aria-label="Unidad del recurso" value={resourceUnitId || course.units[0]?.id || ""} onChange={(event) => setResourceUnitId(event.target.value)} required>{course.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</select><button className="button button-primary">Crear recurso</button></form><form className="inline-form" onSubmit={addUnit}><input aria-label="Nombre de la unidad" placeholder="Nueva unidad" value={newUnit} onChange={(event) => setNewUnit(event.target.value)} required /><button className="button button-quiet">Agregar unidad</button></form></>}
			{course.units.map((unit) => {
				const unitResources = course.resources.filter((resource) => resource.unitId === unit.id);
				return <section className="unit-block" key={unit.id}><header><h2>{unit.name}</h2><span>{unitResources.length} recursos</span>{isTeacher && editMode && unit.id !== "unidad-principal" && <button className="button button-quiet" onClick={() => void removeUnit(unit.id)}>Eliminar unidad</button>}</header><div className="resource-grid">{unitResources.map((resource) => <article className="resource-card" key={resource.id}><Link to={`/profesor/asignaturas/${assignmentId}/recursos/${resource.id}`}><div className={`resource-card-thumbnail${resource.thumbnailUrl ? "" : " has-no-thumbnail"}`}>{resource.thumbnailUrl && <img src={resource.thumbnailUrl} alt="" />}</div><div className="resource-card-info"><h3>{resource.title}</h3>{resource.description && <p className="resource-card-description">{resource.description}</p>}{resource.duration && <small>{resource.duration}</small>}</div></Link>{isTeacher && editMode && <button className="button button-danger" onClick={() => void removeResource(resource.id, resource.title)}>Eliminar</button>}</article>)}</div></section>;
			})}
			{!course.resources.length && <p className="empty-state">Todavía no hay recursos disponibles.</p>}
			<section className="comments-section"><h2>Comentarios</h2>{profile && <CommentThread comments={course.comments} profile={profile} onReply={replyToCourseComment} />}<form className="inline-form" onSubmit={addComment}><input aria-label="Escribe un comentario" placeholder="Escribe un comentario" value={commentText} onChange={(event) => setCommentText(event.target.value)} required /><button className="button button-primary">Comentar</button></form></section>
		</>}
	</WorkspaceLayout>;
}

/**
 * Página de detalle de un recurso educativo.
 * Gestiona reproducción, material adjunto, pop-ups y comentarios del recurso activo.
 */
>>>>>>> Stashed changes
