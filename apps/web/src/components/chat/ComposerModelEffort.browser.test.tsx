import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ProviderOptionSelection } from "@t3tools/contracts/model";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProviderModel } from "@t3tools/contracts/server";
import { createModelCapabilities } from "@t3tools/shared/model";
import { useState } from "react";
import { createPortal } from "react-dom";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";
import "~/plus/tokens.css";

import { act, render } from "../../../test/render";
import { PlusUnifiedModelControls } from "../../plus/composer/PlusUnifiedModelControls";
import { OwnerWindowContext } from "../../lib/ownerWindow";
import { deriveProviderInstanceEntries } from "../../providerInstances";
import { PortalContainerContext } from "../ui/portal-container";
import { ComposerEffortColumn, describeComposerEffort } from "./ComposerModelEffort";
import type { TraitsSelectionInput } from "./TraitsPicker";

// Shaped like Devin over ACP: its session mode comes first, and its reasoning id is its own.
const models: ReadonlyArray<ServerProviderModel> = [
  {
    slug: "fusion",
    name: "Fusion (Claude Opus 5.5 Medium + SWE-2 High)",
    isCustom: false,
    capabilities: createModelCapabilities({
      optionDescriptors: [
        {
          id: "mode",
          label: "Session Mode",
          type: "select",
          currentValue: "bypass",
          options: [
            { id: "code", label: "Code" },
            { id: "plan", label: "Plan" },
            { id: "bypass", label: "Bypass Permissions" },
          ],
        },
        {
          id: "thought_level",
          label: "Thinking",
          type: "select",
          role: "reasoning",
          currentValue: "medium",
          options: [
            { id: "low", label: "Low" },
            { id: "medium", label: "Medium" },
            { id: "high", label: "High" },
          ],
        },
        {
          id: "speed",
          label: "Speed",
          type: "select",
          currentValue: "standard",
          options: [
            { id: "standard", label: "Standard" },
            { id: "fast", label: "Fast" },
          ],
        },
        { id: "auto_approve", label: "Auto-approve tools", type: "boolean", currentValue: false },
        {
          id: "cyberAccessProgram",
          label: "Cyber Access",
          type: "select",
          currentValue: "standard",
          options: [
            { id: "standard", label: "Standard" },
            { id: "preview", label: "Preview" },
          ],
        },
      ],
    }),
  },
];

function traitsInput(
  modelOptions: ReadonlyArray<ProviderOptionSelection>,
  onModelOptionsChange: (next: ReadonlyArray<ProviderOptionSelection> | undefined) => void,
): TraitsSelectionInput {
  return {
    provider: ProviderDriverKind.make("acpRegistry"),
    instanceId: ProviderInstanceId.make("devin"),
    models,
    model: "fusion",
    modelOptions,
    onModelOptionsChange,
  };
}

function Column() {
  const [options, setOptions] = useState<ReadonlyArray<ProviderOptionSelection>>([]);
  const traits = traitsInput(options, (next) => setOptions(next ?? []));
  return (
    <>
      <div data-model-picker-effort>
        <ComposerEffortColumn traits={traits} />
      </div>
      <p role="status">{describeComposerEffort(traits, "bars", "sm").suffix}</p>
    </>
  );
}

it("draws an agent's reasoning as bars and keeps its mode out of the levels", async () => {
  await using screen = await render(<Column />, { router: false }); // no routes involved
  const status = screen.getByRole("status");
  expect(status.element().querySelector("[data-composer-effort-glyph]")).not.toBeNull();
  await expect.element(status).toHaveTextContent("");

  const levels = screen.getByRole("radiogroup", { name: "Thinking" });
  await expect.element(levels.getByRole("radio")).toHaveLength(3);
  await expect.element(screen.getByRole("radio", { name: "Plan" })).not.toBeInTheDocument();

  // Up and Down walk from the levels through the option rows without opening their menus.
  await userEvent.tab();
  await expect.element(screen.getByRole("radio", { name: "Medium" })).toHaveFocus();
  await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
  const speed = screen.getByRole("button", { name: "Speed: Standard" });
  await expect.element(speed).toHaveFocus();
  await expect.element(page.getByRole("menuitemradio")).not.toBeInTheDocument();
  await userEvent.keyboard("{ArrowRight}");
  await expect.element(page.getByRole("menuitemradio", { name: "Standard" })).toHaveFocus();
  await userEvent.keyboard("{ArrowLeft}");
  await expect.element(page.getByRole("menuitemradio")).not.toBeInTheDocument();
  await expect.element(speed).toHaveFocus();

  await userEvent.click(screen.getByText("Auto-approve tools"));
  await expect
    .element(screen.getByRole("switch", { name: "Auto-approve tools" }))
    .toHaveAttribute("aria-checked", "true");

  await userEvent.click(screen.getByRole("button", { name: "Session Mode: Bypass Permissions" }));
  await userEvent.click(page.getByRole("menuitemradio", { name: "Plan" }));
  await expect
    .element(screen.getByRole("button", { name: "Session Mode: Plan" }))
    .toBeInTheDocument();
  await expect.element(page.getByRole("menuitemradio")).not.toBeInTheDocument();
});

