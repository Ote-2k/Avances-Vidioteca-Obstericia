/**
 * Servicios de dominio para asignaturas, unidades, recursos y comentarios.
 * Conectado directamente con la API REST de Django en Render + TiDB.
 */
import { apiRequest } from "./api";
import { isTeacherRole } from "../types";
import type {
	CourseComment,
	CourseSummary,
	CourseUnit,
	ResourceMaterial,
	ResourcePopup,
	ResourceSummary,
	UserRole
} from "../types";

/** Composición completa que usa la página de una asignatura. */
export interface CourseView extends CourseSummary {
	units: CourseUnit[];
	comments: CourseComment[];
	resources: ResourceSummary[];
}

/** Representación Django de una asignatura, en snake_case y con IDs numéricos. */
interface BackendAsignatura {
	id: number;
	title: string;
	description?: string;
	cover_url?: string;
	cover_file?: string | null;
	owner?: number | null;
	assigned_professors?: number[];
	enrolled_students?: number[];
	published?: boolean;
}

/** Campos devueltos por los endpoints de unidades. */
interface BackendUnidad {
	id: number;
	asignatura: number;
	name: string;
}

/** Campos devueltos por los endpoints de documentos. */
interface BackendDocumento {
	id: number;
	recurso: number;
	title: string;
	format?: string;
	description?: string;
	archivo?: string | null;
	url?: string;
}

/** Forma persistida de un pop-up en la API de recursos. */
interface BackendPopup {
	id: number;
	recurso: number;
	title: string;
	message: string;
	timestamp: number;
	pause_video: boolean;
	dismiss_after: number | null;
	x: number;
	y: number;
	image?: string | null;
	material: number | null;
}

/** Valores del formulario de documento antes de serializarlos para Django. */
export interface ResourceDocumentChanges {
	title: string;
	description: string;
	format: string;
	url: string;
	file?: File;
	clearFile?: boolean;
}

/** Forma del comentario devuelto por la API, incluidos IDs de relaciones. */
interface BackendComentario {
	id: number;
	recurso?: number;
	asignatura?: number;
	autor?: number | null;
	autor_nombre?: string;
	text: string;
	respuesta_a?: number | null;
	created_at: string;
}

/** Representación Django de un recurso y sus relaciones serializadas. */
interface BackendRecurso {
	id: number;
	unidad: number;
	title: string;
	description?: string;
	video_file?: string | null;
	video_url?: string;
	trim_start?: number;
	trim_end?: number | null;
	is_hidden?: boolean;
	is_draft?: boolean;
	materials?: BackendDocumento[];
	comments?: BackendComentario[];
}

/** Campos mínimos de usuario necesarios al asociar estudiantes a asignaturas. */
interface BackendUserItem {
	id: number;
	email: string;
	first_name?: string;
	last_name?: string;
	role?: string;
}

interface BackendPage<T> {
	results?: T[];
	next?: string | null;
}

export interface AssignableProfessor {
	uid: string;
	email: string;
	displayName: string;
}

/** Normaliza listas DRF paginadas y no paginadas para los servicios de dominio. */
function unwrapList<T>(payload: T[] | { results?: T[] }): T[] {
	if (Array.isArray(payload)) return payload;
	if (payload && Array.isArray(payload.results)) return payload.results;
	return [];
}

/** Convierte documento de Django al formato utilizado por componentes React. */
function mapMaterial(doc: BackendDocumento): ResourceMaterial {
	return {
		id: String(doc.id),
		title: doc.title || "Documento",
		format: doc.format || "PDF",
		description: doc.description || "",
		url: doc.archivo || doc.url || undefined,
		isUploaded: Boolean(doc.archivo)
	};
}

/** Traduce campos snake_case del pop-up y sus relaciones al modelo frontend. */
function mapPopup(item: BackendPopup): ResourcePopup {
	return {
		id: String(item.id),
		title: item.title,
		message: item.message,
		timestamp: item.timestamp,
		pauseVideo: item.pause_video,
		dismissAfter: item.dismiss_after,
		x: item.x,
		y: item.y,
		...(item.image ? {
			imageUrl: item.image,
			imageName: item.image.split("/").pop()?.split("?")[0] || "foto"
		} : {}),
		...(item.material === null ? {} : { materialId: String(item.material) })
	};
}

/** Convierte un comentario de API, incluyendo autor y vínculo de respuesta. */
function mapComment(c: BackendComentario): CourseComment {
	return {
		id: String(c.id),
		authorUid: c.autor ? String(c.autor) : undefined,
		author: c.autor_nombre?.trim() || "Participante",
		text: c.text,
		createdAt: c.created_at,
		parentId: c.respuesta_a ? String(c.respuesta_a) : undefined
	};
}

