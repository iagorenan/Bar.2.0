import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "next-themes";
import { afterEach, describe, expect, it } from "vitest";
import ThemeMenu from "../src/components/common/ThemeMenu.jsx";

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("light", "dark");
  delete window.matchMedia;
});

describe("ThemeMenu", () => {
  it("offers light, dark, and system themes and persists the chosen mode", async () => {
    window.matchMedia = () => ({
      matches: false,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    render(
      <ThemeProvider attribute="class" defaultTheme="light" storageKey="mesaos-theme" disableTransitionOnChange>
        <ThemeMenu />
      </ThemeProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Tema da interface: Claro" });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    fireEvent.click(trigger);
    expect(screen.getByRole("menuitemradio", { name: "Claro" })).toBeInTheDocument();
    expect(screen.getByRole("menuitemradio", { name: "Escuro" })).toBeInTheDocument();
    expect(screen.getByRole("menuitemradio", { name: "Automático" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("menuitemradio", { name: "Escuro" }));
    await waitFor(() => expect(window.localStorage.getItem("mesaos-theme")).toBe("dark"));
    expect(document.documentElement).toHaveClass("dark");
  });
});
