import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { CommentThread } from "../components/CommentThread";
import { CustomVideoPlayer } from "../components/CustomVideoPlayer";
import { MaterialDocumentIcon, MaterialLink, ResourceDescription, isPdfMaterial } from "../components/MaterialLink";
import { FavoriteButton, useStudentNavigation } from "../components/StudentNavigation";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { addResourceComment, deleteResource, getAssignmentTitle, getResource, getResourceComments, updateResource } from "../services/courses";
import { resourceNavigationItem } from "../services/studentNavigation";
import { findDescriptionTimestamps } from "../services/videoTimestamps";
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
	const [saveError, setSaveError] = useState("");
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
	const [shareDialogOpen, setShareDialogOpen] = useState(false);
	const [shareTimestampEnabled, setShareTimestampEnabled] = useState(true);
	const [shareTimestampInput, setShareTimestampInput] = useState("");
	const [shareStatus, setShareStatus] = useState("");
	const [materialFormOpen, setMaterialFormOpen] = useState(false);
	const [recentlyCreated, setRecentlyCreated] = useState<{ type: "material" | "popup"; id: string } | null>(null);
	const [materialSource, setMaterialSource] = useState<"file" | "url">("file");
	const [materialFileIsPdf, setMaterialFileIsPdf] = useState(false);
	const [materialUrlInput, setMaterialUrlInput] = useState("");
	const [editingMaterialId, setEditingMaterialId] = useState("");
	const [editingMaterialSource, setEditingMaterialSource] = useState<"file" | "url">("file");
	const [editingMaterialFileIsPdf, setEditingMaterialFileIsPdf] = useState(false);
	const [editingMaterialUrl, setEditingMaterialUrl] = useState("");
	const playbackTimeRef = useRef(0);
	const isSeekingVideoRef = useRef(false);
	const [dismissedPopups, setDismissedPopups] = useState<Set<string>>(() => new Set());
	const [activePopupId, setActivePopupId] = useState<string | null>(null);
	const [popupType, setPopupType] = useState<"interruptive" | "passive">("passive");
	const [popupFormOpen, setPopupFormOpen] = useState(false);
	const [editingPopupId, setEditingPopupId] = useState<string | null>(null);
	const [popupBusy, setPopupBusy] = useState(false);
	const [popupStatus, setPopupStatus] = useState<{ type: "error" | "success"; message: string } | null>(null);
	const [popupPreviewDraft, setPopupPreviewDraft] = useState<ResourcePopup | null>(null);
	const videoRef = useRef<HTMLVideoElement | null>(null);
	const videoFrameRef = useRef<HTMLIFrameElement | null>(null);
	const shareDialogRef = useRef<HTMLDialogElement | null>(null);
	const isTeacher = profile?.role === "profesor";
	const isStudent = profile?.role === "alumno";
	const load = async () => {
		if (!assignmentId || !resourceId || !profile) return;
		setVideoDuration(0);
		playbackTimeRef.current = 0;
		isSeekingVideoRef.current = false;
		setDismissedPopups(new Set());
		setActivePopupId(null);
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
		setRecentlyCreated(null);
		initialResource.current = null;
		void load().catch((error: unknown) => { console.error(error); setStatus("No se pudo cargar el recurso."); });
	}, [assignmentId, resourceId, profile, location.state]);
	useEffect(() => {
		if (!recentlyCreated) return;
		const elementId = `${recentlyCreated.type}-row-${recentlyCreated.id}`;
		document.getElementById(elementId)?.scrollIntoView({
			behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
			block: "center"
		});
		const timeout = window.setTimeout(() => setRecentlyCreated(null), 3000);
		return () => window.clearTimeout(timeout);
	}, [recentlyCreated]);
	useEffect(() => {
		const dialog = shareDialogRef.current;
		if (!dialog) return;
		if (shareDialogOpen && !dialog.open) dialog.showModal();
		else if (!shareDialogOpen && dialog.open) dialog.close();
	}, [shareDialogOpen]);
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
		setSaveError("");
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
			const durationFromVideo = videoRef.current?.duration;
			const actualDuration = durationFromVideo !== undefined && Number.isFinite(durationFromVideo) && durationFromVideo > 0
				? durationFromVideo
				: videoDuration;
			const hasKnownDuration = Number.isFinite(actualDuration) && actualDuration > 0;
			const descriptionTimestamps = findDescriptionTimestamps(description);
			if ((trimStart > 0 || trimEnd !== null || descriptionTimestamps.length > 0) && !hasKnownDuration) {
				throw new Error("No se pudo determinar la duración del video para validar el recorte y sus timestamps.");
			}
			if (hasKnownDuration && trimStart >= actualDuration) {
				throw new Error(`El inicio (${trimStart}s) debe ser menor que la duración del video (${actualDuration.toFixed(1)}s).`);
			}
			if (hasKnownDuration && trimEnd !== null && trimEnd > actualDuration) {
				throw new Error(`El fin (${trimEnd}s) no puede superar la duración del video (${actualDuration.toFixed(1)}s).`);
			}
			const availableEnd = trimEnd ?? (hasKnownDuration ? actualDuration : null);
			const unavailableTimestamp = descriptionTimestamps.find(({ seconds }) => seconds < trimStart || (availableEnd !== null && seconds > availableEnd));
			if (unavailableTimestamp) {
				throw new Error(`No existe el momento [${unavailableTimestamp.label}] de la descripción en el video.`);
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
			setSaveError("");
			setEditMode(false);
			setSelectedVideoFile(null);
			setActiveVideoEditor(null);
			setStatus("");
		} catch (error) {
			console.error("No se pudieron guardar los cambios del recurso:", error);
			const message = error && typeof error === "object" && "message" in error && typeof error.message === "string"
				? error.message
				: String(error);
			setSaveError(message);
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
		setVideoDuration(0);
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
			setRecentlyCreated({ type: "material", id: material.id });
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
				url: editingMaterialSource === "url" ? url : ""
			};
			if (isPdf && pdfPage !== undefined) nextMaterial.pdfPage = pdfPage;
			else delete nextMaterial.pdfPage;
			if (editingMaterialSource === "url") {
				delete nextMaterial.localKey;
				nextMaterial.format = "Enlace";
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
			setRecentlyCreated({ type: "material", id: materialId });
			setStatus("");
			setEditingMaterialId("");
		} catch (error) {
			console.error("No se pudo actualizar el documento:", error);
			setStatus(error instanceof Error ? `No se pudo actualizar el documento: ${error.message}` : "No se pudo actualizar el documento.");
		}
	}
	function toggleNewPopupForm() {
		setPopupStatus(null);
		if (popupFormOpen && editingPopupId === null) {
			setPopupFormOpen(false);
			setPopupPreviewDraft(null);
			return;
		}
		setEditingPopupId(null);
		setPopupType("passive");
		setPopupPreviewDraft({ id: "popup-preview", title: "", message: "", timestamp: 0, pauseVideo: false, dismissAfter: 5, x: 72, y: 58 });
		setPopupFormOpen(true);
	}

	function openPopupForEditing(popup: ResourcePopup) {
		setPopupStatus(null);
		setEditingPopupId(popup.id);
		setPopupType(popup.pauseVideo ? "interruptive" : "passive");
		setPopupPreviewDraft({ ...popup });
		setPopupFormOpen(true);
	}

	function closePopupForm() {
		setPopupFormOpen(false);
		setEditingPopupId(null);
		setPopupType("passive");
		setPopupStatus(null);
		setPopupPreviewDraft(null);
	}

	function handlePopupPreviewChange(event: FormEvent<HTMLFormElement>) {
		const form = new FormData(event.currentTarget);
		setPopupPreviewDraft((current) => {
			if (!current) return current;
			const title = String(form.get("title") || "");
			const message = String(form.get("message") || "");
			const timestampValue = String(form.get("timestamp") || "");
			const timestamp = Number(timestampValue);
			const dismissAfterValue = String(form.get("dismissAfter") || "");
			const dismissAfter = Number(dismissAfterValue);
			const pauseVideo = form.get("popupType") === "interruptive";
			const next: ResourcePopup = {
				...current,
				title,
				message,
				timestamp: timestampValue && Number.isFinite(timestamp) ? timestamp : current.timestamp,
				pauseVideo,
				dismissAfter: pauseVideo ? null : dismissAfterValue && Number.isFinite(dismissAfter) ? dismissAfter : current.dismissAfter
			};
			const materialId = String(form.get("materialId") || "").trim();
			if (materialId) next.materialId = materialId;
			else delete next.materialId;
			return next;
		});
	}

	async function addPopup(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (popupBusy) return;
		setPopupStatus(null);
		if (!resource || !assignmentId || !resourceId) {
			setPopupStatus({ type: "error", message: "No se puede guardar el pop-up porque el recurso no está disponible." });
			return;
		}
		const formElement = event.currentTarget;
		const form = new FormData(formElement);
		const title = String(form.get("title") || "").trim();
		const message = String(form.get("message") || "").trim();
		const timestampValue = String(form.get("timestamp") || "").trim();
		const timestamp = Number(timestampValue);
		const pauseVideo = form.get("popupType") === "interruptive";
		const materialId = String(form.get("materialId") || "").trim();
		const dismissAfterValue = String(form.get("dismissAfter") || "5").trim();
		const dismissAfter = Number(dismissAfterValue);
		const existingPopup = editingPopupId ? resource.popups.find((item) => item.id === editingPopupId) : undefined;
		if (editingPopupId && !existingPopup) {
			setPopupStatus({ type: "error", message: "No se encontró el pop-up que intentas editar." });
			return;
		}
		if (!title || !message || !timestampValue) {
			setPopupStatus({ type: "error", message: "Completa el título, el segundo del video y el mensaje del pop-up." });
			return;
		}
		if (!Number.isFinite(timestamp) || timestamp < 0) {
			setPopupStatus({ type: "error", message: "Ingresa un segundo del video válido (0 o mayor)." });
			return;
		}
		if (!pauseVideo && (!Number.isFinite(dismissAfter) || dismissAfter < 1 || dismissAfter > 60)) {
			setPopupStatus({ type: "error", message: "El cierre automático debe ser un valor entre 1 y 60 segundos." });
			return;
		}
		const candidateTiming = { timestamp, pauseVideo, dismissAfter: pauseVideo ? null : dismissAfter };
		const conflictingPopup = resource.popups.find((item) =>
			item.id !== existingPopup?.id && popupIntervalsOverlap(candidateTiming, item)
		);
		if (conflictingPopup) {
			setPopupStatus({
				type: "error",
				message: `El tiempo de este pop-up se solapa con «${conflictingPopup.title}». Ajusta el segundo o el tiempo de cierre automático.`
			});
			return;
		}
		const popup: ResourcePopup = {
			...(existingPopup ?? { id: crypto.randomUUID(), title: "", message: "", timestamp: 0, pauseVideo: false, dismissAfter: null, x: 72, y: 58 }),
			title,
			message,
			timestamp,
			pauseVideo,
			dismissAfter: pauseVideo ? null : dismissAfter,
			x: existingPopup?.x ?? 72,
			y: existingPopup?.y ?? 58
		};
		if (materialId) popup.materialId = materialId;
		else delete popup.materialId;
		const popups = existingPopup
			? resource.popups.map((item) => item.id === existingPopup.id ? popup : item)
			: [...resource.popups, popup];
		setPopupBusy(true);
		try {
			await updateResource(assignmentId, resourceId, { popups });
			setResource({ ...resource, popups });
			formElement.reset();
			setPopupType("passive");
			setPopupFormOpen(false);
			setEditingPopupId(null);
			setPopupStatus(null);
			setPopupPreviewDraft(null);
			setRecentlyCreated({ type: "popup", id: popup.id });
		} catch (error) {
			console.error("No se pudo guardar el pop-up:", error);
			setPopupStatus({ type: "error", message: error instanceof Error ? `No se pudo guardar el pop-up: ${error.message}` : "No se pudo guardar el pop-up." });
		} finally {
			setPopupBusy(false);
		}
	}
	async function removePopup(popupId: string) {
		if (!resource || !assignmentId || !resourceId) return;
		const popups = resource.popups.filter((popup) => popup.id !== popupId);
		try {
			await updateResource(assignmentId, resourceId, { popups });
			setResource({ ...resource, popups });
			if (editingPopupId === popupId) closePopupForm();
			setPopupStatus({ type: "success", message: "Pop-up eliminado." });
		} catch (error) {
			console.error("No se pudo eliminar el pop-up:", error);
			setPopupStatus({ type: "error", message: error instanceof Error ? `No se pudo eliminar el pop-up: ${error.message}` : "No se pudo eliminar el pop-up." });
		}
	}
	function dismissPopup(popupId: string) {
		const popup = resource?.popups.find((item) => item.id === popupId);
		setDismissedPopups((current) => new Set(current).add(popupId));
		setActivePopupId((current) => current === popupId ? null : current);
		if (popup?.pauseVideo) {
			void videoRef.current?.play().catch((error: unknown) => {
				console.error("No se pudo reanudar el video:", error);
				setStatus("No se pudo reanudar el video.");
			});
		}
	}
	function openPopupMaterial(materialId: string) {
		const material = resource?.materials.find((item) => item.id === materialId);
		if (!material) return;
		videoRef.current?.pause();
		setRecentlyCreated({ type: "material", id: material.id });
	}
	function seekToVideo(seconds: number) {
		const video = videoRef.current;
		const loadedDuration = video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : videoDuration;
		const knownDuration = Number.isFinite(loadedDuration) && loadedDuration > 0 ? loadedDuration : null;
		const minimum = editMode ? 0 : Math.max(0, resource?.trimStart || 0);
		const maximum = editMode ? knownDuration : resource?.trimEnd ?? knownDuration;
		const lowerBound = knownDuration === null ? minimum : Math.min(minimum, knownDuration);
		const upperBound = maximum === null ? Number.POSITIVE_INFINITY : knownDuration === null ? maximum : Math.min(maximum, knownDuration);
		const target = Math.max(lowerBound, Math.min(Math.max(lowerBound, upperBound), seconds));
		if (video) {
			if (Math.abs(video.currentTime - target) < 0.001) handleVideoSeeked(video);
			else {
				isSeekingVideoRef.current = true;
				video.currentTime = target;
			}
			video.scrollIntoView({ behavior: "smooth", block: "center" });
			return;
		}
		const frame = videoFrameRef.current;
		if (frame) {
			const embedUrl = new URL(frame.src);
			embedUrl.searchParams.set("start", String(target));
			frame.src = embedUrl.toString();
			frame.scrollIntoView({ behavior: "smooth", block: "center" });
		}
	}
	function handleVideoLoadedMetadata(video: HTMLVideoElement) {
		setVideoDuration(video.duration);
		const sharedTimeValue = new URLSearchParams(location.search).get("t");
		const sharedTime = sharedTimeValue !== null ? Number(sharedTimeValue) : NaN;
		const target = !editMode && Number.isFinite(sharedTime) && sharedTime >= 0
			? sharedTime
			: editMode ? 0 : resource?.trimStart || 0;
		if (Math.abs(video.currentTime - target) < 0.001) {
			playbackTimeRef.current = target;
			isSeekingVideoRef.current = false;
		} else {
			seekToVideo(target);
		}
	}
	function getResourceShareUrl(): string | null {
		if (!resource || !assignmentId || !resourceId) return null;
		const sharedUrl = new URL(window.location.href);
		sharedUrl.searchParams.delete("t");
		if (shareTimestampEnabled) {
			const timestamp = Number(shareTimestampInput);
			if (!shareTimestampInput.trim() || !Number.isFinite(timestamp) || timestamp < 0) {
				setShareStatus("Ingresa un segundo válido del video.");
				return null;
			}
			sharedUrl.searchParams.set("t", String(Number(timestamp.toFixed(2))));
		}
		return sharedUrl.toString();
	}
	async function copyResourceLink() {
		const shareUrl = getResourceShareUrl();
		if (!shareUrl) return;
		try {
			await navigator.clipboard.writeText(shareUrl);
			setShareStatus("Enlace copiado al portapapeles.");
		} catch (error) {
			console.error("No se pudo copiar el enlace del recurso:", error);
			setShareStatus("No se pudo copiar el enlace. Revisa los permisos del navegador.");
		}
	}
	async function shareResource() {
		const shareUrl = getResourceShareUrl();
		if (!shareUrl || !resource) return;
		try {
			if (navigator.share) {
				await navigator.share({ title: resource.title, text: resource.title, url: shareUrl });
				setShareStatus("Enlace compartido.");
			} else {
				await navigator.clipboard.writeText(shareUrl);
				setShareStatus("Este navegador no ofrece compartir directamente. Enlace copiado al portapapeles.");
			}
		} catch (error) {
			if (error instanceof DOMException && error.name === "AbortError") return;
			console.error("No se pudo compartir el recurso:", error);
			setShareStatus("No se pudo compartir el recurso. Revisa los permisos del navegador.");
		}
	}
	function handleVideoSeeking() {
		isSeekingVideoRef.current = true;
	}
	function handleVideoTimeUpdate(video: HTMLVideoElement) {
		const currentTime = video.currentTime;
		if (isSeekingVideoRef.current) {
			return;
		}
		const previousTime = playbackTimeRef.current;
		playbackTimeRef.current = currentTime;
		if (!editMode && currentTime < previousTime) {
			setDismissedPopups((current) => {
				let next = current;
				for (const popup of resource?.popups || []) {
					if (popup.timestamp >= currentTime && current.has(popup.id)) {
						if (next === current) next = new Set(current);
						next.delete(popup.id);
					}
				}
				return next;
			});
			const active = resource?.popups.find((popup) => popup.id === activePopupId);
			if (active && active.timestamp > currentTime) setActivePopupId(null);
		} else if (!editMode && !video.paused && !activePopupId && currentTime >= previousTime) {
			const crossedPopup = resource?.popups
				.filter((popup) => !dismissedPopups.has(popup.id) && popup.timestamp >= previousTime - 0.02 && popup.timestamp <= currentTime + 0.02)
				.sort((first, second) => first.timestamp - second.timestamp)[0];
			if (crossedPopup) setActivePopupId(crossedPopup.id);
		}
		if (!editMode && resource?.trimEnd != null && video.currentTime >= resource.trimEnd) {
			video.currentTime = resource.trimEnd;
			video.pause();
			return;
		}
	}
	function handleVideoSeeked(video: HTMLVideoElement, wasReversing = false) {
		const currentTime = video.currentTime;
		const previousTime = playbackTimeRef.current;
		isSeekingVideoRef.current = false;
		playbackTimeRef.current = currentTime;
		let nextDismissed = dismissedPopups;
		if (!editMode && currentTime <= previousTime + 0.01) {
			nextDismissed = new Set(dismissedPopups);
			for (const popup of resource?.popups || []) {
				if (popup.timestamp >= currentTime) nextDismissed.delete(popup.id);
			}
			setDismissedPopups(nextDismissed);
		}
		const targetPopup = !editMode && !wasReversing
			? resource?.popups.find((popup) => !nextDismissed.has(popup.id) && Math.abs(popup.timestamp - currentTime) <= 0.05)
			: undefined;
		setActivePopupId(targetPopup?.id ?? null);
	}
	const activePopup = editMode ? undefined : resource?.popups.find((popup) => popup.id === activePopupId);
	const popupBeingEdited = editingPopupId ? resource?.popups.find((popup) => popup.id === editingPopupId) : undefined;
	const materialBeingEdited = editingMaterialId ? resource?.materials.find((material) => material.id === editingMaterialId) : undefined;
	const materialEditorOpen = isTeacher && editMode && (materialFormOpen || Boolean(materialBeingEdited));
	const currentVideoSrc = editMode
		? videoSource === "url" ? videoUrlInput : selectedVideoPreviewUrl || (resource?.videoLocalKey ? videoUrl : "")
		: videoUrl || resource?.videoUrl || "";
	const shareTimeValue = new URLSearchParams(location.search).get("t");
	const sharedVideoTime = shareTimeValue !== null && Number.isFinite(Number(shareTimeValue)) && Number(shareTimeValue) >= 0 ? Number(shareTimeValue) : undefined;
	const currentVideoIsEmbed = !!currentVideoSrc && toEmbedUrl(currentVideoSrc) !== currentVideoSrc;
	const canEditPopups = isTeacher && editMode && !currentVideoIsEmbed;
	const trimSelection = activeVideoEditor === "duration" ? {
		start: Number(trimStartInput) || 0,
		end: trimEndInput ? Number(trimEndInput) : videoDuration,
		onStartChange: (time: number) => setTrimStartInput(time > 0 ? String(Number(time.toFixed(2))) : ""),
		onEndChange: (time: number) => setTrimEndInput(time < videoDuration ? String(Number(time.toFixed(2))) : "")
	} : undefined;
	const popupPreview = editMode && activeVideoEditor === "popups" && popupFormOpen ? popupPreviewDraft : null;
	const displayedPopup = popupPreview || activePopup;
	const popupMaterial = displayedPopup && resource ? resource.materials.find((material) => material.id === displayedPopup.materialId) : undefined;
	const popupOverlay = displayedPopup && resource ? <aside className={`video-popup${popupPreview ? " is-preview" : ""}`} style={{ left: `${displayedPopup.x}%`, top: `${displayedPopup.y}%` }}>
		{popupPreview && <span className="video-popup-preview-label">Vista previa</span>}
		<strong>{displayedPopup.title || "Título del pop-up"}</strong>
		<p>{displayedPopup.message || "Mensaje del pop-up"}</p>
		{displayedPopup.imageDataUrl && <img src={displayedPopup.imageDataUrl} alt="" />}
		{popupMaterial && <button className="video-popup-material-link" type="button" disabled={Boolean(popupPreview)} onClick={() => openPopupMaterial(popupMaterial.id)}><MaterialDocumentIcon />{popupMaterial.title}</button>}
		{popupPreview
			? <button className={displayedPopup.pauseVideo ? "button button-primary" : "button button-quiet"} type="button" disabled>{displayedPopup.pauseVideo ? "Continuar video" : "Cerrar"}</button>
			: displayedPopup.pauseVideo
				? <button className="button button-primary" type="button" onClick={() => dismissPopup(displayedPopup.id)}>Continuar video</button>
				: <button className="button button-quiet" type="button" onClick={() => dismissPopup(displayedPopup.id)}>Cerrar</button>}
	</aside> : null;
	useEffect(() => { if (activePopup?.pauseVideo) videoRef.current?.pause(); }, [activePopup?.id]);
	useEffect(() => {
		if (!activePopup || activePopup.pauseVideo) return;
		const popupId = activePopup.id;
		const timeout = window.setTimeout(() => {
			setDismissedPopups((current) => new Set(current).add(popupId));
			setActivePopupId((current) => current === popupId ? null : current);
		}, Math.max(1, activePopup.dismissAfter ?? 5) * 1000);
		return () => window.clearTimeout(timeout);
	}, [activePopup?.id, activePopup?.pauseVideo, activePopup?.dismissAfter]);
	return <WorkspaceLayout title={isTeacher && editMode
		? <span className="resource-title-row"><input className="resource-title-field" form="resource-edit-form" name="title" value={titleInput} aria-label="Nombre del recurso" required onChange={(event) => setTitleInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); if (event.key === "Escape") setTitleInput(resource?.title || ""); }} /><select className="resource-visibility-select" form="resource-edit-form" name="visibility" aria-label="Visibilidad del recurso" value={isHiddenInput ? "hidden" : "visible"} onChange={(event) => setIsHiddenInput(event.target.value === "hidden")}><option value="visible">Visible para todos</option><option value="hidden">Oculto para alumnos</option></select></span>
		: resource?.title || (resource?.isDraft ? "Nuevo recurso" : "Recurso")} backHref={!editMode ? `/profesor/asignaturas/${assignmentId}` : undefined} backLabel={!editMode ? "← Asignatura" : undefined}>
		{status && <p className="status" role={status.startsWith("No se pudieron guardar los cambios:") ? "alert" : "status"}>{status}</p>}
		{resource && <>
			{saveSuccess && !editMode && <div className="course-mode-actions"><button className="button button-quiet" type="button" onClick={() => { setSaveSuccess(false); setEditMode(true); }}>Editar recurso</button></div>}
			{isTeacher && !editMode && !saveSuccess && <div className="course-mode-actions"><button className="button button-quiet" type="button" onClick={() => setEditMode(true)}>Editar recurso</button></div>}
			{!editMode && <div className="resource-action-icons">
				{isStudent && assignmentId && <FavoriteButton item={resourceNavigationItem(assignmentId, assignmentTitle, resource.id, resource.title)} />}
				<section className="resource-share">
				<button className="button button-quiet icon-button resource-share-trigger" type="button" aria-label="Compartir recurso" title="Compartir recurso" aria-haspopup="dialog" aria-expanded={shareDialogOpen} onClick={() => {
					const currentTime = videoRef.current?.currentTime ?? resource.trimStart ?? 0;
					setShareTimestampInput(String(Number(currentTime.toFixed(2))));
					setShareTimestampEnabled(true);
					setShareStatus("");
					setShareDialogOpen(true);
				}}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.7 10.7 6.6-4.4m-6.6 7 6.6 4.4" /></svg></button>
				<dialog ref={shareDialogRef} className="resource-share-dialog" aria-labelledby="resource-share-title" onClose={() => setShareDialogOpen(false)} onCancel={() => setShareDialogOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setShareDialogOpen(false); }}>
					<div className="resource-share-dialog-header">
						<h2 id="resource-share-title">Compartir recurso</h2>
						<button className="button button-quiet" type="button" aria-label="Cerrar" onClick={() => setShareDialogOpen(false)}>×</button>
					</div>
					<div className="resource-share-dialog-body">
						<label className="resource-share-time-toggle"><input type="checkbox" checked={shareTimestampEnabled} onChange={(event) => { setShareTimestampEnabled(event.target.checked); setShareStatus(""); }} />Iniciar video en</label>
						{shareTimestampEnabled && <div className="resource-share-time-field"><input aria-label="Segundo inicial del video" type="number" min="0" max={videoDuration || undefined} step="0.1" value={shareTimestampInput} onChange={(event) => { setShareTimestampInput(event.target.value); setShareStatus(""); }} /><span>segundos</span></div>}
						<div className="resource-share-actions">
							<button className="button button-quiet" type="button" onClick={() => void copyResourceLink()}>Copiar enlace</button>
							<button className="button button-primary" type="button" onClick={() => void shareResource()}>Compartir</button>
						</div>
						{shareStatus && <p className="resource-share-status" role={shareStatus.startsWith("No se pudo") || shareStatus.startsWith("Ingresa") ? "alert" : "status"}>{shareStatus}</p>}
					</div>
				</dialog>
				</section>
			</div>}
			{isTeacher && editMode ? <section className="resource-editor">
				<div className="video-source-controls">
					<label>Fuente del video<select form="resource-edit-form" value={videoSource} onChange={(event) => { setVideoSource(event.target.value === "url" ? "url" : "file"); setSelectedVideoFile(null); setVideoThumbnailPreview(""); setThumbnailStatus(""); setVideoDuration(0); setActiveVideoEditor(null); }}><option value="file">Archivo de video</option><option value="url">URL de video</option></select></label>
					{videoSource === "file" ? <label>Seleccionar video<input form="resource-edit-form" name="video" type="file" accept="video/*" onChange={(event) => void handleVideoFileChange(event.target.files?.[0] || null)} required={!resource.videoLocalKey} /></label>
						: <label>URL del video<input form="resource-edit-form" name="videoUrl" type="url" value={videoUrlInput} onChange={(event) => { setVideoDuration(0); setVideoUrlInput(event.target.value); }} placeholder="https://..." required /></label>}
					{thumbnailStatus && <p className="status" role="status">{thumbnailStatus}</p>}
				</div>
				{currentVideoSrc ? currentVideoIsEmbed
					? <iframe ref={videoFrameRef} className="resource-player" src={toEmbedUrl(currentVideoSrc)} title={resource.title} allowFullScreen />
					: <CustomVideoPlayer key={currentVideoSrc} source={currentVideoSrc} poster={videoThumbnailPreview || resource.thumbnailUrl || undefined} minimumTime={0} shouldPause={Boolean(activePopup?.pauseVideo)} videoRef={videoRef} onLoadedMetadata={handleVideoLoadedMetadata} onTimeUpdate={handleVideoTimeUpdate} onSeeking={handleVideoSeeking} onSeeked={handleVideoSeeked} trimSelection={trimSelection}>{popupOverlay}</CustomVideoPlayer>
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
						{activeVideoEditor === "description" && <div className="video-editor-panel"><label>Descripción del recurso<textarea ref={descriptionTextareaRef} className="resource-description-input" form="resource-edit-form" name="description" value={descriptionInput} onChange={(event) => setDescriptionInput(event.target.value)} rows={1} /></label><p className="description-format-hint">Enlaza tiempos del video completo con [01:23] (minutos:segundos) o [1:02:03] (horas:minutos:segundos). Deben quedar dentro del tramo visible. Adjunta documentos con [[Nombre del documento]].</p></div>}
						{activeVideoEditor === "popups" && canEditPopups && <div className="video-editor-panel">
							<h3>Pop-ups temporizados</h3>
							{popupStatus && <p className={`popup-form-status ${popupStatus.type}`} role={popupStatus.type === "error" ? "alert" : "status"}>{popupStatus.message}</p>}
							{!popupFormOpen && <>
								{resource.popups.length > 0
									? <div className="popup-list">{resource.popups.map((popup) => <article id={`popup-row-${popup.id}`} className={`management-row${recentlyCreated?.type === "popup" && recentlyCreated.id === popup.id ? " recently-created" : ""}`} key={popup.id}>
										<span><strong>{popup.title}</strong><small>{popup.timestamp}s · {popup.pauseVideo ? "Interruptivo" : `No interruptivo · cierra en ${popup.dismissAfter ?? 5}s`}</small></span>
										<div>
											<button className="button button-quiet" type="button" disabled={popupBusy} onClick={() => openPopupForEditing(popup)}>Editar</button>
											<button className="button button-danger" type="button" disabled={popupBusy} onClick={() => void removePopup(popup.id)}>Eliminar</button>
										</div>
									</article>)}</div>
									: <p className="muted">Todavía no hay pop-ups para este recurso.</p>}
								<button className="button button-quiet" type="button" disabled={popupBusy} onClick={toggleNewPopupForm}><span aria-hidden="true">+</span> Crear pop-up</button>
							</>}
							{popupFormOpen && <form className="popup-form" key={editingPopupId || "new-popup"} noValidate onChange={handlePopupPreviewChange} onSubmit={addPopup}>
								<input name="title" placeholder="Título" defaultValue={popupBeingEdited?.title ?? ""} required />
								<input name="timestamp" type="number" min="0" step="0.1" placeholder="Segundo del video" defaultValue={popupBeingEdited?.timestamp ?? ""} required />
								<textarea name="message" placeholder="Mensaje" rows={2} defaultValue={popupBeingEdited?.message ?? ""} required />
								<select name="materialId" defaultValue={popupBeingEdited?.materialId ?? ""}><option value="">Sin documento (opcional)</option>{resource.materials.map((material) => <option key={material.id} value={material.id}>{material.title}</option>)}</select>
								<fieldset className="popup-type-options">
									<legend>Tipo de pop-up</legend>
									<label><input type="radio" name="popupType" value="passive" checked={popupType === "passive"} onChange={() => setPopupType("passive")} />No interruptivo: no pausa y se cierra tras el tiempo elegido; el alumno también puede cerrarlo antes.</label>
									<label><input type="radio" name="popupType" value="interruptive" checked={popupType === "interruptive"} onChange={() => setPopupType("interruptive")} />Interruptivo: pausa el video hasta que el alumno elija continuar.</label>
								</fieldset>
								{popupType === "passive" && <div className="popup-autoclose-field"><label htmlFor="popup-dismiss-after">Cerrar automáticamente después de (segundos)</label><input id="popup-dismiss-after" name="dismissAfter" type="number" min="1" max="60" defaultValue={popupBeingEdited?.dismissAfter ?? 5} /></div>}
								<div className="popup-form-actions">
									<button className="button button-quiet" type="submit" disabled={popupBusy}>{popupBusy ? "Guardando..." : editingPopupId ? "Guardar cambios" : "Agregar pop-up"}</button>
									<button className="button button-quiet" type="button" onClick={closePopupForm} disabled={popupBusy}>Cancelar</button>
								</div>
							</form>}
						</div>}
					</div>
				</details>}
				<form id="resource-edit-form" className="resource-edit-form" onSubmit={(event) => { event.preventDefault(); void save(); }} />
			</section> : <>
				{currentVideoSrc && (currentVideoIsEmbed
					? <iframe ref={videoFrameRef} className="resource-player" src={toEmbedUrl(currentVideoSrc, sharedVideoTime)} title={resource.title} allowFullScreen />
					: <CustomVideoPlayer key={currentVideoSrc} source={currentVideoSrc} poster={resource.thumbnailUrl || undefined} minimumTime={resource.trimStart || 0} maximumTime={resource.trimEnd || undefined} shouldPause={Boolean(activePopup?.pauseVideo)} videoRef={videoRef} onLoadedMetadata={handleVideoLoadedMetadata} onTimeUpdate={handleVideoTimeUpdate} onSeeking={handleVideoSeeking} onSeeked={handleVideoSeeked}>{popupOverlay}</CustomVideoPlayer>)}
				{resource.description && <ResourceDescription description={resource.description} materials={resource.materials} onSeek={seekToVideo} />}
			</>}
			{(resource.materials.length > 0 || (isTeacher && editMode)) && <section className="unit-block">
				<h2>Documentos adjuntos</h2>
				{!materialEditorOpen && resource.materials.map((material) => <div className="material-item" key={material.id}>
					<div id={`material-row-${material.id}`} className={`material-row${recentlyCreated?.type === "material" && recentlyCreated.id === material.id ? " recently-created" : ""}`}>
						<MaterialLink material={material} />
						{isTeacher && editMode && <>
							<button className="button button-quiet" type="button" onClick={() => openMaterialEditor(material)}>Editar documento</button>
							<button className="button button-danger" type="button" onClick={() => void removeMaterial(material.id)}>Eliminar</button>
						</>}
					</div>
				</div>)}
				{isTeacher && editMode && materialBeingEdited && <form className="material-edit-form" onSubmit={(event) => void saveMaterial(event, materialBeingEdited.id)}>
					<label>Nombre del material<input name="title" defaultValue={materialBeingEdited.title} required /></label>
					<label>Fuente del documento<select value={editingMaterialSource} onChange={(event) => { const source = event.target.value === "url" ? "url" : "file"; setEditingMaterialSource(source); setEditingMaterialFileIsPdf(source === "file" && isPdfMaterial(materialBeingEdited)); }}><option value="file">Archivo local</option><option value="url">URL</option></select></label>
					{editingMaterialSource === "file" ? <label>Reemplazar archivo (opcional)<input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg" onChange={(event) => { const selectedFile = event.target.files?.[0]; setEditingMaterialFileIsPdf(selectedFile ? selectedFile.name.toLocaleLowerCase().endsWith(".pdf") : isPdfMaterial(materialBeingEdited)); }} /></label> : <label>URL del documento<input name="url" type="url" placeholder="https://..." value={editingMaterialUrl} onChange={(event) => setEditingMaterialUrl(event.target.value)} required /></label>}
					{(editingMaterialSource === "file" ? editingMaterialFileIsPdf : isPdfMaterial({ ...materialBeingEdited, url: editingMaterialUrl })) && <label>Página inicial del PDF (opcional)<input name="pdfPage" type="number" min="1" step="1" defaultValue={isPdfMaterial(materialBeingEdited) ? materialBeingEdited.pdfPage || "" : ""} placeholder="Por ejemplo, 4" /></label>}
					<label>Descripción<input name="description" defaultValue={materialBeingEdited.description || ""} placeholder="Opcional" /></label>
					<div><button className="button button-primary">Guardar cambios</button><button className="button button-quiet" type="button" onClick={() => setEditingMaterialId("")}>Cancelar</button></div>
				</form>}
				{isTeacher && editMode && !materialFormOpen && !materialBeingEdited && <button className="button button-quiet material-add-button" type="button" onClick={() => setMaterialFormOpen(true)}><span aria-hidden="true">+</span> Adjuntar documento</button>}
				{isTeacher && editMode && materialFormOpen && <form className="material-upload-form" onSubmit={addMaterial}>
					<label>Nombre del material<input name="title" placeholder="Requerido" required /></label>
					<label>Fuente del documento<select value={materialSource} onChange={(event) => { setMaterialSource(event.target.value === "url" ? "url" : "file"); setMaterialFileIsPdf(false); }}><option value="file">Archivo local</option><option value="url">URL</option></select></label>
					{materialSource === "file" ? <label>Seleccionar archivo<input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg" onChange={(event) => setMaterialFileIsPdf(Boolean(event.target.files?.[0]?.name.toLocaleLowerCase().endsWith(".pdf")))} required /></label> : <label>URL del documento<input name="url" type="url" placeholder="https://..." value={materialUrlInput} onChange={(event) => setMaterialUrlInput(event.target.value)} required /></label>}
					{(materialSource === "file" ? materialFileIsPdf : isPdfMaterial({ id: "", title: "", format: "Enlace", url: materialUrlInput })) && <label>Página inicial del PDF (opcional)<input name="pdfPage" type="number" min="1" step="1" placeholder="Por ejemplo, 4" /></label>}
					<label>Descripción<input name="description" placeholder="Opcional" /></label>
					<button className="button button-primary">Guardar documento</button>
					<button className="button button-quiet" type="button" onClick={() => { setMaterialFormOpen(false); setMaterialSource("file"); setMaterialFileIsPdf(false); setMaterialUrlInput(""); }}>Cancelar</button>
				</form>}
			</section>}
			{isTeacher && !editMode && resource.materials.length > 0 && !currentVideoIsEmbed && <section className="popup-manager"><h2>Pop-ups temporizados</h2>{resource.popups.map((popup) => <article className="management-row" key={popup.id}><span>{popup.timestamp}s · {popup.title}</span></article>)}</section>}
			{!(isTeacher && editMode) && <section className="comments-section"><h2>Comentarios</h2>{profile && <CommentThread comments={comments} profile={profile} onReply={replyToResourceComment} onSeek={seekToVideo} />}<form className="inline-form" onSubmit={addComment}><input aria-label="Escribe un comentario" placeholder="Escribe un comentario" value={commentText} onChange={(event) => setCommentText(event.target.value)} required /><button className="button button-primary">Comentar</button></form></section>}
			{isTeacher && editMode && saveError && <p className="resource-save-error" role="alert">{saveError}</p>}
			{isTeacher && editMode && <div className="resource-save-actions"><button className="button button-primary" type="button" onClick={() => void save()} disabled={saveBusy}>{saveStage === "compressing" ? "Comprimiendo video..." : saveBusy ? "Guardando..." : "Guardar"}</button><button className="button button-quiet" type="button" onClick={() => void cancelEditing()} disabled={saveBusy}>Cancelar cambios</button></div>}
			{isTeacher && editMode && <section className="comments-section"><h2>Comentarios</h2>{profile && <CommentThread comments={comments} profile={profile} onReply={replyToResourceComment} onSeek={seekToVideo} />}<form className="inline-form" onSubmit={addComment}><input aria-label="Escribe un comentario" placeholder="Escribe un comentario" value={commentText} onChange={(event) => setCommentText(event.target.value)} required /><button className="button button-primary">Comentar</button></form></section>}
		</>}
	</WorkspaceLayout>;
}

