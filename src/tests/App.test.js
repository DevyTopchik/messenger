import { render, screen } from "@testing-library/react";
import App from "../App";

beforeEach(() => {
  localStorage.clear();
});

test("shows the login form", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: "Вход" })).toBeInTheDocument();
});
