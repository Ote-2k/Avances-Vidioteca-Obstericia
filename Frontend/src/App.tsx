/**
 * Enrutador principal de la aplicación.
 *
 * Centraliza la navegación, la composición de vistas y la protección de rutas
 * según el rol del usuario autenticado. La intención es mantener una sola
 * entrada de acceso para estudiantes, profesores y administradores.
 */
import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { StudentNavigationProvider } from "./components/StudentNavigation";
import { isTeacherRole, type UserRole } from "./types";
import { LoginPage, RegisterPage } from "./pages/AccessPages";

const AdminPage = lazy(() => import("./pages/AdminPage").then((module) => ({ default: module.AdminPage })));
const CoursePage = lazy(() => import("./pages/CoursePage").then((module) => ({ default: module.CoursePage })));
const ProfessorPage = lazy(() => import("./pages/ProfessorPage").then((module) => ({ default: module.ProfessorPage })));
const ResourcePage = lazy(() => import("./pages/ResourcePage").then((module) => ({ default: module.ResourcePage })));
const StudentPage = lazy(() => import("./pages/StudentPage").then((module) => ({ default: module.StudentPage })));

/**
 * Pantalla temporal mostrada mientras se resuelve la sesión activa.
 * Evita mostrar rutas protegidas antes de recuperar la sesión de Django.
 */
function LoadingScreen() {
	return <main className="center-screen"><p role="status">Verificando sesión...</p></main>;
}

/**
 * Protege una vista para que solo pueda acceder un conjunto concreto de roles.
 * Redirige a la página inicial del usuario si no tiene permisos suficientes.
 */
function RoleGate({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
	const { user, profile, loading } = useAuth();
	const location = useLocation();
	if (loading) return <LoadingScreen />;
	if (!user || !profile) return <Navigate to="/login" replace state={{ from: location }} />;
	if (!roles.includes(profile.role)) return <Navigate to={homeForRole(profile.role)} replace />;
	return children;
}

/** Devuelve la ruta inicial correspondiente al rol normalizado. */
function homeForRole(role: UserRole) {
	return role === "admin" ? "/admin" : isTeacherRole(role) ? "/profesor" : "/alumno";
}

/** Envía al usuario a su espacio o a la página de acceso mientras no haya sesión. */
function LandingRedirect() {
	const { user, profile, loading } = useAuth();
	if (loading) return <LoadingScreen />;
	return <Navigate to={user && profile ? homeForRole(profile.role) : "/login"} replace />;
}

/** Convierte enlaces antiguos con query string al formato actual de rutas. */
function LegacyCourseRedirect() {
	const [params] = useSearchParams();
	return <Navigate to={`/profesor/asignaturas/${encodeURIComponent(params.get("asignatura") || "asignatura-1")}`} replace />;
}

/** Migra enlaces antiguos de recursos y conserva sus identificadores. */
function LegacyResourceRedirect() {
	const [params] = useSearchParams();
	const assignmentId = encodeURIComponent(params.get("asignatura") || "asignatura-1");
	const resourceId = params.get("recurso");
	return <Navigate to={resourceId ? `/profesor/asignaturas/${assignmentId}/recursos/${encodeURIComponent(resourceId)}` : `/profesor/asignaturas/${assignmentId}`} replace />;
}

/** Declara las rutas y aplica el panel rápido solo a roles que lo utilizan. */
export default function App() {
	const { profile } = useAuth();
	const routes = (
		<Suspense fallback={<LoadingScreen />}>
			<Routes>
				<Route path="/" element={<LandingRedirect />} />
				<Route path="/login" element={<LoginPage />} />
				<Route path="/login.html" element={<LoginPage />} />
				<Route path="/registro" element={<RegisterPage />} />
				<Route path="/registro.html" element={<RegisterPage />} />
				<Route path="/index.html" element={<LandingRedirect />} />
				<Route path="/videoteca.html" element={<LandingRedirect />} />
				<Route path="/alumno" element={<RoleGate roles={["alumno"]}><StudentPage /></RoleGate>} />
				<Route path="/profesor" element={<RoleGate roles={["profesor", "profesor_area"]}><ProfessorPage /></RoleGate>} />
				<Route path="/Vista/Profesor/main.html" element={<RoleGate roles={["profesor", "profesor_area"]}><ProfessorPage /></RoleGate>} />
				<Route path="/Vista/Profesor/asignatura-1.html" element={<RoleGate roles={["profesor", "profesor_area", "alumno", "admin"]}><LegacyCourseRedirect /></RoleGate>} />
				<Route path="/Vista/Profesor/recurso.html" element={<RoleGate roles={["profesor", "profesor_area", "alumno", "admin"]}><LegacyResourceRedirect /></RoleGate>} />
				<Route path="/profesor/asignaturas/:assignmentId" element={<RoleGate roles={["profesor", "profesor_area", "alumno", "admin"]}><CoursePage /></RoleGate>} />
				<Route path="/profesor/asignaturas/:assignmentId/recursos/:resourceId" element={<RoleGate roles={["profesor", "profesor_area", "alumno", "admin"]}><ResourcePage /></RoleGate>} />
				<Route path="/admin" element={<RoleGate roles={["admin"]}><AdminPage /></RoleGate>} />
				<Route path="/Vista/Admin/admin.html" element={<RoleGate roles={["admin"]}><AdminPage /></RoleGate>} />
				<Route path="*" element={<Navigate to="/" replace />} />
			</Routes>
		</Suspense>
	);
	return profile && (profile.role === "alumno" || isTeacherRole(profile.role))
		? <StudentNavigationProvider uid={profile.uid}>{routes}</StudentNavigationProvider>
		: routes;
}