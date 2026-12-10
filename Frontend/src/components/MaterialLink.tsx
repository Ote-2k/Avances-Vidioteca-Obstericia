import type { ResourceMaterial } from "../types";
import { parseVideoTimestamp } from "../services/videoTimestamps";

/**
 * Enlace de material de apoyo almacenado en el servidor o en una URL externa.
 */
export function MaterialLink({ material }: { material: ResourceMaterial }) {
	const href = material.url || "";
	return <a className="material-link" href={withPdfPage(href, material) || undefined} target="_blank" rel="noreferrer" aria-disabled={!href}>
		<strong><MaterialDocumentIcon />{material.title}</strong>
		<span>{!href ? "Archivo no disponible" : `${material.format}${material.description ? ` · ${material.description}` : ""}`}</span>
	</a>;
}

export function MaterialDocumentIcon() {
	return <svg className="material-document-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2.75h8l4.25 4.5v14H6z" /><path d="M14 2.75v5h4.25M9 13h6M9 16.5h6" /></svg>;
}

function DescriptionMaterialLink({ material }: { material: ResourceMaterial }) {
	const href = material.url || "";
	return <a className="description-inline-link" href={withPdfPage(href, material) || undefined} target="_blank" rel="noreferrer" aria-disabled={!href}>{!href ? `${material.title} (no disponible)` : material.title}</a>;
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
	const tokenPattern = /\[(\d+:[0-5]\d(?::[0-5]\d)?)\]|\[\[([^\]\n]+)\]\]/g;
	const content: React.ReactNode[] = [];
	let lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = tokenPattern.exec(description))) {
		if (match.index > lastIndex) content.push(description.slice(lastIndex, match.index));
		if (match[1]) {
			const seconds = parseVideoTimestamp(match[1]);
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
}
