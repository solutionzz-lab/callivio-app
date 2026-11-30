// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MessageTemplatesSurface } from "./message-templates-surface";

const translate = vi.hoisted(() => vi.fn((key: string) => key));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ i18n: { language: "en" }, t: translate }) }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe("message template previews", () => {
  it("renders variables as sample placeholders without sending", () => {
    render(<MessageTemplatesSurface />);
    expect(screen.getByText("{{business_name}}")).toBeTruthy();
    expect(screen.getByText(/\[business_name\]/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /send/i })).toBeNull();
  });
  it("switches the preview when another template is chosen", async () => {
    render(<MessageTemplatesSurface />);
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(screen.getByRole("option", { name: "communication.templates.reminder" }));
    expect(screen.getByText(/\[appointment_date\]/)).toBeTruthy();
  });
});
