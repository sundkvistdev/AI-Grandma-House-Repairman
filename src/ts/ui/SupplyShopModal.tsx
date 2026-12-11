import React, { useState } from "react";
import { ElectricalCatalog } from "../simulation/ElectricalCatalog";
import { ElectricalCatalogTypes } from "../simulation/ElectricalCatalogTypes";
import { X, ShoppingCart } from "lucide-react";

export interface SupplyShopModalProps {
	cash: number;
	onBuySwitch: (id: ElectricalCatalogTypes.SwitchTypeId) => void;
	onBuyLampBase: (id: ElectricalCatalogTypes.LampBaseTypeId) => void;
	onBuyBulb: (id: ElectricalCatalogTypes.BulbTypeId) => void;
	onBuyOutlet: (id: ElectricalCatalogTypes.OutletTypeId) => void;
	onBuyAppliance: (id: ElectricalCatalogTypes.ApplianceTypeId) => void;
	onBuyCable: (spec: ElectricalCatalogTypes.CableSpec, meters: number) => void;
	onClose: () => void;
}

export const SupplyShopModal: React.FC<SupplyShopModalProps> = ({
	cash,
	onBuySwitch,
	onBuyLampBase,
	onBuyBulb,
	onBuyOutlet,
	onBuyAppliance,
	onBuyCable,
	onClose,
}) => {
	const [tab, setTab] = useState<"switches" | "lamps" | "bulbs" | "outlets" | "appliances" | "cables">("switches");
	const [customCores, setCustomCores] = useState<2 | 3 | 4 | 5>(3);
	const [customArea, setCustomArea] = useState<number>(1.5);
	const [customInsul, setCustomInsul] = useState<number>(0.8);
	const [customMat, setCustomMat] = useState<ElectricalCatalogTypes.ConductorMaterialId>("copper");
	const [customMeters, setCustomMeters] = useState<number>(12);

	const customSpec = ElectricalCatalog.buildCableSpec({
		coreCount: customCores,
		insulationThicknessMm: customInsul,
		crossSectionMm2: customArea,
		material: customMat,
	});
	const customTotalCost = Number((customSpec.pricePerMeter * customMeters).toFixed(2));

	return (
		<div
			className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
			role="dialog"
			aria-modal="true"
			aria-label="Electrical Supply Catalog"
		>
			<div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-xl border border-stone-700 bg-[#171b22] text-stone-100 shadow-2xl">
				<div className="flex items-center justify-between border-b border-stone-700 px-6 py-4">
					<div>
						<h2 className="text-lg font-bold tracking-tight text-stone-100">
							Grandma&apos;s Midnight Electrical Supply
						</h2>
						<p className="text-xs text-stone-400">
							24-Hour Wholesaler · Budget{" "}
							<span className="font-mono font-semibold text-amber-300">${cash.toFixed(2)}</span>
						</p>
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

				<div className="flex flex-wrap items-center gap-2 border-b border-stone-800 px-6 py-2.5">
					{(["switches", "lamps", "bulbs", "outlets", "appliances", "cables"] as const).map((t) => (
						<button
							key={t}
							type="button"
							onClick={() => setTab(t)}
							className={`rounded-md px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 ${
								tab === t
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800/80 text-stone-300 hover:bg-stone-700"
							}`}
						>
							{t === "lamps" ? "Lamp Bases" : t === "appliances" ? "Heaters & Boilers" : t}
						</button>
					))}
				</div>

				<div className="flex-1 overflow-y-auto p-6">
					{tab === "switches" && (
						<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
							{Object.values(ElectricalCatalog.SWITCHES).map((sw) => (
								<div
									key={sw.id}
									className="flex flex-col justify-between rounded-lg border border-stone-700 bg-[#12161c] p-4"
								>
									<div>
										<div className="flex items-baseline justify-between gap-2">
											<h3 className="text-sm font-bold text-stone-100">{sw.name}</h3>
											<span className="font-mono text-sm font-semibold text-amber-300">${sw.price}</span>
										</div>
										<p className="mt-1 text-xs text-stone-400">{sw.description}</p>
										<p className="mt-2 font-mono text-[11px] text-stone-500">
											Terminals: {sw.terminals.map((t) => t.id).join(" / ")}
										</p>
									</div>
									<button
										type="button"
										disabled={cash < sw.price}
										onClick={() => onBuySwitch(sw.id)}
										className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-2 text-xs font-semibold text-stone-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
									>
										<ShoppingCart className="h-3.5 w-3.5" />
										<span>Buy Switch</span>
									</button>
								</div>
							))}
						</div>
					)}

					{tab === "lamps" && (
						<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
							{Object.values(ElectricalCatalog.LAMP_BASES).map((lamp) => (
								<div
									key={lamp.id}
									className="flex flex-col justify-between rounded-lg border border-stone-700 bg-[#12161c] p-4"
								>
									<div>
										<div className="flex items-baseline justify-between gap-2">
											<h3 className="text-sm font-bold text-stone-100">{lamp.name}</h3>
											<span className="font-mono text-sm font-semibold text-amber-300">${lamp.price}</span>
										</div>
										<p className="mt-1 text-xs text-stone-400">{lamp.description}</p>
										<p className="mt-2 font-mono text-[11px] text-stone-500">
											{lamp.isConductiveChassis ? "Metal Chassis (Requires PE Earth)" : "Insulated Body"} ·{" "}
											{lamp.terminals.map((t) => t.id).join(" / ")}
										</p>
									</div>
									<button
										type="button"
										disabled={cash < lamp.price}
										onClick={() => onBuyLampBase(lamp.id)}
										className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-2 text-xs font-semibold text-stone-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
									>
										<ShoppingCart className="h-3.5 w-3.5" />
										<span>Buy Lamp Base</span>
									</button>
								</div>
							))}
						</div>
					)}

					{tab === "bulbs" && (
						<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
							{Object.values(ElectricalCatalog.BULBS).map((bulb) => (
								<div
									key={bulb.id}
									className="flex flex-col justify-between rounded-lg border border-stone-700 bg-[#12161c] p-4"
								>
									<div>
										<div className="flex items-baseline justify-between gap-2">
											<h3 className="text-sm font-bold text-stone-100">{bulb.name}</h3>
											<span className="font-mono text-sm font-semibold text-amber-300">${bulb.price}</span>
										</div>
										<p className="mt-0.5 text-[11px] font-medium capitalize text-stone-400">
											Class: {bulb.category} · {bulb.watts} W · {(bulb.watts / 230).toFixed(2)} A @ 230V
										</p>
										<p className="mt-1.5 text-xs text-stone-400">{bulb.description}</p>
									</div>
									<button
										type="button"
										disabled={cash < bulb.price}
										onClick={() => onBuyBulb(bulb.id)}
										className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-2 text-xs font-semibold text-stone-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
									>
										<ShoppingCart className="h-3.5 w-3.5" />
										<span>Buy Bulb</span>
									</button>
								</div>
							))}
						</div>
					)}

					{tab === "outlets" && (
						<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
							{Object.values(ElectricalCatalog.OUTLETS).map((outlet) => (
								<div
									key={outlet.id}
									className="flex flex-col justify-between rounded-lg border border-stone-700 bg-[#12161c] p-4"
								>
									<div>
										<div className="flex items-baseline justify-between gap-2">
											<h3 className="text-sm font-bold text-stone-100">{outlet.name}</h3>
											<span className="font-mono text-sm font-semibold text-amber-300">${outlet.price}</span>
										</div>
										<p className="mt-1 text-xs text-stone-400">{outlet.description}</p>
										<p className="mt-2 font-mono text-[11px] text-stone-500">
											Terminals: {outlet.terminals.map((t) => t.id).join(" / ")} · 16A 230V Rated
										</p>
									</div>
									<button
										type="button"
										disabled={cash < outlet.price}
										onClick={() => onBuyOutlet(outlet.id)}
										className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-2 text-xs font-semibold text-stone-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
									>
										<ShoppingCart className="h-3.5 w-3.5" />
										<span>Buy Outlet</span>
									</button>
								</div>
							))}
						</div>
					)}

					{tab === "appliances" && (
						<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
							{Object.values(ElectricalCatalog.APPLIANCES).map((app) => (
								<div
									key={app.id}
									className="flex flex-col justify-between rounded-lg border border-stone-700 bg-[#12161c] p-4"
								>
									<div>
										<div className="flex items-baseline justify-between gap-2">
											<h3 className="text-sm font-bold text-stone-100">{app.name}</h3>
											<span className="font-mono text-sm font-semibold text-amber-300">${app.price}</span>
										</div>
										<p className="mt-0.5 font-mono text-[11px] text-amber-200/80">
											Load: {app.watts} W · {(app.watts / 230).toFixed(1)} A @ 230V · PE Earth Required
										</p>
										<p className="mt-1.5 text-xs text-stone-400">{app.description}</p>
									</div>
									<button
										type="button"
										disabled={cash < app.price}
										onClick={() => onBuyAppliance(app.id)}
										className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-2 text-xs font-semibold text-stone-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
									>
										<ShoppingCart className="h-3.5 w-3.5" />
										<span>Buy Appliance</span>
									</button>
								</div>
							))}
						</div>
					)}

					{tab === "cables" && (
						<div className="space-y-5">
							<div className="rounded-lg border border-stone-700 bg-[#12161c] p-4">
								<h3 className="text-sm font-bold text-stone-100">Custom Cable Spool Configurator</h3>
								<p className="mt-0.5 text-xs text-stone-400">
									Configure conductor material, core count, cross-section, and insulation thickness with load in mind.
								</p>
								<div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
									<label className="text-xs text-stone-300">
										Cores (n)
										<select
											value={customCores}
											onChange={(e) => setCustomCores(Number(e.target.value) as 2 | 3 | 4 | 5)}
											className="mt-1 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1.5 text-xs text-stone-100"
										>
											<option value={2}>2 cores</option>
											<option value={3}>3 cores</option>
											<option value={4}>4 cores</option>
											<option value={5}>5 cores</option>
										</select>
									</label>
									<label className="text-xs text-stone-300">
										Section (mm²)
										<select
											value={customArea}
											onChange={(e) => setCustomArea(Number(e.target.value))}
											className="mt-1 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1.5 text-xs text-stone-100"
										>
											<option value={0.5}>0.5 mm²</option>
											<option value={0.75}>0.75 mm²</option>
											<option value={1.5}>1.5 mm²</option>
											<option value={2.5}>2.5 mm²</option>
										</select>
									</label>
									<label className="text-xs text-stone-300">
										Insulation (mm)
										<select
											value={customInsul}
											onChange={(e) => setCustomInsul(Number(e.target.value))}
											className="mt-1 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1.5 text-xs text-stone-100"
										>
											<option value={0.4}>0.4 mm</option>
											<option value={0.8}>0.8 mm</option>
											<option value={1.2}>1.2 mm</option>
										</select>
									</label>
									<label className="text-xs text-stone-300">
										Material
										<select
											value={customMat}
											onChange={(e) => setCustomMat(e.target.value as ElectricalCatalogTypes.ConductorMaterialId)}
											className="mt-1 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1.5 text-xs text-stone-100"
										>
											<option value="copper">Copper (0.0172 Ω·mm²/m)</option>
											<option value="aluminum">Aluminum (0.0282 Ω·mm²/m)</option>
											<option value="tinned_alloy">Alloy (0.0680 Ω·mm²/m)</option>
										</select>
									</label>
									<label className="text-xs text-stone-300">
										Length (m)
										<input
											type="number"
											min={2}
											max={50}
											value={customMeters}
											onChange={(e) => setCustomMeters(Math.max(2, Math.min(50, Number(e.target.value) || 2)))}
											className="mt-1 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1.5 font-mono text-xs text-stone-100"
										/>
									</label>
								</div>
								<div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-800 pt-3">
									<div className="font-mono text-xs text-stone-300">
										ρ = {customSpec.resistivityOhmMm2PerM} Ω·mm²/m · Max {customSpec.maxSafeCurrentA} A ·{" "}
										{(ElectricalCatalog.computeCoreResistanceOhm(customSpec, customMeters)).toFixed(3)} Ω/core @ {customMeters}m
									</div>
									<button
										type="button"
										disabled={cash < customTotalCost}
										onClick={() => onBuyCable(customSpec, customMeters)}
										className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-stone-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
									>
										<ShoppingCart className="h-3.5 w-3.5" />
										<span>Buy {customMeters}m (${customTotalCost.toFixed(2)})</span>
									</button>
								</div>
							</div>

							<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
								{ElectricalCatalog.getPresetCables().map((spec) => {
									const bundleMeters = 10;
									const price = Number((spec.pricePerMeter * bundleMeters).toFixed(2));
									return (
										<div
											key={spec.id}
											className="flex flex-col justify-between rounded-lg border border-stone-700 bg-[#12161c] p-4"
										>
											<div>
												<div className="flex items-baseline justify-between gap-2">
													<h4 className="text-sm font-bold text-stone-100">{spec.name}</h4>
													<span className="font-mono text-sm font-semibold text-amber-300">${price.toFixed(2)}</span>
												</div>
												<p className="mt-1 font-mono text-[11px] text-stone-400">
													{spec.coreCount} cores · {spec.crossSectionMm2} mm² · ρ {spec.resistivityOhmMm2PerM} · Max {spec.maxSafeCurrentA} A
												</p>
											</div>
											<button
												type="button"
												disabled={cash < price}
												onClick={() => onBuyCable(spec, bundleMeters)}
												className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-md bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-50"
											>
												<ShoppingCart className="h-3.5 w-3.5" />
												<span>Buy {bundleMeters}m Reel</span>
											</button>
										</div>
									);
								})}
							</div>
						</div>
					)}
				</div>
			</div>
		</div>
	);
};
