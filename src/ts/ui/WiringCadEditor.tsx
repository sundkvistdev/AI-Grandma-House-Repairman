import React, { useEffect, useMemo, useRef, useState } from "react";
import { ElectricalCatalog } from "../simulation/ElectricalCatalog";
import { ElectricalCatalogTypes } from "../simulation/ElectricalCatalogTypes";
import { CircuitSolver } from "../simulation/CircuitSolver";
import { CircuitSolverTypes } from "../simulation/CircuitSolverTypes";
import { WireColorConventions } from "../simulation/WireColorConventions";
import { KeybindManager } from "../input/KeybindManager";
import {
	Activity,
	AlertTriangle,
	Cable,
	Check,
	CheckCircle2,
	Pencil,
	RotateCcw,
	ShieldCheck,
	Tag,
	Unlink,
	X,
	Zap,
	ZoomIn,
	ZoomOut,
} from "lucide-react";

export interface WiringCadEditorProps {
	fixture: ElectricalCatalogTypes.PlacedFixture;
	fixtures: ElectricalCatalogTypes.PlacedFixture[];
	cables: ElectricalCatalogTypes.PlacedCable[];
	simResult: CircuitSolverTypes.CircuitSimulationResult;
	wireColorConvention: ElectricalCatalogTypes.WireColorConventionId;
	onConnectNodes: (nodeA: string, nodeB: string) => void;
	onDisconnectNodes: (nodeA: string, nodeB: string) => void;
	onUpdateCableTag: (cableId: string, tag: string) => void;
	onProbeBeep: () => void;
	onLiveWireShock: (voltageV: number, detail: string) => void;
	onClose: () => void;
}

interface CadPin {
	nodeId: string;
	kind: "core" | "term";
	label: string;
	subLabel: string;
	x: number;
	y: number;
	primaryHex: string;
	stripeHex?: string;
	voltageV: number;
	currentA: number;
	resistanceOhm?: number;
	cableId?: string;
	coreIndex?: number;
	terminalId?: string;
	connectedCount: number;
}

interface CadWireLink {
	id: string;
	from: string;
	to: string;
	kind: "core_to_term" | "core_splice" | "term_jumper";
	primaryHex: string;
	stripeHex?: string;
	label: string;
}

interface CableVisualGroup {
	cable: ElectricalCatalogTypes.PlacedCable;
	index: number;
	displayName: string;
	peerLabel: string;
	accentHex: string;
	boxY: number;
	boxHeight: number;
	pins: CadPin[];
}

const CABLE_GROUP_ACCENTS = ["#f59e0b", "#38bdf8", "#34d399", "#c084fc", "#fb7185", "#a3e635"];

function getFixtureShortName(fx: ElectricalCatalogTypes.PlacedFixture | undefined): string {
	if (!fx) return "Fixture";
	if (fx.kind === "breaker") return "Main Breaker";
	if (fx.kind === "switch") {
		const def = ElectricalCatalog.SWITCHES[fx.subType as ElectricalCatalogTypes.SwitchTypeId];
		return `${def?.codeName ?? fx.subType} (${fx.room})`;
	}
	if (fx.kind === "outlet") {
		const def = ElectricalCatalog.OUTLETS[fx.subType as ElectricalCatalogTypes.OutletTypeId];
		return `${def?.name ?? fx.subType} (${fx.room})`;
	}
	if (fx.kind === "appliance") {
		const def = ElectricalCatalog.APPLIANCES[fx.subType as ElectricalCatalogTypes.ApplianceTypeId];
		return `${def?.name ?? fx.subType} (${fx.room})`;
	}
	const def = ElectricalCatalog.LAMP_BASES[fx.subType as ElectricalCatalogTypes.LampBaseTypeId];
	return `${def?.name ?? fx.subType} (${fx.room})`;
}