/** Adapta un recurso del backend y resuelve el nombre de su unidad. */
function mapResource(item: BackendRecurso, unitMap: Map<number, string>): ResourceSummary {
	return {
		id: String(item.id),
		title: item.title || "Recurso sin título",
		description: item.description || "",
		thumbnailUrl: "",
		duration: "",
		unitId: String(item.unidad),
		unit: unitMap.get(item.unidad) || "Unidad principal",
		isHidden: Boolean(item.is_hidden),
		isDraft: Boolean(item.is_draft),
		videoUrl: item.video_file || item.video_url || undefined,
		videoIsFile: Boolean(item.video_file),
		trimStart: typeof item.trim_start === "number" ? item.trim_start : 0,
		trimEnd: typeof item.trim_end === "number" ? item.trim_end : null,
		materials: Array.isArray(item.materials) ? item.materials.map(mapMaterial) : [],
		// El detalle de recurso carga los pop-ups desde su endpoint independiente.
		popups: []
	};
}

/** Convierte la asignatura de API y combina propietario con profesores asignados. */
function mapAsignatura(item: BackendAsignatura): CourseSummary {
	const ownerStr = item.owner ? String(item.owner) : undefined;
	const professorUids = item.assigned_professors?.length
		? item.assigned_professors.map(String)
		: ownerStr ? [ownerStr] : [];
	return {
		id: String(item.id),
		title: item.title || "Asignatura sin nombre",
		description: item.description || "",
		coverUrl: item.cover_file || item.cover_url || "",
		ownerUid: ownerStr,
		professorUids,
		published: item.published !== false
	};
}

/**
 * Devuelve asignaturas visibles para el rol: estudiantes solo publicadas y
 * profesores solo propias o asignadas. El backend sigue siendo la autoridad
 * para permisos; el filtrado local mantiene coherente la interfaz.
 */
export async function listAssignments(role: UserRole, uid: string, _email = ""): Promise<CourseSummary[]> {
	const raw = await apiRequest<BackendAsignatura[] | { results?: BackendAsignatura[] }>("/api/asignaturas/");
	const list = unwrapList(raw).map(mapAsignatura);

	if (role === "alumno") {
		return list.filter((item) => item.published);
	}
	if (isTeacherRole(role)) {
		return list.filter((item) => item.ownerUid === uid || item.professorUids?.includes(uid));
	}
	return list;
}

/** Lista los docentes que un profesor de área puede asignar a sus asignaturas. */
export async function listAssignableProfessors(): Promise<AssignableProfessor[]> {
	const items: BackendUserItem[] = [];
	let path: string | null = "/api/usuarios/profesores/?page_size=100";

	while (path) {
		const raw = await apiRequest<BackendUserItem[] | BackendPage<BackendUserItem>>(path);
		if (Array.isArray(raw)) {
			items.push(...raw);
			break;
		}
		items.push(...unwrapList(raw));
		if (!raw.next) {
			path = null;
			continue;
		}
		const next = new URL(raw.next, "http://localhost");
		path = `${next.pathname}${next.search}`;
	}

	return items.map((item) => {
		const fullName = `${item.first_name || ""} ${item.last_name || ""}`.trim();
		return {
			uid: String(item.id),
			email: item.email,
			displayName: fullName || item.email.split("@")[0] || "Sin nombre"
		};
	});
}

/**
 * Carga asignatura, unidades, recursos y comentarios en paralelo. Devuelve null
 * ante errores de acceso o cuando la asignatura no está publicada para alumnos.
 */
export async function getCourse(assignmentId: string, role: UserRole, _email = ""): Promise<CourseView | null> {
	try {
		const [courseData, unitsRaw, resourcesRaw, commentsRaw] = await Promise.all([
			apiRequest<BackendAsignatura>(`/api/asignaturas/${assignmentId}/`),
			apiRequest<BackendUnidad[] | { results?: BackendUnidad[] }>(`/api/asignaturas/${assignmentId}/unidades/`),
			apiRequest<BackendRecurso[] | { results?: BackendRecurso[] }>("/api/recursos/"),
			apiRequest<BackendComentario[] | { results?: BackendComentario[] }>(
				`/api/asignaturas/${assignmentId}/comentarios/`
			)
		]);

		const summary = mapAsignatura(courseData);
		if (role === "alumno" && !summary.published) return null;

		const backendUnits = unwrapList(unitsRaw);
		const unitMap = new Map<number, string>();
		const units: CourseUnit[] = backendUnits.map((u) => {
			unitMap.set(u.id, u.name);
			return { id: String(u.id), name: u.name };
		});

		const backendResources = unwrapList(resourcesRaw).filter((r) => unitMap.has(r.unidad));
		const resources = backendResources
			.map((r) => mapResource(r, unitMap))
			.filter((r) => role !== "alumno" || (!r.isHidden && !r.isDraft));

		return {
			...summary,
			units: units.length ? units : [{ id: "0", name: "Unidad principal" }],
			comments: unwrapList(commentsRaw).map(mapComment),
			resources
		};
	} catch {
		return null;
	}
}

