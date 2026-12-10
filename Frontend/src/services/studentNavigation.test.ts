import { apiRequest } from "./api";
import {
	loadStudentNavigation,
	recordStudentVisit,
	removeStudentFavorite,
	saveStudentFavorite,
	type StudentNavigationItem
} from "./studentNavigation";

jest.mock("./api", () => ({
	apiRequest: jest.fn()
}));

const request = jest.mocked(apiRequest);

const backendFavorite = {
	id: 42,
	type: "recurso" as const,
	target_id: 9,
	assignment_id: 3,
	assignment_title: "Obstetricia",
	title: "Control prenatal",
	href: "/profesor/asignaturas/3/recursos/9",
	saved_at: "2026-01-01T10:00:00Z"
};

const localResource: StudentNavigationItem = {
	key: "recurso:3:9",
	type: "recurso",
	assignmentId: "3",
	targetId: "9",
	assignmentTitle: "Obstetricia",
	title: "Control prenatal",
	href: "/profesor/asignaturas/3/recursos/9"
};

describe("student navigation API service", () => {
	it("carga y adapta favoritos e historial a los tipos del frontend", async () => {
		request
			.mockResolvedValueOnce([backendFavorite])
			.mockResolvedValueOnce([{
				...backendFavorite,
				key: "recurso:3:9",
				visited_at: "2026-01-02T10:00:00Z"
			}]);

		const result = await loadStudentNavigation("user-1");

		expect(result.favorites[0]).toMatchObject({
			key: "recurso:3:9",
			serverId: "42",
			assignmentId: "3",
			targetId: "9",
			savedAt: Date.parse("2026-01-01T10:00:00Z")
		});
		expect(result.history[0]).toMatchObject({
			key: "recurso:3:9",
			visitedAt: Date.parse("2026-01-02T10:00:00Z")
		});
		expect(request).toHaveBeenNthCalledWith(1, "/api/favoritos/");
		expect(request).toHaveBeenNthCalledWith(2, "/api/historial/");
	});

	it("crea favoritos con el ID del destino y devuelve el ID persistido", async () => {
		request.mockResolvedValueOnce(backendFavorite);

		const result = await saveStudentFavorite("user-1", localResource);

		expect(request).toHaveBeenCalledWith("/api/favoritos/", {
			method: "POST",
			body: JSON.stringify({ type: "recurso", target_id: 9 })
		});
		expect(result.serverId).toBe("42");
	});

	it("elimina favoritos usando el identificador del servidor", async () => {
		request.mockResolvedValueOnce(undefined);

		await removeStudentFavorite("user-1", { ...localResource, serverId: "42" });

		expect(request).toHaveBeenCalledWith("/api/favoritos/42/", { method: "DELETE" });
	});

	it("registra una visita y vuelve a cargar el historial actualizado", async () => {
		request
			.mockResolvedValueOnce({ id: 8 })
			.mockResolvedValueOnce([{
				...backendFavorite,
				id: 8,
				key: "recurso:3:9",
				visited_at: "2026-01-02T10:00:00Z"
			}]);

		const history = await recordStudentVisit("user-1", localResource);

		expect(request).toHaveBeenNthCalledWith(1, "/api/historial/", {
			method: "POST",
			body: JSON.stringify({ type: "recurso", target_id: 9 })
		});
		expect(request).toHaveBeenNthCalledWith(2, "/api/historial/");
		expect(history[0].visitedAt).toBe(Date.parse("2026-01-02T10:00:00Z"));
	});
});
