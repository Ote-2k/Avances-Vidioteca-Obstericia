export type NavigationItemType = "asignatura" | "unidad" | "recurso";

export interface StudentNavigationItem {
	key: string;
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

const favoritesStorageKey = (uid: string) => `videoteca:favorites:${uid}`;
const historyStorageKey = (uid: string) => `videoteca:history:${uid}`;

function readItems(key: string): StudentNavigationItem[] {
	try {
		const raw = window.localStorage.getItem(key);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? (parsed as StudentNavigationItem[]) : [];
	} catch {
		return [];
	}
}

function writeItems(key: string, items: StudentNavigationItem[]): void {
	try {
		window.localStorage.setItem(key, JSON.stringify(items));
	} catch {
		// Ignora errores de cuota de almacenamiento
	}
}

export async function loadStudentNavigation(uid: string): Promise<{
	favorites: StudentNavigationItem[];
	history: StudentNavigationItem[];
}> {
	const favorites = readItems(favoritesStorageKey(uid)).sort(
		(left, right) => (right.savedAt || 0) - (left.savedAt || 0)
	);
	const history = readItems(historyStorageKey(uid));
	return { favorites, history };
}

export async function saveStudentFavorite(uid: string, item: StudentNavigationItem): Promise<void> {
	const current = readItems(favoritesStorageKey(uid)).filter((entry) => entry.key !== item.key);
	writeItems(favoritesStorageKey(uid), [{ ...item, savedAt: Date.now() }, ...current]);
}

export async function removeStudentFavorite(uid: string, key: string): Promise<void> {
	const current = readItems(favoritesStorageKey(uid)).filter((entry) => entry.key !== key);
	writeItems(favoritesStorageKey(uid), current);
}

export async function recordStudentVisit(uid: string, item: StudentNavigationItem): Promise<StudentNavigationItem[]> {
	const visitedItem = { ...item, visitedAt: Date.now() };
	const entries = readItems(historyStorageKey(uid));
	const updatedEntries = [visitedItem, ...entries].slice(0, 10);
	writeItems(historyStorageKey(uid), updatedEntries);
	return updatedEntries;
}