export const WiringCadEditor: React.FC<WiringCadEditorProps> = ({
	fixture,
	fixtures,
	cables,
	simResult,
	wireColorConvention,
	onConnectNodes,
	onDisconnectNodes,
	onUpdateCableTag,
	onProbeBeep,
	onLiveWireShock,
	onClose,
}) => {
	const [cadTool, setCadTool] = useState<"wire" | "probe">("wire");
	const [zoom, setZoom] = useState<number>(1);
	const [pendingSourceId, setPendingSourceId] = useState<string | null>(null);
	const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);
	const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
	const [cursorSvgPt, setCursorSvgPt] = useState<{ x: number; y: number } | null>(null);
	const [probeReadout, setProbeReadout] = useState<{
		nodeId: string;
		label: string;
		voltageV: number;
	} | null>(null);
	const [editingTagCableId, setEditingTagCableId] = useState<string | null>(null);
	const [tagDraft, setTagDraft] = useState<string>("");
	const svgRef = useRef<SVGSVGElement | null>(null);

	const terminals = useMemo(() => ElectricalCatalog.getTerminalsForFixture(fixture), [fixture]);
	const attachedCables = useMemo(
		() => cables.filter((c) => c.start.fixtureId === fixture.id || c.end.fixtureId === fixture.id),
		[cables, fixture.id],
	);

	const fixtureTitle =
		fixture.kind === "breaker"
			? "Main Breaker Distribution Panel"
			: fixture.kind === "switch"
				? ElectricalCatalog.SWITCHES[fixture.subType as ElectricalCatalogTypes.SwitchTypeId]?.name ?? fixture.subType
				: fixture.kind === "outlet"
					? ElectricalCatalog.OUTLETS[fixture.subType as ElectricalCatalogTypes.OutletTypeId]?.name ?? fixture.subType
					: fixture.kind === "appliance"
						? ElectricalCatalog.APPLIANCES[fixture.subType as ElectricalCatalogTypes.ApplianceTypeId]?.name ?? fixture.subType
						: ElectricalCatalog.LAMP_BASES[fixture.subType as ElectricalCatalogTypes.LampBaseTypeId]?.name ?? fixture.subType;

	const activePreset = WireColorConventions.getPreset(wireColorConvention);

	// Collect ALL links inside this fixture (legacy coreConnections + internalConnections)
	const links = useMemo<CadWireLink[]>(() => {
		const result: CadWireLink[] = [];
		const seenPairs = new Set<string>();

		const pushLink = (a: string, b: string, kind: CadWireLink["kind"], primaryHex: string, stripeHex: string | undefined, label: string) => {
			const normKey = a < b ? `${a}<->${b}` : `${b}<->${a}`;
			if (seenPairs.has(normKey)) return;
			seenPairs.add(normKey);
			result.push({
				id: normKey,
				from: a,
				to: b,
				kind,
				primaryHex,
				stripeHex,
				label,
			});
		};

		attachedCables.forEach((cable) => {
			for (let c = 0; c < cable.spec.coreCount; c++) {
				const termId = cable.coreConnections[`${fixture.id}:${c}`];
				if (!termId) continue;
				const sw = WireColorConventions.getCoreSwatch(wireColorConvention, cable.spec.coreCount, c);
				pushLink(
					`core:${cable.id}:${c}`,
					`term:${termId}`,
					"core_to_term",
					sw.primaryHex,
					sw.stripeHex,
					`${sw.role} -> ${termId}`,
				);
			}
		});

		for (const ic of fixture.internalConnections ?? []) {
			const isCoreA = ic.from.startsWith("core:");
			const isCoreB = ic.to.startsWith("core:");
			let primaryHex = "#f59e0b";
			let stripeHex: string | undefined;

			const coreToken = isCoreA ? ic.from : isCoreB ? ic.to : null;
			if (coreToken) {
				const [, cabId, idxStr] = coreToken.split(":");
				const cab = attachedCables.find((c) => c.id === cabId);
				if (cab) {
					const sw = WireColorConventions.getCoreSwatch(
						wireColorConvention,
						cab.spec.coreCount,
						Number(idxStr),
					);
					primaryHex = sw.primaryHex;
					stripeHex = sw.stripeHex;
				}
			}

			const kind: CadWireLink["kind"] =
				isCoreA && isCoreB ? "core_splice" : !isCoreA && !isCoreB ? "term_jumper" : "core_to_term";
			pushLink(ic.from, ic.to, kind, primaryHex, stripeHex, `${ic.from} <-> ${ic.to}`);
		}

		return result;
	}, [attachedCables, fixture.id, fixture.internalConnections, wireColorConvention]);

	// Build CAD geometry layout
	const layout = useMemo(() => {
		const cableGroups: CableVisualGroup[] = [];
		const pinMap = new Map<string, CadPin>();

		const connectionCounts = new Map<string, number>();
		for (const l of links) {
			connectionCounts.set(l.from, (connectionCounts.get(l.from) ?? 0) + 1);
			connectionCounts.set(l.to, (connectionCounts.get(l.to) ?? 0) + 1);
		}

		let cursorY = 48;
		attachedCables.forEach((cable, idx) => {
			const otherFixtureId =
				cable.start.fixtureId === fixture.id ? cable.end.fixtureId : cable.start.fixtureId;
			const peerFx = fixtures.find((f) => f.id === otherFixtureId);
			const peerLabel = `${cable.start.fixtureId === fixture.id ? "To" : "From"} ${getFixtureShortName(peerFx)}`;
			const displayName = cable.tag && cable.tag.trim().length > 0 ? cable.tag.trim() : `Cable #${idx + 1}`;
			const accentHex = CABLE_GROUP_ACCENTS[idx % CABLE_GROUP_ACCENTS.length];

			const headerH = 54;
			const coreStep = 40;
			const boxHeight = headerH + cable.spec.coreCount * coreStep + 18;
			const groupPins: CadPin[] = [];

			for (let c = 0; c < cable.spec.coreCount; c++) {
				const sw = WireColorConventions.getCoreSwatch(wireColorConvention, cable.spec.coreCount, c);
				const nodeId = `core:${cable.id}:${c}`;
				const runtime = cable.cores[c];
				const voltageV = CircuitSolver.getNodeVoltage(simResult, fixture.id, nodeId);
				const pin: CadPin = {
					nodeId,
					kind: "core",
					label: `${sw.role} (${sw.label})`,
					subLabel: `${displayName}`,
					x: 376,
					y: cursorY + headerH + 22 + c * coreStep,
					primaryHex: sw.primaryHex,
					stripeHex: sw.stripeHex,
					voltageV,
					currentA: runtime?.currentA ?? 0,
					resistanceOhm: runtime?.resistanceOhm ?? cable.resistancePerCoreOhm,
					cableId: cable.id,
					coreIndex: c,
					connectedCount: connectionCounts.get(nodeId) ?? 0,
				};
				groupPins.push(pin);
				pinMap.set(nodeId, pin);
			}

			cableGroups.push({
				cable,
				index: idx,
				displayName,
				peerLabel,
				accentHex,
				boxY: cursorY,
				boxHeight,
				pins: groupPins,
			});

			cursorY += boxHeight + 24;
		});

		const svgHeight = Math.max(620, cursorY + 40);
		const blockHeight = 360;
		const blockTop = Math.max(60, Math.round((svgHeight - blockHeight) / 2));

		const termPins: CadPin[] = terminals.map((term) => {
			const nodeId = `term:${term.id}`;
			const voltageV = CircuitSolver.getNodeVoltage(simResult, fixture.id, nodeId);
			const tx = Math.round(625 + (term.uiX - 95) * 1.42);
			const ty = Math.round(blockTop + 72 + (term.uiY - 75) * 1.45);
			const pin: CadPin = {
				nodeId,
				kind: "term",
				label: term.label,
				subLabel: term.roleHint.toUpperCase(),
				x: tx,
				y: ty,
				primaryHex:
					term.roleHint === "earth"
						? "#22c55e"
						: term.roleHint === "neutral"
							? "#38bdf8"
							: "#f59e0b",
				voltageV,
				currentA: 0,
				terminalId: term.id,
				connectedCount: connectionCounts.get(nodeId) ?? 0,
			};
			pinMap.set(nodeId, pin);
			return pin;
		});

		return {
			cableGroups,
			termPins,
			pinMap,
			svgWidth: 980,
			svgHeight,
			blockTop,
			blockHeight,
		};
	}, [attachedCables, fixture.id, fixtures, links, simResult, terminals, wireColorConvention]);

	// Determine if ANY node inside this fixture is live (>45V AC)
	const maxFixtureVoltageV = useMemo(() => {
		let maxV = 0;
		for (const p of layout.pinMap.values()) {
			if (p.voltageV > maxV) maxV = p.voltageV;
		}
		return maxV;
	}, [layout.pinMap]);

	const isCircuitLive = maxFixtureVoltageV > 45;

	const toSvgCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
		const svg = svgRef.current;
		if (!svg) return null;
		const rect = svg.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return null;
		return {
			x: ((clientX - rect.left) / rect.width) * layout.svgWidth,
			y: ((clientY - rect.top) / rect.height) * layout.svgHeight,
		};
	};

	const checkLiveShockOnEdit = (nodeA: string, nodeB?: string): boolean => {
		const vA = CircuitSolver.getNodeVoltage(simResult, fixture.id, nodeA);
		const vB = nodeB ? CircuitSolver.getNodeVoltage(simResult, fixture.id, nodeB) : 0;
		const peakV = Math.max(vA, vB);
		if (peakV > 45) {
			onLiveWireShock(
				peakV,
				`You manipulated energized ${peakV.toFixed(0)}V AC conductors inside ${fixtureTitle} without isolating the Main Breaker first!`,
			);
			return true;
		}
		return false;
	};

	const handlePinClick = (pin: CadPin) => {
		if (cadTool === "probe") {
			setProbeReadout({
				nodeId: pin.nodeId,
				label: `${pin.subLabel} · ${pin.label}`,
				voltageV: pin.voltageV,
			});
			onProbeBeep();
			return;
		}

		if (!pendingSourceId) {
			if (checkLiveShockOnEdit(pin.nodeId)) return;
			setPendingSourceId(pin.nodeId);
			return;
		}

		if (pendingSourceId === pin.nodeId) {
			setPendingSourceId(null);
			return;
		}

		if (checkLiveShockOnEdit(pendingSourceId, pin.nodeId)) {
			setPendingSourceId(null);
			return;
		}

		onConnectNodes(pendingSourceId, pin.nodeId);
		setPendingSourceId(null);
	};

	const handlePinHover = (pin: CadPin | null) => {
		setHoveredPinId(pin?.nodeId ?? null);
		if (cadTool === "probe" && pin) {
			setProbeReadout({
				nodeId: pin.nodeId,
				label: `${pin.subLabel} · ${pin.label}`,
				voltageV: pin.voltageV,
			});
		}
	};

	const handleDetachLink = (link: CadWireLink) => {
		if (cadTool === "probe") return;
		if (checkLiveShockOnEdit(link.from, link.to)) return;
		onDisconnectNodes(link.from, link.to);
	};

	// Build clean orthogonal CAD SVG path for a link
	const buildLinkPath = (link: CadWireLink, idx: number): { d: string; wagoDots: Array<{ x: number; y: number }> } | null => {
		const pA = layout.pinMap.get(link.from);
		const pB = layout.pinMap.get(link.to);
		if (!pA || !pB) return null;

		if (link.kind === "core_splice") {
			// Core-to-core splice loops cleanly into left-center Wago bus lanes
			const laneX = 432 + (idx % 8) * 14;
			return {
				d: `M ${pA.x + 12} ${pA.y} L ${laneX} ${pA.y} L ${laneX} ${pB.y} L ${pB.x + 12} ${pB.y}`,
				wagoDots: [
					{ x: laneX, y: (pA.y + pB.y) * 0.5 },
				],
			};
		}

		if (link.kind === "term_jumper") {
			const rightLaneX = Math.max(pA.x, pB.x) + 42 + (idx % 6) * 12;
			return {
				d: `M ${pA.x + 14} ${pA.y} L ${rightLaneX} ${pA.y} L ${rightLaneX} ${pB.y} L ${pB.x + 14} ${pB.y}`,
				wagoDots: [],
			};
		}

		// Core-to-terminal (left-to-right CAD bus lane)
		const leftPin = pA.x <= pB.x ? pA : pB;
		const rightPin = pA.x <= pB.x ? pB : pA;
		const busX = 468 + ((idx * 17) % 165);
		return {
			d: `M ${leftPin.x + 12} ${leftPin.y} L ${busX} ${leftPin.y} L ${busX} ${rightPin.y} L ${rightPin.x - 16} ${rightPin.y}`,
			wagoDots: [],
		};
	};

	const stripePatterns = useMemo(() => {
		const items: Array<{ id: string; primaryHex: string; stripeHex: string }> = [];
		const seen = new Set<string>();
		for (const p of layout.pinMap.values()) {
			if (p.stripeHex) {
				const key = `${p.primaryHex}_${p.stripeHex}`.replace(/#/g, "");
				if (!seen.has(key)) {
					seen.add(key);
					items.push({ id: `stripe_${key}`, primaryHex: p.primaryHex, stripeHex: p.stripeHex });
				}
			}
		}
		return items;
	}, [layout.pinMap]);

	const getStrokePaint = (primaryHex: string, stripeHex?: string): string => {
		if (!stripeHex) return primaryHex;
		const key = `${primaryHex}_${stripeHex}`.replace(/#/g, "");
		return `url(#stripe_${key})`;
	};

	const pendingPin = pendingSourceId ? layout.pinMap.get(pendingSourceId) ?? null : null;

	useEffect(() => {
		const onCadKeyDown = (e: KeyboardEvent) => {
			if (editingTagCableId) return;
			const match = KeybindManager.resolveEvent(e, { groupId: "cad_wiring" });
			if (match) {
				const act = match.binding.action;
				if (act === "cad_tool_wire") {
					e.preventDefault();
					e.stopImmediatePropagation();
					setCadTool("wire");
					return;
				}
				if (act === "cad_tool_probe") {
					e.preventDefault();
					e.stopImmediatePropagation();
					setPendingSourceId(null);
					setCadTool("probe");
					return;
				}
				if (act === "cad_zoom_in") {
					e.preventDefault();
					e.stopImmediatePropagation();
					setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))));
					return;
				}
				if (act === "cad_zoom_out") {
					e.preventDefault();
					e.stopImmediatePropagation();
					setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))));
					return;
				}
				if (act === "cad_cancel_or_close") {
					e.preventDefault();
					e.stopImmediatePropagation();
					if (pendingSourceId) {
						setPendingSourceId(null);
					} else {
						onClose();
					}
					return;
				}
			}
			// Also preserve V/W mnemonic hotkeys inside CAD editor
			if (e.code === "KeyV") {
				setPendingSourceId(null);
				setCadTool("probe");
			} else if (e.code === "KeyW") {
				setCadTool("wire");
			}
		};
		window.addEventListener("keydown", onCadKeyDown, true);
		return () => window.removeEventListener("keydown", onCadKeyDown, true);
	}, [editingTagCableId, pendingSourceId, onClose]);

	return (
		<div
			className="fixed inset-0 z-50 flex flex-col bg-[#080d14] text-stone-100 select-none"
			role="dialog"
			aria-modal="true"
			aria-label="Full-Screen CAD Connection Editor"
		>
			{/* Top CAD Engineering Toolbar */}
			<header className="flex items-center justify-between gap-3 border-b border-slate-700/80 bg-[#0d141f] px-4 py-2.5 shadow-lg">
				<div className="min-w-0">
					<div className="flex items-center gap-2">
						<span className="shrink-0 rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-300">
							CAD
						</span>
						<h2 className="truncate text-sm font-bold tracking-tight text-stone-100">{fixtureTitle}</h2>
						<span className="shrink-0 rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-300">
							{fixture.room}
						</span>
					</div>
					<p className="mt-0.5 truncate text-[11px] text-slate-400">
						{activePreset.summary} · Click any two pins to link or splice
					</p>
				</div>

				{/* Center Mode & Zoom Controls */}
				<div className="flex shrink-0 items-center gap-2">
					<div className="flex rounded-lg border border-slate-700 bg-[#080d14] p-1">
						<button
							type="button"
							data-cad-tool="wire"
							onClick={() => setCadTool("wire")}
							className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
								cadTool === "wire"
									? "bg-amber-500 text-stone-950"
									: "text-slate-300 hover:bg-slate-800"
							}`}
						>
							<Cable className="h-3.5 w-3.5" />
							<span>Wire / Splice [W]</span>
						</button>
						<button
							type="button"
							data-cad-tool="probe"
							onClick={() => {
								setPendingSourceId(null);
								setCadTool("probe");
							}}
							className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
								cadTool === "probe"
									? "bg-sky-400 text-slate-950"
									: "text-slate-300 hover:bg-slate-800"
							}`}
						>
							<Activity className="h-3.5 w-3.5" />
							<span>Voltage Probe [V]</span>
						</button>
					</div>

					<div className="flex items-center rounded-lg border border-slate-700 bg-[#080d14] px-1 py-0.5">
						<button
							type="button"
							onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
							className="rounded p-1.5 text-slate-300 hover:bg-slate-800"
							title="Zoom Out"
						>
							<ZoomOut className="h-3.5 w-3.5" />
						</button>
						<button
							type="button"
							onClick={() => setZoom(1)}
							className="px-2 font-mono text-xs text-slate-300 hover:text-white"
							title="Reset Zoom"
						>
							{Math.round(zoom * 100)}%
						</button>
						<button
							type="button"
							onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
							className="rounded p-1.5 text-slate-300 hover:bg-slate-800"
							title="Zoom In"
						>
							<ZoomIn className="h-3.5 w-3.5" />
						</button>
					</div>

					{pendingSourceId && (
						<button
							type="button"
							onClick={() => setPendingSourceId(null)}
							className="inline-flex items-center gap-1 rounded-lg border border-amber-500/60 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
						>
							<RotateCcw className="h-3.5 w-3.5" />
							<span>Cancel</span>
						</button>
					)}
				</div>

				{/* Right Live Safety Status & Close */}
				<div className="flex shrink-0 items-center gap-2.5">
					{isCircuitLive ? (
						<div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/70 bg-rose-950/90 px-2.5 py-1.5 text-xs font-bold text-rose-200 whitespace-nowrap">
							<Zap className="h-3.5 w-3.5 text-rose-400" />
							<span>LIVE {maxFixtureVoltageV.toFixed(0)}V AC</span>
						</div>
					) : (
						<div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-950/60 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 whitespace-nowrap">
							<ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
							<span>ISOLATED (0V)</span>
						</div>
					)}

					<button
						type="button"
						onClick={onClose}
						className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-bold text-stone-100 hover:bg-slate-700 whitespace-nowrap"
					>
						<X className="h-4 w-4" />
						<span>Done [Esc]</span>
					</button>
				</div>
			</header>

			{/* Main Fullscreen Workspace */}
			<div className="flex min-h-0 flex-1 overflow-hidden">
				{/* Interactive CAD Blueprint Sheet */}
				<div
					className="relative flex-1 overflow-auto bg-[#070b11] p-4"
					onContextMenu={(e) => {
						e.preventDefault();
						setPendingSourceId(null);
					}}
				>
					{attachedCables.length === 0 && (
						<div className="mb-3 flex items-center justify-between rounded-lg border border-amber-500/40 bg-amber-950/35 px-4 py-2.5 text-xs text-amber-200">
							<span>
								No external cables routed to this fixture yet — you can still jump internal terminals or equip Cable Reel [4] outside to run cables.
							</span>
						</div>
					)}

					<div
						className="mx-auto overflow-hidden rounded-xl border border-slate-700/80 shadow-2xl"
						style={{
							width: zoom === 1 ? "100%" : `${Math.round(layout.svgWidth * zoom)}px`,
							maxWidth: zoom === 1 ? `${layout.svgWidth}px` : undefined,
						}}
					>
						<svg
							ref={svgRef}
							viewBox={`0 0 ${layout.svgWidth} ${layout.svgHeight}`}
							className={`block h-auto w-full ${cadTool === "probe" ? "cursor-crosshair" : "cursor-default"}`}
							onMouseMove={(e) => {
								if (pendingSourceId) {
									setCursorSvgPt(toSvgCoords(e.clientX, e.clientY));
								}
							}}
							onClick={(e) => {
								if (e.target === svgRef.current || (e.target as SVGElement).dataset.cadBg === "true") {
									setPendingSourceId(null);
								}
							}}
						>
							<defs>
								<pattern id="cad-grid-minor" width="20" height="20" patternUnits="userSpaceOnUse">
									<path d="M 20 0 L 0 0 0 20" fill="none" stroke="#111d2e" strokeWidth="0.8" />
								</pattern>
								<pattern id="cad-grid-major" width="100" height="100" patternUnits="userSpaceOnUse">
									<rect width="100" height="100" fill="url(#cad-grid-minor)" />
									<path d="M 100 0 L 0 0 0 100" fill="none" stroke="#1b2d47" strokeWidth="1.2" />
								</pattern>
								{stripePatterns.map((sp) => (
									<pattern
										key={sp.id}
										id={sp.id}
										width="12"
										height="12"
										patternTransform="rotate(45 0 0)"
										patternUnits="userSpaceOnUse"
									>
										<rect width="6" height="12" fill={sp.primaryHex} />
										<rect x="6" width="6" height="12" fill={sp.stripeHex} />
									</pattern>
								))}
							</defs>

							{/* Blueprint Engineering Background */}
							<rect width={layout.svgWidth} height={layout.svgHeight} fill="#08101a" data-cad-bg="true" />
							<rect width={layout.svgWidth} height={layout.svgHeight} fill="url(#cad-grid-major)" data-cad-bg="true" />

							{/* Schematic Header Frame Labels */}
							<text x="36" y="26" fill="#527196" fontSize="11" fontFamily="monospace" fontWeight="700">
								CABLE HARNESSES
							</text>
							<text x="415" y="26" fill="#527196" fontSize="11" fontFamily="monospace" fontWeight="700">
								CAD SPLICE &amp; ROUTING BUS
							</text>
							<text x="615" y="26" fill="#527196" fontSize="11" fontFamily="monospace" fontWeight="700">
								FIXTURE CHASSIS &amp; TERMINALS
							</text>

							{/* Left Cable Group Enclosures */}
							{layout.cableGroups.map((grp) => (
								<g key={`grp_${grp.cable.id}`}>
									<rect
										x="36"
										y={grp.boxY}
										width="340"
										height={grp.boxHeight}
										rx="8"
										fill="#0d1724"
										stroke={grp.accentHex}
										strokeOpacity="0.65"
										strokeWidth="1.6"
									/>
									<rect x="36" y={grp.boxY} width="7" height={grp.boxHeight} rx="2" fill={grp.accentHex} />
									<text x="54" y={grp.boxY + 21} fill="#fef3c7" fontSize="13" fontWeight="700">
										{grp.displayName.length > 32 ? `${grp.displayName.slice(0, 31)}…` : grp.displayName}
									</text>
									<text x="54" y={grp.boxY + 38} fill="#94a3b8" fontSize="10.5" fontFamily="monospace">
										{grp.peerLabel} · {grp.cable.lengthMeters.toFixed(1)}m
									</text>
								</g>
							))}

							{/* Right Fixture Terminal Chassis */}
							<rect
								x="565"
								y={layout.blockTop}
								width="380"
								height={layout.blockHeight}
								rx="12"
								fill="#111b2a"
								stroke="#3b5375"
								strokeWidth="2"
							/>
							<rect
								x="565"
								y={layout.blockTop}
								width="380"
								height="34"
								rx="12"
								fill="#18273c"
							/>
							<text
								x="755"
								y={layout.blockTop + 22}
								textAnchor="middle"
								fill="#bae6fd"
								fontSize="12"
								fontFamily="monospace"
								fontWeight="700"
							>
								TERMINAL BLOCK · {fixture.id.toUpperCase()}
							</text>

							{/* Switch / Lamp Internal Schematic Hint */}
							{fixture.kind === "lamp" && (
								<g opacity="0.45">
									<circle cx="755" cy={layout.blockTop + 190} r="28" fill="none" stroke="#facc15" strokeWidth="1.6" strokeDasharray="4 4" />
									<line x1="736" y1={layout.blockTop + 171} x2="774" y2={layout.blockTop + 209} stroke="#facc15" strokeWidth="1.6" />
									<line x1="774" y1={layout.blockTop + 171} x2="736" y2={layout.blockTop + 209} stroke="#facc15" strokeWidth="1.6" />
								</g>
							)}
							{fixture.kind === "switch" && (
								<text
									x="755"
									y={layout.blockTop + layout.blockHeight - 16}
									textAnchor="middle"
									fill="#64748b"
									fontSize="10.5"
									fontFamily="monospace"
								>
									MECHANICAL SWITCH CONTACTS INSIDE HOUSING
								</text>
							)}
							{fixture.kind === "outlet" && (
								<text
									x="755"
									y={layout.blockTop + layout.blockHeight - 16}
									textAnchor="middle"
									fill="#64748b"
									fontSize="10.5"
									fontFamily="monospace"
								>
									230V SCHUKO RECEPTACLE · PE BONDED TO EARTH CLIPS
								</text>
							)}
							{fixture.kind === "appliance" && (
								<text
									x="755"
									y={layout.blockTop + layout.blockHeight - 16}
									textAnchor="middle"
									fill="#f59e0b"
									fontSize="10.5"
									fontFamily="monospace"
								>
									HIGH-LOAD RESISTIVE ELEMENT · METAL CHASSIS REQUIRES PE EARTH
								</text>
							)}

							{/* Orthogonal CAD Wires (All Connections) */}
							{links.map((link, idx) => {
								const geom = buildLinkPath(link, idx);
								if (!geom) return null;
								const isHovered = hoveredWireId === link.id;
								const strokePaint = getStrokePaint(link.primaryHex, link.stripeHex);
								return (
									<g
										key={link.id}
										className={cadTool === "wire" ? "cursor-pointer" : "cursor-default"}
										onMouseEnter={() => setHoveredWireId(link.id)}
										onMouseLeave={() => setHoveredWireId(null)}
										onClick={() => handleDetachLink(link)}
									>
										<path
											d={geom.d}
											fill="none"
											stroke="#05080d"
											strokeWidth={isHovered ? "10" : "7.5"}
											strokeLinejoin="round"
											strokeLinecap="round"
										/>
										<path
											d={geom.d}
											fill="none"
											stroke={isHovered ? "#f43f5e" : strokePaint}
											strokeWidth={isHovered ? "5" : "4.2"}
											strokeLinejoin="round"
											strokeLinecap="round"
										/>
										{geom.wagoDots.map((dot, dIdx) => (
											<g key={`wago_${link.id}_${dIdx}`}>
												<circle cx={dot.x} cy={dot.y} r="7" fill="#f59e0b" stroke="#0f172a" strokeWidth="2" />
												<rect x={dot.x - 18} y={dot.y - 20} width="36" height="14" rx="3" fill="#1e293b" stroke="#f59e0b" strokeWidth="1" />
												<text x={dot.x} y={dot.y - 10} textAnchor="middle" fill="#fde68a" fontSize="8.5" fontFamily="monospace" fontWeight="700">
													SPLICE
												</text>
											</g>
										))}
										{/* Wide transparent hit path for easy clicking */}
										<path
											d={geom.d}
											fill="none"
											stroke="transparent"
											strokeWidth="16"
										/>
									</g>
								);
							})}

							{/* Interactive Rubber-Band CAD Wire Preview */}
							{cadTool === "wire" && pendingPin && cursorSvgPt && (
								<path
									d={`M ${pendingPin.x} ${pendingPin.y} L ${(pendingPin.x + cursorSvgPt.x) * 0.5} ${pendingPin.y} L ${(pendingPin.x + cursorSvgPt.x) * 0.5} ${cursorSvgPt.y} L ${cursorSvgPt.x} ${cursorSvgPt.y}`}
									fill="none"
									stroke="#facc15"
									strokeWidth="3"
									strokeDasharray="7 5"
									pointerEvents="none"
								/>
							)}

							{/* Core Pins inside Cable Groups */}
							{layout.cableGroups.flatMap((grp) =>
								grp.pins.map((pin) => {
									const isPending = pendingSourceId === pin.nodeId;
									const isHover = hoveredPinId === pin.nodeId;
									const isConnected = pin.connectedCount > 0;
									const fillPaint = getStrokePaint(pin.primaryHex, pin.stripeHex);
									return (
										<g
											key={pin.nodeId}
											data-cad-pin={pin.nodeId}
											className="cursor-pointer"
											onMouseEnter={() => handlePinHover(pin)}
											onMouseLeave={() => handlePinHover(null)}
											onClick={() => handlePinClick(pin)}
										>
											{/* Insulation sleeve bar inside cable block */}
											<rect
												x="56"
												y={pin.y - 7}
												width="64"
												height="14"
												rx="3"
												fill={fillPaint}
												stroke="#0f172a"
												strokeWidth="1"
											/>
											<text x="128" y={pin.y + 4} fill="#e2e8f0" fontSize="11.5" fontFamily="monospace" fontWeight="600">
												{pin.label}
											</text>
											<circle
												cx={pin.x}
												cy={pin.y}
												r={isPending || isHover ? 12.5 : 10.5}
												fill={isConnected ? "#14532d" : "#7f1d1d"}
												stroke={
													isPending
														? "#facc15"
														: isHover
															? "#38bdf8"
															: isConnected
																? "#4ade80"
																: "#f87171"
												}
												strokeWidth={isPending || isHover ? 3 : 2}
											/>
											<circle cx={pin.x} cy={pin.y} r="4.5" fill={fillPaint} />
											{cadTool === "probe" && isHover && (
												<text
													x={pin.x - 18}
													y={pin.y - 14}
													textAnchor="end"
													fill={pin.voltageV > 45 ? "#fda4af" : "#6ee7b7"}
													fontSize="11"
													fontFamily="monospace"
													fontWeight="700"
												>
													{pin.voltageV.toFixed(1)}V
												</text>
											)}
										</g>
									);
								}),
							)}

							{/* Terminal Screw Pins inside Fixture Terminal Chassis */}
							{layout.termPins.map((pin) => {
								const isPending = pendingSourceId === pin.nodeId;
								const isHover = hoveredPinId === pin.nodeId;
								const isConnected = pin.connectedCount > 0;
								return (
									<g
										key={pin.nodeId}
										data-cad-pin={pin.nodeId}
										className="cursor-pointer"
										onMouseEnter={() => handlePinHover(pin)}
										onMouseLeave={() => handlePinHover(null)}
										onClick={() => handlePinClick(pin)}
									>
										<circle
											cx={pin.x}
											cy={pin.y}
											r={isPending || isHover ? 20 : 17}
											fill={isConnected ? "#14532d" : "#7f1d1d"}
											stroke={
												isPending
													? "#facc15"
													: isHover
														? "#38bdf8"
														: isConnected
															? "#4ade80"
															: "#f87171"
											}
											strokeWidth={isPending || isHover ? 3.2 : 2.2}
										/>
										<circle cx={pin.x} cy={pin.y} r="7" fill="#d97706" stroke="#451a03" strokeWidth="1.2" />
										<line x1={pin.x - 4} y1={pin.y - 4} x2={pin.x + 4} y2={pin.y + 4} stroke="#451a03" strokeWidth="1.6" />
										<text
											x={pin.x}
											y={pin.y + 33}
											textAnchor="middle"
											fill="#f1f5f9"
											fontSize="12"
											fontFamily="monospace"
											fontWeight="700"
										>
											{pin.label}
										</text>
										{cadTool === "probe" && isHover && (
											<text
												x={pin.x}
												y={pin.y - 24}
												textAnchor="middle"
												fill={pin.voltageV > 45 ? "#fda4af" : "#6ee7b7"}
												fontSize="11.5"
												fontFamily="monospace"
												fontWeight="700"
											>
												{pin.voltageV.toFixed(1)}V AC
											</text>
										)}
									</g>
								);
							})}
						</svg>
					</div>
				</div>

				{/* Right CAD Inspector: Digital Voltage Probe + Grouped Cables + Active Splices */}
				<aside className="flex w-96 shrink-0 flex-col gap-3 overflow-y-auto border-l border-slate-700/80 bg-[#0d141f] p-4">
					{/* Digital Multimeter Probe Panel */}
					<div className="rounded-xl border border-slate-700 bg-[#080d14] p-3.5">
						<div className="flex items-center justify-between">
							<span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
								CAD Voltage Probe Readout
							</span>
							{cadTool !== "probe" && (
								<button
									type="button"
									onClick={() => setCadTool("probe")}
									className="text-[11px] font-semibold text-sky-300 underline hover:text-sky-200"
								>
									Enable Probe [V]
								</button>
							)}
						</div>
						{probeReadout ? (
							<div className="mt-2 flex items-baseline justify-between rounded-lg border border-slate-800 bg-[#0d1624] px-3 py-2.5">
								<div className="min-w-0 pr-2">
									<div className="truncate text-xs font-semibold text-stone-200">
										{probeReadout.label}
									</div>
									<div className="font-mono text-[10px] text-slate-400">
										{probeReadout.voltageV > 45 ? "HAZARDOUS POTENTIAL" : "ZERO POTENTIAL"}
									</div>
								</div>
								<div
									data-testid="cad-probe-voltage"
									className={`font-mono text-lg font-extrabold tabular-nums ${
										probeReadout.voltageV > 45 ? "text-rose-400" : "text-emerald-400"
									}`}
								>
									{probeReadout.voltageV.toFixed(1)} V
								</div>
							</div>
						) : (
							<p className="mt-2 text-xs text-slate-400">
								{cadTool === "probe"
									? "Click or hover any core or screw terminal on the schematic to measure AC voltage to earth."
									: "Switch to Voltage Probe [V] to safely inspect live terminals without getting shocked."}
							</p>
						)}
					</div>

					{/* Active Schematic Connections List */}
					<div className="rounded-xl border border-slate-700 bg-[#080d14] p-3.5">
						<div className="flex items-center justify-between">
							<h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
								Active Schematic Links ({links.length})
							</h3>
						</div>
						<div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
							{links.length === 0 ? (
								<p className="text-xs text-slate-500">No internal links wired yet.</p>
							) : (
								links.map((link) => (
									<div
										key={`item_${link.id}`}
										className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-[#0e1622] px-2.5 py-1.5 text-xs"
									>
										<div className="flex min-w-0 items-center gap-2">
											<span
												className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
												style={
													link.stripeHex
														? {
																backgroundImage: `repeating-linear-gradient(45deg, ${link.primaryHex}, ${link.primaryHex} 3px, ${link.stripeHex} 3px, ${link.stripeHex} 6px)`,
															}
														: { backgroundColor: link.primaryHex }
												}
											/>
											<span className="truncate font-mono text-[11px] text-slate-200">
												{link.kind === "core_splice" ? "[SPLICE] " : link.kind === "term_jumper" ? "[JUMPER] " : ""}
												{link.label}
											</span>
										</div>
										<button
											type="button"
											onClick={() => handleDetachLink(link)}
											className="rounded border border-slate-700 p-1 text-slate-300 hover:border-rose-500/60 hover:bg-rose-950/60 hover:text-rose-200"
											title="Detach connection"
										>
											<Unlink className="h-3 w-3" />
										</button>
									</div>
								))
							)}
						</div>
					</div>

					{/* Cable Groups & Tagging / Core Telemetry */}
					<div className="flex-1 rounded-xl border border-slate-700 bg-[#080d14] p-3.5">
						<h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
							Grouped Cables &amp; Cores
						</h3>
						<div className="mt-2.5 space-y-2.5">
							{layout.cableGroups.map((grp) => {
								const isEditing = editingTagCableId === grp.cable.id;
								return (
									<div
										key={`card_${grp.cable.id}`}
										className="overflow-hidden rounded-lg border border-slate-700/80 bg-[#0d1521]"
									>
										<div
											className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-2"
											style={{ borderLeft: `4px solid ${grp.accentHex}` }}
										>
											<div className="min-w-0 flex-1">
												{isEditing ? (
													<form
														className="flex items-center gap-1.5"
														onSubmit={(e) => {
															e.preventDefault();
															onUpdateCableTag(grp.cable.id, tagDraft);
															setEditingTagCableId(null);
														}}
													>
														<input
															type="text"
															value={tagDraft}
															onChange={(e) => setTagDraft(e.target.value)}
															placeholder="Cable label..."
															autoFocus
															maxLength={32}
															className="w-full rounded border border-amber-500/60 bg-[#070b11] px-2 py-0.5 text-xs text-stone-100 outline-none"
														/>
														<button
															type="submit"
															className="rounded bg-amber-500 p-1 text-stone-950 hover:bg-amber-400"
															title="Save tag"
														>
															<Check className="h-3 w-3" />
														</button>
													</form>
												) : (
													<div className="flex items-center gap-1.5">
														<Tag className="h-3.5 w-3.5 shrink-0" style={{ color: grp.accentHex }} />
														<span className="truncate text-xs font-bold text-stone-100">
															{grp.displayName}
														</span>
													</div>
												)}
												<div className="mt-0.5 truncate text-[10.5px] text-slate-400">
													{grp.peerLabel} · {grp.cable.spec.name}
												</div>
											</div>
											{!isEditing && (
												<button
													type="button"
													onClick={() => {
														setEditingTagCableId(grp.cable.id);
														setTagDraft(grp.cable.tag ?? "");
													}}
													className="rounded border border-slate-700 bg-slate-800/80 p-1 text-slate-300 hover:bg-slate-700"
													title="Edit cable label"
												>
													<Pencil className="h-3 w-3" />
												</button>
											)}
										</div>

										<div className="space-y-1 p-2">
											{grp.pins.map((pin) => (
												<button
													key={`aside_${pin.nodeId}`}
													type="button"
													onClick={() => handlePinClick(pin)}
													className={`flex w-full items-center justify-between rounded border px-2 py-1 text-left text-xs transition-colors ${
														pendingSourceId === pin.nodeId
															? "border-amber-400 bg-amber-500/15"
															: "border-slate-800 bg-[#0a1019] hover:border-slate-600"
													}`}
												>
													<div className="flex items-center gap-2 min-w-0">
														{pin.connectedCount > 0 ? (
															<CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
														) : (
															<AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
														)}
														<span
															className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
															style={
																pin.stripeHex
																	? {
																			backgroundImage: `repeating-linear-gradient(45deg, ${pin.primaryHex}, ${pin.primaryHex} 3px, ${pin.stripeHex} 3px, ${pin.stripeHex} 6px)`,
																		}
																	: { backgroundColor: pin.primaryHex }
															}
														/>
														<span className="truncate font-medium text-stone-200">{pin.label}</span>
													</div>
													<span className="ml-2 shrink-0 font-mono text-[10px] text-slate-400">
														{pin.currentA.toFixed(2)}A · {(pin.resistanceOhm ?? 0).toFixed(2)}Ω
													</span>
												</button>
											))}
										</div>
									</div>
								);
							})}
						</div>
					</div>
				</aside>
			</div>
		</div>
	);
};
