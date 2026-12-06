import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import en from "@/lib/content/messages/en";
import { AndroidPlayerProfile, type AndroidBackupAccount, type AndroidProfileGoogle } from "../player-profile";

function openProfile(google: AndroidProfileGoogle, account?: AndroidBackupAccount) {
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <AndroidPlayerProfile google={google} account={account} />
    </NextIntlClientProvider>,
  );
  fireEvent.click(screen.getByTestId("android-profile-trigger"));
  return within(screen.getByRole("dialog", { name: "Profile" }));
}

function googleActions() {
  return {
    getState: async () => "guest" as const,
    subscribe: () => () => {},
    linkGoogle: vi.fn(async () => {}),
    canRestore: () => true,
    restoreWithGoogle: vi.fn(async () => {}),
    wasRestored: () => false,
    getIssue: () => null,
  } satisfies AndroidProfileGoogle;
}

it("preserves the link and restore actions in the Mission-styled profile", async () => {
  const google = googleActions();
  const profile = openProfile(google);
  fireEvent.click(await profile.findByRole("button", { name: "Save guest progress with Google" }));
  expect(google.linkGoogle).toHaveBeenCalledOnce();
  const restore = await profile.findByRole("button", { name: "Restore with Google" });
  await vi.waitFor(() => expect(restore).toBeEnabled());
  fireEvent.click(restore);
  expect(google.restoreWithGoogle).toHaveBeenCalledOnce();
  fireEvent.click(profile.getByRole("button", { name: "Close profile" }));
  expect(screen.queryByRole("dialog", { name: "Profile" })).not.toBeInTheDocument();
});

it("offers linking while protecting a guest with existing local progress from restore", async () => {
  const profile = openProfile({ ...googleActions(), canRestore: () => false });
  expect(await profile.findByRole("button", { name: "Save guest progress with Google" })).toBeVisible();
  expect(profile.queryByRole("button", { name: "Restore with Google" })).toBeNull();
});

it("requires explicit confirmation before deleting the remote QA account", async () => {
  const account = {
    getState: async () => "active" as const,
    deleteAccount: vi.fn(async () => {}),
  } satisfies AndroidBackupAccount;
  const profile = openProfile(googleActions(), account);
  const deleteName = "Delete remote account and backup";
  fireEvent.click(await profile.findByRole("button", { name: deleteName }));
  expect(account.deleteAccount).not.toHaveBeenCalled();
  fireEvent.click(profile.getByRole("button", { name: /cancel/i }));
  expect(account.deleteAccount).not.toHaveBeenCalled();
  fireEvent.click(profile.getByRole("button", { name: deleteName }));
  fireEvent.click(profile.getByRole("button", { name: deleteName }));
  expect(await profile.findByText("Remote account deleted. Progress stays on this device.")).toBeVisible();
  expect(account.deleteAccount).toHaveBeenCalledOnce();
});