/** Recupera el título y respeta la visibilidad de asignaturas para estudiantes. */
/** Recupera el título y respeta la visibilidad de asignaturas para estudiantes. */
export async function getAssignmentTitle(assignmentId: string, role: UserRole, _email = ""): Promise<string | null> {
	// Este acceso se usa en encabezados aislados; cualquier error se representa como ausencia.
	try {
		const courseData = await apiRequest<BackendAsignatura>(`/api/asignaturas/${assignmentId}/`);
		if (role === "alumno" && courseData.published === false) return null;
		return courseData.title || "Asignatura sin nombre";
	} catch {
		return null;
	}
}

/** Crea una asignatura con portada, asigna docentes y crea su unidad inicial. */
export async function createAssignment(title: string, professorUids: string[], coverFile: File): Promise<CourseSummary> {
	const form = new FormData();
	form.append("title", title);
	form.append("description", "");
	form.append("published", "true");
	form.append("cover_file", coverFile);
	professorUids.forEach((uid) => form.append("assigned_professors", uid));
	const created = await apiRequest<BackendAsignatura>("/api/asignaturas/", {
		method: "POST",
		body: form
	});

	await apiRequest(`/api/asignaturas/${created.id}/unidades/`, {
		method: "POST",
		body: JSON.stringify({ name: "Unidad principal" })
	});

	return mapAsignatura(created);
}

/** Cambia solo el título de la asignatura mediante PATCH. */
export async function renameAssignment(id: string, title: string): Promise<void> {
	await apiRequest(`/api/asignaturas/${id}/`, {
		method: "PATCH",
		body: JSON.stringify({ title })
	});
}

/** Actualiza título, profesores asignados y, opcionalmente, la portada. */
export async function updateAssignmentDetails(
	id: string,
	title: string,
	description: string,
	professorUids: string[],
	coverFile?: File
): Promise<CourseSummary> {
	const body: BodyInit = coverFile
		? (() => {
			const form = new FormData();
			form.append("title", title);
			form.append("description", description);
			form.append("cover_file", coverFile);
			professorUids.forEach((uid) => form.append("assigned_professors", uid));
			return form;
		})()
		: JSON.stringify({ title, description, assigned_professors: professorUids.map(Number) });
	const updated = await apiRequest<BackendAsignatura>(`/api/asignaturas/${id}/`, {
		method: "PATCH",
		body
	});
	return mapAsignatura(updated);
}

/** Elimina una asignatura; Django elimina sus unidades y recursos relacionados. */
export async function deleteAssignment(id: string): Promise<void> {
	await apiRequest(`/api/asignaturas/${id}/`, {
		method: "DELETE"
	});
}

/** Crea un borrador oculto; si la unidad aún no existe, la crea primero. */
export async function createResource(assignmentId: string, unit: CourseUnit, title: string): Promise<string> {
	let unitIdNum = Number(unit.id);

	if (!unitIdNum || Number.isNaN(unitIdNum)) {
		const createdUnit = await apiRequest<BackendUnidad>(`/api/asignaturas/${assignmentId}/unidades/`, {
			method: "POST",
			body: JSON.stringify({ name: unit.name || "Unidad principal" })
		});
		unitIdNum = createdUnit.id;
	}

	const created = await apiRequest<BackendRecurso>("/api/recursos/", {
		method: "POST",
		body: JSON.stringify({
			unidad: unitIdNum,
			title,
			description: "",
			is_hidden: true,
			is_draft: true
		})
	});

	return String(created.id);
}

/** Carga un recurso y sus pop-ups; devuelve null si el alumno no puede verlo. */
export async function getResource(_assignmentId: string, resourceId: string, role: UserRole): Promise<ResourceSummary | null> {
	const [item, popupsRaw] = await Promise.all([
		apiRequest<BackendRecurso>(`/api/recursos/${resourceId}/`),
		apiRequest<BackendPopup[] | { results?: BackendPopup[] }>(`/api/popups/?recurso=${resourceId}`)
	]);
	const resource = mapResource(item, new Map());
	if (role === "alumno" && (resource.isHidden || resource.isDraft)) return null;
	return { ...resource, popups: unwrapList(popupsRaw).map(mapPopup) };
}

