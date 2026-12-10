import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CourseThumbnail } from "../components/CourseThumbnail";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { listAssignments } from "../services/courses";
import type { CourseSummary } from "../types";

/** Catálogo de asignaturas publicadas disponibles para estudiantes. */
export function StudentPage() {
	const { profile } = useAuth();
	const [courses, setCourses] = useState<CourseSummary[]>([]);
	const [status, setStatus] = useState("Cargando asignaturas...");
	useEffect(() => {
		if (!profile) return;
		listAssignments("alumno", profile.uid, profile.email).then((items) => {
			setCourses(items);
			setStatus(items.length ? "" : "No hay asignaturas publicadas.");
		}).catch((error: unknown) => {
			console.error(error);
			const errorCode = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
				? error.code
				: "";
			setStatus(errorCode === "permission-denied"
				? "Firestore denegó el acceso. Publica las reglas actualizadas para permitir que los alumnos vean todas las asignaturas publicadas."
				: error instanceof Error
					? `No se pudieron cargar las asignaturas desde Firebase: ${error.message}`
					: "No se pudieron cargar las asignaturas desde Firebase.");
		});
	}, [profile]);
	return <WorkspaceLayout title="Todas las asignaturas">
		{status && <p className="status" role="status">{status}</p>}
		<div className="course-grid">{courses.map((course) => <article className="course-card" key={course.id}>
			<Link className="course-card-link" to={`/profesor/asignaturas/${course.id}`}>
				<CourseThumbnail course={course} />
				<div><h2>{course.title}</h2><p>{course.description || "Recursos de la asignatura"}</p></div>
			</Link>
		</article>)}</div>
	</WorkspaceLayout>;
}
