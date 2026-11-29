import { useEffect, useState, type FormEvent } from "react";
import { createUserWithEmailAndPassword, getAuth, signOut } from "firebase/auth";
<<<<<<< Updated upstream
import { getApps, initializeApp } from "firebase/app";
import { collection, deleteDoc, doc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { auth, db } from "../firebase";

interface AdminUser {
	uid: string;
	email: string;
	displayName: string;
	role: string;
}

export function AdminPage() {
	const [users, setUsers] = useState<AdminUser[]>([]);
	const [status, setStatus] = useState("Cargando usuarios...");
	const [search, setSearch] = useState("");
	const [teacherEmail, setTeacherEmail] = useState("");
	const [teacherName, setTeacherName] = useState("");
	const [teacherPassword, setTeacherPassword] = useState("");
=======
import { collection, deleteDoc, doc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { getApps, initializeApp } from "firebase/app";
import { CourseThumbnail } from "../components/CourseThumbnail";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { auth, db } from "../firebase";
import { createAssignment, deleteAssignment, updateAssignmentDetails } from "../services/courses";
import { deleteCourseCover, saveCourseCover } from "../services/courseCovers";
import type { CourseSummary } from "../types";

export function AdminPage() {
	const [users, setUsers] = useState<{ uid: string; email: string; displayName: string; role: string }[]>([]);
	const [assignments, setAssignments] = useState<CourseSummary[]>([]);
	const [status, setStatus] = useState("");
	const [usersLoading, setUsersLoading] = useState(true);
	const [assignmentsLoading, setAssignmentsLoading] = useState(true);
	const [usersError, setUsersError] = useState("");
	const [assignmentsError, setAssignmentsError] = useState("");
	const [search, setSearch] = useState("");
	const [assignmentTitle, setAssignmentTitle] = useState("");
	const [assignmentTeacher, setAssignmentTeacher] = useState("");
	const [assignmentCover, setAssignmentCover] = useState<File | null>(null);
	const [assignmentCoverPreview, setAssignmentCoverPreview] = useState("");
	const [assignmentBusy, setAssignmentBusy] = useState(false);
	const [editingAssignmentId, setEditingAssignmentId] = useState("");
	const [editingAssignmentTitle, setEditingAssignmentTitle] = useState("");
	const [editingAssignmentCover, setEditingAssignmentCover] = useState<File | null>(null);
	const [editingAssignmentCoverPreview, setEditingAssignmentCoverPreview] = useState("");
	const [assignmentActionBusyId, setAssignmentActionBusyId] = useState("");
	const [teacherEmail, setTeacherEmail] = useState("");
	const [teacherName, setTeacherName] = useState("");
	const [teacherPassword, setTeacherPassword] = useState("");
	const teachers = users.filter((user) => user.role === "profesor");
>>>>>>> Stashed changes
	const filteredUsers = users.filter((user) => `${user.displayName} ${user.email}`.toLowerCase().includes(search.toLowerCase()));
	const loadUsers = async () => {
		const snapshot = await getDocs(collection(db, "usuarios"));
		setUsers(snapshot.docs.map((item) => ({ uid: item.id, email: String(item.data().email || ""), displayName: String(item.data().displayName || item.data().nombre || "Sin nombre"), role: String(item.data().role || "alumno") })));
<<<<<<< Updated upstream
		setStatus("");
	};
	useEffect(() => { void loadUsers().catch((error: unknown) => { console.error(error); setStatus("No se pudieron cargar usuarios. Revisa las reglas de Firebase."); }); }, []);
=======
		setUsersError("");
		setUsersLoading(false);
	};
	const loadAssignments = async () => {
		const snapshot = await getDocs(collection(db, "asignaturas"));
		setAssignments(snapshot.docs.map((item) => {
			const data = item.data();
			return {
				id: item.id,
				title: String(data.course?.title || "Asignatura sin nombre"),
				description: String(data.course?.description || ""),
				coverUrl: String(data.course?.coverUrl || ""),
				coverLocalKey: typeof data.course?.coverLocalKey === "string" ? data.course.coverLocalKey : undefined,
				ownerUid: typeof data.ownerUid === "string" ? data.ownerUid : undefined,
				published: data.published === true
			};
		}));
		setAssignmentsError("");
		setAssignmentsLoading(false);
	};
	useEffect(() => {
		void loadUsers().catch((error: unknown) => {
			console.error("No se pudieron cargar usuarios:", error);
			setUsersError(`No se pudieron cargar usuarios${error instanceof Error ? `: ${error.message}` : ". Revisa las reglas de Firebase."}`);
			setUsersLoading(false);
		});
		void loadAssignments().catch((error: unknown) => {
			console.error("No se pudieron cargar asignaturas:", error);
			setAssignmentsError(`No se pudieron cargar asignaturas${error instanceof Error ? `: ${error.message}` : ". Revisa las reglas de Firebase."}`);
			setAssignmentsLoading(false);
		});
	}, []);
	useEffect(() => {
		if (!assignmentCover) {
			setAssignmentCoverPreview("");
			return;
		}
		const previewUrl = URL.createObjectURL(assignmentCover);
		setAssignmentCoverPreview(previewUrl);
		return () => URL.revokeObjectURL(previewUrl);
	}, [assignmentCover]);
	useEffect(() => {
		if (!editingAssignmentCover) {
			setEditingAssignmentCoverPreview("");
			return;
		}
		const previewUrl = URL.createObjectURL(editingAssignmentCover);
		setEditingAssignmentCoverPreview(previewUrl);
		return () => URL.revokeObjectURL(previewUrl);
	}, [editingAssignmentCover]);
	async function createNewAssignment(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!assignmentTitle.trim() || !assignmentTeacher || !assignmentCover) return;
		const formElement = event.currentTarget;
		if (!["image/jpeg", "image/png", "image/webp"].includes(assignmentCover.type)) {
			setStatus("La miniatura debe estar en formato JPG, PNG o WebP.");
			return;
		}
		if (assignmentCover.size >= 5 * 1024 * 1024) {
			setStatus("La miniatura debe pesar menos de 5 MB.");
			return;
		}

		setAssignmentBusy(true);
		const coverLocalKey = crypto.randomUUID();
		let coverSaved = false;
		let createdAssignment = false;
		try {
			setStatus("Guardando miniatura en este navegador...");
			await saveCourseCover(coverLocalKey, assignmentCover);
			coverSaved = true;
			setStatus("Creando asignatura...");
			const title = assignmentTitle.trim();
			const assignmentId = await createAssignment(title, assignmentTeacher, coverLocalKey);
			createdAssignment = true;
			setAssignments((current) => [...current, {
				id: assignmentId,
				title,
				coverLocalKey,
				ownerUid: assignmentTeacher,
				published: true
			}]);
			setAssignmentTitle("");
			setAssignmentTeacher("");
			setAssignmentCover(null);
			formElement.reset();
			setStatus("Asignatura creada y asignada al profesor.");
		} catch (error) {
			console.error(error);
			if (coverSaved && !createdAssignment) {
				await deleteCourseCover(coverLocalKey).catch((cleanupError: unknown) => console.warn("No se pudo limpiar la miniatura guardada.", cleanupError));
			}
			setStatus(error instanceof Error ? `No se pudo crear la asignatura: ${error.message}` : "No se pudo crear la asignatura.");
		} finally {
			setAssignmentBusy(false);
		}
	}
	function startEditingAssignment(assignment: CourseSummary) {
		setEditingAssignmentId(assignment.id);
		setEditingAssignmentTitle(assignment.title);
		setEditingAssignmentCover(null);
	}
	function cancelEditingAssignment() {
		setEditingAssignmentId("");
		setEditingAssignmentTitle("");
		setEditingAssignmentCover(null);
	}
	async function saveAssignmentDetails(event: FormEvent<HTMLFormElement>, assignment: CourseSummary) {
		event.preventDefault();
		const title = editingAssignmentTitle.trim();
		if (!title) return;
		setAssignmentActionBusyId(assignment.id);
		const newCoverKey = editingAssignmentCover ? crypto.randomUUID() : undefined;
		let newCoverSaved = false;
		try {
			if (editingAssignmentCover && newCoverKey) {
				await saveCourseCover(newCoverKey, editingAssignmentCover);
				newCoverSaved = true;
			}
			await updateAssignmentDetails(assignment.id, title, newCoverKey);
			setAssignments((current) => current.map((item) => item.id === assignment.id
				? { ...item, title, ...(newCoverKey ? { coverLocalKey: newCoverKey, coverUrl: "" } : {}) }
				: item));
			if (newCoverKey && assignment.coverLocalKey) {
				await deleteCourseCover(assignment.coverLocalKey).catch((error: unknown) => console.warn("No se pudo eliminar la miniatura anterior.", error));
			}
			setStatus("Asignatura actualizada.");
			cancelEditingAssignment();
		} catch (error) {
			console.error("No se pudo actualizar la asignatura:", error);
			if (newCoverSaved && newCoverKey) {
				await deleteCourseCover(newCoverKey).catch((cleanupError: unknown) => console.warn("No se pudo limpiar la nueva miniatura.", cleanupError));
			}
			setStatus(error instanceof Error ? `No se pudo actualizar la asignatura: ${error.message}` : "No se pudo actualizar la asignatura.");
		} finally {
			setAssignmentActionBusyId("");
		}
	}
	async function removeAssignment(assignment: CourseSummary) {
		if (!window.confirm(`¿Eliminar la asignatura “${assignment.title}” y todos sus recursos?`)) return;
		setAssignmentActionBusyId(assignment.id);
		try {
			await deleteAssignment(assignment.id);
			setAssignments((current) => current.filter((item) => item.id !== assignment.id));
			if (assignment.coverLocalKey) {
				await deleteCourseCover(assignment.coverLocalKey).catch((error: unknown) => console.warn("No se pudo eliminar la miniatura local.", error));
			}
			setStatus("Asignatura y recursos eliminados.");
			if (editingAssignmentId === assignment.id) cancelEditingAssignment();
		} catch (error) {
			console.error("No se pudo eliminar la asignatura:", error);
			setStatus(error instanceof Error ? `No se pudo eliminar la asignatura: ${error.message}` : "No se pudo eliminar la asignatura.");
		} finally {
			setAssignmentActionBusyId("");
		}
	}
>>>>>>> Stashed changes
	async function changeRole(uid: string, role: string) {
		try { await updateDoc(doc(db, "usuarios", uid), { role }); await loadUsers(); setStatus("Rol actualizado."); }
		catch (error) { console.error(error); setStatus("No se pudo actualizar el rol."); }
	}
	async function removeUser(uid: string) {
		if (!window.confirm("¿Eliminar el perfil de este usuario?")) return;
		if (uid === auth.currentUser?.uid) { setStatus("No puedes eliminar tu propio perfil activo."); return; }
		try { await deleteDoc(doc(db, "usuarios", uid)); await loadUsers(); setStatus("Perfil eliminado."); }
		catch (error) { console.error(error); setStatus("No se pudo eliminar el perfil."); }
	}
	async function createTeacher(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const secondaryName = "VideotecaAdminSecondary";
		const secondaryApp = getApps().find((app) => app.name === secondaryName) || initializeApp(auth.app.options, secondaryName);
		const secondaryAuth = getAuth(secondaryApp);
		try {
			const credential = await createUserWithEmailAndPassword(secondaryAuth, teacherEmail.trim(), teacherPassword);
			await setDoc(doc(db, "usuarios", credential.user.uid), { displayName: teacherName.trim(), email: teacherEmail.trim(), role: "profesor", createdAt: new Date().toISOString() });
			await signOut(secondaryAuth);
			await loadUsers();
			setTeacherEmail(""); setTeacherName(""); setTeacherPassword(""); setStatus("Cuenta de profesor creada.");
		} catch (error) { console.error(error); setStatus(error instanceof Error ? error.message : "No se pudo crear el profesor."); }
	}
	return <WorkspaceLayout title="Gestión de usuarios">
		{status && <p className="status" role="status">{status}</p>}
<<<<<<< Updated upstream
		<form className="teacher-form" onSubmit={createTeacher}><input type="email" placeholder="Correo docente" value={teacherEmail} onChange={(event) => setTeacherEmail(event.target.value)} required /><input placeholder="Nombre" value={teacherName} onChange={(event) => setTeacherName(event.target.value)} required /><input type="password" minLength={6} placeholder="Contraseña inicial" value={teacherPassword} onChange={(event) => setTeacherPassword(event.target.value)} required /><button className="button button-primary">Crear profesor</button></form>
		<label className="search-label">Buscar usuario<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
		<div className="management-list">{filteredUsers.map((user) => <article className="management-row" key={user.uid}><span><strong>{user.displayName}</strong><small>{user.email}</small></span><div><select aria-label={`Rol de ${user.email}`} value={user.role} onChange={(event) => void changeRole(user.uid, event.target.value)}><option value="alumno">Alumno</option><option value="profesor">Profesor</option><option value="admin">Admin</option></select><button className="button button-danger" onClick={() => void removeUser(user.uid)}>Eliminar perfil</button></div></article>)}</div>
=======
		{usersError && <p className="status" role="alert">{usersError}</p>}
		{assignmentsError && <p className="status" role="alert">{assignmentsError}</p>}
		<section className="assignment-management">
			<h2>Asignaturas existentes</h2>
			{assignmentsLoading
				? <p className="muted" role="status">Cargando asignaturas...</p>
				: assignments.length === 0 && !assignmentsError
				? <p className="muted">No hay asignaturas creadas.</p>
				: <div className="management-list">{assignments.map((assignment) => {
					const teacher = users.find((user) => user.uid === assignment.ownerUid);
					return <article className="management-row" key={assignment.id}>
						{editingAssignmentId === assignment.id
							? <form className="assignment-edit-form" onSubmit={(event) => void saveAssignmentDetails(event, assignment)}>
								<CourseThumbnail course={assignment} className="assignment-cover-preview" />
								<label>Nombre de la asignatura<input maxLength={80} value={editingAssignmentTitle} onChange={(event) => setEditingAssignmentTitle(event.target.value)} required /></label>
								<label>Nueva miniatura (opcional)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setEditingAssignmentCover(event.target.files?.[0] || null)} /></label>
								{editingAssignmentCoverPreview && <img className="assignment-cover-preview" src={editingAssignmentCoverPreview} alt="Vista previa de la nueva miniatura" />}
								<div><button className="button button-primary" disabled={assignmentActionBusyId === assignment.id}>{assignmentActionBusyId === assignment.id ? "Guardando..." : "Guardar cambios"}</button><button className="button button-quiet" type="button" onClick={cancelEditingAssignment} disabled={assignmentActionBusyId === assignment.id}>Cancelar</button></div>
							</form>
							: <><span><CourseThumbnail course={assignment} className="assignment-cover-preview" /><strong>{assignment.title}</strong><small>{teacher ? `Profesor: ${teacher.displayName} · ${teacher.email}` : "Profesor no disponible"}</small></span><div><button className="button button-quiet" onClick={() => startEditingAssignment(assignment)} disabled={Boolean(assignmentActionBusyId)}>Modificar</button><button className="button button-danger" onClick={() => void removeAssignment(assignment)} disabled={Boolean(assignmentActionBusyId)}>{assignmentActionBusyId === assignment.id ? "Eliminando..." : "Eliminar"}</button></div></>}
					</article>;
				})}</div>}
		</section>
		<section className="assignment-management">
			<h2>Nueva asignatura</h2>
			<form className="assignment-create-form" onSubmit={createNewAssignment}>
				<label>Nombre de la asignatura<input maxLength={80} value={assignmentTitle} onChange={(event) => setAssignmentTitle(event.target.value)} required /></label>
				<label>Profesor responsable<select value={assignmentTeacher} onChange={(event) => setAssignmentTeacher(event.target.value)} required><option value="" disabled>Selecciona un profesor</option>{teachers.map((teacher) => <option key={teacher.uid} value={teacher.uid}>{teacher.displayName} · {teacher.email}</option>)}</select></label>
				<label>Miniatura (JPG, PNG o WebP, máximo 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setAssignmentCover(event.target.files?.[0] || null)} required /></label>
				{assignmentCoverPreview && <img className="assignment-cover-preview" src={assignmentCoverPreview} alt="Vista previa de la miniatura" />}
				<button className="button button-primary" disabled={assignmentBusy || teachers.length === 0}>{assignmentBusy ? "Creando..." : "Crear asignatura"}</button>
				{teachers.length === 0 && <p className="muted">Primero crea una cuenta de profesor para poder asignarle la asignatura.</p>}
			</form>
		</section>
		<form className="teacher-form" onSubmit={createTeacher}><input type="email" placeholder="Correo docente" value={teacherEmail} onChange={(event) => setTeacherEmail(event.target.value)} required /><input placeholder="Nombre" value={teacherName} onChange={(event) => setTeacherName(event.target.value)} required /><input type="password" minLength={6} placeholder="Contraseña inicial" value={teacherPassword} onChange={(event) => setTeacherPassword(event.target.value)} required /><button className="button button-primary">Crear profesor</button></form>
		<label className="search-label">Buscar usuario<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
		<h2>Usuarios registrados</h2>
		{usersLoading
			? <p className="muted" role="status">Cargando usuarios...</p>
			: <div className="management-list">{filteredUsers.map((user) => <article className="management-row" key={user.uid}><span><strong>{user.displayName}</strong><small>{user.email}</small></span><div><select aria-label={`Rol de ${user.email}`} value={user.role} onChange={(event) => void changeRole(user.uid, event.target.value)}><option value="alumno">Alumno</option><option value="profesor">Profesor</option><option value="admin">Admin</option></select><button className="button button-danger" onClick={() => void removeUser(user.uid)}>Eliminar perfil</button></div></article>)}</div>}
>>>>>>> Stashed changes
	</WorkspaceLayout>;
}
