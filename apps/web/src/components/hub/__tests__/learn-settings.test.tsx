import { describe, it, expect, vi } from "vitest";
import { fireEvent, renderWithIntl as render, screen } from "@/test-utils/render-with-intl";
import { LearnSettings } from "@/components/hub/learn-settings";

const replaceMock = vi.hoisted(() => vi.fn());
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace: replaceMock }),
}));

describe("<LearnSettings>", () => {
  it("renders the settings title, build and active language without placeholder preferences", () => {
    render(<LearnSettings buildSha="abc123f" onApplyLanguage={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByText(/abc123f/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /theme|haptics/i })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Select English" })).toHaveAttribute("aria-checked", "true");
  });

  it("stages the language selection and applies it on the current route", () => {
    replaceMock.mockClear();
    const onApplyLanguage = vi.fn();
    render(<LearnSettings buildSha="dev" onApplyLanguage={onApplyLanguage} />);

    fireEvent.click(screen.getByRole("radio", { name: "Select Español" }));
    expect(replaceMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApplyLanguage).toHaveBeenCalledOnce();
    expect(replaceMock).toHaveBeenCalledWith("/", { locale: "es" });
  });
});
