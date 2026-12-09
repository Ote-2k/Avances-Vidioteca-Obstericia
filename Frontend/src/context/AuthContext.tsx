import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { apiRequest } from "../services/api";
import { isAllowedStudentEmail, STUDENT_EMAIL_DOMAIN_ERROR } from "../services/emailDomains";
import type { UserProfile, UserRole } from "../types";

interface BackendUser {
	id: number;
	email: string;
	first_name: string;
	last_name: string;
	role: string;
}

interface AuthContextValue {
	user: BackendUser | null;
	profile: UserProfile | null;
	loading: boolean;
	error: string;
	login: (email: string, password: string) => Promise<void>;
	register: (name: string, email: string, password: string) => Promise<void>;
	logout: () => Promise<void>;
	refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeRole(rawRole: string): UserRole {
	if (rawRole === "admin") return "admin";
	if (rawRole === "profesor" || rawRole === "profesor_area") return "profesor";
	return "alumno";
}

function mapToUserProfile(data: BackendUser): UserProfile {
	const fullName = `${data.first_name || ""} ${data.last_name || ""}`.trim();
	return {
		uid: String(data.id),
		email: data.email,
		displayName: fullName || data.email.split("@")[0] || "Participante",
		role: normalizeRole(data.role)
	};
}

export function AuthProvider({ children }: PropsWithChildren) {
	const [user, setUser] = useState<BackendUser | null>(null);
	const [profile, setProfile] = useState<UserProfile | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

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

	async function login(email: string, password: string) {
		setError("");
		const data = await apiRequest<BackendUser>("/api/usuarios/login/", {
			method: "POST",
			body: JSON.stringify({ email, password })
		});
		applyUserData(data);
	}

	async function register(name: string, email: string, password: string) {
		setError("");
		const data = await apiRequest<BackendUser>("/api/usuarios/register/", {
			method: "POST",
			body: JSON.stringify({ name, email, password })
		});
		applyUserData(data);
	}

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

export function useAuth(): AuthContextValue {
	const context = useContext(AuthContext);
	if (!context) throw new Error("useAuth debe usarse dentro de AuthProvider.");
	return context;
}