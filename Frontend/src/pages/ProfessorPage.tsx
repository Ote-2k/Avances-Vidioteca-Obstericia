import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CourseThumbnail } from "../components/CourseThumbnail";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import {
	listAssignableProfessors,
	listAssignments,
	updateAssignmentDetails
} from "../services/courses";
import type { CourseSummary } from "../types";
import type { AssignableProfessor } from "../services/courses";

/** Página inicial docente con asignaturas y gestión de metadatos para área. */
export function ProfessorPage() {
	const { profile } = useAuth();
	const [courses, setCourses] = useState<CourseSummary[]>([]);
	const [teachers, setTeachers] = useState<AssignableProfessor[]>([]);
	const [status, setStatus] = useState("Cargando asignaturas...");
	const [teachersError, setTeachersError] = useState("");
	const [editingId, setEditingId] = useState("");
	const [editingTitle, setEditingTitle] = useState("");
	const [editingDescription, setEditingDescription] = useState("");
	const [editingProfessorUids, setEditingProfessorUids] = useState<string[]>([]);
	const [editingCover, setEditingCover] = useState<File | null>(null);
	const [coverPreview, setCoverPreview] = useState("");
	const [saving, setSaving] = useState(false);
	const isAreaProfessor = profile?.role === "profesor_area";

	useEffect(() => {
		if (!editingCover) {
			setCoverPreview("");
			return;
		}
		const previewUrl = URL.createObjectURL(editingCover);
		setCoverPreview(previewUrl);
		return () => URL.revokeObjectURL(previewUrl);
	}, [editingCover]);

	useEffect(() => {
		if (!profile) return;
		let active = true;
		setStatus("Cargando asignaturas...");
		void listAssignments(profile.role, profile.uid, profile.email)
			.then((items) => {
				if (!active) return;
				setCourses(items);
				setStatus(items.length ? "" : "Todavía no tienes asignaturas.");
			})
			.catch((error: unknown) => {
				if (!active) return;
				console.error("No se pudieron cargar las asignaturas:", error);
				setStatus(error instanceof Error ? error.message : "No se pudieron cargar las asignaturas.");
			});
		if (profile.role === "profesor_area") {
			void listAssignableProfessors()
				.then((items) => {
					if (active) {
						setTeachers(items);
						setTeachersError("");
					}
				})
				.catch((error: unknown) => {
					if (!active) return;
					console.error("No se pudieron cargar los profesores asignables:", error);
					setTeachersError(error instanceof Error ? error.message : "No se pudieron cargar los profesores.");
				});
		}
		return () => { active = false; };
	}, [profile]);

	function startEditing(course: CourseSummary) {
		setEditingId(course.id);
		setEditingTitle(course.title);
		setEditingDescription(course.description || "");
		setEditingProfessorUids([...new Set([
			...(course.professorUids || []),
			...(course.ownerUid ? [course.ownerUid] : [])
		])]);
		setEditingCover(null);
		setStatus("");
	}

	function cancelEditing() {
		setEditingId("");
		setEditingTitle("");
		setEditingDescription("");
		setEditingProfessorUids([]);
		setEditingCover(null);
	}

	async function saveAssignment(event: FormEvent<HTMLFormElement>, course: CourseSummary) {
		event.preventDefault();
		const title = editingTitle.trim();
		const description = editingDescription.trim();
		const professorUids = [...new Set([
			...editingProfessorUids,
			...(profile?.role === "profesor_area" ? [profile.uid] : [])
		])];
		if (!title) return;
		if (!professorUids.length) {
			setStatus("Selecciona al menos un profesor para la asignatura.");
			return;
		}
		if (editingCover && !["image/jpeg", "image/png", "image/webp"].includes(editingCover.type)) {
			setStatus("La miniatura debe estar en formato JPG, PNG o WebP.");
			return;
		}
		if (editingCover && editingCover.size >= 5 * 1024 * 1024) {
			setStatus("La miniatura debe pesar menos de 5 MB.");
			return;
		}

		setSaving(true);
		setStatus("Guardando cambios...");
		try {
			const updated = await updateAssignmentDetails(
				course.id,
				title,
				description,
				professorUids,
				editingCover || undefined
			);
			setCourses((current) => current.flatMap((item) => {
				if (item.id !== course.id) return [item];
				const stillAssigned = updated.ownerUid === profile?.uid
					|| updated.professorUids?.includes(profile?.uid || "");
				return stillAssigned ? [updated] : [];
			}));
			cancelEditing();
			setStatus("Asignatura actualizada.");
		} catch (error) {
			console.error("No se pudo actualizar la asignatura:", error);
			setStatus(error instanceof Error ? `No se pudo actualizar la asignatura: ${error.message}` : "No se pudo actualizar la asignatura.");
		} finally {
			setSaving(false);
		}
	}

	return <WorkspaceLayout title="Mis asignaturas">
		{status && <p className="status" role="status">{status}</p>}
		<div className="course-grid">{courses.map((course) =>
			<article className="course-card admin-assignment-card" key={course.id}>
				<CourseThumbnail course={course} />
				{editingId === course.id ? (
					<form className="assignment-edit-form" onSubmit={(event) => void saveAssignment(event, course)}>
						<label>
							Nombre de la asignatura
							<input
								maxLength={80}
								value={editingTitle}
								onChange={(event) => setEditingTitle(event.target.value)}
								required
							/>
						</label>
						<label>
							Descripción
							<textarea
								maxLength={1000}
								rows={3}
								value={editingDescription}
								onChange={(event) => setEditingDescription(event.target.value)}
							/>
						</label>
						<fieldset className="teacher-checkbox-group">
							<legend>Profesores asignados</legend>
							{teachers.map((teacher) => (
								<label className="check-label" key={teacher.uid}>
									<input
										type="checkbox"
										checked={editingProfessorUids.includes(teacher.uid)}
										disabled={teacher.uid === profile?.uid}
										onChange={(event) => setEditingProfessorUids((current) =>
											event.target.checked
												? [...new Set([...current, teacher.uid])]
												: current.filter((uid) => uid !== teacher.uid)
										)}
									/>
									<span>
										{teacher.displayName} · {teacher.email}
										{teacher.uid === profile?.uid && " (tú, obligatorio)"}
									</span>
								</label>
							))}
							{teachersError && <p className="unit-create-error" role="alert">{teachersError}</p>}
						</fieldset>
						<label>
							Nueva miniatura (opcional)
							<input
								type="file"
								accept="image/jpeg,image/png,image/webp"
								onChange={(event) => setEditingCover(event.target.files?.[0] || null)}
							/>
						</label>
						{coverPreview && <img className="assignment-cover-preview" src={coverPreview} alt="Vista previa de la nueva miniatura" />}
						<div className="admin-assignment-actions">
							<button className="button button-primary" disabled={saving || Boolean(teachersError)}>
								{saving ? "Guardando..." : "Guardar cambios"}
							</button>
							<button className="button button-quiet" type="button" onClick={cancelEditing} disabled={saving}>
								Cancelar
							</button>
						</div>
					</form>
				) : (
					<div className="admin-assignment-info">
						<h2>{course.title}</h2>
						<p>{course.description || "Recursos de la asignatura"}</p>
						<div className="admin-assignment-actions">
							<Link className="button button-primary" to={`/profesor/asignaturas/${course.id}`}>
								Abrir asignatura
							</Link>
							{isAreaProfessor && (
								<button className="button button-quiet" type="button" onClick={() => startEditing(course)}>
									Editar asignatura
								</button>
							)}
						</div>
					</div>
				)}
			</article>)}</div>
	</WorkspaceLayout>;
}
