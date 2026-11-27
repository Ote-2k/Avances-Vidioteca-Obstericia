import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { CommentThread } from "../components/CommentThread";
import { MaterialLink } from "../components/MaterialLink";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { addResourceComment, getResource, getResourceComments, updateResource } from "../services/courses";
import type { CourseComment, ResourceMaterial, ResourcePopup, ResourceSummary } from "../types";

export function ResourcePage() {
	const { resourceId } = useParams();
	const { assignmentId } = useParams();
	const { profile } = useAuth();
	const [resource, setResource] = useState<ResourceSummary | null>(null);
	const [comments, setComments] = useState<CourseComment[]>([]);
	const [status, setStatus] = useState("Cargando recurso...");
	const [videoUrl, setVideoUrl] = useState("");
	const [videoDuration, setVideoDuration] = useState(0);
	const [commentText, setCommentText] = useState("");
	const [playbackTime, setPlaybackTime] = useState(0);
	const [dismissedPopups, setDismissedPopups] = useState<Set<string>>(() => new Set());
	const videoRef = useRef<HTMLVideoElement | null>(null);
	const isTeacher = profile?.role === "profesor";
	const load = async () => {
		if (!assignmentId || !resourceId || !profile) return;
		const [loaded, loadedComments] = await Promise.all([getResource(assignmentId, resourceId, profile.role), getResourceComments(assignmentId, resourceId)]);
		setResource(loaded);
		setComments(loadedComments);
		setStatus(loaded ? "" : "No se encontró el recurso o no está publicado.");
	};
	useEffect(() => { void load().catch((error: unknown) => { console.error(error); setStatus("No se pudo cargar el recurso."); }); }, [assignmentId, resourceId, profile]);
	useEffect(() => {
		let objectUrl = "";
		if (resource?.videoLocalKey) import("../services/videoFiles").then(({ getLocalVideoUrl }) => getLocalVideoUrl(resource.videoLocalKey!)).then((url) => { objectUrl = url; setVideoUrl(url); }).catch(() => setStatus("El video local no está disponible en este navegador."));
		else setVideoUrl(resource?.videoUrl || "");
		return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
	}, [resource?.videoLocalKey, resource?.videoUrl]);
	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!resource || !assignmentId || !resourceId) return;
		const form = new FormData(event.currentTarget);
		const file = form.get("video");
		try {
			let videoLocalKey = resource.videoLocalKey;
			if (file instanceof File && file.size) {
				setStatus("Comprimiendo y guardando video en este navegador...");
				videoLocalKey = `${assignmentId}/${resourceId}`;
				const { saveTranscodedVideo } = await import("../services/videoFiles");
				await saveTranscodedVideo(videoLocalKey, file, (progress) => setStatus(`Comprimiendo video: ${progress}%`));
			}
			await updateResource(assignmentId, resourceId, {
				title: String(form.get("title") || "").trim(),
				description: String(form.get("description") || "").trim(),
				videoUrl: String(form.get("videoUrl") || "").trim(),
				...(videoLocalKey ? { videoLocalKey } : {}),
				trimStart: Math.max(0, Number(form.get("trimStart") || 0)),
				trimEnd: form.get("trimEnd") ? Number(form.get("trimEnd")) : null,
				isDraft: false,
				isHidden: form.get("isHidden") === "on"
			});
			setStatus("Recurso guardado.");
			await load();
		} catch (error) { console.error(error); setStatus(error instanceof Error ? error.message : "No se pudo guardar el recurso."); }
	}
	async function addComment(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!profile || !assignmentId || !resourceId || !commentText.trim()) return;
		const comment: CourseComment = { id: crypto.randomUUID(), authorUid: profile.uid, author: profile.displayName, authorEmail: profile.email, text: commentText.trim(), createdAt: new Date().toISOString() };
		try { await addResourceComment(assignmentId, resourceId, comment); setComments((previous) => [...previous, comment]); setCommentText(""); }
		catch (error) { console.error(error); setStatus("No se pudo guardar el comentario."); }
	}
	async function replyToResourceComment(parentId: string, text: string) {
		if (!profile || !assignmentId || !resourceId) return;
		const reply: CourseComment = { id: crypto.randomUUID(), parentId, authorUid: profile.uid, author: profile.displayName, authorEmail: profile.email, text, createdAt: new Date().toISOString() };
		try {
			await addResourceComment(assignmentId, resourceId, reply);
			setComments((previous) => [...previous, reply]);
		} catch (error) { console.error(error); setStatus("No se pudo enviar la respuesta."); throw error; }
	}
	async function addMaterial(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!resource || !assignmentId || !resourceId) return;
		const formElement = event.currentTarget;
		const form = new FormData(formElement);
		const file = form.get("file");
		const url = String(form.get("url") || "").trim();
		if (!(file instanceof File && file.size) && !url) {
			setStatus("Selecciona un archivo o escribe una URL.");
			return;
		}
		let localKey = "";
		let material: ResourceMaterial = { id: crypto.randomUUID(), title: String(form.get("title") || "").trim(), format: String(form.get("format") || "Enlace"), description: String(form.get("description") || "").trim(), url };
		try {
			if (file instanceof File && file.size) {
				setStatus("Guardando documento en este navegador...");
				const { saveLocalMaterial } = await import("../services/materialFiles");
				localKey = `${assignmentId}/${resourceId}/${material.id}`;
				const saved = await saveLocalMaterial(localKey, file);
				material = { ...material, localKey, format: saved.format };
			}
			const nextMaterials = [...resource.materials, material];
			try {
				await updateResource(assignmentId, resourceId, { materials: nextMaterials });
			} catch (error) {
				if (localKey) {
					const { deleteLocalMaterial } = await import("../services/materialFiles");
					await deleteLocalMaterial(localKey).catch(() => {});
				}
				throw error;
			}
			setResource({ ...resource, materials: nextMaterials });
			setStatus(localKey ? "Documento guardado en este navegador." : "Enlace adjunto guardado.");
			formElement.reset();
		} catch (error) { console.error(error); setStatus(error instanceof Error ? error.message : "No se pudo guardar el material."); }
	}
	async function removeMaterial(materialId: string) {
		if (!resource || !assignmentId || !resourceId) return;
		const materials = resource.materials.filter((material) => material.id !== materialId);
		const popups = resource.popups.filter((popup) => popup.materialId !== materialId);
		try {
			await updateResource(assignmentId, resourceId, { materials, popups });
			setResource({ ...resource, materials, popups });
			const localKey = resource.materials.find((material) => material.id === materialId)?.localKey;
			if (localKey) {
				const { deleteLocalMaterial } = await import("../services/materialFiles");
				await deleteLocalMaterial(localKey).catch((error) => console.warn("El documento se quitó del recurso, pero IndexedDB no pudo borrarlo.", error));
			}
		}
		catch (error) { console.error(error); setStatus("No se pudo eliminar el material."); }
	}
	async function addPopup(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!resource || !assignmentId || !resourceId) return;
		const formElement = event.currentTarget;
		const form = new FormData(formElement);
		const pauseVideo = form.get("pauseVideo") === "on";
		const popup: ResourcePopup = {
			id: crypto.randomUUID(),
			title: String(form.get("title") || "").trim(),
			message: String(form.get("message") || "").trim(),
			timestamp: Number(form.get("timestamp")),
			materialId: String(form.get("materialId") || ""),
			pauseVideo,
			dismissAfter: pauseVideo ? null : Math.max(1, Number(form.get("dismissAfter") || 5)),
			x: 72,
			y: 58
		};
		if (!Number.isFinite(popup.timestamp) || popup.timestamp < 0 || !popup.materialId) return;
		const popups = [...resource.popups, popup];
		try { await updateResource(assignmentId, resourceId, { popups }); setResource({ ...resource, popups }); formElement.reset(); }
		catch (error) { console.error(error); setStatus("No se pudo guardar el pop-up."); }
	}
	async function removePopup(popupId: string) {
		if (!resource || !assignmentId || !resourceId) return;
		const popups = resource.popups.filter((popup) => popup.id !== popupId);
		try { await updateResource(assignmentId, resourceId, { popups }); setResource({ ...resource, popups }); }
		catch (error) { console.error(error); setStatus("No se pudo eliminar el pop-up."); }
	}
	function dismissPopup(popupId: string) {
		setDismissedPopups((current) => new Set(current).add(popupId));
		void videoRef.current?.play();
	}
	const externalUrl = resource?.videoUrl ? toEmbedUrl(resource.videoUrl) : "";
	const isEmbed = !!externalUrl && externalUrl !== resource?.videoUrl;
	const activePopup = resource?.popups.find((popup) => !dismissedPopups.has(popup.id) && playbackTime >= popup.timestamp && (popup.pauseVideo || playbackTime <= popup.timestamp + (popup.dismissAfter || 5)));
	useEffect(() => { if (activePopup?.pauseVideo) videoRef.current?.pause(); }, [activePopup?.id]);
	return <WorkspaceLayout title={resource?.title || "Recurso"}>
		<p className="breadcrumbs"><Link to={`/profesor/asignaturas/${assignmentId}`}>Volver a la asignatura</Link></p>
		{status && <p className="status" role="status">{status}</p>}
		{resource && <>
			{resource.videoLocalKey && videoUrl && <div className="player-shell"><video ref={videoRef} className="resource-player" src={videoUrl} controls poster={resource.thumbnailUrl || undefined} onLoadedMetadata={(event) => { setVideoDuration(event.currentTarget.duration); event.currentTarget.currentTime = resource.trimStart || 0; }} onTimeUpdate={(event) => { setPlaybackTime(event.currentTarget.currentTime); if (resource.trimEnd && event.currentTarget.currentTime >= resource.trimEnd) event.currentTarget.pause(); }} />{activePopup && <aside className="video-popup" style={{ left: `${activePopup.x}%`, top: `${activePopup.y}%` }}><strong>{activePopup.title}</strong><p>{activePopup.message}</p>{activePopup.imageDataUrl && <img src={activePopup.imageDataUrl} alt="" />}{resource.materials.find((material) => material.id === activePopup.materialId)?.url && <a href={resource.materials.find((material) => material.id === activePopup.materialId)?.url} target="_blank" rel="noreferrer">Abrir material</a>}{activePopup.pauseVideo && <button className="button button-primary" onClick={() => dismissPopup(activePopup.id)}>Continuar video</button>}</aside>}</div>}
			{!resource.videoLocalKey && resource.videoUrl && (isEmbed ? <iframe className="resource-player" src={externalUrl} title={resource.title} allowFullScreen /> : <div className="player-shell"><video ref={videoRef} className="resource-player" src={resource.videoUrl} controls poster={resource.thumbnailUrl || undefined} onLoadedMetadata={(event) => { setVideoDuration(event.currentTarget.duration); event.currentTarget.currentTime = resource.trimStart || 0; }} onTimeUpdate={(event) => { setPlaybackTime(event.currentTarget.currentTime); if (resource.trimEnd && event.currentTarget.currentTime >= resource.trimEnd) event.currentTarget.pause(); }} />{activePopup && <aside className="video-popup" style={{ left: `${activePopup.x}%`, top: `${activePopup.y}%` }}><strong>{activePopup.title}</strong><p>{activePopup.message}</p>{activePopup.imageDataUrl && <img src={activePopup.imageDataUrl} alt="" />}{resource.materials.find((material) => material.id === activePopup.materialId)?.url && <a href={resource.materials.find((material) => material.id === activePopup.materialId)?.url} target="_blank" rel="noreferrer">Abrir material</a>}{activePopup.pauseVideo && <button className="button button-primary" onClick={() => dismissPopup(activePopup.id)}>Continuar video</button>}</aside>}</div>)}
			{isTeacher ? <form className="resource-edit-form" onSubmit={save}><label>Título<input name="title" defaultValue={resource.title} required /></label><label>Descripción<textarea name="description" defaultValue={resource.description} rows={4} /></label><label>URL de video<input name="videoUrl" type="url" defaultValue={resource.videoUrl} placeholder="https://..." /></label><label>Archivo de video<input name="video" type="file" accept="video/*" /></label><label>Inicio de reproducción (segundos)<input name="trimStart" type="number" min="0" max={videoDuration || undefined} step="0.1" defaultValue={resource.trimStart || 0} /></label><label>Fin de reproducción (segundos)<input name="trimEnd" type="number" min={resource.trimStart || 0} max={videoDuration || undefined} step="0.1" defaultValue={resource.trimEnd ?? ""} /></label><label className="check-label"><input name="isHidden" type="checkbox" defaultChecked={resource.isHidden} /> Ocultar a estudiantes</label><button className="button button-primary">Guardar recurso</button></form> : <p>{resource.description}</p>}
			{resource.materials.length > 0 && <section className="unit-block"><h2>Material de apoyo</h2>{resource.materials.map((material) => <div className="material-row" key={material.id}><MaterialLink material={material} />{isTeacher && <button className="button button-danger" onClick={() => void removeMaterial(material.id)}>Eliminar</button>}</div>)}</section>}
			{isTeacher && <form className="material-upload-form" onSubmit={addMaterial}><input name="title" placeholder="Nombre del material" required /><input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg" /><input name="url" type="url" placeholder="o pega una URL externa" /><input name="description" placeholder="Descripción (opcional)" /><button className="button button-quiet">Adjuntar documento</button></form>}
			{isTeacher && resource.materials.length > 0 && !isEmbed && <section className="popup-manager"><h2>Pop-ups temporizados</h2><form className="popup-form" onSubmit={addPopup}><input name="title" placeholder="Título" required /><input name="timestamp" type="number" min="0" step="0.1" placeholder="Segundo del video" defaultValue={Math.floor(playbackTime)} required /><textarea name="message" placeholder="Mensaje" rows={2} required /><select name="materialId" defaultValue={resource.materials[0]?.id}>{resource.materials.map((material) => <option key={material.id} value={material.id}>{material.title}</option>)}</select><label><input name="pauseVideo" type="checkbox" /> Pausar hasta continuar</label><label>Cierre automático (segundos)<input name="dismissAfter" type="number" min="1" max="60" defaultValue="5" /></label><button className="button button-quiet">Agregar pop-up</button></form>{resource.popups.map((popup) => <article className="management-row" key={popup.id}><span>{popup.timestamp}s · {popup.title}</span><button className="button button-danger" onClick={() => void removePopup(popup.id)}>Eliminar</button></article>)}</section>}
			<section className="comments-section"><h2>Comentarios</h2>{profile && <CommentThread comments={comments} profile={profile} onReply={replyToResourceComment} />}<form className="inline-form" onSubmit={addComment}><input aria-label="Escribe un comentario" placeholder="Escribe un comentario" value={commentText} onChange={(event) => setCommentText(event.target.value)} required /><button className="button button-primary">Comentar</button></form></section>
		</>}
	</WorkspaceLayout>;
}

function toEmbedUrl(url: string): string {
	try {
		const parsed = new URL(url);
		if (parsed.hostname.includes("youtube.com")) return `https://www.youtube.com/embed/${parsed.searchParams.get("v") || ""}`;
		if (parsed.hostname === "youtu.be") return `https://www.youtube.com/embed/${parsed.pathname.slice(1)}`;
	} catch { return url; }
	return url;
}
