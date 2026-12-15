import { fireEvent, render, screen } from "@testing-library/react";
import { PopupTimelineMarkers } from "./PopupTimelineMarkers";
import type { ResourcePopup } from "../types";

const popup = (id: string, timestamp: number): ResourcePopup => ({
	id,
	title: `Pop-up ${id}`,
	message: "Mensaje",
	timestamp,
	pauseVideo: false,
	dismissAfter: 5,
	x: 50,
	y: 50
});

describe("PopupTimelineMarkers", () => {
	it("muestra solo marcas dentro del tramo y selecciona el pop-up al hacer clic", () => {
		const onSelect = jest.fn();
		const visiblePopup = popup("visible", 30);
		render(
			<PopupTimelineMarkers
				markers={[popup("before", 9), visiblePopup, popup("after", 81)]}
				start={10}
				duration={60}
				onSelect={onSelect}
			/>
		);

		fireEvent.click(screen.getByRole("button", { name: "Editar pop-up Pop-up visible en 30 segundos" }));

		expect(screen.getByRole("group", { name: "Pop-ups en la línea de tiempo" })).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /before|after/ })).not.toBeInTheDocument();
		expect(onSelect).toHaveBeenCalledWith(visiblePopup);
	});

	it("no muestra el carril cuando la duración no es válida o no hay marcas visibles", () => {
		const { rerender, container } = render(<PopupTimelineMarkers markers={[popup("p1", 10)]} duration={0} onSelect={jest.fn()} />);
		expect(container.firstChild).toBeNull();

		rerender(<PopupTimelineMarkers markers={[popup("p1", 10)]} duration={5} onSelect={jest.fn()} />);
		expect(container.firstChild).toBeNull();
	});
});
