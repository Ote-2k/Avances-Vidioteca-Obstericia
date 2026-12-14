import { apiRequest } from "./api";
import { listAssignableProfessors, listAssignments, updateAssignmentDetails } from "./courses";

jest.mock("./api", () => ({
	apiRequest: jest.fn()
}));

const request = jest.mocked(apiRequest);

describe("courses API service", () => {
	it("muestra a profesores de área solo asignaturas propias o asignadas", async () => {
		request.mockResolvedValueOnce([
			{ id: 1, title: "Propia", owner: 7 },
			{ id: 2, title: "Asignada", owner: 3, assigned_professors: [7] },
			{ id: 3, title: "Otra", owner: 3, assigned_professors: [9] }
		]);

		const assignments = await listAssignments("profesor_area", "7");

		expect(assignments.map((item) => item.title)).toEqual(["Propia", "Asignada"]);
	});

	it("carga y adapta los docentes disponibles para asignar", async () => {
		request.mockResolvedValueOnce({
			count: 1,
			next: null,
			results: [{
				id: 7,
				email: "docente@example.com",
				first_name: "Ana",
				last_name: "Ejemplo",
				role: "profesor_area"
			}]
		});

		const teachers = await listAssignableProfessors();

		expect(request).toHaveBeenCalledWith("/api/usuarios/profesores/?page_size=100");
		expect(teachers).toEqual([{
			uid: "7",
			email: "docente@example.com",
			displayName: "Ana Ejemplo"
		}]);
	});

	it("guarda descripción, profesores y título de asignatura", async () => {
		request.mockResolvedValueOnce({
			id: 4,
			title: "Actualizada",
			description: "Descripción actualizada",
			assigned_professors: [7]
		});

		const result = await updateAssignmentDetails(
			"4",
			"Actualizada",
			"Descripción actualizada",
			["7"]
		);

		expect(request).toHaveBeenCalledWith("/api/asignaturas/4/", {
			method: "PATCH",
			body: JSON.stringify({
				title: "Actualizada",
				description: "Descripción actualizada",
				assigned_professors: [7]
			})
		});
		expect(result.description).toBe("Descripción actualizada");
	});
});
