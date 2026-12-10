import { apiRequest } from "./api";

export type NavigationItemType = "asignatura" | "unidad" | "recurso";

export interface StudentNavigationItem {
	key: string;
	serverId?: string;
	type: NavigationItemType;
	assignmentId: string;
	targetId?: string;
	assignmentTitle: string;
	title: string;
	href: string;
	savedAt?: number;
	visitedAt?: number;
}

export function assignmentNavigationItem(assignmentId: string, assignmentTitle: string): StudentNavigationItem {
	return {
		key: `asignatura:${assignmentId}`,
		type: "asignatura",
		assignmentId,
		assignmentTitle,
		title: assignmentTitle,
		href: `/profesor/asignaturas/${encodeURIComponent(assignmentId)}`
	};
}

export function unitNavigationItem(assignmentId: string, assignmentTitle: string, unitId: string, unitTitle: string): StudentNavigationItem {
	return {
		key: `unidad:${assignmentId}:${unitId}`,
		type: "unidad",
		assignmentId,
		targetId: unitId,
		assignmentTitle,
		title: unitTitle,
		href: `/profesor/asignaturas/${encodeURIComponent(assignmentId)}#unit-${encodeURIComponent(unitId)}`
	};
}

export function resourceNavigationItem(assignmentId: string, assignmentTitle: string, resourceId: string, resourceTitle: string): StudentNavigationItem {
	return {
		key: `recurso:${assignmentId}:${resourceId}`,
		type: "recurso",
		assignmentId,
		targetId: resourceId,
		assignmentTitle,
		title: resourceTitle,
		href: `/profesor/asignaturas/${encodeURIComponent(assignmentId)}/recursos/${encodeURIComponent(resourceId)}`
	};
}

interface BackendNavigationItem {
	id: number;
	key?: string;
	type: NavigationItemType;
	target_id: number;
	assignment_id: number;
	assignment_title: string;
	title: string;
	href: string;
	saved_at?: string;
	visited_at?: string;
}

function unwrapList<T>(payload: T[] | { results?: T[] }): T[] {
	if (Array.isArray(payload)) return payload;
	if (payload && Array.isArray(payload.results)) return payload.results;
	return [];
}

function navigationKey(type: NavigationItemType, assignmentId: string, targetId: string): string {
	if (type === "asignatura") return `asignatura:${targetId}`;
	return `${type}:${assignmentId}:${targetId}`;
}

function mapNavigationItem(item: BackendNavigationItem): StudentNavigationItem {
	const assignmentId = String(item.assignment_id);
	const targetId = String(item.target_id);
	const savedAt = item.saved_at ? Date.parse(item.saved_at) : undefined;
	const visitedAt = item.visited_at ? Date.parse(item.visited_at) : undefined;
	return {
		key: item.key || navigationKey(item.type, assignmentId, targetId),
		serverId: String(item.id),
		type: item.type,
		assignmentId,
		...(item.type === "asignatura" ? {} : { targetId }),
		assignmentTitle: item.assignment_title,
		title: item.title,
		href: item.href,
		...(savedAt !== undefined && Number.isFinite(savedAt) ? { savedAt } : {}),
		...(visitedAt !== undefined && Number.isFinite(visitedAt) ? { visitedAt } : {})
	};
}

function getTargetId(item: StudentNavigationItem): number {
	const targetId = Number(item.type === "asignatura" ? item.assignmentId : item.targetId);
	if (!Number.isInteger(targetId) || targetId < 1) {
		throw new Error("No se pudo determinar el contenido que se guardará.");
	}
	return targetId;
}

export async function loadStudentNavigation(_uid: string): Promise<{
	favorites: StudentNavigationItem[];
	history: StudentNavigationItem[];
}> {
	const [favoritesRaw, historyRaw] = await Promise.all([
		apiRequest<BackendNavigationItem[] | { results?: BackendNavigationItem[] }>("/api/favoritos/"),
		apiRequest<BackendNavigationItem[] | { results?: BackendNavigationItem[] }>("/api/historial/")
	]);
	return {
		favorites: unwrapList(favoritesRaw).map(mapNavigationItem),
		history: unwrapList(historyRaw).map(mapNavigationItem)
	};
}

export async function saveStudentFavorite(
	_uid: string,
	item: StudentNavigationItem
): Promise<StudentNavigationItem> {
	const saved = await apiRequest<BackendNavigationItem>("/api/favoritos/", {
		method: "POST",
		body: JSON.stringify({ type: item.type, target_id: getTargetId(item) })
	});
	return mapNavigationItem(saved);
}

export async function removeStudentFavorite(
	_uid: string,
	item: StudentNavigationItem
): Promise<void> {
	if (!item.serverId) throw new Error("No se encontró el identificador del favorito en el servidor.");
	await apiRequest(`/api/favoritos/${item.serverId}/`, { method: "DELETE" });
}

export async function recordStudentVisit(
	_uid: string,
	item: StudentNavigationItem
): Promise<StudentNavigationItem[]> {
	await apiRequest<BackendNavigationItem>("/api/historial/", {
		method: "POST",
		body: JSON.stringify({ type: item.type, target_id: getTargetId(item) })
	});
	const historyRaw = await apiRequest<BackendNavigationItem[] | { results?: BackendNavigationItem[] }>(
		"/api/historial/"
	);
	return unwrapList(historyRaw).map(mapNavigationItem);
}