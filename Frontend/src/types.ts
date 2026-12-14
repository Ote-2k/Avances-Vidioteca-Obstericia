/**
 * Tipos compartidos del dominio de la videoteca.
 *
 * Aquí se modelan los perfiles de usuario, las asignaturas, los recursos y los
 * comentarios para que la UI y los servicios trabajen con una estructura
 * consistente.
 */
export type UserRole = "alumno" | "profesor" | "profesor_area" | "admin";

/** Ambos roles docentes comparten las mismas funciones de enseñanza. */
export function isTeacherRole(role: UserRole | null | undefined): boolean {
	return role === "profesor" || role === "profesor_area";
}

/** Etiqueta visible para el rol autenticado. */
export function userRoleLabel(role: UserRole): string {
	return role === "profesor_area" ? "Profesor de área" : role;
}

/** Perfil normalizado que consume la interfaz después de autenticar. */
export interface UserProfile {
	/** ID estable devuelto por el backend, usado para relaciones y navegación. */
	uid: string;
	email: string;
	displayName: string;
	role: UserRole;
}

/** Datos de cabecera y permisos básicos de una asignatura. */
export interface CourseSummary {
	id: string;
	title: string;
	description?: string;
	coverUrl?: string;
	ownerUid?: string;
	/** Incluye propietario y profesores asignados con acceso a editar. */
	professorUids?: string[];
	/** Los alumnos solo ven asignaturas publicadas. */
	published?: boolean;
	estudiantesInscritos?: string[];
}

/** Unidad que organiza recursos dentro de una asignatura. */
export interface CourseUnit {
	id: string;
	name: string;
}

/** Vista resumida de un recurso, usada en listas y pantallas de reproducción. */
export interface ResourceSummary {
	id: string;
	title: string;
	description?: string;
	thumbnailUrl?: string;
	duration?: string;
	unitId: string;
	unit: string;
	isHidden: boolean;
	isDraft: boolean;
	videoUrl?: string;
	/** Distingue un archivo servido por el backend de un enlace externo. */
	videoIsFile?: boolean;
	trimStart?: number;
	trimEnd?: number | null;
	materials: ResourceMaterial[];
	popups: ResourcePopup[];
}

/** Material asociado: un archivo en el servidor o un enlace externo. */
export interface ResourceMaterial {
	id: string;
	title: string;
	format: string;
	description?: string;
	url?: string;
	/** Indica que el material es un archivo subido y no solo un enlace. */
	isUploaded?: boolean;
	pdfPage?: number;
}

/** Pop-up temporizado, incluyendo su comportamiento y posición en el video. */
export interface ResourcePopup {
	id: string;
	title: string;
	message: string;
	timestamp: number;
	materialId?: string;
	/** Si es true, el alumno debe continuar manualmente tras el aviso. */
	pauseVideo: boolean;
	/** Segundos hasta cierre automático; null cuando el aviso es interruptivo. */
	dismissAfter: number | null;
	x: number;
	y: number;
	imageDataUrl?: string;
	imageName?: string;
	highlightEnabled?: boolean;
	highlightX?: number;
	highlightY?: number;
}

/** Comentario o respuesta; parentId indica el comentario al que responde. */
export interface CourseComment {
	id: string;
	authorUid?: string;
	author?: string;
	authorEmail?: string;
	text: string;
	createdAt: string;
	/** ID del comentario padre cuando este elemento es una respuesta. */
	parentId?: string;
}