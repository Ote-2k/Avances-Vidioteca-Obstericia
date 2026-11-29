import { useEffect, useState } from "react";
import type { ResourceMaterial } from "../types";

export function MaterialLink({ material }: { material: ResourceMaterial }) {
<<<<<<< Updated upstream
	const [href, setHref] = useState(material.url || "");
	const [missing, setMissing] = useState(false);
	useEffect(() => {
		if (!material.localKey) {
			setHref(material.url || "");
			setMissing(false);
			return;
		}
		let active = true;
		let objectUrl = "";
		import("../services/materialFiles").then(({ getLocalMaterialUrl }) => getLocalMaterialUrl(material.localKey!)).then((url) => {
			objectUrl = url;
			if (active) setHref(url);
			else URL.revokeObjectURL(url);
		}).catch(() => { if (active) setMissing(true); });
=======
	const { href, missing } = useMaterialHref(material);
	const opensPdf = isPdfMaterial(material);
	return <a className="material-link" href={withPdfPage(href, material)} target={opensPdf || !material.localKey ? "_blank" : undefined} rel="noreferrer" download={material.localKey && !opensPdf ? material.title : undefined}>
		<strong><svg className="material-document-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2.75h8l4.25 4.5v14H6z" /><path d="M14 2.75v5h4.25M9 13h6M9 16.5h6" /></svg>{material.title}</strong>
		<span>{missing ? "Archivo no disponible en este navegador" : `${material.format}${material.description ? ` · ${material.description}` : ""}`}</span>
	</a>;
}

function useMaterialHref(material: ResourceMaterial) {
	const [href, setHref] = useState(material.url || "");
	const [missing, setMissing] = useState(false);
	useEffect(() => {
		let active = true;
		let objectUrl = "";
		setHref(material.url || "");
		setMissing(false);
		if (!material.localKey) return undefined;
		void import("../services/materialFiles").then(({ getLocalMaterialUrl }) => getLocalMaterialUrl(material.localKey!)).then((url) => {
			objectUrl = url;
			if (active) setHref(url);
			else URL.revokeObjectURL(url);
		}).catch((error: unknown) => {
			console.warn("No se pudo abrir el documento local:", error);
			if (active) setMissing(true);
		});
>>>>>>> Stashed changes
		return () => {
			active = false;
			if (objectUrl) URL.revokeObjectURL(objectUrl);
		};
	}, [material.localKey, material.url]);
<<<<<<< Updated upstream
	return <a className="material-link" href={href || undefined} target={material.localKey ? undefined : "_blank"} rel="noreferrer" download={material.localKey ? material.title : undefined}>
		<strong>{material.title}</strong>
		<span>{missing ? "Archivo no disponible en este navegador" : `${material.format}${material.description ? ` · ${material.description}` : ""}`}</span>
	</a>;
=======
	return { href, missing };
}

function DescriptionMaterialLink({ material }: { material: ResourceMaterial }) {
	const { href, missing } = useMaterialHref(material);
	const opensPdf = isPdfMaterial(material);
	return <a className="description-inline-link" href={withPdfPage(href, material) || undefined} target={opensPdf || !material.localKey ? "_blank" : undefined} rel="noreferrer" download={material.localKey && !opensPdf ? material.title : undefined} aria-disabled={!href}>{missing ? `${material.title} (no disponible)` : material.title}</a>;
}

export function isPdfMaterial(material: ResourceMaterial) {
	if (material.format.toLocaleLowerCase() === "pdf") return true;
	if (!material.url) return false;
	try { return new URL(material.url).pathname.toLocaleLowerCase().endsWith(".pdf"); }
	catch { return material.url.toLocaleLowerCase().split(/[?#]/, 1)[0].endsWith(".pdf"); }
}

function withPdfPage(href: string, material: ResourceMaterial) {
	if (!href || !material.pdfPage || !isPdfMaterial(material)) return href;
	const hashIndex = href.indexOf("#");
	const base = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
	const fragment = hashIndex >= 0 ? href.slice(hashIndex + 1) : "";
	const params = new URLSearchParams(fragment);
	params.set("page", String(material.pdfPage));
	return `${base}#${params.toString()}`;
}

export function ResourceDescription({ description, materials, onSeek }: { description: string; materials: ResourceMaterial[]; onSeek: (seconds: number) => void }) {
	const tokenPattern = /\[(\d{1,2}:[0-5]\d(?::[0-5]\d)?)\]|\[\[([^\]\n]+)\]\]/g;
	const content: React.ReactNode[] = [];
	let lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = tokenPattern.exec(description))) {
		if (match.index > lastIndex) content.push(description.slice(lastIndex, match.index));
		if (match[1]) {
			const parts = match[1].split(":").map(Number);
			const seconds = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
			content.push(<button className="description-inline-link" type="button" key={`time-${match.index}`} onClick={() => onSeek(seconds)}>{match[1]}</button>);
		} else {
			const title = match[2].trim();
			const material = materials.find((item) => item.title.toLocaleLowerCase() === title.toLocaleLowerCase());
			content.push(material ? <DescriptionMaterialLink key={`material-${match.index}`} material={material} /> : match[0]);
		}
		lastIndex = tokenPattern.lastIndex;
	}
	if (lastIndex < description.length) content.push(description.slice(lastIndex));
	return <p className="course-description">{content}</p>;
>>>>>>> Stashed changes
}
