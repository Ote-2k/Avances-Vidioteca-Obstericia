import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { isAllowedStudentEmail, STUDENT_EMAIL_DOMAIN_ERROR } from "../services/emailDomains";
import { isTeacherRole } from "../types";
import universityLogoWhite from "../../res/branding/logo-institucional/SVG/UCEN LOGO_UCEN2_LOGO_BLANCO.svg";

/** Estructura visual compartida por inicio de sesión y registro. */
function AccessLayout({ title, subtitle, children, visualClassName }: React.PropsWithChildren<{ title: string; subtitle: string; visualClassName?: string }>) {
	return (
		<main className="access-layout">
			<section className={`access-visual${visualClassName ? ` ${visualClassName}` : ""}`}>
				<img src={universityLogoWhite} alt="Universidad Central de Chile" />
				<p>Obstetricia y Puericultura<br />Facultad de Medicina y Ciencias de la Salud</p>
			</section>
			<section className="access-panel">
				<div className="access-content">
					<p className="eyebrow">VIDEOTECA UCEN</p>
					<h1>{title}</h1>
					<p className="muted">{subtitle}</p>
					{children}
				</div>
			</section>
		</main>
	);
}

/** Presenta el formulario de acceso y redirige según el perfil autenticado. */
export function LoginPage() {
	const { user, profile, loading, error: authError, login } = useAuth();
	const navigate = useNavigate();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [status, setStatus] = useState("");
	const [busy, setBusy] = useState(false);

	if (!loading && user && profile) {
		return <Navigate to={profile.role === "admin" ? "/admin" : isTeacherRole(profile.role) ? "/profesor" : "/alumno"} replace />;
	}

	/** Valida la sesión con el proveedor y navega al inicio de la app. */
	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setBusy(true);
		setStatus("Verificando acceso...");
		try {
			await login(email.trim(), password);
			navigate("/");
		} catch (error) {
			setStatus(error instanceof Error ? error.message : "No se pudo iniciar sesión.");
			setBusy(false);
		}
	}

	/** Informa cómo solicitar el restablecimiento cuando no existe flujo automático. */
	function resetPassword() {
		setStatus("Para restablecer tu contraseña, contacta al administrador de la videoteca.");
	}

	return (
		<AccessLayout title="Iniciar sesión" subtitle="Ingresa con tu cuenta institucional para continuar." visualClassName="login-visual">
			<form className="form-stack" onSubmit={submit}>
				<label>Correo electrónico<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
				<label>Contraseña<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
				<button className="text-button" type="button" onClick={resetPassword}>Olvidé mi contraseña</button>
				<button className="button button-primary" disabled={busy}>{busy ? "Ingresando..." : "Acceder"}</button>
				<p className="status" role="status">{status || authError}</p>
				<p className="form-footnote">¿Eres estudiante? <Link to="/registro">Crea tu cuenta</Link></p>
			</form>
		</AccessLayout>
	);
}

/** Permite a estudiantes crear cuenta con correo institucional y contraseña confirmada. */
export function RegisterPage() {
	const { register } = useAuth();
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [confirmation, setConfirmation] = useState("");
	const [status, setStatus] = useState("");
	const [busy, setBusy] = useState(false);
	const navigate = useNavigate();

	/** Valida dominio y confirmación antes de enviar el registro a la API. */
	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const normalizedEmail = email.trim().toLowerCase();
		if (!isAllowedStudentEmail(normalizedEmail)) {
			setStatus(STUDENT_EMAIL_DOMAIN_ERROR);
			return;
		}
		if (password !== confirmation) {
			setStatus("Las contraseñas no coinciden.");
			return;
		}
		setBusy(true);
		setStatus("Creando cuenta...");
		try {
			await register(name.trim(), normalizedEmail, password);
			navigate("/alumno");
		} catch (error) {
			setStatus(error instanceof Error ? error.message : "No se pudo crear la cuenta.");
			setBusy(false);
		}
	}

	return (
		<AccessLayout title="Crear cuenta de estudiante" subtitle="Usa tu correo institucional para acceder a tus asignaturas." visualClassName="login-visual">
			<form className="form-stack" onSubmit={submit}>
				<label>Nombre completo<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
				<label>Correo institucional<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
				<label>Contraseña<input type="password" autoComplete="new-password" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
				<label>Confirmar contraseña<input type="password" autoComplete="new-password" minLength={6} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label>
				<button className="button button-primary" disabled={busy}>{busy ? "Creando..." : "Crear cuenta"}</button>
				<p className="status" role="status">{status}</p>
				<p className="form-footnote"><Link to="/login">Volver a iniciar sesión</Link></p>
			</form>
		</AccessLayout>
	);
}