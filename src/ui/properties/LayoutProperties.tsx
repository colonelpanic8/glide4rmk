// Layout properties, as GLIDE's (ui/layoutProperties.jsx there): one large
// window with its parts as tabs on the left. GLIDE4RMK's parts: Details (name,
// keyboard, what it holds), Firmware options (keyboard-wide timings), RGB
// Overview (the Lights switch, what is lit and how to remove it, ADR 0068),
// Layer lights and Status lights (ADR 0068), RGB Effects (with the background,
// ADR 0016, 0068), RGB Studio (ADR 0050) and, with a keyboard attached,
// Insights (what it does now). Each part saves the way it does elsewhere (the
// draft, or the keyboard); opened from the sliders by the name.

import { lazy, Suspense, useEffect } from "react";
import { createPortal } from "react-dom";
import { cx } from "../kit";
import { CloseIcon, SpinnerIcon } from "../icons";
import { useWorkbench } from "../state";
import { useCapabilities } from "../use-capabilities";
import { useSharedDocumentTransfer } from "../transfer-actions";
import { DetailsSection } from "./DetailsSection";
import { OverviewSection } from "./OverviewSection";
import { LayerLightsSection } from "./LayerLightsSection";
import { StatusLightsSection } from "./StatusLightsSection";
import { TERMS, useTerms, type TermId } from "../terms";
import { FirmwareOptions } from "./FirmwareOptions";
import { closeProperties, openProperties, usePropertiesTab, type PropertiesTab } from "./store";

const EffectsSection = lazy(() =>
  import("./EffectsSection").then((m) => ({ default: m.EffectsSection })),
);
const StudioSection = lazy(() =>
  import("./StudioSection").then((m) => ({ default: m.StudioSection })),
);
const LiveMode = lazy(() =>
  import("../live/LiveMode").then((m) => ({ default: m.LiveMode })),
);

function TabLoading() {
  return (
    <div role="status" className="flex min-h-32 items-center justify-center gap-2 text-body text-mute">
      <SpinnerIcon size={16} className="text-accent" />
      <span>Loading…</span>
    </div>
  );
}

const TABS: { id: PropertiesTab; name: string | TermId; help: string | TermId }[] = [
  { id: "details", name: "Details", help: "The layout's name and the keyboard it is for." },
  {
    id: "options",
    name: "Firmware options",
    help: "Keyboard-wide timings. The defaults suit most people; morse entries can override tap timings per key.",
  },
  { id: "overview", name: "rgb.overview", help: "rgb.overviewHelp" },
  { id: "layers", name: "rgb.layers", help: "rgb.layersHelp" },
  { id: "status", name: "rgb.status", help: "rgb.statusHelp" },
  { id: "effects", name: "rgb.effects", help: "rgb.effectsHelp" },
  {
    id: "studio",
    name: "RGB Studio",
    help: "An effect from RGB Studio on the keyboard: run as it is where the firmware takes effect programs, or put on a layer.",
  },
  { id: "insights", name: "Insights", help: "What the keyboard is doing now: its active layers, lights and keys, as it reports them." },
];

export function LayoutProperties() {
  const tab = usePropertiesTab();
  const { bundle, dispatch } = useWorkbench();
  const capabilities = useCapabilities();
  const { workspaceName } = useSharedDocumentTransfer();
  const offered: Record<PropertiesTab, boolean> = {
    details: true,
    options: true,
    overview: capabilities.has("lighting.state"),
    layers: capabilities.has("lighting.scenes"),
    status: capabilities.has("lighting.rules") || capabilities.has("lighting.compiled"),
    effects: capabilities.has("lighting.extension") || capabilities.has("lighting.state"),
    studio: capabilities.has("lighting.scenes") || capabilities.has("lighting.program"),
    insights: bundle.session.kind !== "offline",
  };
  const term = useTerms();
  const said = (text: string | TermId) => (text in TERMS ? term(text as TermId) : text);
  const tabs = TABS.filter((entry) => offered[entry.id]).map((entry) => ({ ...entry, name: said(entry.name), help: said(entry.help) }));

  useEffect(() => {
    if (tab === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) closeProperties();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab]);

  if (tab === null) return null;
  const current = tabs.find((entry) => entry.id === tab) ?? tabs[0];
  const keyboard = bundle.boardProfile?.name ?? bundle.model.name;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-well/80 backdrop-blur-md sm:p-4"
      onClick={closeProperties}
    >
      <div
        role="dialog"
        aria-label="Layout properties"
        onClick={(event) => event.stopPropagation()}
        className="flex h-dvh w-full flex-col overflow-hidden border-line bg-panel shadow-2xl sm:h-[92dvh] sm:w-[min(96vw,1100px)] sm:rounded-2xl sm:border"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h3 className="truncate text-title font-bold text-ink">Layout properties</h3>
            <div className="truncate text-body text-mute">
              {workspaceName} · {keyboard} · {bundle.session.kind === "offline" ? "a file" : term("rgb.onKeyboard")}
            </div>
          </div>
          <button type="button" aria-label="Close" onClick={closeProperties} className="shrink-0 cursor-pointer px-2 text-mute hover:text-ink">
            <CloseIcon size={18} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 max-sm:flex-col">
          <nav className="flex shrink-0 gap-1 border-line p-2 max-sm:overflow-x-auto max-sm:border-b sm:w-56 sm:flex-col sm:border-r">
            {tabs.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-current={entry.id === current.id ? "page" : undefined}
                onClick={() => openProperties(entry.id)}
                className={cx(
                  "cursor-pointer rounded-lg px-3 py-2.5 text-left text-body font-semibold whitespace-nowrap transition-colors",
                  entry.id === current.id ? "bg-accent-fill text-on-accent" : "text-mute hover:bg-hover hover:text-ink",
                )}
              >
                {entry.name}
              </button>
            ))}
          </nav>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
            <div className="mb-4">
              <h4 className="text-ui font-semibold text-ink">{current.name}</h4>
              <p className="mt-0.5 text-body leading-relaxed text-mute">{current.help}</p>
              {(current.id === "overview" || current.id === "effects") && (
                <button
                  type="button"
                  onClick={() => {
                    closeProperties();
                    dispatch({ type: "mode", mode: "keymap" });
                  }}
                  className="mt-1 cursor-pointer text-body font-semibold text-accent hover:underline"
                >
                  Paint keys on the Keymap →
                </button>
              )}
            </div>
            <Suspense fallback={<TabLoading />}>
              {current.id === "details" && <DetailsSection />}
              {current.id === "insights" && (
                <div className="flex min-h-[480px] flex-1 gap-4 max-lg:flex-col">
                  <LiveMode />
                </div>
              )}
              {current.id === "options" && (
                <div className="max-w-xl">
                  <FirmwareOptions />
                </div>
              )}
              {current.id === "overview" && (
                <div className="max-w-xl">
                  <OverviewSection />
                </div>
              )}
              {current.id === "layers" && (
                <div className="max-w-xl">
                  <LayerLightsSection />
                </div>
              )}
              {current.id === "status" && (
                <div className="max-w-xl">
                  <StatusLightsSection />
                </div>
              )}
              {current.id === "effects" && (
                <div className="max-w-xl">
                  <EffectsSection />
                </div>
              )}
              {current.id === "studio" && (
                <div className="max-w-xl">
                  <StudioSection />
                </div>
              )}
            </Suspense>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