function toEmbedUrl(url: string, startTime?: number): string {
	try {
		const parsed = new URL(url);
		if (parsed.hostname.includes("youtube.com")) {
			const videoId = parsed.searchParams.get("v") || parsed.pathname.match(/^\/embed\/([^/]+)/)?.[1] || "";
			if (!videoId) return url;
			const embedUrl = new URL(`https://www.youtube.com/embed/${videoId}`);
			if (startTime !== undefined) embedUrl.searchParams.set("start", String(Math.floor(startTime)));
			return embedUrl.toString();
		}
		if (parsed.hostname === "youtu.be") {
			const embedUrl = new URL(`https://www.youtube.com/embed/${parsed.pathname.slice(1)}`);
			if (startTime !== undefined) embedUrl.searchParams.set("start", String(Math.floor(startTime)));
			return embedUrl.toString();
		}
	} catch { return url; }
	return url;
}

function popupIntervalsOverlap(
	first: Pick<ResourcePopup, "timestamp" | "pauseVideo" | "dismissAfter">,
	second: Pick<ResourcePopup, "timestamp" | "pauseVideo" | "dismissAfter">
): boolean {
	const firstDuration = first.pauseVideo ? 0 : first.dismissAfter ?? 5;
	const secondDuration = second.pauseVideo ? 0 : second.dismissAfter ?? 5;
	const firstEnd = first.timestamp + firstDuration;
	const secondEnd = second.timestamp + secondDuration;
	if (firstDuration === 0 && secondDuration === 0) return first.timestamp === second.timestamp;
	if (firstDuration === 0) return first.timestamp >= second.timestamp && first.timestamp < secondEnd;
	if (secondDuration === 0) return second.timestamp >= first.timestamp && second.timestamp < firstEnd;
	return first.timestamp < secondEnd && second.timestamp < firstEnd;
}
