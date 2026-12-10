import type { CourseSummary } from "../types";

/** Muestra la portada de la asignatura o un marcador cuando falta. */
export function CourseThumbnail({ course, className }: { course: CourseSummary; className?: string }) {
	const coverUrl = course.coverUrl;
	return coverUrl
		? <img className={className} src={coverUrl} alt="" />
		: <div className="course-card-placeholder" role="img" aria-label="Asignatura sin miniatura"><span>Videoteca UCEN</span></div>;
}