/** Serializa los campos y adjuntos de un pop-up para la API multipart. */
function popupFormData(
	popup: Omit<ResourcePopup, "id">,
	image?: File,
	clearImage = false,
	resourceId?: string
): FormData {
	const form = new FormData();
	if (resourceId) form.append("recurso", resourceId);
	form.append("title", popup.title);
	form.append("message", popup.message);
	form.append("timestamp", String(popup.timestamp));
	form.append("pause_video", String(popup.pauseVideo));
	form.append("dismiss_after", popup.dismissAfter === null ? "" : String(popup.dismissAfter));
	form.append("x", String(popup.x));
	form.append("y", String(popup.y));
	form.append("material", popup.materialId || "");
	if (image) form.append("image", image);
	if (clearImage) form.append("clear_image", "true");
	return form;
}

/** Crea un pop-up y devuelve el objeto con el ID generado por la base de datos. */
export async function createResourcePopup(
	resourceId: string,
	popup: Omit<ResourcePopup, "id">,
	image?: File
): Promise<ResourcePopup> {
	const created = await apiRequest<BackendPopup>("/api/popups/", {
		method: "POST",
		body: popupFormData(popup, image, false, resourceId)
	});
	return mapPopup(created);
}

/** Actualiza un pop-up existente mediante PATCH y devuelve su estado canónico. */
export async function updateResourcePopup(
	popupId: string,
	popup: Omit<ResourcePopup, "id">,
	image?: File,
	clearImage = false
): Promise<ResourcePopup> {
	const updated = await apiRequest<BackendPopup>(`/api/popups/${popupId}/`, {
		method: "PATCH",
		body: popupFormData(popup, image, clearImage)
	});
	return mapPopup(updated);
}

/** Elimina un pop-up persistido en la API. */
export async function deleteResourcePopup(popupId: string): Promise<void> {
	await apiRequest(`/api/popups/${popupId}/`, { method: "DELETE" });
}

/** Serializa únicamente los campos modificados y admite subida o limpieza de video. */
export async function updateResource(
	_assignmentId: string,
	resourceId: string,
	changes: Partial<ResourceSummary> & { videoFile?: Blob | null },
	signal?: AbortSignal
): Promise<ResourceSummary | null> {
	const payload: Record<string, unknown> = {};
	if (changes.title !== undefined) payload.title = changes.title;
	if (changes.description !== undefined) payload.description = changes.description;
	if (changes.isHidden !== undefined) payload.is_hidden = changes.isHidden;
	if (changes.isDraft !== undefined) payload.is_draft = changes.isDraft;
	if (changes.videoUrl !== undefined) payload.video_url = changes.videoUrl;
	if (changes.videoFile === null) payload.clear_video_file = true;
	if (changes.trimStart !== undefined) payload.trim_start = changes.trimStart;
	if (changes.trimEnd !== undefined) payload.trim_end = changes.trimEnd;
	if (changes.unitId !== undefined && !Number.isNaN(Number(changes.unitId))) {
		payload.unidad = Number(changes.unitId);
	}

	if (Object.keys(payload).length > 0 || changes.videoFile instanceof Blob) {
		let body: BodyInit;
		if (changes.videoFile instanceof Blob) {
			const form = new FormData();
			Object.entries(payload).forEach(([key, value]) => form.append(key, String(value)));
			form.append("video_file", changes.videoFile, "video.webm");
			body = form;
		} else {
			body = JSON.stringify(payload);
		}
		const result = await apiRequest<BackendRecurso>(`/api/recursos/${resourceId}/`, {
			method: "PATCH",
			body,
			signal
		});
		return mapResource(result, new Map());
	}
	return null;
}

/** Crea material como multipart/form-data si es archivo o JSON si es enlace. */
export async function createResourceDocument(
	resourceId: string,
	changes: ResourceDocumentChanges
): Promise<ResourceMaterial> {
	const body: BodyInit = changes.file
		? (() => {
			const form = new FormData();
			form.append("recurso", resourceId);
			form.append("title", changes.title);
			form.append("description", changes.description);
			form.append("format", changes.format);
			form.append("archivo", changes.file);
			return form;
		})()
		: JSON.stringify({
			recurso: Number(resourceId),
			title: changes.title,
			description: changes.description,
			format: changes.format,
			url: changes.url
		});
	const result = await apiRequest<BackendDocumento>("/api/documentos/", {
		method: "POST",
		body
	});
	return mapMaterial(result);
}

