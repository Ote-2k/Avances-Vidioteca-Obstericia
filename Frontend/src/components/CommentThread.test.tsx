import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CommentThread } from "./CommentThread";
import type { CourseComment, UserProfile } from "../types";

const profile: UserProfile = {
	uid: "student-1",
	email: "alumna@ucen.cl",
	displayName: "Alumna",
	role: "alumno"
};

const comments: CourseComment[] = [
	{
		id: "comment-1",
		authorUid: "teacher-1",
		author: "Profesora",
		text: "Revisa el minuto [01:23].",
		createdAt: "2026-01-01T10:00:00Z"
	}
];

describe("CommentThread", () => {
	it("muestra el nombre y apellido del autor", () => {
		render(
			<CommentThread
				comments={[{ ...comments[0], author: "Ana Ejemplo" }]}
				profile={profile}
				onReply={jest.fn()}
			/>
		);

		expect(screen.getByText("Ana Ejemplo")).toBeInTheDocument();
	});

	it("convierte timestamps del comentario en controles para buscar el video", () => {
		const onSeek = jest.fn();
		render(<CommentThread comments={comments} profile={profile} onReply={jest.fn()} onSeek={onSeek} />);

		fireEvent.click(screen.getByRole("button", { name: "01:23" }));

		expect(onSeek).toHaveBeenCalledWith(83);
	});

	it("envía una respuesta limpia y cierra el formulario tras el éxito", async () => {
		const onReply = jest.fn().mockResolvedValue(undefined);
		render(<CommentThread comments={comments} profile={profile} onReply={onReply} />);

		fireEvent.click(screen.getByRole("button", { name: "Responder" }));
		fireEvent.change(screen.getByRole("textbox", { name: "Responder a Profesora" }), {
			target: { value: "  Gracias por la aclaración.  " }
		});
		fireEvent.click(screen.getByRole("button", { name: "Enviar respuesta" }));

		await waitFor(() => expect(onReply).toHaveBeenCalledWith("comment-1", "Gracias por la aclaración."));
		expect(screen.queryByRole("textbox", { name: "Responder a Profesora" })).not.toBeInTheDocument();
	});

	it("muestra un error cuando falla el guardado de la respuesta", async () => {
		const onReply = jest.fn().mockRejectedValue(new Error("API no disponible"));
		render(<CommentThread comments={comments} profile={profile} onReply={onReply} />);

		fireEvent.click(screen.getByRole("button", { name: "Responder" }));
		fireEvent.change(screen.getByRole("textbox", { name: "Responder a Profesora" }), {
			target: { value: "Respuesta" }
		});
		fireEvent.click(screen.getByRole("button", { name: "Enviar respuesta" }));

		expect(await screen.findByRole("status")).toHaveTextContent("No se pudo enviar la respuesta.");
	});
});
