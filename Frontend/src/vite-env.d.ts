/** Tipos globales de Vite y variables de entorno usadas por el frontend. */
/// <reference types="vite/client" />

interface ImportMetaEnv {
	/** Origen opcional del backend durante desarrollo local. */
	readonly VITE_API_URL?: string;
}