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
