/**
 * Servicios de dominio para asignaturas, recursos y comentarios.
 *
 * Este módulo actúa como capa de acceso a Firestore y encapsula la lógica de
 * lectura/escritura del contenido educativo: cursos, estudiantes, material y
 * comentarios de cada recurso.
 */
import {
	addDoc,
	arrayUnion,
	collection,
	deleteDoc,
	doc,
	getDoc,
	getDocs,
	query,
	serverTimestamp,
	updateDoc,
	where,
	writeBatch
} from "firebase/firestore";
import { db } from "../firebase";
import type { CourseComment, CourseSummary, CourseUnit, ResourceSummary, UserRole } from "../types";

export interface CourseView extends CourseSummary {
	units: CourseUnit[];
	comments: CourseComment[];
	resources: ResourceSummary[];
}

const assignments = collection(db, "asignaturas");

/**
 * Normaliza un documento de recurso de Firestore al tipo del dominio de la app.
 */
function normalizeResource(id: string, data: Record<string, unknown>): ResourceSummary {
	return {
		id,
		title: String(data.title || "Recurso sin título"),
		description: String(data.description || ""),
		thumbnailUrl: String(data.thumbnailUrl || ""),
		duration: String(data.duration || ""),
		unitId: String(data.unitId || "unidad-principal"),
		unit: String(data.unit || "Unidad principal"),
		isHidden: data.isHidden === true,
		isDraft: data.isDraft === true,
		videoUrl: typeof data.videoUrl === "string" ? data.videoUrl : undefined,
		videoLocalKey: typeof data.videoLocalKey === "string" ? data.videoLocalKey : undefined,
		trimStart: typeof data.trimStart === "number" ? data.trimStart : 0,
		trimEnd: typeof data.trimEnd === "number" ? data.trimEnd : null,
		materials: Array.isArray(data.materials) ? data.materials as ResourceSummary["materials"] : [],
		popups: Array.isArray(data.popups) ? data.popups as ResourceSummary["popups"] : []
	};
}

function getProfessorUids(data: Record<string, unknown>): string[] {
	const assignedUids = Array.isArray(data.professorUids)
		? data.professorUids.filter((uid): uid is string => typeof uid === "string")
		: [];
	const ownerUid = typeof data.ownerUid === "string" ? [data.ownerUid] : [];
	return [...new Set([...assignedUids, ...ownerUid])];
}

/**
 * Devuelve la lista de asignaturas visibles para el rol actual.
 * Los alumnos reciben todas las asignaturas publicadas.
 */
export async function listAssignments(role: UserRole, uid: string, _email = ""): Promise<CourseSummary[]> {
	const snapshots = role === "alumno"
		? [await getDocs(query(assignments, where("published", "==", true)))]
		: role === "profesor"
			? await Promise.all([
				getDocs(query(assignments, where("ownerUid", "==", uid))),
				getDocs(query(assignments, where("professorUids", "array-contains", uid)))
			])
			: [await getDocs(assignments)];
	const results = new Map<string, CourseSummary>();
	for (const snapshot of snapshots) {
		for (const item of snapshot.docs) {
			const data = item.data();
			results.set(item.id, {
				id: item.id,
				title: String(data.course?.title || "Asignatura sin nombre"),
				description: String(data.course?.description || ""),
				coverUrl: String(data.course?.coverUrl || ""),
				coverLocalKey: typeof data.course?.coverLocalKey === "string" ? data.course.coverLocalKey : undefined,
				ownerUid: data.ownerUid,
				professorUids: getProfessorUids(data),
				published: data.published === true,
				estudiantesInscritos: Array.isArray(data.estudiantesInscritos) ? data.estudiantesInscritos : undefined
			});
		}
	}
	return [...results.values()];
}

/**
 * Carga una asignatura completa con sus recursos, unidades y comentarios.
 */
export async function getCourse(assignmentId: string, role: UserRole, _email = ""): Promise<CourseView | null> {
	const assignmentRef = doc(db, "asignaturas", assignmentId);
	const snapshot = await getDoc(assignmentRef);
	if (!snapshot.exists()) return null;
	const saved = snapshot.data();
	if (role === "alumno" && saved.published !== true) return null;
	const resourceCollection = collection(assignmentRef, "recursos");
	const resourceSnapshot = await getDocs(role === "alumno"
		? query(resourceCollection, where("isHidden", "==", false))
		: resourceCollection);
	const units = Array.isArray(saved.course?.units) ? saved.course.units as CourseUnit[] : [{ id: "unidad-principal", name: "Unidad principal" }];
	const resources = resourceSnapshot.docs
		.map((item) => normalizeResource(item.id, item.data()))
		.filter((item) => role !== "alumno" || (!item.isHidden && !item.isDraft));
	return {
		id: snapshot.id,
		title: String(saved.course?.title || "Asignatura sin nombre"),
		description: String(saved.course?.description || ""),
		coverUrl: String(saved.course?.coverUrl || ""),
		coverLocalKey: typeof saved.course?.coverLocalKey === "string" ? saved.course.coverLocalKey : undefined,
		ownerUid: saved.ownerUid,
		professorUids: getProfessorUids(saved),
		published: saved.published === true,
		estudiantesInscritos: Array.isArray(saved.estudiantesInscritos) ? saved.estudiantesInscritos as string[] : undefined,
		units,
		comments: Array.isArray(saved.comments?.course) ? saved.comments.course as CourseComment[] : [],
		resources
	};
}

