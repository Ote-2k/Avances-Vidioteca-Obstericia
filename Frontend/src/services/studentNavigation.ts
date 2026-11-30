import {
	collection,
	deleteDoc,
	doc,
	getDoc,
	getDocs,
	runTransaction,
	setDoc
} from "firebase/firestore";
import { db } from "../firebase";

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

const userDocument = (uid: string) => doc(db, "usuarios", uid);

export async function loadStudentNavigation(uid: string): Promise<{
	favorites: StudentNavigationItem[];
	history: StudentNavigationItem[];
}> {
	const favoritesRef = collection(userDocument(uid), "favoritos");
	const historyRef = doc(userDocument(uid), "navegacion", "historial");
	const [favoritesSnapshot, historySnapshot] = await Promise.all([
		getDocs(favoritesRef),
		getDoc(historyRef)
	]);
	const favorites = favoritesSnapshot.docs
		.map((favorite) => favorite.data() as StudentNavigationItem)
		.sort((left, right) => (right.savedAt || 0) - (left.savedAt || 0));
	const entries = historySnapshot.data()?.entries;
	const history = Array.isArray(entries) ? entries as StudentNavigationItem[] : [];
	return { favorites, history };
}

export async function saveStudentFavorite(uid: string, item: StudentNavigationItem): Promise<void> {
	await setDoc(doc(collection(userDocument(uid), "favoritos"), item.key), {
		...item,
		savedAt: Date.now()
	});
}

export async function removeStudentFavorite(uid: string, key: string): Promise<void> {
	await deleteDoc(doc(collection(userDocument(uid), "favoritos"), key));
}

export async function recordStudentVisit(uid: string, item: StudentNavigationItem): Promise<StudentNavigationItem[]> {
	const historyRef = doc(userDocument(uid), "navegacion", "historial");
	const visitedItem = { ...item, visitedAt: Date.now() };
	return runTransaction(db, async (transaction) => {
		const snapshot = await transaction.get(historyRef);
		const savedEntries = snapshot.data()?.entries;
		const entries = Array.isArray(savedEntries) ? savedEntries as StudentNavigationItem[] : [];
		const updatedEntries = [visitedItem, ...entries].slice(0, 10);
		transaction.set(historyRef, { entries: updatedEntries });
		return updatedEntries;
	});
}