it("moves between effort and option rows with arrow keys in a thread pop-out", async () => {
  const popoutWindow = window.open("about:blank", "", "popup,width=480,height=320");
  if (popoutWindow === null) throw new Error("expected pop-out window to open");
  using _popout = { [Symbol.dispose]: () => popoutWindow.close() };
  await using _screen = await render(
    createPortal(
      <OwnerWindowContext value={popoutWindow}>
        <PortalContainerContext value={popoutWindow.document.body}>
          <Column />
        </PortalContainerContext>
      </OwnerWindowContext>,
      popoutWindow.document.body,
    ),
    { router: false },
  );

  const medium = popoutWindow.document.querySelector<HTMLButtonElement>(
    '[role="radio"][aria-checked="true"]',
  );
  if (medium === null) throw new Error("expected checked Medium radio");
  medium.focus();
  expect(popoutWindow.document.activeElement).toBe(medium);

  const press = (key: string) =>
    act(async () => {
      const PopoutKeyboardEvent = (popoutWindow as typeof window).KeyboardEvent;
      popoutWindow.document.activeElement?.dispatchEvent(
        new PopoutKeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
    });

  await press("ArrowDown");
  expect(popoutWindow.document.activeElement?.textContent).toContain("High");

  await press("ArrowDown");
  expect(popoutWindow.document.activeElement?.textContent).toContain("Session Mode");

  await press("ArrowUp");
  expect(popoutWindow.document.activeElement?.textContent).toContain("High");
});

it.each([false, true])(
  "keeps the enhancer slider on reasoning with session mode first (persistent: %s)",
  async (persistent) => {
    const choices = persistent
      ? [
          {
            ...models[0]!,
            capabilities: createModelCapabilities({
              optionDescriptors: models[0]!.capabilities!.optionDescriptors!.map((d) =>
                d.id === "thought_level" && d.type === "select"
                  ? {
                      ...d,
                      id: "reasoningEffort",
                      options: [...d.options, { id: "persistent", label: "Persistent" }],
                    }
                  : d,
              ),
            }),
          },
        ]
      : models;
    const instanceEntries = deriveProviderInstanceEntries(
      [
        { id: "devin", name: "Devin", enabled: true },
        { id: "enabled-agent", name: "Enabled agent", enabled: true },
        { id: "disabled-agent", name: "Disabled agent", enabled: false },
      ].map(({ id, name, enabled }) => ({
        instanceId: ProviderInstanceId.make(id),
        driver: ProviderDriverKind.make("acpRegistry"),
        displayName: name,
        enabled,
        installed: true,
        status: "ready",
        version: null,
        checkedAt: "2026-01-01T00:00:00.000Z",
        auth: { status: "authenticated" },
        models: choices,
        slashCommands: [],
        skills: [],
      })),
    );
    function Slider() {
      const [options, setOptions] = useState<ReadonlyArray<ProviderOptionSelection>>([]);
      return (
        <PlusUnifiedModelControls
          environmentId={EnvironmentId.make("test")}
          cwd={null}
          activeInstanceId={ProviderInstanceId.make("devin")}
          model="fusion"
          instanceEntries={instanceEntries}
          modelOptionsByInstance={new Map([[ProviderInstanceId.make("devin"), choices]])}
          lockedProvider={null}
          size="sm"
          disabled={false}
          onSelectProviderModel={() => {}}
          showSpeedTiers
          ultracodeSubSwitchEnabled={false}
          traits={{ ...traitsInput(options, (next) => setOptions(next ?? [])), models: choices }}
        />
      );
    }
    await using screen = await render(<Slider />, { router: false });
    const trigger = screen.getByRole("button", { name: /^Fusion/ });
    await userEvent.click(trigger);
    const slider = page.getByRole("slider", { name: "Thinking" });
    await expect.element(slider).toHaveAttribute("aria-valuetext", "Medium");
    slider.element().focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect.element(slider).toHaveAttribute("aria-valuetext", "High");
    expect(trigger.element().textContent).toMatch(/High$/);
    if (persistent) {
      const toggle = page.getByRole("switch", { name: "Persistent", exact: true });
      await userEvent.click(toggle);
      await expect.element(slider).toHaveAttribute("aria-valuetext", "Persistent");
      await userEvent.click(toggle);
      await expect.element(slider).toHaveAttribute("aria-valuetext", "High");
      await userEvent.click(toggle);
      await userEvent.click(page.getByRole("button", { name: "Reset to default" }));
      await expect.element(slider).toHaveAttribute("aria-valuetext", "Medium");
      const track = slider.element();
      const rect = track.getBoundingClientRect();
      // Synthetic pointers do not enter the browser's active-pointer table.
      using _capture = vi
        .spyOn(Element.prototype, "setPointerCapture")
        .mockImplementation(() => {});
      const fire = async (el: Element, type: string, clientX: number, timeStamp: number) =>
        act(async () => {
          const e = new PointerEvent(type, {
            pointerId: 1,
            pointerType: "mouse",
            buttons: type === "pointerup" ? 0 : 1,
            isPrimary: true,
            clientX,
            bubbles: true,
            cancelable: true,
          });
          Object.defineProperty(e, "timeStamp", { value: timeStamp });
          el.dispatchEvent(e);
        });
      await fire(track, "pointerdown", rect.left + 13, 1);
      await expect.element(slider).toHaveAttribute("aria-valuetext", "Low");
      await fire(track, "pointermove", rect.left + rect.width / 2, 2);
      await expect.element(slider).toHaveAttribute("aria-valuetext", "Medium");
      await fire(track, "pointermove", rect.right + 300, 3);
      await fire(track, "pointerup", rect.right + 300, 1004);
      await expect.element(slider).toHaveAttribute("aria-valuetext", "High");
      await expect.element(toggle).toHaveAttribute("aria-checked", "false");
      await fire(
        track.querySelector("[data-e4-slider-thumb]")!,
        "pointerdown",
        rect.left + rect.width / 2,
        1,
      );
      await fire(track, "pointermove", rect.right + 300, 2);
      await fire(track, "pointerup", rect.right + 300, 1003);
      await expect.element(toggle).toHaveAttribute("aria-checked", "true");
      await fire(toggle.element(), "pointerdown", rect.right + 24, 1004);
      await fire(toggle.element(), "pointermove", rect.right + 4, 1005);
      await fire(toggle.element(), "pointerup", rect.right + 4, 1005);
      await expect.element(slider).toHaveAttribute("aria-valuetext", "High");
      return;
    }
    const sessionMode = page.getByRole("button", { name: "Session Mode: Bypass Permissions" });
    await expect.element(sessionMode).toBeVisible();
    const cyberAccess = page.getByRole("button", { name: "Cyber Access: Standard" });
    await expect.element(cyberAccess).toBeVisible();
    const cyberAccessBounds = cyberAccess.element().getBoundingClientRect();
    const sessionModeBounds = sessionMode.element().getBoundingClientRect();
    expect(cyberAccessBounds.width).toBe(sessionModeBounds.width);
    expect(cyberAccessBounds.height).toBeLessThan(sessionModeBounds.height);
    await userEvent.click(cyberAccess);
    await userEvent.click(page.getByRole("menuitemradio", { name: "Preview" }));
    await expect.element(page.getByRole("button", { name: "Cyber Access: Preview" })).toBeVisible();
    await userEvent.click(page.getByRole("button", { name: /^High.*Fusion/ }));
    await expect.element(page.getByRole("option", { name: /Fusion/ })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Enabled agent" })).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Disabled agent" }))
      .not.toBeInTheDocument();
    await userEvent.click(page.getByRole("button", { name: "Back" }));
    await expect.element(slider).toHaveAttribute("aria-valuetext", "High");
  },
);