/** Actualiza metadatos y permite reemplazar archivo o limpiar el adjunto. */
export async function updateResourceDocument(
	documentId: string,
	changes: ResourceDocumentChanges
): Promise<ResourceMaterial> {
	const payload: Record<string, unknown> = {
		title: changes.title,
		description: changes.description,
		format: changes.format
	};
	payload.url = changes.url;
	if (changes.clearFile) payload.clear_archivo = true;
	let body: BodyInit;
	if (changes.file) {
		const form = new FormData();
		Object.entries(payload).forEach(([key, value]) => form.append(key, String(value)));
		form.append("archivo", changes.file);
		body = form;
	} else {
		body = JSON.stringify(payload);
	}
	const result = await apiRequest<BackendDocumento>(`/api/documentos/${documentId}/`, {
		method: "PATCH",
		body
	});
	return mapMaterial(result);
}

/** Elimina un documento asociado a un recurso. */
export async function deleteResourceDocument(documentId: string): Promise<void> {
	await apiRequest(`/api/documentos/${documentId}/`, { method: "DELETE" });
}

/** Elimina un recurso por su ID; la asignatura solo forma parte de la firma común. */
export async function deleteResource(_assignmentId: string, resourceId: string): Promise<void> {
	await apiRequest(`/api/recursos/${resourceId}/`, {
		method: "DELETE"
	});
}

/** Publica un comentario de asignatura o una respuesta a otro comentario. */
export async function addCourseComment(
	assignmentId: string,
	comment: Pick<CourseComment, "text" | "parentId">
): Promise<CourseComment> {
	const created = await apiRequest<BackendComentario>(
		`/api/asignaturas/${assignmentId}/comentarios/`,
		{
			method: "POST",
			body: JSON.stringify({
				text: comment.text,
				respuesta_a: comment.parentId ? Number(comment.parentId) : null
			})
		}
	);
	return mapComment(created);
}

/** Publica un comentario o respuesta asociado a un recurso. */
export async function addResourceComment(
	_assignmentId: string,
	resourceId: string,
	comment: Pick<CourseComment, "text" | "parentId">
): Promise<CourseComment> {
	const created = await apiRequest<BackendComentario>("/api/comentarios/", {
		method: "POST",
		body: JSON.stringify({
			recurso: Number(resourceId),
			text: comment.text,
			respuesta_a: comment.parentId ? Number(comment.parentId) : null
		})
	});
	return mapComment(created);
}

/** Recupera comentarios del detalle; devuelve una lista vacía si el recurso no está disponible. */
export async function getResourceComments(_assignmentId: string, resourceId: string): Promise<CourseComment[]> {
	try {
		const item = await apiRequest<BackendRecurso>(`/api/recursos/${resourceId}/`);
		return Array.isArray(item.comments) ? item.comments.map(mapComment) : [];
	} catch {
		return [];
	}
}

/** Actualiza campos de asignatura y crea unidades nuevas aún no persistidas. */
export async function updateCourse(
	assignmentId: string,
	changes: { title?: string; description?: string; units?: CourseUnit[] }
): Promise<void> {
	const payload: Record<string, unknown> = {};
	if (changes.title !== undefined) payload.title = changes.title;
	if (changes.description !== undefined) payload.description = changes.description;

	if (Object.keys(payload).length > 0) {
		await apiRequest(`/api/asignaturas/${assignmentId}/`, {
			method: "PATCH",
			body: JSON.stringify(payload)
		});
	}

	if (Array.isArray(changes.units)) {
		const existingRaw = await apiRequest<BackendUnidad[] | { results?: BackendUnidad[] }>(
			`/api/asignaturas/${assignmentId}/unidades/`
		);
		const existingIds = new Set(unwrapList(existingRaw).map((u) => String(u.id)));
		for (const unit of changes.units) {
			if (!existingIds.has(unit.id)) {
				await apiRequest(`/api/asignaturas/${assignmentId}/unidades/`, {
					method: "POST",
					body: JSON.stringify({ name: unit.name })
				});
			}
		}
	}
}

/** Resuelve correos a IDs de usuario y reemplaza la lista de alumnos inscritos. */
export async function updateCourseStudents(assignmentId: string, emails: string[]): Promise<void> {
	const normalized = new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean));
	const usersRaw = await apiRequest<BackendUserItem[] | { results?: BackendUserItem[] }>("/api/usuarios/");
	const matchedIds = unwrapList(usersRaw)
		.filter((u) => normalized.has(u.email.toLowerCase()))
		.map((u) => u.id);

	await apiRequest(`/api/asignaturas/${assignmentId}/`, {
		method: "PATCH",
		body: JSON.stringify({ enrolled_students: matchedIds })
	});
}