import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getCourseCoverUrl } from "../services/courseCovers";
import { StudentNavigationPanel, useStudentNavigation } from "./StudentNavigation";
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
export function WorkspaceLayout({ title, titleActions, children, bannerUrl, bannerLocalKey, backHref, backLabel }: React.PropsWithChildren<{ title: React.ReactNode; titleActions?: React.ReactNode; bannerUrl?: string; bannerLocalKey?: string; backHref?: string; backLabel?: string }>) {
	const { profile, logout } = useAuth();
	const navigation = useStudentNavigation();
	const resolvedBannerUrl = useCourseCoverUrl(bannerLocalKey, bannerUrl);
	const showIdentity = Boolean(profile);
	const showStudentNavigation = (profile?.role === "alumno" || profile?.role === "profesor") && Boolean(profile.uid);
	const panelOpen = navigation?.panelOpen ?? false;
	const workspaceBody = <div className={`workspace-body${showStudentNavigation ? ` has-student-navigation${panelOpen ? "" : " navigation-collapsed"}` : ""}`}>
		{showStudentNavigation && <StudentNavigationPanel collapsed={!panelOpen} />}
		<main className="workspace-main">
			<p className="eyebrow">{profile?.role}</p>
			{resolvedBannerUrl && <img className="workspace-banner" src={resolvedBannerUrl} alt={`Banner de ${title}`} />}
			<h1 className={titleActions ? "workspace-heading-with-actions" : undefined}>{titleActions ? <><span>{title}</span>{titleActions}</> : title}</h1>
			{children}
		</main>
	</div>;
	return (
		<div className="workspace">
			<header className={`app-header${showStudentNavigation ? " has-student-navigation" : ""}`}>
				<div className="header-brand-group">
					{showStudentNavigation && <button className={`workspace-nav-toggle${panelOpen ? " is-active" : ""}`} type="button" aria-label={panelOpen ? "Ocultar panel rápido" : "Mostrar panel rápido"} aria-expanded={panelOpen} title={panelOpen ? "Ocultar panel" : "Mostrar panel"} onClick={() => navigation?.togglePanel()}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M13 8h5M13 12h5M13 16h5" /></svg>
					</button>}
					<Link className="brand" to="/" aria-label="Videoteca de Obstetricia y Puericultura">
						<img src={universityLogo} alt="" />
						<span className="brand-divider" aria-hidden="true" />
						<span className="brand-name"><strong>Videoteca</strong><small>Obstetricia y Puericultura</small></span>
					</Link>
				</div>
				{backHref && backLabel && <Link className="workspace-back button button-quiet" to={backHref}>{backLabel}</Link>}
				<div className="header-actions">
					{showIdentity && <span className="identity">{profile?.displayName}</span>}
					<button className="button button-quiet" onClick={() => void logout()}>Cerrar sesión</button>
				</div>
			</header>
			{workspaceBody}
		</div>
	);
}
