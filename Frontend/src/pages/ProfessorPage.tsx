import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CourseThumbnail } from "../components/CourseThumbnail";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { listAssignments } from "../services/courses";
import type { CourseSummary } from "../types";

export function ProfessorPage() {
	const { profile } = useAuth();
	const [courses, setCourses] = useState<CourseSummary[]>([]);
	const [status, setStatus] = useState("Cargando asignaturas...");
	const refresh = async () => {
		if (!profile) return;
		const items = await listAssignments("profesor", profile.uid);
		setCourses(items);
		setStatus(items.length ? "" : "Todavía no tienes asignaturas.");
	};
	useEffect(() => { void refresh().catch(() => setStatus("No se pudieron cargar las asignaturas.")); }, [profile]);
	return <WorkspaceLayout title="Mis asignaturas">
		{status && <p className="status" role="status">{status}</p>}
		<div className="course-grid">{courses.map((course) =>
			<Link className="course-card course-card-link" key={course.id} to={`/profesor/asignaturas/${course.id}`}>
				<CourseThumbnail course={course} />
				<div><h2>{course.title}</h2><p>{course.description || "Recursos de la asignatura"}</p></div>
			</Link>)}</div>
	</WorkspaceLayout>;
}

/**
 * Página de detalle de una asignatura.
 * Contiene la administración de unidades, alumnos, recursos, comentarios y edición del curso.
 */
