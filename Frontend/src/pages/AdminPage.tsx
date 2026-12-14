import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CourseThumbnail } from "../components/CourseThumbnail";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../services/api";
import { createAssignment, deleteAssignment, listAssignments, updateAssignmentDetails } from "../services/courses";
import type { CourseSummary, UserRole } from "../types";

interface BackendUserRecord {
	id: number;
	email: string;
	first_name?: string;
	last_name?: string;
	role?: string;
}

/** Usuario con nombres preparados para la tabla administrativa. */
interface ManagedUser {
	uid: string;
	email: string;
	firstName: string;
	lastName: string;
	displayName: string;
	role: string;
}

/** Consola administrativa para gestionar cuentas, asignaturas y asignaciones docentes. */
export function AdminPage() {
	const { profile } = useAuth();
	const [activeView, setActiveView] = useState<"home" | "assignments" | "users">("home");
	const [users, setUsers] = useState<ManagedUser[]>([]);
	const [assignments, setAssignments] = useState<CourseSummary[]>([]);
	const [status, setStatus] = useState("");
	const [usersLoading, setUsersLoading] = useState(true);
	const [assignmentsLoading, setAssignmentsLoading] = useState(true);
	const [usersError, setUsersError] = useState("");
	const [assignmentsError, setAssignmentsError] = useState("");
	const [search, setSearch] = useState("");
	const [assignmentTitle, setAssignmentTitle] = useState("");
	const [assignmentProfessorUids, setAssignmentProfessorUids] = useState<string[]>([]);
	const [assignmentCover, setAssignmentCover] = useState<File | null>(null);
	const [assignmentCoverPreview, setAssignmentCoverPreview] = useState("");
	const [assignmentDialogOpen, setAssignmentDialogOpen] = useState(false);
	const [assignmentFormError, setAssignmentFormError] = useState("");
	const assignmentDialogRef = useRef<HTMLDialogElement | null>(null);
	const [assignmentBusy, setAssignmentBusy] = useState(false);
	const [editingAssignmentId, setEditingAssignmentId] = useState("");
	const [editingAssignmentTitle, setEditingAssignmentTitle] = useState("");
	const [editingAssignmentDescription, setEditingAssignmentDescription] = useState("");
	const [editingProfessorUids, setEditingProfessorUids] = useState<string[]>([]);
	const [editingAssignmentCover, setEditingAssignmentCover] = useState<File | null>(null);
	const [editingAssignmentCoverPreview, setEditingAssignmentCoverPreview] = useState("");
	const [assignmentActionBusyId, setAssignmentActionBusyId] = useState("");
	const [teacherEmail, setTeacherEmail] = useState("");
	const [teacherName, setTeacherName] = useState("");
	const [teacherLastName, setTeacherLastName] = useState("");
	const [teacherPassword, setTeacherPassword] = useState("");
	const [teacherRole, setTeacherRole] = useState<Exclude<UserRole, "alumno">>("profesor");
	const [userCreationOpen, setUserCreationOpen] = useState(false);
	const [editingUserId, setEditingUserId] = useState("");
	const [editingUserEmail, setEditingUserEmail] = useState("");
	const [editingUserFirstName, setEditingUserFirstName] = useState("");
	const [editingUserLastName, setEditingUserLastName] = useState("");
	const [editingUserPassword, setEditingUserPassword] = useState("");

	const teachers = users.filter((user) => user.role === "profesor" || user.role === "profesor_area");
	const filteredUsers = users.filter((user) =>
		`${user.displayName} ${user.email}`.toLowerCase().includes(search.toLowerCase())
	);

	/** Consulta usuarios y adapta los campos de Django al modelo de la pantalla. */
	const loadUsers = async () => {
		const raw = await apiRequest<BackendUserRecord[] | { results?: BackendUserRecord[] }>("/api/usuarios/");
		const list = Array.isArray(raw) ? raw : Array.isArray(raw?.results) ? raw.results : [];
		setUsers(
			list.map((item) => {
				const fullName = `${item.first_name || ""} ${item.last_name || ""}`.trim();
				return {
					uid: String(item.id),
					email: item.email,
					firstName: item.first_name || "",
					lastName: item.last_name || "",
					displayName: fullName || item.email.split("@")[0] || "Sin nombre",
					role: item.role || "alumno"
				};
			})
		);
		setUsersError("");
		setUsersLoading(false);
	};

	/** Carga todas las asignaturas usando la vista administrativa del servicio. */
	const loadAssignments = async () => {
		const data = await listAssignments("admin", profile?.uid || "");
		setAssignments(data);
		setAssignmentsError("");
		setAssignmentsLoading(false);
	};

	useEffect(() => {
		void loadUsers().catch((error: unknown) => {
			console.error("No se pudieron cargar usuarios:", error);
			setUsersError(error instanceof Error ? error.message : "No se pudieron cargar usuarios.");
			setUsersLoading(false);
		});
		void loadAssignments().catch((error: unknown) => {
			console.error("No se pudieron cargar asignaturas:", error);
			setAssignmentsError(error instanceof Error ? error.message : "No se pudieron cargar asignaturas.");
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

	useEffect(() => {
		const dialog = assignmentDialogRef.current;
		if (!dialog) return;
		if (assignmentDialogOpen && !dialog.open) dialog.showModal();
		else if (!assignmentDialogOpen && dialog.open) dialog.close();
	}, [assignmentDialogOpen]);

	/** Valida miniatura y profesores antes de crear la asignatura en la API. */
	async function createNewAssignment(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!assignmentTitle.trim() || !assignmentCover) return;
		const professorUids = [...new Set(assignmentProfessorUids)];
		if (!professorUids.length) {
			setAssignmentFormError("Selecciona al menos un profesor.");
			return;
		}
		const formElement = event.currentTarget;
		if (!["image/jpeg", "image/png", "image/webp"].includes(assignmentCover.type)) {
			setAssignmentFormError("La miniatura debe estar en formato JPG, PNG o WebP.");
			return;
		}
		if (assignmentCover.size >= 5 * 1024 * 1024) {
			setAssignmentFormError("La miniatura debe pesar menos de 5 MB.");
			return;
		}

		setAssignmentBusy(true);
		setAssignmentFormError("");
		try {
			setStatus("Subiendo miniatura y creando asignatura...");
			const title = assignmentTitle.trim();
			const created = await createAssignment(title, professorUids, assignmentCover);
			setAssignments((current) => [...current, created]);
			setAssignmentTitle("");
			setAssignmentProfessorUids([]);
			setAssignmentCover(null);
			formElement.reset();
			setAssignmentDialogOpen(false);
			setStatus("Asignatura creada correctamente.");
		} catch (error) {
			console.error(error);
			setAssignmentFormError(error instanceof Error ? `No se pudo crear la asignatura: ${error.message}` : "No se pudo crear la asignatura.");
		} finally {
			setAssignmentBusy(false);
		}
	}

	/** Inicializa el formulario de edición con los datos actuales de la asignatura. */
	function startEditingAssignment(assignment: CourseSummary) {
		setEditingAssignmentId(assignment.id);
		setEditingAssignmentTitle(assignment.title);
		setEditingAssignmentDescription(assignment.description || "");
		setEditingProfessorUids(
			assignment.professorUids?.length ? assignment.professorUids : assignment.ownerUid ? [assignment.ownerUid] : []
		);
		setEditingAssignmentCover(null);
	}

	/** Descarta los valores temporales del formulario de edición de asignatura. */
	function cancelEditingAssignment() {
		setEditingAssignmentId("");
		setEditingAssignmentTitle("");
		setEditingAssignmentDescription("");
		setEditingProfessorUids([]);
		setEditingAssignmentCover(null);
	}

	/** Persiste título, profesores y portada y sincroniza la fila local. */
	async function saveAssignmentDetails(event: FormEvent<HTMLFormElement>, assignment: CourseSummary) {
		event.preventDefault();
		const title = editingAssignmentTitle.trim();
		const description = editingAssignmentDescription.trim();
		if (!title) return;
		const professorUids = [...new Set(editingProfessorUids)];
		if (!professorUids.length) {
			window.alert("Selecciona al menos un profesor para la asignatura.");
			return;
		}
		setAssignmentActionBusyId(assignment.id);
		try {
			const updated = await updateAssignmentDetails(
				assignment.id,
				title,
				description,
				professorUids,
				editingAssignmentCover || undefined
			);
			setAssignments((current) =>
				current.map((item) =>
					item.id === assignment.id
						? {
								...item,
								title,
								description,
								coverUrl: updated.coverUrl,
								ownerUid: professorUids[0],
								professorUids
							}
						: item
				)
			);
			setStatus("Asignatura actualizada.");
			cancelEditingAssignment();
		} catch (error) {
			console.error("No se pudo actualizar la asignatura:", error);
			setStatus(error instanceof Error ? `No se pudo actualizar la asignatura: ${error.message}` : "No se pudo actualizar la asignatura.");
		} finally {
			setAssignmentActionBusyId("");
		}
	}

	/** Pide confirmación y elimina la asignatura junto con su contenido asociado. */
	async function removeAssignment(assignment: CourseSummary) {
		if (!window.confirm(`¿Eliminar la asignatura “${assignment.title}” y todos sus recursos?`)) return;
		setAssignmentActionBusyId(assignment.id);
		try {
			await deleteAssignment(assignment.id);
			setAssignments((current) => current.filter((item) => item.id !== assignment.id));
			setStatus("Asignatura y recursos eliminados.");
			if (editingAssignmentId === assignment.id) cancelEditingAssignment();
		} catch (error) {
			console.error("No se pudo eliminar la asignatura:", error);
			setStatus(error instanceof Error ? `No se pudo eliminar la asignatura: ${error.message}` : "No se pudo eliminar la asignatura.");
		} finally {
			setAssignmentActionBusyId("");
		}
	}

	/** Cambia el rol de una cuenta y vuelve a cargar la lista para reflejarlo. */
	async function changeRole(uid: string, role: string) {
		try {
			await apiRequest(`/api/usuarios/manage/${uid}/`, {
				method: "PATCH",
				body: JSON.stringify({ role })
			});
			await loadUsers();
			setStatus("Rol actualizado.");
		} catch (error) {
			console.error(error);
			setStatus(error instanceof Error ? error.message : "No se pudo actualizar el rol.");
		}
	}

	/** Copia los datos actuales a los campos editables del usuario seleccionado. */
	function startEditingUser(user: ManagedUser) {
		setEditingUserId(user.uid);
		setEditingUserEmail(user.email);
		setEditingUserFirstName(user.firstName);
		setEditingUserLastName(user.lastName);
		setEditingUserPassword("");
	}

	/** Envía los datos modificados; la contraseña vacía se interpreta en backend como sin cambio. */
	async function saveUserDetails(event: FormEvent<HTMLFormElement>, user: ManagedUser) {
		event.preventDefault();
		try {
			await apiRequest(`/api/usuarios/manage/${user.uid}/`, {
				method: "PATCH",
				body: JSON.stringify({
					email: editingUserEmail.trim(),
					first_name: editingUserFirstName.trim(),
					last_name: editingUserLastName.trim(),
					password: editingUserPassword,
					role: user.role
				})
			});
			await loadUsers();
			setEditingUserId("");
			setEditingUserPassword("");
			setStatus("Datos del usuario actualizados.");
		} catch (error) {
			console.error("No se pudieron actualizar los datos del usuario:", error);
			setStatus(error instanceof Error ? error.message : "No se pudieron actualizar los datos del usuario.");
		}
	}

	/** Elimina una cuenta tras confirmar y bloquea la eliminación del administrador activo. */
	async function removeUser(uid: string) {
		if (!window.confirm("¿Eliminar el perfil de este usuario?")) return;
		if (uid === profile?.uid) {
			setStatus("No puedes eliminar tu propio perfil activo.");
			return;
		}
		try {
			await apiRequest(`/api/usuarios/manage/${uid}/`, { method: "DELETE" });
			await loadUsers();
			setStatus("Perfil eliminado.");
		} catch (error) {
			console.error(error);
			setStatus(error instanceof Error ? error.message : "No se pudo eliminar el perfil.");
		}
	}

	/** Crea una cuenta mediante el endpoint administrativo de usuarios. */
	async function createUser(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		try {
			await apiRequest("/api/usuarios/manage/", {
				method: "POST",
				body: JSON.stringify({
					email: teacherEmail.trim(),
					first_name: teacherName.trim(),
					last_name: teacherLastName.trim(),
					password: teacherPassword,
					role: teacherRole
				})
			});
			await loadUsers();
			setTeacherEmail("");
			setTeacherName("");
			setTeacherLastName("");
			setTeacherPassword("");
			setTeacherRole("profesor");
			setUserCreationOpen(false);
			const roleLabel = teacherRole === "profesor_area"
				? "profesor de área"
				: teacherRole === "admin"
					? "administrador"
					: "profesor";
			setStatus(`Cuenta de ${roleLabel} creada.`);
		} catch (error) {
			console.error(error);
			setStatus(error instanceof Error ? error.message : "No se pudo crear el usuario.");
		}
	}

	const pageTitle =
		activeView === "home" ? "Administración" : activeView === "assignments" ? "Gestionar asignaturas" : "Gestionar usuarios";

	return (
		<WorkspaceLayout title={pageTitle}>
			{status && (
				<p className="status" role="status">
					{status}
				</p>
			)}
			{activeView === "home" && (
				<nav className="admin-home-grid" aria-label="Opciones de administración">
					<button
						className="admin-menu-card"
						type="button"
						onClick={() => {
							setStatus("");
							setActiveView("assignments");
						}}
					>
						<span className="admin-menu-icon" aria-hidden="true">
							▦
						</span>
						<strong>Gestionar asignaturas</strong>
						<small>Crear, asignar profesores y administrar asignaturas.</small>
					</button>
					<button
						className="admin-menu-card"
						type="button"
						onClick={() => {
							setStatus("");
							setActiveView("users");
						}}
					>
						<span className="admin-menu-icon" aria-hidden="true">
							♙
						</span>
						<strong>Gestionar usuarios</strong>
						<small>Crear profesores, cambiar roles y administrar perfiles.</small>
					</button>
				</nav>
			)}
			{activeView !== "home" && (
				<div className="admin-view-toolbar">
					<button
						className="button button-quiet"
						type="button"
						onClick={() => {
							setStatus("");
							setActiveView("home");
						}}
					>
						← Menú principal
					</button>
				</div>
			)}
			{activeView === "assignments" && (
				<>
					{assignmentsError && (
						<p className="status" role="alert">
							{assignmentsError}
						</p>
					)}
					{assignmentsLoading ? (
						<p className="muted" role="status">
							Cargando asignaturas...
						</p>
					) : (
						<div className="course-grid admin-assignment-grid">
							{assignments.map((assignment) => {
								const professorUids = assignment.professorUids?.length
									? assignment.professorUids
									: assignment.ownerUid
										? [assignment.ownerUid]
										: [];
								const assignedTeachers = professorUids
									.map((uid) => users.find((user) => user.uid === uid))
									.filter((teacher): teacher is (typeof users)[number] => Boolean(teacher));
								return (
									<article className="course-card admin-assignment-card" key={assignment.id}>
										<CourseThumbnail course={assignment} />
										{editingAssignmentId === assignment.id ? (
											<div className="admin-assignment-edit">
												<form className="assignment-edit-form" onSubmit={(event) => void saveAssignmentDetails(event, assignment)}>
													<label>
														Nombre de la asignatura
														<input
															maxLength={80}
															value={editingAssignmentTitle}
															onChange={(event) => setEditingAssignmentTitle(event.target.value)}
															required
														/>
													</label>
													<label>
														Descripción
														<textarea
															maxLength={1000}
															value={editingAssignmentDescription}
															onChange={(event) => setEditingAssignmentDescription(event.target.value)}
															rows={3}
														/>
													</label>
													<fieldset className="teacher-checkbox-group">
														<legend>Profesores asignados</legend>
														{teachers.map((teacher) => (
															<label className="check-label" key={teacher.uid}>
																<input
																	type="checkbox"
																	checked={editingProfessorUids.includes(teacher.uid)}
																	onChange={(event) =>
																		setEditingProfessorUids((current) =>
																			event.target.checked
																				? [...new Set([...current, teacher.uid])]
																				: current.filter((uid) => uid !== teacher.uid)
																		)
																	}
																/>
																<span>
																	{teacher.displayName} · {teacher.email}
																</span>
															</label>
														))}
													</fieldset>
													<label>
														Nueva miniatura (opcional)
														<input
															type="file"
															accept="image/jpeg,image/png,image/webp"
															onChange={(event) => setEditingAssignmentCover(event.target.files?.[0] || null)}
														/>
													</label>
													{editingAssignmentCoverPreview && (
														<img
															className="assignment-cover-preview"
															src={editingAssignmentCoverPreview}
															alt="Vista previa de la nueva miniatura"
														/>
													)}
													<div className="admin-assignment-actions">
														<button className="button button-primary" disabled={assignmentActionBusyId === assignment.id}>
															{assignmentActionBusyId === assignment.id ? "Guardando..." : "Guardar cambios"}
														</button>
														<button
															className="button button-quiet"
															type="button"
															onClick={cancelEditingAssignment}
															disabled={assignmentActionBusyId === assignment.id}
														>
															Cancelar
														</button>
													</div>
												</form>
											</div>
										) : (
											<div className="admin-assignment-info">
												<h2>{assignment.title}</h2>
												<p>{assignment.description || "Recursos de la asignatura"}</p>
												<small>
													{assignedTeachers.length
														? `Profesores: ${assignedTeachers.map((teacher) => teacher.displayName).join(", ")}`
														: "Sin profesores asignados"}
												</small>
												<div className="admin-assignment-actions">
													<Link className="button button-primary" to={`/profesor/asignaturas/${assignment.id}`}>
														Abrir asignatura
													</Link>
													<button
														className="button button-quiet"
														type="button"
														onClick={() => startEditingAssignment(assignment)}
														disabled={Boolean(assignmentActionBusyId)}
													>
														Modificar
													</button>
													<button
														className="button button-danger"
														type="button"
														onClick={() => void removeAssignment(assignment)}
														disabled={Boolean(assignmentActionBusyId)}
													>
														{assignmentActionBusyId === assignment.id ? "Eliminando..." : "Eliminar"}
													</button>
												</div>
											</div>
										)}
									</article>
								);
							})}
							<button
								className="admin-add-assignment"
								type="button"
								aria-label="Agregar asignatura"
								onClick={() => {
									setAssignmentTitle("");
									setAssignmentProfessorUids([]);
									setAssignmentCover(null);
									setAssignmentFormError("");
									setAssignmentDialogOpen(true);
								}}
							>
								<span className="admin-add-assignment-icon" aria-hidden="true">
									+
								</span>
								<strong>Agregar asignatura</strong>
							</button>
						</div>
					)}
					<dialog
						ref={assignmentDialogRef}
						className="resource-share-dialog admin-assignment-dialog"
						aria-labelledby="create-assignment-title"
						onClose={() => setAssignmentDialogOpen(false)}
						onCancel={() => setAssignmentDialogOpen(false)}
						onClick={(event) => {
							if (event.target === event.currentTarget) setAssignmentDialogOpen(false);
						}}
					>
						<div className="resource-share-dialog-header">
							<h2 id="create-assignment-title">Nueva asignatura</h2>
							<button
								className="button button-quiet"
								type="button"
								aria-label="Cerrar"
								onClick={() => setAssignmentDialogOpen(false)}
							>
								×
							</button>
						</div>
						<form className="resource-share-dialog-body assignment-create-form" onSubmit={(event) => void createNewAssignment(event)}>
							<label>
								Nombre de la asignatura
								<input maxLength={80} value={assignmentTitle} onChange={(event) => setAssignmentTitle(event.target.value)} required />
							</label>
							<fieldset className="teacher-checkbox-group">
								<legend>Profesores asignados</legend>
								{teachers.map((teacher) => (
									<label className="check-label" key={teacher.uid}>
										<input
											type="checkbox"
											checked={assignmentProfessorUids.includes(teacher.uid)}
											onChange={(event) =>
												setAssignmentProfessorUids((current) =>
													event.target.checked
														? [...new Set([...current, teacher.uid])]
														: current.filter((uid) => uid !== teacher.uid)
												)
											}
										/>
										<span>
											{teacher.displayName} · {teacher.email}
										</span>
									</label>
								))}
								{teachers.length === 0 && (
									<p className="muted">Primero crea una cuenta de profesor desde Gestionar usuarios.</p>
								)}
							</fieldset>
							<label>
								Miniatura (JPG, PNG o WebP, máximo 5 MB)
								<input
									type="file"
									accept="image/jpeg,image/png,image/webp"
									onChange={(event) => setAssignmentCover(event.target.files?.[0] || null)}
									required
								/>
							</label>
							{assignmentCoverPreview && (
								<img className="assignment-cover-preview" src={assignmentCoverPreview} alt="Vista previa de la miniatura" />
							)}
							{assignmentFormError && (
								<p className="unit-create-error" role="alert">
									{assignmentFormError}
								</p>
							)}
							<div className="resource-share-actions">
								<button
									className="button button-quiet"
									type="button"
									onClick={() => setAssignmentDialogOpen(false)}
									disabled={assignmentBusy}
								>
									Cancelar
								</button>
								<button className="button button-primary" disabled={assignmentBusy || teachers.length === 0}>
									{assignmentBusy ? "Creando..." : "Crear asignatura"}
								</button>
							</div>
						</form>
					</dialog>
				</>
			)}
			{activeView === "users" && (
				<>
					{usersError && (
						<p className="status" role="alert">
							{usersError}
						</p>
					)}
					{userCreationOpen ? (
						<form className="teacher-form" onSubmit={createUser}>
							<input
								type="email"
								placeholder="Correo electrónico"
								value={teacherEmail}
								onChange={(event) => setTeacherEmail(event.target.value)}
								required
							/>
							<input
								placeholder="Nombre"
								value={teacherName}
								onChange={(event) => setTeacherName(event.target.value)}
								required
							/>
							<input
								placeholder="Apellido"
								value={teacherLastName}
								onChange={(event) => setTeacherLastName(event.target.value)}
								required
							/>
							<input
								type="password"
								minLength={6}
								placeholder="Contraseña inicial"
								value={teacherPassword}
								onChange={(event) => setTeacherPassword(event.target.value)}
								required
							/>
							<select
								aria-label="Rol de usuario"
								value={teacherRole}
								onChange={(event) => {
									const role = event.target.value;
									if (role === "profesor" || role === "profesor_area" || role === "admin") {
										setTeacherRole(role);
									}
								}}
							>
								<option value="profesor">Profesor</option>
								<option value="profesor_area">Profesor de área</option>
								<option value="admin">Administrador</option>
							</select>
							<button className="button button-primary">Crear usuario</button>
							<button className="button button-quiet" type="button" onClick={() => setUserCreationOpen(false)}>
								Cancelar
							</button>
						</form>
					) : (
						<button className="button button-primary" type="button" onClick={() => setUserCreationOpen(true)}>
							+ Crear usuario
						</button>
					)}
					<label className="search-label">
						Buscar usuario
						<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
					</label>
					<h2>Usuarios registrados</h2>
					{usersLoading ? (
						<p className="muted" role="status">
							Cargando usuarios...
						</p>
					) : (
						<div className="management-list">
							{filteredUsers.map((user) => (
								<article className="management-row user-management-row" key={user.uid}>
									{editingUserId === user.uid ? (
										<form className="user-edit-form" onSubmit={(event) => void saveUserDetails(event, user)}>
											<label>Correo<input type="email" autoComplete="email" value={editingUserEmail} onChange={(event) => setEditingUserEmail(event.target.value)} required /></label>
											<label>Nombre<input autoComplete="given-name" maxLength={150} value={editingUserFirstName} onChange={(event) => setEditingUserFirstName(event.target.value)} /></label>
											<label>Apellido<input autoComplete="family-name" maxLength={150} value={editingUserLastName} onChange={(event) => setEditingUserLastName(event.target.value)} /></label>
											<label>Nueva contraseña (opcional)<input type="password" autoComplete="new-password" minLength={8} value={editingUserPassword} onChange={(event) => setEditingUserPassword(event.target.value)} placeholder="Dejar vacío para mantenerla" /></label>
											<div className="user-edit-actions">
												<button className="button button-primary">Guardar datos</button>
												<button className="button button-quiet" type="button" onClick={() => setEditingUserId("")}>Cancelar</button>
											</div>
										</form>
									) : (
										<>
											<span>
												<strong>{user.displayName}</strong>
												<small>{user.email}</small>
											</span>
											<div>
												<select
													aria-label={`Rol de ${user.email}`}
													value={user.role}
													onChange={(event) => void changeRole(user.uid, event.target.value)}
												>
													<option value="alumno">Alumno</option>
													<option value="profesor">Profesor</option>
													<option value="profesor_area">Profesor de área</option>
													<option value="admin">Admin</option>
												</select>
												<button className="button button-quiet" type="button" onClick={() => startEditingUser(user)}>
													Editar datos
												</button>
												<button className="button button-danger" type="button" onClick={() => void removeUser(user.uid)}>
													Eliminar perfil
												</button>
											</div>
										</>
									)}
								</article>
							))}
						</div>
					)}
				</>
			)}
		</WorkspaceLayout>
	);
}