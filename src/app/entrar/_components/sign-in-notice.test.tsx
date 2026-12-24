import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SignInNotice } from "./sign-in-notice";

describe("SignInNotice", () => {
  it("tells an account outside the access list that access is restricted", () => {
    render(<SignInNotice error="access_restricted" />);

    expect(
      screen.getByRole("alert", { name: "Acesso restrito" }),
    ).toHaveTextContent("não está na lista de acesso");
  });

  it("shows a generic message for any other sign-in failure", () => {
    render(<SignInNotice error="state_mismatch" />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível entrar. Tente novamente.",
    );
  });

  it("shows nothing when there was no failed attempt", () => {
    const { container } = render(<SignInNotice error={undefined} />);

    expect(container).toBeEmptyDOMElement();
  });
});
