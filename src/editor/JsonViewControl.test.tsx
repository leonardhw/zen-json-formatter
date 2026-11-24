import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { JsonViewControl } from "./JsonViewControl";

describe("JsonViewControl", () => {
  it("announces selection and emits either view", () => {
    const onSelect = vi.fn();
    render(<JsonViewControl view="original" onSelect={onSelect} />);
    expect(screen.getByRole("group", { name: "JSON view" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Original" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Formatted" }));
    expect(onSelect).toHaveBeenCalledWith("formatted");
    fireEvent.click(screen.getByRole("button", { name: "Minified" }));
    expect(onSelect).toHaveBeenCalledWith("minified");
  });
});
