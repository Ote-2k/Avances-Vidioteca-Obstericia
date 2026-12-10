/** Tipos globales de Vite y variables de entorno usadas por el frontend. */
/// <reference types="vite/client" />

interface ImportMetaEnv {
	/** Origen del backend; si falta, api.ts utiliza la URL de Render por defecto. */
	readonly VITE_API_URL?: string;
}