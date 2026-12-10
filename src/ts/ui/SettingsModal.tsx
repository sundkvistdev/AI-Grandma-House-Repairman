import React from "react";
import { ElectricalCatalogTypes } from "../simulation/ElectricalCatalogTypes";
import { WireColorConventions } from "../simulation/WireColorConventions";
import { Check, SlidersHorizontal, X } from "lucide-react";

export interface SettingsModalProps {
	wireColorConvention: ElectricalCatalogTypes.WireColorConventionId;
	onChangeWireColorConvention: (id: ElectricalCatalogTypes.WireColorConventionId) => void;
	onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
	wireColorConvention,
	onChangeWireColorConvention,
	onClose,
}) => {
	const presets = WireColorConventions.getPresets();

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
			role="dialog"
			aria-modal="true"
			aria-label="Electrical Settings"
		>
			<div className="w-full max-w-2xl rounded-xl border border-stone-700 bg-[#151a22] text-stone-100 shadow-2xl">
				<div className="flex items-center justify-between border-b border-stone-700 px-5 py-3.5">
					<div className="flex items-center gap-2.5">
						<SlidersHorizontal className="h-5 w-5 text-amber-400" />
						<div>
							<h2 className="text-base font-bold tracking-tight text-stone-100">
								Workshop &amp; Wiring Settings
							</h2>
							<p className="text-xs text-stone-400">
								Choose your regional conductor color convention (L1, L2, L3, N, E) and review controls.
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

				<div className="max-h-[86vh] space-y-4 overflow-y-auto p-5">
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
							Controls Reference
						</h3>
						<div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-stone-300">
							<div><span className="font-mono text-amber-300">WASD</span> — Move through house</div>
							<div><span className="font-mono text-amber-300">Hold Alt</span> — Unlock cursor temporarily</div>
							<div><span className="font-mono text-amber-300">Q / E</span> — Cycle inventory item</div>
							<div><span className="font-mono text-amber-300">Scroll / 1-6</span> — Cycle tools</div>
							<div><span className="font-mono text-amber-300">F</span> — Toggle incandescent headlamp</div>
							<div><span className="font-mono text-amber-300">T</span> — Toggle Dim Day / 3 AM Night</div>
							<div><span className="font-mono text-amber-300">B</span> — Supply Shop</div>
							<div><span className="font-mono text-amber-300">Tab / O</span> — Tasks / Settings</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
};
