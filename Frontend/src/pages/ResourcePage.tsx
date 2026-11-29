import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { CommentThread } from "../components/CommentThread";
import { MaterialLink, ResourceDescription, isPdfMaterial } from "../components/MaterialLink";
import { FavoriteButton, useStudentNavigation } from "../components/StudentNavigation";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { addResourceComment, deleteResource, getAssignmentTitle, getResource, getResourceComments, updateResource } from "../services/courses";
import { resourceNavigationItem } from "../services/studentNavigation";
import type { CourseComment, ResourceMaterial, ResourcePopup, ResourceSummary } from "../types";

export function ResourcePage() {
	const { resourceId } = useParams();
	const { assignmentId } = useParams();
	const { profile } = useAuth();
	const navigation = useStudentNavigation();
	const location = useLocation();
	const navigate = useNavigate();
	const [resource, setResource] = useState<ResourceSummary | null>(null);
	const [assignmentTitle, setAssignmentTitle] = useState("");
	const recordedVisit = useRef("");
	const initialResource = useRef<ResourceSummary | null>(null);
	const [comments, setComments] = useState<CourseComment[]>([]);
	const [status, setStatus] = useState("Cargando recurso...");
	const [editMode, setEditMode] = useState(false);
	const [saveBusy, setSaveBusy] = useState(false);
	const [saveStage, setSaveStage] = useState<"idle" | "saving" | "compressing">("idle");
	const [saveSuccess, setSaveSuccess] = useState(false);
	const [videoSource, setVideoSource] = useState<"file" | "url">("file");
	const [titleInput, setTitleInput] = useState("");
	const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
	const [videoThumbnailPreview, setVideoThumbnailPreview] = useState("");
	const [thumbnailStatus, setThumbnailStatus] = useState("");
	const thumbnailRequestId = useRef(0);
	const [videoUrl, setVideoUrl] = useState("");
	const [videoUrlInput, setVideoUrlInput] = useState("");
	const [selectedVideoPreviewUrl, setSelectedVideoPreviewUrl] = useState("");
	const [videoDuration, setVideoDuration] = useState(0);
	const [trimStartInput, setTrimStartInput] = useState("");
	const [trimEndInput, setTrimEndInput] = useState("");
	const [activeVideoEditor, setActiveVideoEditor] = useState<"duration" | "popups" | "description" | null>(null);
	const [descriptionInput, setDescriptionInput] = useState("");
	const descriptionTextareaRef = useRef<HTMLTextAreaElement | null>(null);
	const [isHiddenInput, setIsHiddenInput] = useState(false);
	const [commentText, setCommentText] = useState("");
	const [materialFormOpen, setMaterialFormOpen] = useState(false);
	const [materialSource, setMaterialSource] = useState<"file" | "url">("file");
	const [materialFileIsPdf, setMaterialFileIsPdf] = useState(false);
	const [materialUrlInput, setMaterialUrlInput] = useState("");
	const [editingMaterialId, setEditingMaterialId] = useState("");
	const [editingMaterialSource, setEditingMaterialSource] = useState<"file" | "url">("file");
	const [editingMaterialFileIsPdf, setEditingMaterialFileIsPdf] = useState(false);
	const [editingMaterialUrl, setEditingMaterialUrl] = useState("");
	const [playbackTime, setPlaybackTime] = useState(0);
	const [dismissedPopups, setDismissedPopups] = useState<Set<string>>(() => new Set());
	const videoRef = useRef<HTMLVideoElement | null>(null);
	const videoFrameRef = useRef<HTMLIFrameElement | null>(null);
	const isTeacher = profile?.role === "profesor";
	const isStudent = profile?.role === "alumno";
	const load = async () => {
		if (!assignmentId || !resourceId || !profile) return;
		const [loaded, loadedComments, loadedAssignmentTitle] = await Promise.all([
			getResource(assignmentId, resourceId, profile.role),
			getResourceComments(assignmentId, resourceId),
			getAssignmentTitle(assignmentId, profile.role, profile.email)
		]);
		setResource(loaded);
		setAssignmentTitle(loadedAssignmentTitle || "Asignatura");
		setTitleInput(loaded?.title || "");
		setDescriptionInput(loaded?.description || "");
		setIsHiddenInput(Boolean(loaded?.isHidden && !loaded?.isDraft));
		setVideoSource(loaded?.videoUrl ? "url" : "file");
		setVideoUrlInput(loaded?.videoUrl || "");
		setTrimStartInput(loaded?.trimStart ? String(loaded.trimStart) : "");
		setTrimEndInput(loaded?.trimEnd == null ? "" : String(loaded.trimEnd));
		setSelectedVideoFile(null);
		setVideoThumbnailPreview("");
		setThumbnailStatus("");
		setActiveVideoEditor(null);
		initialResource.current = loaded ? { ...loaded, materials: [...loaded.materials], popups: [...loaded.popups] } : null;
		setComments(loadedComments);
		setStatus(loaded ? "" : "No se encontró el recurso o no está publicado.");
		setEditMode(Boolean(isTeacher && (location.state as { startInEdit?: boolean } | null)?.startInEdit));
	};
	useEffect(() => {
		setEditMode(false);
		setSaveSuccess(false);
		initialResource.current = null;
		void load().catch((error: unknown) => { console.error(error); setStatus("No se pudo cargar el recurso."); });
	}, [assignmentId, resourceId, profile, location.state]);
	useEffect(() => {
		if (!isStudent || !assignmentId || !resourceId || !resource || resource.id !== resourceId) return;
		if (recordedVisit.current === location.key) return;
		recordedVisit.current = location.key;
		void navigation?.recordVisit(resourceNavigationItem(assignmentId, assignmentTitle, resource.id, resource.title));
	}, [assignmentId, assignmentTitle, isStudent, location.key, navigation?.recordVisit, resource]);
	useEffect(() => {
		let objectUrl = "";
		if (resource?.videoLocalKey) import("../services/videoFiles").then(({ getLocalVideoUrl }) => getLocalVideoUrl(resource.videoLocalKey!)).then((url) => { objectUrl = url; setVideoUrl(url); }).catch(() => setStatus("El video local no está disponible en este navegador."));
		else setVideoUrl(resource?.videoUrl || "");
		return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
	}, [resource?.videoLocalKey, resource?.videoUrl]);
	useEffect(() => {
		if (!selectedVideoFile) {
			setSelectedVideoPreviewUrl("");
			return;
		}
		const objectUrl = URL.createObjectURL(selectedVideoFile);
		setSelectedVideoPreviewUrl(objectUrl);
		return () => URL.revokeObjectURL(objectUrl);
	}, [selectedVideoFile]);
	useEffect(() => {
		const textarea = descriptionTextareaRef.current;
		if (!textarea) return;
		textarea.style.height = "auto";
		textarea.style.height = `${textarea.scrollHeight}px`;
	}, [descriptionInput, activeVideoEditor]);
	async function save() {
		if (!resource || !assignmentId || !resourceId || saveBusy) return;
		const originalMaterials = initialResource.current?.materials || [];
		setSaveBusy(true);
		setSaveStage("saving");
		let newlySavedVideoKey: string | null = null;
		try {
			setStatus("Guardando cambios...");
			const title = titleInput.trim();
			const description = descriptionInput.trim();
			if (!title) throw new Error("El nombre del recurso es obligatorio.");
			const trimStart = Number(trimStartInput || 0);
			const trimEndValue = trimEndInput.trim();
			const trimEnd = trimEndValue ? Number(trimEndValue) : null;
			if (!Number.isFinite(trimStart) || trimStart < 0) throw new Error("El tiempo de inicio debe ser un número válido.");
			if (trimEnd !== null && (!Number.isFinite(trimEnd) || trimEnd <= trimStart)) {
				throw new Error("El tiempo de fin debe ser mayor que el tiempo de inicio.");
			}
			let videoLocalKey = videoSource === "file" ? resource.videoLocalKey || "" : "";
			let videoUrl = videoSource === "url" ? videoUrlInput.trim() : "";
			let thumbnailUrl = resource.thumbnailUrl || "";
			const videoFile = videoSource === "file" ? selectedVideoFile : null;
			if (videoSource === "file" && !videoFile && !videoLocalKey) {
				throw new Error("Selecciona el archivo de video.");
			}
			if (videoSource === "url" && !videoUrl) {
				throw new Error("Ingresa la URL del video.");
			}
			const { generateVideoThumbnail } = await import("../services/videoFiles");
			if (videoSource === "file" && videoFile) {
				setSaveStage("compressing");
				setStatus("Comprimiendo video a WebM...");
				videoLocalKey = `${assignmentId}/${resourceId}/${crypto.randomUUID()}`;
				newlySavedVideoKey = videoLocalKey;
				const { saveTranscodedVideo } = await import("../services/videoFiles");
				const webmVideo = await saveTranscodedVideo(videoLocalKey, videoFile, (progress) => setStatus(`Comprimiendo video a WebM: ${progress}%`));
				setStatus("Generando miniatura del video...");
				thumbnailUrl = await generateVideoThumbnail(webmVideo);
				setSaveStage("saving");
				setStatus("Guardando cambios...");
			} else if (videoSource === "url" && (videoUrl !== resource.videoUrl || (!thumbnailUrl && !resource.videoUrl))) {
				thumbnailUrl = await generateVideoThumbnail(videoUrl);
			} else if (videoSource === "file" && !thumbnailUrl && videoLocalKey) {
				const { getLocalVideoUrl } = await import("../services/videoFiles");
				const localVideoUrl = await getLocalVideoUrl(videoLocalKey);
				try {
					thumbnailUrl = await generateVideoThumbnail(localVideoUrl);
				} finally {
					URL.revokeObjectURL(localVideoUrl);
				}
			}
			if (!thumbnailUrl) throw new Error("No se pudo generar la miniatura del video.");
			await updateResource(assignmentId, resourceId, {
				title,
				description,
				videoUrl,
				thumbnailUrl,
				videoLocalKey,
				trimStart,
				trimEnd,
				isDraft: false,
				isHidden: isHiddenInput
			});
			const updatedResource = {
				...resource,
				title,
				description,
				videoUrl,
				thumbnailUrl,
				videoLocalKey,
				trimStart,
				trimEnd,
				isDraft: false,
				isHidden: isHiddenInput
			};
			setResource(updatedResource);
			initialResource.current = { ...updatedResource, materials: [...updatedResource.materials], popups: [...updatedResource.popups] };
			if (resource.videoLocalKey && resource.videoLocalKey !== videoLocalKey) {
				const { deleteLocalVideo } = await import("../services/videoFiles");
				await deleteLocalVideo(resource.videoLocalKey).catch((error: unknown) => console.warn("El video se reemplazó, pero no se pudo eliminar la versión local anterior.", error));
			}
			const retainedLocalKeys = new Set(updatedResource.materials.map((material) => material.localKey).filter((key): key is string => Boolean(key)));
			for (const material of originalMaterials) {
				if (!material.localKey || retainedLocalKeys.has(material.localKey)) continue;
				const { deleteLocalMaterial } = await import("../services/materialFiles");
				await deleteLocalMaterial(material.localKey).catch((error: unknown) => console.warn("El recurso se guardó, pero no se pudo eliminar un documento local retirado.", error));
			}
			newlySavedVideoKey = null;
			setSaveSuccess(true);
			setEditMode(false);
			setSelectedVideoFile(null);
			setActiveVideoEditor(null);
			setStatus("");
		} catch (error) {
			console.error("No se pudieron guardar los cambios del recurso:", error);
			const message = error && typeof error === "object" && "message" in error && typeof error.message === "string"
				? error.message
				: String(error);
			setStatus(`No se pudieron guardar los cambios: ${message}`);
		} finally {
			if (newlySavedVideoKey) {
				const { deleteLocalVideo } = await import("../services/videoFiles");
				await deleteLocalVideo(newlySavedVideoKey).catch((error: unknown) => console.warn("No se pudo limpiar el nuevo video local.", error));
			}
			setSaveBusy(false);
			setSaveStage("idle");
		}
	}
	async function handleVideoFileChange(file: File | null) {
		const requestId = ++thumbnailRequestId.current;
		setSelectedVideoFile(file);
		setVideoThumbnailPreview("");
		setThumbnailStatus("");
		if (!file) return;
		try {
			setThumbnailStatus("Generando miniatura...");
			const { generateVideoThumbnail } = await import("../services/videoFiles");
			const preview = await generateVideoThumbnail(file);
			if (thumbnailRequestId.current === requestId) {
				setVideoThumbnailPreview(preview);
				setThumbnailStatus("");
			}
		} catch (error) {
			if (thumbnailRequestId.current === requestId) {
				console.error("No se pudo generar la miniatura del video seleccionado:", error);
				setThumbnailStatus(error instanceof Error ? error.message : "No se pudo generar la miniatura.");
			}
		}
	}
	async function cancelEditing() {
		if (!resource || !assignmentId || !resourceId || saveBusy) return;
		if (!window.confirm("¿Estás seguro? Se descartarán los cambios y volverás a la asignatura.")) return;
		try {
			const original = initialResource.current;
			if (resource.isDraft) {
				await deleteResource(assignmentId, resourceId);
				if (resource.videoLocalKey) {
					const { deleteLocalVideo } = await import("../services/videoFiles");
					await deleteLocalVideo(resource.videoLocalKey).catch((error: unknown) => console.warn("No se pudo eliminar el video local del borrador cancelado.", error));
				}
				for (const material of resource.materials) {
					if (!material.localKey) continue;
					const { deleteLocalMaterial } = await import("../services/materialFiles");
					await deleteLocalMaterial(material.localKey).catch((error: unknown) => console.warn("No se pudo eliminar un documento del borrador cancelado.", error));
				}
			} else if (original) {
				const originalLocalKeys = new Set(original.materials.map((material) => material.localKey).filter((key): key is string => Boolean(key)));
				const discardedLocalKeys = new Set(resource.materials.map((material) => material.localKey).filter((key): key is string => typeof key === "string" && key.length > 0 && !originalLocalKeys.has(key)));
				await updateResource(assignmentId, resourceId, {
					materials: original.materials,
					popups: original.popups
				});
				for (const localKey of discardedLocalKeys) {
					const { deleteLocalMaterial } = await import("../services/materialFiles");
					await deleteLocalMaterial(localKey).catch((error: unknown) => console.warn("No se pudo eliminar un adjunto local descartado.", error));
				}
			}
			navigate(`/profesor/asignaturas/${assignmentId}`);
		} catch (error) {
			console.error("No se pudieron descartar los cambios del recurso:", error);
			setStatus(error instanceof Error ? `No se pudieron descartar los cambios: ${error.message}` : "No se pudieron descartar los cambios.");
		}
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
		const file = materialSource === "file" ? form.get("file") : null;
		const url = materialSource === "url" ? String(form.get("url") || "").trim() : "";
		if (!(file instanceof File && file.size) && !url) {
			setStatus("Selecciona un archivo o escribe una URL.");
			return;
		}
		let localKey = "";
		let material: ResourceMaterial = { id: crypto.randomUUID(), title: String(form.get("title") || "").trim(), format: String(form.get("format") || "Enlace"), description: String(form.get("description") || "").trim(), url };
		const pdfPageValue = String(form.get("pdfPage") || "").trim();
		const pdfPage = pdfPageValue ? Number(pdfPageValue) : undefined;
		if (pdfPage !== undefined && (!Number.isInteger(pdfPage) || pdfPage < 1)) {
			setStatus("La página del PDF debe ser un número entero mayor que cero.");
			return;
		}
		if (pdfPage && (file instanceof File ? !file.name.toLocaleLowerCase().endsWith(".pdf") : !isPdfMaterial(material))) {
			setStatus("La página específica solo se puede asignar a documentos PDF.");
			return;
		}
		if (pdfPage) material = { ...material, pdfPage };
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
					await deleteLocalMaterial(localKey).catch((cleanupError: unknown) => console.warn("No se pudo limpiar el documento local tras un error al guardar.", cleanupError));
				}
				throw error;
			}
			setResource({ ...resource, materials: nextMaterials });
			setStatus("");
			formElement.reset();
			setMaterialFormOpen(false);
			setMaterialSource("file");
			setMaterialFileIsPdf(false);
			setMaterialUrlInput("");
		} catch (error) {
			console.error("No se pudo guardar el material:", error);
			setStatus(error instanceof Error ? `No se pudo guardar el documento: ${error.message}` : "No se pudo guardar el documento.");
		}
	}
	async function removeMaterial(materialId: string) {
		if (!resource || !assignmentId || !resourceId) return;
		const materials = resource.materials.filter((material) => material.id !== materialId);
		const popups = resource.popups.filter((popup) => popup.materialId !== materialId);
		try {
			await updateResource(assignmentId, resourceId, { materials, popups });
			setResource({ ...resource, materials, popups });
			setStatus("Documento eliminado del recurso.");
		}
		catch (error) {
			console.error("No se pudo eliminar el documento del recurso:", error);
			setStatus(error instanceof Error ? `No se pudo eliminar el documento: ${error.message}` : "No se pudo eliminar el documento.");
		}
	}
	function openMaterialEditor(material: ResourceMaterial) {
		setEditingMaterialId(material.id);
		setEditingMaterialSource(material.localKey ? "file" : "url");
		setEditingMaterialFileIsPdf(isPdfMaterial(material));
		setEditingMaterialUrl(material.url || "");
	}
	async function saveMaterial(event: FormEvent<HTMLFormElement>, materialId: string) {
		event.preventDefault();
		if (!resource || !assignmentId || !resourceId) return;
		const original = resource.materials.find((material) => material.id === materialId);
		if (!original) return;
		const formElement = event.currentTarget;
		const form = new FormData(formElement);
		const title = String(form.get("title") || "").trim();
		const description = String(form.get("description") || "").trim();
		const file = editingMaterialSource === "file" ? form.get("file") : null;
		const url = editingMaterialSource === "url" ? String(form.get("url") || "").trim() : "";
		if (!title) {
			setStatus("El nombre del documento es obligatorio.");
			return;
		}
		if (editingMaterialSource === "url" && !url) {
			setStatus("Ingresa la URL del documento.");
			return;
		}
		if (editingMaterialSource === "file" && !(file instanceof File && file.size) && !original.localKey) {
			setStatus("Selecciona el archivo local del documento.");
			return;
		}
		const pdfPageValue = String(form.get("pdfPage") || "").trim();
		const pdfPage = pdfPageValue ? Number(pdfPageValue) : undefined;
		if (pdfPage !== undefined && (!Number.isInteger(pdfPage) || pdfPage < 1)) {
			setStatus("La página del PDF debe ser un número entero mayor que cero.");
			return;
		}
		const isPdf = editingMaterialSource === "url"
			? isPdfMaterial({ ...original, url })
			: file instanceof File && file.size
				? file.name.toLocaleLowerCase().endsWith(".pdf")
				: editingMaterialFileIsPdf;
		if (pdfPage && !isPdf) {
			setStatus("La página específica solo se puede asignar a documentos PDF.");
			return;
		}
		let newLocalKey = "";
		try {
			let nextMaterial: ResourceMaterial = {
				...original,
				title,
				description,
				url: editingMaterialSource === "url" ? url : "",
				pdfPage: isPdf ? pdfPage : undefined
			};
			if (editingMaterialSource === "url") {
				nextMaterial = { ...nextMaterial, localKey: undefined, format: "Enlace" };
			} else if (file instanceof File && file.size) {
				newLocalKey = `${assignmentId}/${resourceId}/${materialId}/${crypto.randomUUID()}`;
				setStatus("Guardando documento en este navegador...");
				const { saveLocalMaterial } = await import("../services/materialFiles");
				const saved = await saveLocalMaterial(newLocalKey, file);
				nextMaterial = { ...nextMaterial, localKey: newLocalKey, format: saved.format };
			}
			const materials = resource.materials.map((material) => material.id === materialId ? nextMaterial : material);
			try {
				await updateResource(assignmentId, resourceId, { materials });
			} catch (error) {
				if (newLocalKey) {
					const { deleteLocalMaterial } = await import("../services/materialFiles");
					await deleteLocalMaterial(newLocalKey).catch((cleanupError: unknown) => console.warn("No se pudo limpiar el nuevo archivo local.", cleanupError));
				}
				throw error;
			}
			setResource({ ...resource, materials });
			setStatus("");
			setEditingMaterialId("");
		} catch (error) {
			console.error("No se pudo actualizar el documento:", error);
			setStatus(error instanceof Error ? `No se pudo actualizar el documento: ${error.message}` : "No se pudo actualizar el documento.");
		}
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
			materialId: String(form.get("materialId") || "") || undefined,
			pauseVideo,
			dismissAfter: pauseVideo ? null : Math.max(1, Number(form.get("dismissAfter") || 5)),
			x: 72,
			y: 58
		};
		if (!Number.isFinite(popup.timestamp) || popup.timestamp < 0) return;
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
	function seekToVideo(seconds: number) {
		if (videoRef.current) {
			videoRef.current.currentTime = seconds;
			videoRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
			return;
		}
		const frame = videoFrameRef.current;
		if (frame) {
			const embedUrl = new URL(frame.src);
			embedUrl.searchParams.set("start", String(seconds));
			frame.src = embedUrl.toString();
			frame.scrollIntoView({ behavior: "smooth", block: "center" });
		}
	}
	const activePopup = editMode ? undefined : resource?.popups.find((popup) => !dismissedPopups.has(popup.id) && playbackTime >= popup.timestamp && (popup.pauseVideo || playbackTime <= popup.timestamp + (popup.dismissAfter || 5)));
	const currentVideoSrc = editMode
		? videoSource === "url" ? videoUrlInput : selectedVideoPreviewUrl || (resource?.videoLocalKey ? videoUrl : "")
		: videoUrl || resource?.videoUrl || "";
	const currentVideoIsEmbed = !!currentVideoSrc && toEmbedUrl(currentVideoSrc) !== currentVideoSrc;
	const canEditPopups = isTeacher && editMode && !currentVideoIsEmbed;
	useEffect(() => { if (activePopup?.pauseVideo) videoRef.current?.pause(); }, [activePopup?.id]);
	return <WorkspaceLayout title={isTeacher && editMode
		? <span className="resource-title-row"><input className="resource-title-field" form="resource-edit-form" name="title" value={titleInput} aria-label="Nombre del recurso" required onChange={(event) => setTitleInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); if (event.key === "Escape") setTitleInput(resource?.title || ""); }} /><select className="resource-visibility-select" form="resource-edit-form" name="visibility" aria-label="Visibilidad del recurso" value={isHiddenInput ? "hidden" : "visible"} onChange={(event) => setIsHiddenInput(event.target.value === "hidden")}><option value="visible">Visible para todos</option><option value="hidden">Oculto para alumnos</option></select></span>
		: resource?.title || (resource?.isDraft ? "Nuevo recurso" : "Recurso")} backHref={!editMode ? `/profesor/asignaturas/${assignmentId}` : undefined} backLabel={!editMode ? "← Asignatura" : undefined}>
		{status && <p className="status" role="status">{status}</p>}
		{resource && <>
			{isStudent && assignmentId && <div className="course-mode-actions"><FavoriteButton item={resourceNavigationItem(assignmentId, assignmentTitle, resource.id, resource.title)} /></div>}
			{saveSuccess && !editMode && <div className="course-mode-actions"><button className="button button-quiet" type="button" onClick={() => { setSaveSuccess(false); setEditMode(true); }}>Editar recurso</button></div>}
			{isTeacher && !editMode && !saveSuccess && <div className="course-mode-actions"><button className="button button-quiet" type="button" onClick={() => setEditMode(true)}>Editar recurso</button></div>}
			{isTeacher && editMode ? <section className="resource-editor">
				<div className="video-source-controls">
					<label>Fuente del video<select form="resource-edit-form" value={videoSource} onChange={(event) => { setVideoSource(event.target.value === "url" ? "url" : "file"); setSelectedVideoFile(null); setVideoThumbnailPreview(""); setThumbnailStatus(""); setVideoDuration(0); setActiveVideoEditor(null); }}><option value="file">Archivo de video</option><option value="url">URL de video</option></select></label>
					{videoSource === "file" ? <label>Seleccionar video<input form="resource-edit-form" name="video" type="file" accept="video/*" onChange={(event) => void handleVideoFileChange(event.target.files?.[0] || null)} required={!resource.videoLocalKey} /></label>
						: <label>URL del video<input form="resource-edit-form" name="videoUrl" type="url" value={videoUrlInput} onChange={(event) => setVideoUrlInput(event.target.value)} placeholder="https://..." required /></label>}
					{thumbnailStatus && <p className="status" role="status">{thumbnailStatus}</p>}
				</div>
				{currentVideoSrc ? currentVideoIsEmbed
					? <iframe ref={videoFrameRef} className="resource-player" src={toEmbedUrl(currentVideoSrc)} title={resource.title} allowFullScreen />
					: <div className="player-shell"><video ref={videoRef} className="resource-player" src={currentVideoSrc} controls poster={videoThumbnailPreview || resource.thumbnailUrl || undefined} onLoadedMetadata={(event) => { setVideoDuration(event.currentTarget.duration); event.currentTarget.currentTime = editMode ? 0 : resource.trimStart || 0; }} onTimeUpdate={(event) => { setPlaybackTime(event.currentTarget.currentTime); if (!editMode && resource.trimEnd && event.currentTarget.currentTime >= resource.trimEnd) event.currentTarget.pause(); }} />{activePopup && <aside className="video-popup" style={{ left: `${activePopup.x}%`, top: `${activePopup.y}%` }}><strong>{activePopup.title}</strong><p>{activePopup.message}</p>{activePopup.imageDataUrl && <img src={activePopup.imageDataUrl} alt="" />}{resource.materials.find((material) => material.id === activePopup.materialId)?.url && <a href={resource.materials.find((material) => material.id === activePopup.materialId)?.url} target="_blank" rel="noreferrer">Abrir material</a>}{activePopup.pauseVideo && <button className="button button-primary" onClick={() => dismissPopup(activePopup.id)}>Continuar video</button>}</aside>}</div>
					: <p className="status">Selecciona un video para ver la vista previa.</p>}
				{currentVideoSrc && <details className="video-edit-menu">
					<summary>Edición de video</summary>
					<div className="video-edit-content">
						<div className="video-edit-actions">
							<button className={`button button-quiet${activeVideoEditor === "description" ? " is-active" : ""}`} type="button" aria-expanded={activeVideoEditor === "description"} onClick={() => setActiveVideoEditor(activeVideoEditor === "description" ? null : "description")}>Descripción</button>
							<button className={`button button-quiet${activeVideoEditor === "duration" ? " is-active" : ""}`} type="button" aria-expanded={activeVideoEditor === "duration"} onClick={() => setActiveVideoEditor(activeVideoEditor === "duration" ? null : "duration")}>Duración de video</button>
							{canEditPopups && <button className={`button button-quiet${activeVideoEditor === "popups" ? " is-active" : ""}`} type="button" aria-expanded={activeVideoEditor === "popups"} onClick={() => setActiveVideoEditor(activeVideoEditor === "popups" ? null : "popups")}>Pop-ups</button>}
						</div>
						{activeVideoEditor === "duration" && <div className="video-editor-panel"><p>{videoDuration ? `Duración total: ${videoDuration.toFixed(1)} segundos` : "La duración estará disponible cuando se cargue el video."}</p><label>Tiempo de inicio (segundos)<input type="number" min="0" max={videoDuration || undefined} step="0.1" value={trimStartInput} placeholder="Tiempo original del video" onChange={(event) => setTrimStartInput(event.target.value)} /></label><label>Tiempo de fin (segundos)<input type="number" min={(Number(trimStartInput) || 0) + 0.1} max={videoDuration || undefined} step="0.1" value={trimEndInput} placeholder="Tiempo original del video" onChange={(event) => setTrimEndInput(event.target.value)} /></label></div>}
						{activeVideoEditor === "description" && <div className="video-editor-panel"><label>Descripción del recurso<textarea ref={descriptionTextareaRef} className="resource-description-input" form="resource-edit-form" name="description" value={descriptionInput} onChange={(event) => setDescriptionInput(event.target.value)} rows={1} /></label><p className="description-format-hint">Enlaza un tiempo con [01:23] y un documento adjunto con [[Nombre del documento]].</p></div>}
						{activeVideoEditor === "popups" && canEditPopups && <div className="video-editor-panel"><h3>Pop-ups temporizados</h3><form className="popup-form" onSubmit={addPopup}><input name="title" placeholder="Título" required /><input name="timestamp" type="number" min="0" step="0.1" placeholder="Segundo del video" defaultValue={Math.floor(playbackTime)} required /><textarea name="message" placeholder="Mensaje" rows={2} required /><select name="materialId" defaultValue=""><option value="">Sin documento (opcional)</option>{resource.materials.map((material) => <option key={material.id} value={material.id}>{material.title}</option>)}</select><label><input name="pauseVideo" type="checkbox" /> Pausar hasta continuar</label><label>Cierre automático (segundos)<input name="dismissAfter" type="number" min="1" max="60" defaultValue="5" /></label><button className="button button-quiet">Agregar pop-up</button></form>{resource.popups.map((popup) => <article className="management-row" key={popup.id}><span>{popup.timestamp}s · {popup.title}</span><button className="button button-danger" type="button" onClick={() => void removePopup(popup.id)}>Eliminar</button></article>)}</div>}
					</div>
				</details>}
				<form id="resource-edit-form" className="resource-edit-form" onSubmit={(event) => { event.preventDefault(); void save(); }} />
			</section> : <>
				{currentVideoSrc && (currentVideoIsEmbed
					? <iframe ref={videoFrameRef} className="resource-player" src={toEmbedUrl(currentVideoSrc)} title={resource.title} allowFullScreen />
					: <div className="player-shell"><video ref={videoRef} className="resource-player" src={currentVideoSrc} controls poster={resource.thumbnailUrl || undefined} onLoadedMetadata={(event) => { setVideoDuration(event.currentTarget.duration); event.currentTarget.currentTime = resource.trimStart || 0; }} onTimeUpdate={(event) => { setPlaybackTime(event.currentTarget.currentTime); if (resource.trimEnd && event.currentTarget.currentTime >= resource.trimEnd) event.currentTarget.pause(); }} />{activePopup && <aside className="video-popup" style={{ left: `${activePopup.x}%`, top: `${activePopup.y}%` }}><strong>{activePopup.title}</strong><p>{activePopup.message}</p>{activePopup.imageDataUrl && <img src={activePopup.imageDataUrl} alt="" />}{resource.materials.find((material) => material.id === activePopup.materialId)?.url && <a href={resource.materials.find((material) => material.id === activePopup.materialId)?.url} target="_blank" rel="noreferrer">Abrir material</a>}{activePopup.pauseVideo && <button className="button button-primary" onClick={() => dismissPopup(activePopup.id)}>Continuar video</button>}</aside>}</div>)}
				{resource.description && <ResourceDescription description={resource.description} materials={resource.materials} onSeek={seekToVideo} />}
			</>}
			{(resource.materials.length > 0 || (isTeacher && editMode)) && <section className="unit-block"><h2>Documentos adjuntos</h2>{resource.materials.map((material) => <div className="material-item" key={material.id}><div className="material-row"><MaterialLink material={material} />{isTeacher && editMode && <><button className="button button-quiet" type="button" onClick={() => openMaterialEditor(material)}>Editar documento</button><button className="button button-danger" type="button" onClick={() => void removeMaterial(material.id)}>Eliminar</button></>}</div>{editingMaterialId === material.id && <form className="material-edit-form" onSubmit={(event) => void saveMaterial(event, material.id)}>
				<label>Nombre del material<input name="title" defaultValue={material.title} required /></label>
				<label>Fuente del documento<select value={editingMaterialSource} onChange={(event) => { const source = event.target.value === "url" ? "url" : "file"; setEditingMaterialSource(source); setEditingMaterialFileIsPdf(source === "file" && isPdfMaterial(material)); }}><option value="file">Archivo local</option><option value="url">URL</option></select></label>
				{editingMaterialSource === "file" ? <label>Reemplazar archivo (opcional)<input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg" onChange={(event) => { const selectedFile = event.target.files?.[0]; setEditingMaterialFileIsPdf(selectedFile ? selectedFile.name.toLocaleLowerCase().endsWith(".pdf") : isPdfMaterial(material)); }} /></label> : <label>URL del documento<input name="url" type="url" placeholder="https://..." value={editingMaterialUrl} onChange={(event) => setEditingMaterialUrl(event.target.value)} required /></label>}
				{(editingMaterialSource === "file" ? editingMaterialFileIsPdf : isPdfMaterial({ ...material, url: editingMaterialUrl })) && <label>Página inicial del PDF (opcional)<input name="pdfPage" type="number" min="1" step="1" defaultValue={isPdfMaterial(material) ? material.pdfPage || "" : ""} placeholder="Por ejemplo, 4" /></label>}
				<label>Descripción<input name="description" defaultValue={material.description || ""} placeholder="Opcional" /></label>
				<div><button className="button button-primary">Guardar cambios</button><button className="button button-quiet" type="button" onClick={() => setEditingMaterialId("")}>Cancelar</button></div>
			</form>}</div>)}{isTeacher && editMode && !materialFormOpen && <button className="button button-quiet material-add-button" type="button" onClick={() => setMaterialFormOpen(true)}><span aria-hidden="true">+</span> Adjuntar documento</button>}{isTeacher && editMode && materialFormOpen && <form className="material-upload-form" onSubmit={addMaterial}>
				<label>Nombre del material<input name="title" placeholder="Requerido" required /></label>
				<label>Fuente del documento<select value={materialSource} onChange={(event) => { setMaterialSource(event.target.value === "url" ? "url" : "file"); setMaterialFileIsPdf(false); }}><option value="file">Archivo local</option><option value="url">URL</option></select></label>
				{materialSource === "file" ? <label>Seleccionar archivo<input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg" onChange={(event) => setMaterialFileIsPdf(Boolean(event.target.files?.[0]?.name.toLocaleLowerCase().endsWith(".pdf")))} required /></label> : <label>URL del documento<input name="url" type="url" placeholder="https://..." value={materialUrlInput} onChange={(event) => setMaterialUrlInput(event.target.value)} required /></label>}
				{(materialSource === "file" ? materialFileIsPdf : isPdfMaterial({ id: "", title: "", format: "Enlace", url: materialUrlInput })) && <label>Página inicial del PDF (opcional)<input name="pdfPage" type="number" min="1" step="1" placeholder="Por ejemplo, 4" /></label>}
				<label>Descripción<input name="description" placeholder="Opcional" /></label>
				<button className="button button-primary">Guardar documento</button><button className="button button-quiet" type="button" onClick={() => { setMaterialFormOpen(false); setMaterialSource("file"); setMaterialFileIsPdf(false); setMaterialUrlInput(""); }}>Cancelar</button>
			</form>}</section>}
			{isTeacher && !editMode && resource.materials.length > 0 && !currentVideoIsEmbed && <section className="popup-manager"><h2>Pop-ups temporizados</h2>{resource.popups.map((popup) => <article className="management-row" key={popup.id}><span>{popup.timestamp}s · {popup.title}</span></article>)}</section>}
			{!(isTeacher && editMode) && <section className="comments-section"><h2>Comentarios</h2>{profile && <CommentThread comments={comments} profile={profile} onReply={replyToResourceComment} />}<form className="inline-form" onSubmit={addComment}><input aria-label="Escribe un comentario" placeholder="Escribe un comentario" value={commentText} onChange={(event) => setCommentText(event.target.value)} required /><button className="button button-primary">Comentar</button></form></section>}
			{isTeacher && editMode && <div className="resource-save-actions"><button className="button button-primary" type="button" onClick={() => void save()} disabled={saveBusy}>{saveStage === "compressing" ? "Comprimiendo video..." : saveBusy ? "Guardando..." : "Guardar"}</button><button className="button button-quiet" type="button" onClick={() => void cancelEditing()} disabled={saveBusy}>Cancelar cambios</button></div>}
			{isTeacher && editMode && <section className="comments-section"><h2>Comentarios</h2>{profile && <CommentThread comments={comments} profile={profile} onReply={replyToResourceComment} />}<form className="inline-form" onSubmit={addComment}><input aria-label="Escribe un comentario" placeholder="Escribe un comentario" value={commentText} onChange={(event) => setCommentText(event.target.value)} required /><button className="button button-primary">Comentar</button></form></section>}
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
