import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CourseThumbnail } from "../components/CourseThumbnail";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { useAuth } from "../context/AuthContext";
import { listAssignments } from "../services/courses";
import type { CourseSummary } from "../types";

const LISTA_CATEGORIAS = [
	{ id: "categoria-1", nombre: "01 FUNDAMENTOS DE ENFERMERÍA", color: "#0f3d7a" },
	{ id: "categoria-2", nombre: "02 OBSTETRICIA", color: "#1d6fa5" },
	{ id: "categoria-3", nombre: "03 GINECOLOGÍA", color: "#137a63" },
	{ id: "categoria-4", nombre: "04 NEONATOLOGÍA", color: "#2e7d32" },
	{ id: "categoria-5", nombre: "05 SALUD SEXUAL Y REPRODUCTIVA", color: "#b26a00" },
	{ id: "categoria-6", nombre: "06 ATENCIÓN PRIMARIA Y SALUD FAMILIAR", color: "#c6462b" },
	{ id: "categoria-7", nombre: "07 CIENCIAS BIOMÉDICAS Y FARMACOLOGÍA", color: "#6a3d9a" },
	{ id: "categoria-8", nombre: "08 GESTIÓN, INVESTIGACIÓN Y EJERCICIO PROFESIONAL", color: "#34495e" },
];

/** Catálogo inicial por categorías y listado de asignaturas filtradas para estudiantes. */
export function StudentPage() {
	const { profile } = useAuth();
	const [courses, setCourses] = useState<CourseSummary[]>([]);
	const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<string | null>(null);
	const [status, setStatus] = useState("Cargando asignaturas...");

	useEffect(() => {
		if (!profile) return;
		listAssignments("alumno", profile.uid, profile.email)
			.then((items) => {
				setCourses(items);
				setStatus("");
			})
			.catch((error: unknown) => {
				console.error(error);
				setStatus(
					error instanceof Error
						? `No se pudieron cargar las asignaturas: ${error.message}`
						: "No se pudieron cargar las asignaturas."
				);
			});
	}, [profile]);

	const categoriaActiva = LISTA_CATEGORIAS.find((item) => item.id === categoriaSeleccionada);
	const asignaturasFiltradas = categoriaSeleccionada
		? courses.filter((course) => (course.categoria || "categoria-1") === categoriaSeleccionada)
		: [];

	// Vista 1: Menú principal con los 8 cuadrados redondeados de colores
	if (!categoriaSeleccionada) {
		return (
			<WorkspaceLayout title="Áreas de formación">
				{status && <p className="status" role="status">{status}</p>}
				<div className="course-grid">
					{LISTA_CATEGORIAS.map((cat) => {
						const cantidad = courses.filter((c) => (c.categoria || "categoria-1") === cat.id).length;
						return (
							<button
								key={cat.id}
								type="button"
								className="course-card"
								onClick={() => setCategoriaSeleccionada(cat.id)}
								style={{
									backgroundColor: cat.color,
									color: "#ffffff",
									borderRadius: "18px",
									minHeight: "170px",
									padding: "1.5rem",
									border: "none",
									cursor: "pointer",
									display: "flex",
									flexDirection: "column",
									justifyContent: "space-between",
									textAlign: "left",
									boxShadow: "0 6px 16px rgba(0, 0, 0, 0.12)",
									transition: "transform 0.15s ease",
								}}
							>
								<h2 style={{ color: "#ffffff", margin: 0, fontSize: "1.15rem", lineHeight: 1.35 }}>
									{cat.nombre}
								</h2>
								<p style={{ color: "rgba(255, 255, 255, 0.88)", margin: 0, fontSize: "0.95rem" }}>
									{cantidad} {cantidad === 1 ? "asignatura" : "asignaturas"}
								</p>
							</button>
						);
					})}
				</div>
			</WorkspaceLayout>
		);
	}

	// Vista 2: Ramos correspondientes a la categoría seleccionada
	return (
		<WorkspaceLayout title={categoriaActiva ? categoriaActiva.nombre : "Asignaturas"}>
			<div style={{ marginBottom: "1rem" }}>
				<button
					type="button"
					onClick={() => setCategoriaSeleccionada(null)}
					style={{
						padding: "0.55rem 1rem",
						borderRadius: "10px",
						border: "1px solid #cbd5e1",
						background: "#ffffff",
						cursor: "pointer",
						fontWeight: 600,
					}}
				>
					← Volver a categorías
				</button>
			</div>

			{status && <p className="status" role="status">{status}</p>}
			{!status && asignaturasFiltradas.length === 0 && (
				<p className="status" role="status">No hay asignaturas publicadas en {categoriaActiva?.nombre}.</p>
			)}

			<div className="course-grid">
				{asignaturasFiltradas.map((course) => (
					<article className="course-card" key={course.id}>
						<Link className="course-card-link" to={`/profesor/asignaturas/${course.id}`}>
							<CourseThumbnail course={course} />
							<div>
								<h2>{course.title}</h2>
								<p>{course.description || "Recursos de la asignatura"}</p>
							</div>
						</Link>
					</article>
				))}
			</div>
		</WorkspaceLayout>
	);
}