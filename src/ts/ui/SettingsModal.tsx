import React, { useEffect, useState } from "react";
import { ElectricalCatalogTypes } from "../simulation/ElectricalCatalogTypes";
import { WireColorConventions } from "../simulation/WireColorConventions";
import { GraphicsSettings } from "../simulation/GraphicsSettings";
import { GraphicsSettingsTypes } from "../simulation/GraphicsSettingsTypes";
import { KeybindManager } from "../input/KeybindManager";
import { KeybindManagerTypes } from "../input/KeybindManagerTypes";
import { Check, Keyboard, RotateCcw, SlidersHorizontal, Sparkles, X } from "lucide-react";

export interface SettingsModalProps {
	wireColorConvention: ElectricalCatalogTypes.WireColorConventionId;
	onChangeWireColorConvention: (id: ElectricalCatalogTypes.WireColorConventionId) => void;
	graphicsSettings: GraphicsSettingsTypes.GraphicsSettings;
	onChangeGraphicsSettings: (next: GraphicsSettingsTypes.GraphicsSettings) => void;
	onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
	wireColorConvention,
	onChangeWireColorConvention,
	graphicsSettings,
	onChangeGraphicsSettings,
	onClose,
}) => {
	const [tab, setTab] = useState<"wiring" | "graphics" | "keybinds">("wiring");
	const [previewGroupId, setPreviewGroupId] = useState<KeybindManagerTypes.KeybindGroupId>("gameplay");
	const [listeningBindingId, setListeningBindingId] = useState<string | null>(null);
	const [, setKbVersion] = useState(0);

	useEffect(() => {
		return KeybindManager.subscribe(() => setKbVersion((v) => v + 1));
	}, []);

	useEffect(() => {
		if (!listeningBindingId) return;
		const onCapture = (e: KeyboardEvent) => {
			if (
				e.code === "ShiftLeft" ||
				e.code === "ShiftRight" ||
				e.code === "ControlLeft" ||
				e.code === "ControlRight" ||
				e.code === "AltLeft" ||
				e.code === "AltRight" ||
				e.code === "MetaLeft" ||
				e.code === "MetaRight"
			) {
				return;
			}
			e.preventDefault();
			e.stopImmediatePropagation();
			if (e.code === "Escape") {
				setListeningBindingId(null);
				return;
			}
			KeybindManager.rebindAction(listeningBindingId, e.code, {
				shift: e.shiftKey,
				ctrl: e.ctrlKey || e.metaKey,
				alt: e.altKey,
			});
			setListeningBindingId(null);
		};
		window.addEventListener("keydown", onCapture, true);
		return () => window.removeEventListener("keydown", onCapture, true);
	}, [listeningBindingId]);

	const presets = WireColorConventions.getPresets();
	const groups = KeybindManager.getGroups();
	const allLayers = KeybindManager.getLayers();
	const selectedGroup = KeybindManager.getGroup(previewGroupId);
	const groupLayers = allLayers
		.filter((l) => selectedGroup.layerIds.includes(l.id) || l.groupIds.includes(previewGroupId))
		.sort((a, b) => b.priority - a.priority);

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
			role="dialog"
			aria-modal="true"
			aria-label="Workshop & Graphics Settings"
		>
			<div className="w-full max-w-3xl rounded-xl border border-stone-700 bg-[#151a22] text-stone-100 shadow-2xl">
				<div className="flex items-center justify-between border-b border-stone-700 px-5 py-3.5">
					<div className="flex items-center gap-2.5">
						<SlidersHorizontal className="h-5 w-5 text-amber-400" />
						<div>
							<h2 className="text-base font-bold tracking-tight text-stone-100">
								Workshop, Keybinds &amp; Performance Settings
							</h2>
							<p className="text-xs text-stone-400">
								Configure conductor color codes, layered keybind groups, bloom, and rendering quality.
							</p>
						</div>
					</div>
					<button
						type="button"
						onClick={onClose}
						className="inline-flex items-center gap-1.5 rounded-lg border border-stone-600 bg-stone-800 px-3 py-1.5 text-xs font-medium text-stone-100 hover:bg-stone-700"
					>
						<X className="h-4 w-4" />
						<span>Close</span>
					</button>
				</div>

				<div className="flex flex-wrap gap-2 border-b border-stone-800 px-5 py-2.5">
					<button
						type="button"
						data-testid="settings-tab-wiring"
						onClick={() => setTab("wiring")}
						className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
							tab === "wiring"
								? "bg-amber-500 text-stone-950"
								: "bg-stone-800/80 text-stone-300 hover:bg-stone-700"
						}`}
					>
						Wiring &amp; Colors
					</button>
					<button
						type="button"
						data-testid="settings-tab-graphics"
						onClick={() => setTab("graphics")}
						className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
							tab === "graphics"
								? "bg-amber-500 text-stone-950"
								: "bg-stone-800/80 text-stone-300 hover:bg-stone-700"
						}`}
					>
						<Sparkles className="h-3.5 w-3.5" />
						<span>Lighting, Bloom &amp; Performance</span>
					</button>
					<button
						type="button"
						data-testid="settings-tab-keybinds"
						onClick={() => setTab("keybinds")}
						className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
							tab === "keybinds"
								? "bg-amber-500 text-stone-950"
								: "bg-stone-800/80 text-stone-300 hover:bg-stone-700"
						}`}
					>
						<Keyboard className="h-3.5 w-3.5" />
						<span>Keybinds (Groups &amp; Layers)</span>
					</button>
				</div>

				<div className="max-h-[78vh] space-y-4 overflow-y-auto p-5">
					{tab === "wiring" ? (
						<>
							<div>
								<h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
									Wire Color Convention (L1 · L2 · L3 · N · E)
								</h3>
								<div className="mt-2.5 space-y-2">
									{presets.map((preset) => {
										const selected = preset.id === wireColorConvention;
										return (
											<button
												key={preset.id}
												type="button"
												data-convention-id={preset.id}
												onClick={() => onChangeWireColorConvention(preset.id)}
												className={`w-full rounded-xl border p-3 text-left transition-colors ${
													selected
														? "border-amber-400 bg-amber-500/12"
														: "border-stone-700/90 bg-[#10141b] hover:border-stone-500 hover:bg-[#171d27]"
												}`}
											>
												<div className="flex items-center justify-between gap-3">
													<div>
														<div className="text-sm font-bold text-stone-100">
															{preset.name}
														</div>
														<div className="mt-0.5 font-mono text-[11px] text-stone-400">
															{preset.summary}
														</div>
													</div>
													{selected && (
														<span className="inline-flex items-center gap-1 rounded bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-stone-950">
															<Check className="h-3 w-3" />
															Active
														</span>
													)}
												</div>

												<div className="mt-2.5 grid grid-cols-5 gap-2">
													{WireColorConventions.ALL_ROLES.map((role) => {
														const sw = preset.slots[role];
														const bgStyle = sw.stripeHex
															? {
																	backgroundImage: `repeating-linear-gradient(45deg, ${sw.primaryHex}, ${sw.primaryHex} 5px, ${sw.stripeHex} 5px, ${sw.stripeHex} 10px)`,
																}
															: { backgroundColor: sw.primaryHex };
														return (
															<div
																key={role}
																className="flex items-center gap-2 rounded border border-stone-700/70 bg-[#0b0e13] px-2 py-1"
															>
																<span
																	className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/25"
																	style={bgStyle}
																/>
																<div className="min-w-0">
																	<div className="font-mono text-[10px] font-bold text-stone-300">
																		{role}
																	</div>
																	<div className="truncate text-[10px] text-stone-400">
																		{sw.label}
																	</div>
																</div>
															</div>
														);
													})}
												</div>
											</button>
										);
									})}
								</div>
							</div>

							<div className="rounded-xl border border-stone-700/80 bg-[#10141b] p-3.5">
								<h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
									Quick Controls Summary
								</h3>
								<div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-stone-300">
									<div><span className="font-mono text-amber-300">WASD</span> — Move through house</div>
									<div><span className="font-mono text-amber-300">Hold Alt</span> — Unlock cursor temporarily</div>
									<div><span className="font-mono text-amber-300">Q / E</span> — Cycle inventory item</div>
									<div><span className="font-mono text-amber-300">Scroll / 1-6</span> — Cycle tools</div>
									<div><span className="font-mono text-amber-300">F / T</span> — Headlamp / Day-Night</div>
									<div><span className="font-mono text-amber-300">B / F10 / O</span> — Shop / Dev Studio / Settings</div>
								</div>
							</div>
						</>
					) : tab === "keybinds" ? (
						<div className="space-y-4">
							<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/35 bg-sky-950/25 p-3">
								<div>
									<div className="text-xs font-bold text-sky-200">
										Single Active Group · Priority-Ordered Multi-Layer Stack
									</div>
									<p className="text-[11px] text-stone-400">
										Only ONE keybind group runs at a time ({selectedGroup.label}). Inside each group, multiple layers can be active simultaneously—higher priority numbers always precede lower ones.
									</p>
								</div>
								<button
									type="button"
									data-testid="btn-reset-keybinds"
									onClick={() => KeybindManager.resetAllDefaults()}
									className="inline-flex items-center gap-1 rounded border border-rose-500/50 bg-rose-950/60 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900"
								>
									<RotateCcw className="h-3 w-3" />
									<span>Reset All Defaults</span>
								</button>
							</div>

							<div>
								<div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400">
									Inspect Group (Exclusive Contexts)
								</div>
								<div className="flex flex-wrap gap-1.5">
									{groups.map((grp) => {
										const isSelected = grp.id === previewGroupId;
										const isRuntimeActive = grp.id === KeybindManager.getActiveGroupId();
										return (
											<button
												key={grp.id}
												type="button"
												data-keybind-group={grp.id}
												onClick={() => setPreviewGroupId(grp.id)}
												className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
													isSelected
														? "border-amber-400 bg-amber-500 text-stone-950"
														: "border-stone-700 bg-[#10141b] text-stone-300 hover:border-stone-500"
												}`}
											>
												<span>{grp.label}</span>
												{isRuntimeActive && (
													<span className="ml-1.5 rounded bg-emerald-950/80 px-1 py-0.5 font-mono text-[9px] text-emerald-300">
														LIVE
													</span>
												)}
											</button>
										);
									})}
								</div>
							</div>

							<div className="space-y-3">
								{groupLayers.map((layer) => {
									const enabled = KeybindManager.isLayerEnabled(layer.id);
									return (
										<div
											key={layer.id}
											data-keybind-layer={layer.id}
											className={`rounded-xl border p-3 transition-colors ${
												enabled
													? "border-stone-700 bg-[#10141b]"
													: "border-stone-800/70 bg-[#0b0e14] opacity-65"
											}`}
										>
											<div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
												<div>
													<div className="flex items-center gap-2">
														<span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
															Priority {layer.priority}
														</span>
														<span className="text-xs font-bold text-stone-100">
															{layer.label}
														</span>
														<span className="font-mono text-[10px] text-stone-500">
															({layer.id})
														</span>
													</div>
													<p className="mt-0.5 text-[11px] text-stone-400">
														{layer.description}
													</p>
												</div>
												<label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-300">
													<input
														type="checkbox"
														data-testid={`toggle-layer-${layer.id}`}
														checked={enabled}
														disabled={!layer.toggleable}
														onChange={(e) => KeybindManager.setLayerEnabled(layer.id, e.target.checked)}
														className="h-3.5 w-3.5 accent-amber-500"
													/>
													<span>{layer.toggleable ? (enabled ? "Active" : "Disabled") : "Locked On"}</span>
												</label>
											</div>

											<div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
												{layer.bindings.map((b) => {
													const isListening = listeningBindingId === b.id;
													return (
														<div
															key={b.id}
															className="flex items-center justify-between gap-2 rounded border border-stone-800 bg-[#0a0d12] px-2.5 py-1.5 text-xs"
														>
															<span className="truncate text-stone-200">{b.label}</span>
															<div className="flex shrink-0 items-center gap-1">
																<button
																	type="button"
																	data-rebind-id={b.id}
																	onClick={() =>
																		setListeningBindingId((prev) =>
																			prev === b.id ? null : b.id,
																		)
																	}
																	className={`min-w-[74px] rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${
																		isListening
																			? "border-amber-400 bg-amber-500 text-stone-950 animate-pulse"
																			: "border-stone-700 bg-stone-900 text-amber-300 hover:border-amber-500/60"
																	}`}
																>
																	{isListening ? "Press Key..." : KeybindManager.formatBinding(b)}
																</button>
																<button
																	type="button"
																	onClick={() => KeybindManager.resetBinding(b.id)}
																	title="Reset this shortcut"
																	className="rounded border border-stone-800 bg-stone-900 p-1 text-stone-400 hover:text-stone-200"
																>
																	<RotateCcw className="h-3 w-3" />
																</button>
															</div>
														</div>
													);
												})}
											</div>
										</div>
									);
								})}
							</div>
						</div>
					) : (
						<div className="space-y-4">
							<div>
								<h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
									Performance Quality Preset
								</h3>
								<div className="mt-2 grid grid-cols-3 gap-2.5">
									{(["low", "medium", "high"] as const).map((presetKey) => {
										const active = graphicsSettings.preset === presetKey;
										return (
											<button
												key={presetKey}
												type="button"
												data-quality-preset={presetKey}
												onClick={() =>
													onChangeGraphicsSettings(GraphicsSettings.fromPreset(presetKey))
												}
												className={`rounded-xl border p-3 text-left capitalize transition-colors ${
													active
														? "border-amber-400 bg-amber-500/15"
														: "border-stone-700 bg-[#10141b] hover:border-stone-500"
												}`}
											>
												<div className="text-sm font-bold text-stone-100">
													{presetKey} Quality
												</div>
												<div className="mt-0.5 text-[11px] text-stone-400">
													{presetKey === "low"
														? "No bloom/flares, 512px shadows off, 3 lights"
														: presetKey === "medium"
															? "Subtle bloom + flares, 512px shadows, 5 lights"
															: "Full bloom + flares, 1024px shadows, 8 lights"}
												</div>
											</button>
										);
									})}
								</div>
							</div>

							<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<div className="rounded-xl border border-stone-700/80 bg-[#10141b] p-3.5 space-y-3">
									<div className="flex items-center justify-between">
										<div>
											<div className="text-xs font-bold text-stone-100">Weak Optical Bloom</div>
											<div className="text-[11px] text-stone-400">Soft filament glow on lit bulbs</div>
										</div>
										<input
											type="checkbox"
											data-testid="toggle-bloom"
											checked={graphicsSettings.bloomEnabled}
											onChange={(e) =>
												onChangeGraphicsSettings({
													...graphicsSettings,
													bloomEnabled: e.target.checked,
												})
											}
											className="h-4 w-4 accent-amber-500"
										/>
									</div>
									<label className="block text-xs text-stone-300">
										<div className="flex justify-between font-mono text-[11px]">
											<span>Bloom Strength</span>
											<span>{graphicsSettings.bloomStrength.toFixed(2)}</span>
										</div>
										<input
											type="range"
											min={0}
											max={0.65}
											step={0.02}
											disabled={!graphicsSettings.bloomEnabled}
											value={graphicsSettings.bloomStrength}
											onChange={(e) =>
												onChangeGraphicsSettings({
													...graphicsSettings,
													bloomStrength: Number(e.target.value),
												})
											}
											className="mt-1 w-full accent-amber-500"
										/>
									</label>
								</div>

								<div className="rounded-xl border border-stone-700/80 bg-[#10141b] p-3.5 space-y-3">
									<div className="flex items-center justify-between">
										<div>
											<div className="text-xs font-bold text-stone-100">Lamp Lens Flares</div>
											<div className="text-[11px] text-stone-400">Subtle starburst halo around emitters</div>
										</div>
										<input
											type="checkbox"
											data-testid="toggle-flares"
											checked={graphicsSettings.flaresEnabled}
											onChange={(e) =>
												onChangeGraphicsSettings({
													...graphicsSettings,
													flaresEnabled: e.target.checked,
												})
											}
											className="h-4 w-4 accent-amber-500"
										/>
									</div>
									<label className="block text-xs text-stone-300">
										<div className="flex justify-between font-mono text-[11px]">
											<span>Flare Intensity</span>
											<span>{Math.round(graphicsSettings.flareIntensity * 100)}%</span>
										</div>
										<input
											type="range"
											min={0}
											max={1}
											step={0.05}
											disabled={!graphicsSettings.flaresEnabled}
											value={graphicsSettings.flareIntensity}
											onChange={(e) =>
												onChangeGraphicsSettings({
													...graphicsSettings,
													flareIntensity: Number(e.target.value),
												})
											}
											className="mt-1 w-full accent-amber-500"
										/>
									</label>
								</div>
							</div>

							<div className="rounded-xl border border-stone-700/80 bg-[#10141b] p-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
								<div className="flex items-center justify-between sm:col-span-2 border-b border-stone-800 pb-2.5">
									<div>
										<div className="text-xs font-bold text-stone-100">Dynamic Real-Time Shadows</div>
										<div className="text-[11px] text-stone-400">Disable on integrated GPUs for highest FPS</div>
									</div>
									<input
										type="checkbox"
										data-testid="toggle-shadows"
										checked={graphicsSettings.shadowsEnabled}
										onChange={(e) =>
											onChangeGraphicsSettings({
												...graphicsSettings,
												shadowsEnabled: e.target.checked,
											})
										}
										className="h-4 w-4 accent-amber-500"
									/>
								</div>

								<label className="text-xs text-stone-300">
									Shadow Map Resolution
									<select
										value={graphicsSettings.shadowMapSize}
										onChange={(e) =>
											onChangeGraphicsSettings({
												...graphicsSettings,
												shadowMapSize: Number(e.target.value) as 512 | 1024 | 2048,
											})
										}
										className="mt-1 w-full rounded border border-stone-600 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-100"
									>
										<option value={512}>512 px (Fast)</option>
										<option value={1024}>1024 px (Balanced)</option>
										<option value={2048}>2048 px (Crisp)</option>
									</select>
								</label>

								<label className="text-xs text-stone-300">
									Resolution Scale
									<select
										value={graphicsSettings.pixelRatioScale}
										onChange={(e) =>
											onChangeGraphicsSettings({
												...graphicsSettings,
												pixelRatioScale: Number(e.target.value) as 0.75 | 1.0 | 1.5 | 2.0,
											})
										}
										className="mt-1 w-full rounded border border-stone-600 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-100"
									>
										<option value={0.75}>0.75x (Performance)</option>
										<option value={1.0}>1.0x (Native)</option>
										<option value={1.5}>1.5x (Sharp)</option>
										<option value={2.0}>2.0x (Ultra)</option>
									</select>
								</label>

								<label className="text-xs text-stone-300 sm:col-span-2">
									<div className="flex justify-between font-mono text-[11px]">
										<span>Max Concurrent Active Fixture Lights</span>
										<span>{graphicsSettings.maxActiveLights}</span>
									</div>
									<input
										type="range"
										min={1}
										max={16}
										step={1}
										value={graphicsSettings.maxActiveLights}
										onChange={(e) =>
											onChangeGraphicsSettings({
												...graphicsSettings,
												maxActiveLights: Number(e.target.value),
											})
										}
										className="mt-1 w-full accent-amber-500"
									/>
								</label>
							</div>
						</div>
					)}
				</div>
			</div>
		</div>
	);
};
