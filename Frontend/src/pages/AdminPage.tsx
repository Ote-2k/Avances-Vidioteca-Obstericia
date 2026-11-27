import { useEffect, useState, type FormEvent } from "react";
import { createUserWithEmailAndPassword, getAuth, signOut } from "firebase/auth";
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
	const filteredUsers = users.filter((user) => `${user.displayName} ${user.email}`.toLowerCase().includes(search.toLowerCase()));
	const loadUsers = async () => {
		const snapshot = await getDocs(collection(db, "usuarios"));
		setUsers(snapshot.docs.map((item) => ({ uid: item.id, email: String(item.data().email || ""), displayName: String(item.data().displayName || item.data().nombre || "Sin nombre"), role: String(item.data().role || "alumno") })));
		setStatus("");
	};
	useEffect(() => { void loadUsers().catch((error: unknown) => { console.error(error); setStatus("No se pudieron cargar usuarios. Revisa las reglas de Firebase."); }); }, []);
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
		<form className="teacher-form" onSubmit={createTeacher}><input type="email" placeholder="Correo docente" value={teacherEmail} onChange={(event) => setTeacherEmail(event.target.value)} required /><input placeholder="Nombre" value={teacherName} onChange={(event) => setTeacherName(event.target.value)} required /><input type="password" minLength={6} placeholder="Contraseña inicial" value={teacherPassword} onChange={(event) => setTeacherPassword(event.target.value)} required /><button className="button button-primary">Crear profesor</button></form>
		<label className="search-label">Buscar usuario<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
		<div className="management-list">{filteredUsers.map((user) => <article className="management-row" key={user.uid}><span><strong>{user.displayName}</strong><small>{user.email}</small></span><div><select aria-label={`Rol de ${user.email}`} value={user.role} onChange={(event) => void changeRole(user.uid, event.target.value)}><option value="alumno">Alumno</option><option value="profesor">Profesor</option><option value="admin">Admin</option></select><button className="button button-danger" onClick={() => void removeUser(user.uid)}>Eliminar perfil</button></div></article>)}</div>
	</WorkspaceLayout>;
}
