import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CourseThumbnail } from "../components/CourseThumbnail";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../services/api";
import { createAssignment, deleteAssignment, listAssignments, updateAssignmentDetails } from "../services/courses";
import { deleteCourseCover, saveCourseCover } from "../services/courseCovers";
import type { CourseSummary } from "../types";

interface BackendUserRecord {
	id: number;
	email: string;
	first_name?: string;
	last_name?: string;
	role?: string;
}

export function AdminPage() {
	const { profile } = useAuth();
	const [activeView, setActiveView] = useState<"home" | "assignments" | "users">("home");
	const [users, setUsers] = useState<{ uid: string; email: string; displayName: string; role: string }[]>([]);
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
	const [editingProfessorUids, setEditingProfessorUids] = useState<string[]>([]);
	const [editingAssignmentCover, setEditingAssignmentCover] = useState<File | null>(null);
	const [editingAssignmentCoverPreview, setEditingAssignmentCoverPreview] = useState("");
	const [assignmentActionBusyId, setAssignmentActionBusyId] = useState("");
	const [teacherEmail, setTeacherEmail] = useState("");
	const [teacherName, setTeacherName] = useState("");
	const [teacherPassword, setTeacherPassword] = useState("");

	const teachers = users.filter((user) => user.role === "profesor");
	const filteredUsers = users.filter((user) =>
		`${user.displayName} ${user.email}`.toLowerCase().includes(search.toLowerCase())
	);

	const loadUsers = async () => {
		const raw = await apiRequest<BackendUserRecord[] | { results?: BackendUserRecord[] }>("/api/usuarios/");
		const list = Array.isArray(raw) ? raw : Array.isArray(raw?.results) ? raw.results : [];
		setUsers(
			list.map((item) => {
				const fullName = `${item.first_name || ""} ${item.last_name || ""}`.trim();
				return {
					uid: String(item.id),
					email: item.email,
					displayName: fullName || item.email.split("@")[0] || "Sin nombre",
					role: item.role === "profesor_area" ? "profesor" : item.role || "alumno"
				};
			})
		);
		setUsersError("");
		setUsersLoading(false);
	};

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
		const coverLocalKey = crypto.randomUUID();
		let coverSaved = false;
		let createdAssignment = false;
		try {
			setStatus("Guardando miniatura en este navegador...");
			await saveCourseCover(coverLocalKey, assignmentCover);
			coverSaved = true;
			setStatus("Creando asignatura...");
			const title = assignmentTitle.trim();
			const assignmentId = await createAssignment(title, professorUids, coverLocalKey);
			createdAssignment = true;
			setAssignments((current) => [
				...current,
				{
					id: assignmentId,
					title,
					coverLocalKey,
					ownerUid: professorUids[0],
					professorUids,
					published: true
				}
			]);
			setAssignmentTitle("");
			setAssignmentProfessorUids([]);
			setAssignmentCover(null);
			formElement.reset();
			setAssignmentDialogOpen(false);
			setStatus("Asignatura creada correctamente.");
		} catch (error) {
			console.error(error);
			if (coverSaved && !createdAssignment) {
				await deleteCourseCover(coverLocalKey).catch(() => {});
			}
			setAssignmentFormError(error instanceof Error ? `No se pudo crear la asignatura: ${error.message}` : "No se pudo crear la asignatura.");
		} finally {
			setAssignmentBusy(false);
		}
	}

	function startEditingAssignment(assignment: CourseSummary) {
		setEditingAssignmentId(assignment.id);
		setEditingAssignmentTitle(assignment.title);
		setEditingProfessorUids(
			assignment.professorUids?.length ? assignment.professorUids : assignment.ownerUid ? [assignment.ownerUid] : []
		);
		setEditingAssignmentCover(null);
	}

	function cancelEditingAssignment() {
		setEditingAssignmentId("");
		setEditingAssignmentTitle("");
		setEditingProfessorUids([]);
		setEditingAssignmentCover(null);
	}

	async function saveAssignmentDetails(event: FormEvent<HTMLFormElement>, assignment: CourseSummary) {
		event.preventDefault();
		const title = editingAssignmentTitle.trim();
		if (!title) return;
		const professorUids = [...new Set(editingProfessorUids)];
		if (!professorUids.length) {
			setStatus("Selecciona al menos un profesor para la asignatura.");
			return;
		}
		setAssignmentActionBusyId(assignment.id);
		const newCoverKey = editingAssignmentCover ? crypto.randomUUID() : undefined;
		let newCoverSaved = false;
		try {
			if (editingAssignmentCover && newCoverKey) {
				await saveCourseCover(newCoverKey, editingAssignmentCover);
				newCoverSaved = true;
			}
			await updateAssignmentDetails(assignment.id, title, professorUids, newCoverKey);
			setAssignments((current) =>
				current.map((item) =>
					item.id === assignment.id
						? {
								...item,
								title,
								ownerUid: professorUids[0],
								professorUids,
								...(newCoverKey ? { coverLocalKey: newCoverKey, coverUrl: "" } : {})
							}
						: item
				)
			);
			if (newCoverKey && assignment.coverLocalKey) {
				await deleteCourseCover(assignment.coverLocalKey).catch(() => {});
			}
			setStatus("Asignatura actualizada.");
			cancelEditingAssignment();
		} catch (error) {
			console.error("No se pudo actualizar la asignatura:", error);
			if (newCoverSaved && newCoverKey) {
				await deleteCourseCover(newCoverKey).catch(() => {});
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
				await deleteCourseCover(assignment.coverLocalKey).catch(() => {});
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

	async function createTeacher(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		try {
			await apiRequest("/api/usuarios/manage/", {
				method: "POST",
				body: JSON.stringify({
					email: teacherEmail.trim(),
					name: teacherName.trim(),
					password: teacherPassword,
					role: "profesor"
				})
			});
			await loadUsers();
			setTeacherEmail("");
			setTeacherName("");
			setTeacherPassword("");
			setStatus("Cuenta de profesor creada.");
		} catch (error) {
			console.error(error);
			setStatus(error instanceof Error ? error.message : "No se pudo crear el profesor.");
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
					<form className="teacher-form" onSubmit={createTeacher}>
						<input
							type="email"
							placeholder="Correo docente"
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
							type="password"
							minLength={6}
							placeholder="Contraseña inicial"
							value={teacherPassword}
							onChange={(event) => setTeacherPassword(event.target.value)}
							required
						/>
						<button className="button button-primary">Crear profesor</button>
					</form>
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
								<article className="management-row" key={user.uid}>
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
											<option value="admin">Admin</option>
										</select>
										<button className="button button-danger" type="button" onClick={() => void removeUser(user.uid)}>
											Eliminar perfil
										</button>
									</div>
								</article>
							))}
						</div>
					)}
				</>
			)}
		</WorkspaceLayout>
	);
}