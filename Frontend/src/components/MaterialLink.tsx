import { useEffect, useState } from "react";
import type { ResourceMaterial } from "../types";

export function MaterialLink({ material }: { material: ResourceMaterial }) {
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
		return () => {
			active = false;
			if (objectUrl) URL.revokeObjectURL(objectUrl);
		};
	}, [material.localKey, material.url]);
	return <a className="material-link" href={href || undefined} target={material.localKey ? undefined : "_blank"} rel="noreferrer" download={material.localKey ? material.title : undefined}>
		<strong>{material.title}</strong>
		<span>{missing ? "Archivo no disponible en este navegador" : `${material.format}${material.description ? ` · ${material.description}` : ""}`}</span>
	</a>;
}
