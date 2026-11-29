import { useCourseCoverUrl } from "./WorkspaceLayout";
import type { CourseSummary } from "../types";

export function CourseThumbnail({ course, className }: { course: CourseSummary; className?: string }) {
	const coverUrl = useCourseCoverUrl(course.coverLocalKey, course.coverUrl);
	return coverUrl
		? <img className={className} src={coverUrl} alt="" />
		: <div className="course-card-placeholder" role="img" aria-label="Asignatura sin miniatura"><span>Videoteca UCEN</span></div>;
}

/**
 * Vista principal del profesor.
 * Muestra las asignaturas asignadas y permite abrirlas.
 */
