import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { apiRequest } from "../services/api";
import { isAllowedStudentEmail, STUDENT_EMAIL_DOMAIN_ERROR } from "../services/emailDomains";
import type { UserProfile, UserRole } from "../types";

/** Forma de usuario que devuelve la API de Django antes de normalizarla. */
interface BackendUser {
	id: number;
	email: string;
	first_name: string;
	last_name: string;
	role: string;
}

/** Operaciones y estado de sesión compartidos por las páginas. */
interface AuthContextValue {
	user: BackendUser | null;
	profile: UserProfile | null;
	loading: boolean;
	error: string;
	/** Autentica credenciales y conserva la sesión HTTP del backend. */
	login: (email: string, password: string) => Promise<void>;
	/** Registra una cuenta de estudiante y aplica su perfil retornado. */
	register: (name: string, email: string, password: string) => Promise<void>;
	/** Cierra la sesión remota y limpia el estado del proveedor. */
	logout: () => Promise<void>;
	/** Vuelve a consultar la sesión del navegador al servidor. */
	refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Reduce los roles detallados del backend a los que reconoce el frontend. */
function normalizeRole(rawRole: string): UserRole {
	if (rawRole === "admin") return "admin";
	if (rawRole === "profesor_area") return "profesor_area";
	if (rawRole === "profesor") return "profesor";
	return "alumno";
}

/** Convierte el usuario de Django al perfil estable que usa la interfaz. */
function mapToUserProfile(data: BackendUser): UserProfile {
	const fullName = `${data.first_name || ""} ${data.last_name || ""}`.trim();
	return {
		uid: String(data.id),
		email: data.email,
		displayName: fullName || data.email.split("@")[0] || "Participante",
		role: normalizeRole(data.role)
	};
}

/** Mantiene usuario, perfil y operaciones de sesión disponibles en toda la app. */
export function AuthProvider({ children }: PropsWithChildren) {
	const [user, setUser] = useState<BackendUser | null>(null);
	const [profile, setProfile] = useState<UserProfile | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	/** Aplica el perfil recibido y rechaza alumnos fuera del dominio institucional. */
	function applyUserData(data: BackendUser) {
		const mapped = mapToUserProfile(data);
		if (mapped.role === "alumno" && !isAllowedStudentEmail(data.email)) {
			setUser(data);
			setProfile(null);
			setError(STUDENT_EMAIL_DOMAIN_ERROR);
			return;
		}
		setUser(data);
		setProfile(mapped);
		setError("");
	}

	/** Recupera la sesión existente al iniciar la app o cuando se solicita actualizarla. */
	async function refreshProfile() {
		setLoading(true);
		try {
			const data = await apiRequest<BackendUser>("/api/usuarios/me/");
			applyUserData(data);
		} catch {
			setUser(null);
			setProfile(null);
		} finally {
			setLoading(false);
		}
	}

	/** Inicia sesión contra Django y sincroniza el usuario devuelto con el contexto. */
	async function login(email: string, password: string) {
		setError("");
		const data = await apiRequest<BackendUser>("/api/usuarios/login/", {
			method: "POST",
			body: JSON.stringify({ email, password })
		});
		applyUserData(data);
	}

	/** Crea una cuenta institucional y aplica el perfil de la respuesta del servidor. */
	async function register(name: string, email: string, password: string) {
		setError("");
		const data = await apiRequest<BackendUser>("/api/usuarios/register/", {
			method: "POST",
			body: JSON.stringify({ name, email, password })
		});
		applyUserData(data);
	}

	/** Cierra la sesión en el servidor y limpia el estado local incluso si falla la petición. */
	async function logout() {
		try {
			await apiRequest("/api/usuarios/logout/", { method: "POST" });
		} finally {
			setUser(null);
			setProfile(null);
			setError("");
		}
	}

	useEffect(() => {
		// El backend mantiene la sesión en cookies; al iniciar se recupera el perfil.
		void refreshProfile();
	}, []);

	const value: AuthContextValue = {
		user,
		profile,
		loading,
		error,
		login,
		register,
		logout,
		refreshProfile
	};

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Accede al contexto y falla explícitamente si falta AuthProvider. */
export function useAuth(): AuthContextValue {
	const context = useContext(AuthContext);
	if (!context) throw new Error("useAuth debe usarse dentro de AuthProvider.");
	return context;
}