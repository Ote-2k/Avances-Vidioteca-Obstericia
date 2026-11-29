<<<<<<< Updated upstream
import type { PropsWithChildren } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function WorkspaceLayout({ title, children }: PropsWithChildren<{ title: string }>) {
	const { profile, logout } = useAuth();
	return (
		<div className="workspace">
			<header className="app-header">
				<Link className="brand" to="/">Videoteca <span>UCEN</span></Link>
				<div className="header-actions">
					<span className="identity">{profile?.displayName} · {profile?.role}</span>
					<button className="button button-quiet" onClick={() => void logout()}>Cerrar sesión</button>
				</div>
			</header>
			<main className="workspace-main"><p className="eyebrow">{profile?.role}</p><h1>{title}</h1>{children}</main>
		</div>
	);
}
=======
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getCourseCoverUrl } from "../services/courseCovers";
import universityLogo from "../../res/branding/logo-institucional/SVG/UCEN LOGO_UCEN2_LOGO.svg";

export function useCourseCoverUrl(localKey?: string, fallbackUrl?: string) {
	const [localUrl, setLocalUrl] = useState("");
	useEffect(() => {
		let active = true;
		let objectUrl = "";
		setLocalUrl("");
		if (!localKey) return;
		void getCourseCoverUrl(localKey).then((url) => {
			objectUrl = url;
			if (active) setLocalUrl(url);
			else URL.revokeObjectURL(url);
		}).catch(() => {
			if (active) setLocalUrl("");
		});
		return () => {
			active = false;
			if (objectUrl) URL.revokeObjectURL(objectUrl);
		};
	}, [localKey]);
	return localUrl || fallbackUrl || "";
}

/**
 * Layout base para todas las vistas internas de la videoteca.
 */
export function WorkspaceLayout({ title, children, bannerUrl, bannerLocalKey, backHref, backLabel }: React.PropsWithChildren<{ title: React.ReactNode; bannerUrl?: string; bannerLocalKey?: string; backHref?: string; backLabel?: string }>) {
	const { profile, logout } = useAuth();
	const resolvedBannerUrl = useCourseCoverUrl(bannerLocalKey, bannerUrl);
	const showIdentity = profile?.role !== "profesor" && profile?.role !== "alumno" && profile?.role !== "admin";
	return (
		<div className="workspace">
			<header className="app-header">
				<Link className="brand" to="/" aria-label="Videoteca de Obstetricia y Puericultura">
					<img src={universityLogo} alt="" />
					<span className="brand-divider" aria-hidden="true" />
					<span className="brand-name"><strong>Videoteca</strong><small>Obstetricia y Puericultura</small></span>
				</Link>
				{backHref && backLabel && <Link className="workspace-back button button-quiet" to={backHref}>{backLabel}</Link>}
				<div className="header-actions">
					{showIdentity && <span className="identity">{profile?.displayName} · {profile?.role}</span>}
					<button className="button button-quiet" onClick={() => void logout()}>Cerrar sesión</button>
				</div>
			</header>
			<main className="workspace-main"><p className="eyebrow">{profile?.role}</p>{resolvedBannerUrl && <img className="workspace-banner" src={resolvedBannerUrl} alt={`Banner de ${title}`} />}<h1>{title}</h1>{children}</main>
		</div>
	);
}

/**
 * Enlace de material de apoyo que soporta archivos locales y URLs externas.
 */
>>>>>>> Stashed changes
