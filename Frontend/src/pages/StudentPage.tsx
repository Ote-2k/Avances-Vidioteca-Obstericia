import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { NotificationCenter } from "../components/NotificationCenter";
<<<<<<< Updated upstream
=======
import { CourseThumbnail } from "../components/CourseThumbnail";
>>>>>>> Stashed changes
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { listAssignments } from "../services/courses";
import type { CourseSummary } from "../types";

export function StudentPage() {
	const { profile } = useAuth();
	const [courses, setCourses] = useState<CourseSummary[]>([]);
	const [status, setStatus] = useState("Cargando asignaturas...");
	useEffect(() => {
		if (!profile) return;
<<<<<<< Updated upstream
		listAssignments("alumno", profile.uid, profile.email).then((items) => {
=======
		listAssignments("alumno", profile.uid).then((items) => {
>>>>>>> Stashed changes
			setCourses(items);
			setStatus(items.length ? "" : "No hay asignaturas publicadas.");
		}).catch((error: unknown) => {
			console.error(error);
			setStatus("No se pudieron cargar las asignaturas desde Firebase.");
		});
	}, [profile]);
	return <WorkspaceLayout title="Mis asignaturas">
		<NotificationCenter />
		{status && <p className="status" role="status">{status}</p>}
		<div className="course-grid">{courses.map((course) => <Link className="course-card" key={course.id} to={`/profesor/asignaturas/${course.id}`}>
<<<<<<< Updated upstream
			{course.coverUrl && <img src={course.coverUrl} alt="" />}
=======
			<CourseThumbnail course={course} />
>>>>>>> Stashed changes
			<div><h2>{course.title}</h2><p>{course.description || "Recursos de la asignatura"}</p></div>
		</Link>)}</div>
	</WorkspaceLayout>;
}