export async function getAssignmentTitle(assignmentId: string, role: UserRole, _email = ""): Promise<string | null> {
	const snapshot = await getDoc(doc(db, "asignaturas", assignmentId));
	if (!snapshot.exists()) return null;
	const saved = snapshot.data();
	if (role === "alumno" && saved.published !== true) return null;
	return String(saved.course?.title || "Asignatura sin nombre");
}

/**
 * Crea una nueva asignatura con estructura base para unidades y comentarios.
 */
export async function createAssignment(title: string, professorUids: string[], coverLocalKey = ""): Promise<string> {
	const assignedUids = [...new Set(professorUids.filter(Boolean))];
	if (!assignedUids.length) throw new Error("Asigna al menos un profesor.");
	const created = await addDoc(assignments, {
		course: { title, description: "", coverUrl: "", coverLocalKey, units: [{ id: "unidad-principal", name: "Unidad principal" }] },
		comments: { course: [] },
		ownerUid: assignedUids[0],
		professorUids: assignedUids,
		published: true,
		createdAt: serverTimestamp()
	});
	return created.id;
}

/**
 * Renombra una asignatura existente.
 */
export async function renameAssignment(id: string, title: string): Promise<void> {
	await updateDoc(doc(db, "asignaturas", id), { "course.title": title, updatedAt: serverTimestamp() });
}

export async function updateAssignmentDetails(id: string, title: string, professorUids: string[], coverLocalKey?: string): Promise<void> {
	const assignedUids = [...new Set(professorUids.filter(Boolean))];
	if (!assignedUids.length) throw new Error("Asigna al menos un profesor.");
	await updateDoc(doc(db, "asignaturas", id), {
		"course.title": title,
		ownerUid: assignedUids[0],
		professorUids: assignedUids,
		...(coverLocalKey ? { "course.coverLocalKey": coverLocalKey } : {}),
		updatedAt: serverTimestamp()
	});
}

/**
 * Elimina completamente una asignatura y todos sus recursos hijos.
 */
export async function deleteAssignment(id: string): Promise<void> {
	const resourceSnapshot = await getDocs(collection(db, "asignaturas", id, "recursos"));
	for (let offset = 0; offset < resourceSnapshot.docs.length; offset += 450) {
		const batch = writeBatch(db);
		resourceSnapshot.docs.slice(offset, offset + 450).forEach((resource) => batch.delete(resource.ref));
		await batch.commit();
	}
	await deleteDoc(doc(db, "asignaturas", id));
}

/**
 * Crea un recurso vacío dentro de una unidad específica para que luego se complete.
 */
export async function createResource(assignmentId: string, unit: CourseUnit, title: string): Promise<string> {
	const created = await addDoc(collection(db, "asignaturas", assignmentId, "recursos"), {
		title,
		description: "",
		unitId: unit.id,
		unit: unit.name,
		isHidden: true,
		isDraft: true,
		materials: [],
		popups: [],
		comments: []
	});
	return created.id;
}

/**
 * Retorna un recurso concreto según el permiso del usuario actual.
 */
export async function getResource(assignmentId: string, resourceId: string, role: UserRole): Promise<ResourceSummary | null> {
	const resourceRef = doc(db, "asignaturas", assignmentId, "recursos", resourceId);
	const snapshot = await getDoc(resourceRef);
	if (!snapshot.exists()) return null;
	const resource = normalizeResource(snapshot.id, snapshot.data());
	if (role === "alumno" && (resource.isHidden || resource.isDraft)) return null;
	return resource;
}

/**
 * Actualiza campos de un recurso sin reemplazar el documento completo.
 */
export async function updateResource(assignmentId: string, resourceId: string, changes: Partial<ResourceSummary>): Promise<void> {
	await updateDoc(doc(db, "asignaturas", assignmentId, "recursos", resourceId), changes);
}

/**
 * Elimina un recurso concreto de una asignatura.
 */
export async function deleteResource(assignmentId: string, resourceId: string): Promise<void> {
	await deleteDoc(doc(db, "asignaturas", assignmentId, "recursos", resourceId));
}

export async function addCourseComment(assignmentId: string, comment: CourseComment): Promise<void> {
	const assignmentRef = doc(db, "asignaturas", assignmentId);
	await updateDoc(assignmentRef, { "comments.course": arrayUnion(comment), updatedAt: serverTimestamp() });
}

export async function addResourceComment(assignmentId: string, resourceId: string, comment: CourseComment): Promise<void> {
	const resourceRef = doc(db, "asignaturas", assignmentId, "recursos", resourceId);
	await updateDoc(resourceRef, { comments: arrayUnion(comment), updatedAt: serverTimestamp() });
}

export async function getResourceComments(assignmentId: string, resourceId: string): Promise<CourseComment[]> {
	const snapshot = await getDoc(doc(db, "asignaturas", assignmentId, "recursos", resourceId));
	const comments = snapshot.data()?.comments;
	return Array.isArray(comments) ? comments as CourseComment[] : [];
}

export async function updateCourse(assignmentId: string, changes: { title?: string; description?: string; units?: CourseUnit[] }): Promise<void> {
	const updates = Object.fromEntries(Object.entries(changes).map(([key, value]) => [`course.${key}`, value]));
	await updateDoc(doc(db, "asignaturas", assignmentId), { ...updates, updatedAt: serverTimestamp() });
}

export async function updateCourseStudents(assignmentId: string, emails: string[]): Promise<void> {
	await updateDoc(doc(db, "asignaturas", assignmentId), {
		estudiantesInscritos: [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))],
		updatedAt: serverTimestamp()
	});
}