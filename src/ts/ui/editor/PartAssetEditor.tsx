import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { ElectricalCatalog } from "../../simulation/ElectricalCatalog";
import { ElectricalCatalogTypes } from "../../simulation/ElectricalCatalogTypes";
import { PartCatalogLoaderTypes } from "../../simulation/PartCatalogLoaderTypes";
import { DeveloperContentStore } from "../../simulation/DeveloperContentStore";
import { GraphicsSettings } from "../../simulation/GraphicsSettings";
import { HouseMaterials, HouseMaterialPalette } from "../../world/HouseMaterials";
import { FixtureMeshes, FixtureVisualHandle } from "../../world/FixtureMeshes";
import { PartSubpartUtils } from "../../simulation/PartSubpartUtils";
import { Copy, Download, Lightbulb, Plus, Save, Trash2 } from "lucide-react";

export interface PartAssetEditorProps {
	onPartSaved: (partId: string) => void;
}

interface PartEntryChoice {
	id: string;
	kind: "switch" | "lamp_base" | "outlet" | "appliance";
	label: string;
}

const PART_MATERIALS = [
	"plasticCheap",
	"brassPolished",
	"goldExquisite",
	"ironRustic",
	"steelBrushed",
	"copperTerminal",
	"frostedDome",
	"trimWood",
];

function listEditableParts(): PartEntryChoice[] {
	const out: PartEntryChoice[] = [];
	Object.values(ElectricalCatalog.SWITCHES).forEach((s) =>
		out.push({ id: s.id, kind: "switch", label: `[Switch] ${s.name}` }),
	);
	Object.values(ElectricalCatalog.LAMP_BASES).forEach((l) =>
		out.push({ id: l.id, kind: "lamp_base", label: `[Lamp] ${l.name}` }),
	);
	Object.values(ElectricalCatalog.OUTLETS).forEach((o) =>
		out.push({ id: o.id, kind: "outlet", label: `[Outlet] ${o.name}` }),
	);
	Object.values(ElectricalCatalog.APPLIANCES).forEach((a) =>
		out.push({ id: a.id, kind: "appliance", label: `[Appliance] ${a.name}` }),
	);
	return out;
}

function loadPartPair(
	kind: PartEntryChoice["kind"],
	id: string,
): {
	meta: PartCatalogLoaderTypes.PartMetadataFile;
	geo: PartCatalogLoaderTypes.FixtureGeometryDefinition;
} {
	const reg = ElectricalCatalog.PART_REGISTRY;
	if (kind === "switch" && reg.switches[id]) {
		const s = reg.switches[id];
		return {
			meta: {
				id: s.id,
				kind: "switch",
				name: s.name,
				codeName: s.codeName,
				description: s.description,
				price: s.price,
				lidName: s.lidName,
				hasRightRocker: s.hasRightRocker,
				terminals: structuredClone(s.terminals),
				geometryFile: `${s.id}_geometry.json`,
			},
			geo: structuredClone(
				reg.switchGeometries[id] ?? {
					hitboxSize: [0.22, 0.22, 0.14],
					terminalPostMode: "busbar",
					elements: [],
					subparts: [],
				},
			),
		};
	}
	if (kind === "outlet" && reg.outlets[id]) {
		const o = reg.outlets[id];
		return {
			meta: {
				id: o.id,
				kind: "outlet",
				name: o.name,
				codeName: o.codeName,
				description: o.description,
				price: o.price,
				lidName: o.lidName,
				ratedAmps: o.ratedAmps,
				isConductiveChassis: o.isConductiveChassis,
				terminals: structuredClone(o.terminals),
				geometryFile: `${o.id}_geometry.json`,
			},
			geo: structuredClone(
				reg.outletGeometries[id] ?? {
					hitboxSize: [0.22, 0.22, 0.14],
					terminalPostMode: "busbar",
					elements: [],
					subparts: [],
				},
			),
		};
	}
	if (kind === "appliance" && reg.appliances[id]) {
		const a = reg.appliances[id];
		return {
			meta: {
				id: a.id,
				kind: "appliance",
				name: a.name,
				codeName: a.codeName,
				description: a.description,
				price: a.price,
				lidName: a.lidName,
				watts: a.watts,
				ratedAmps: a.ratedAmps,
				isConductiveChassis: a.isConductiveChassis,
				hasRockerSwitch: a.hasRockerSwitch,
				terminals: structuredClone(a.terminals),
				geometryFile: `${a.id}_geometry.json`,
			},
			geo: structuredClone(
				reg.applianceGeometries[id] ?? {
					hitboxSize: [0.6, 0.6, 0.26],
					terminalPostMode: "linear",
					elements: [],
					subparts: [],
				},
			),
		};
	}

	const l = reg.lampBases[id] ?? Object.values(reg.lampBases)[0];
	return {
		meta: {
			id: l.id,
			kind: "lamp_base",
			name: l.name,
			description: l.description,
			price: l.price,
			lidName: l.lidName,
			isConductiveChassis: l.isConductiveChassis,
			mountSurface: l.mountSurface,
			terminals: structuredClone(l.terminals),
			geometryFile: `${l.id}_geometry.json`,
		},
		geo: structuredClone(
			reg.lampBaseGeometries[l.id] ?? {
				hitboxSize: [0.26, 0.26, 0.28],
				terminalPostMode: "ring",
				elements: [],
				subparts: [],
			},
		),
	};
}

function clampN(v: number, fallback = 0): number {
	return Number.isFinite(v) ? Number(v.toFixed(3)) : fallback;
}

export const PartAssetEditor: React.FC<PartAssetEditorProps> = ({ onPartSaved }) => {
	const [choices, setChoices] = useState<PartEntryChoice[]>(() => listEditableParts());
	const initialChoice = choices[0] ?? { id: "fixed_brass", kind: "lamp_base" as const, label: "" };
	const initialPair = loadPartPair(initialChoice.kind, initialChoice.id);

	const [selectedChoiceKey, setSelectedChoiceKey] = useState<string>(
		`${initialChoice.kind}:${initialChoice.id}`,
	);
	const [meta, setMeta] = useState<PartCatalogLoaderTypes.PartMetadataFile>(initialPair.meta);
	const [geo, setGeo] = useState<PartCatalogLoaderTypes.FixtureGeometryDefinition>(initialPair.geo);

	const [inspectorTab, setInspectorTab] = useState<"meta" | "elements" | "subparts">("subparts");
	const [selectedElementIdx, setSelectedElementIdx] = useState<number>(0);
	const [selectedSubpartIdx, setSelectedSubpartIdx] = useState<number>(0);
	const [testVoltageV, setTestVoltageV] = useState<number>(230);
	const [testSwitchOn, setTestSwitchOn] = useState<boolean>(true);
	const [testCoverOpen, setTestCoverOpen] = useState<boolean>(false);
	const [statusMsg, setStatusMsg] = useState<string>("Previewing live modular part + subparts.");
	const [exportJson, setExportJson] = useState<string | null>(null);

	const hostRef = useRef<HTMLDivElement | null>(null);
	const threeRef = useRef<{
		renderer: THREE.WebGLRenderer;
		scene: THREE.Scene;
		camera: THREE.PerspectiveCamera;
		orbit: OrbitControls;
		transform: TransformControls;
		palette: HouseMaterialPalette;
		partRoot: THREE.Group;
		handle: FixtureVisualHandle | null;
	} | null>(null);

	const inspectorTabRef = useRef(inspectorTab);
	inspectorTabRef.current = inspectorTab;

	const selectPartFromKey = useCallback((key: string) => {
		const [kindStr, ...rest] = key.split(":");
		const kind = kindStr as PartEntryChoice["kind"];
		const id = rest.join(":");
		const pair = loadPartPair(kind, id);
		setSelectedChoiceKey(key);
		setMeta(pair.meta);
		setGeo(pair.geo);
		setSelectedElementIdx(0);
		setSelectedSubpartIdx(0);
		setStatusMsg(`Loaded part "${pair.meta.name}" (${pair.meta.id}).`);
	}, []);

	// Initialize Part Studio Viewport
	useEffect(() => {
		const host = hostRef.current;
		if (!host) return;

		const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
		const w = host.clientWidth || 640;
		const h = Math.max(320, host.clientHeight || 480);
		renderer.setSize(w, h);
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		host.appendChild(renderer.domElement);

		const scene = new THREE.Scene();
		scene.background = new THREE.Color(0x0c1118);

		const camera = new THREE.PerspectiveCamera(45, w / h, 0.02, 40);
		camera.position.set(0.45, 0.35, 0.72);

		const orbit = new OrbitControls(camera, renderer.domElement);
		orbit.enableDamping = true;
		orbit.target.set(0, 0, 0.08);
		orbit.update();

		const transform = new TransformControls(camera, renderer.domElement);
		transform.setSize(0.65);
		scene.add(transform.getHelper());

		const hemi = new THREE.HemisphereLight(0xcbe0ff, 0x26211c, 0.85);
		scene.add(hemi);
		const key = new THREE.DirectionalLight(0xfff4df, 1.15);
		key.position.set(2.5, 3.5, 3.0);
		scene.add(key);

		// Studio turntable backing wall disc
		const wallBack = new THREE.Mesh(
			new THREE.BoxGeometry(1.1, 1.1, 0.04),
			new THREE.MeshStandardMaterial({ color: 0x242a34, roughness: 0.85 }),
		);
		wallBack.position.set(0, 0, -0.025);
		wallBack.receiveShadow = true;
		scene.add(wallBack);

		const grid = new THREE.GridHelper(2, 16, 0x3b4859, 0x1d2530);
		grid.position.y = -0.45;
		scene.add(grid);

		const palette = HouseMaterials.create(renderer, false);
		const partRoot = new THREE.Group();
		scene.add(partRoot);

		const state = {
			renderer,
			scene,
			camera,
			orbit,
			transform,
			palette,
			partRoot,
			handle: null as FixtureVisualHandle | null,
		};
		threeRef.current = state;

		transform.addEventListener("dragging-changed", (ev) => {
			orbit.enabled = !ev.value;
		});

		transform.addEventListener("objectChange", () => {
			const attached = transform.object;
			if (!attached) return;
			const elIdx = attached.userData.partElIndex as number | undefined;
			if (elIdx !== undefined) {
				setGeo((prev) => {
					const next = structuredClone(prev);
					const el = next.elements[elIdx];
					if (el) {
						el.pos = [
							clampN(attached.position.x),
							clampN(attached.position.y),
							clampN(attached.position.z),
						];
					}
					return next;
				});
			}
		});

		const onResize = () => {
			if (!host) return;
			const rw = host.clientWidth || 640;
			const rh = Math.max(320, host.clientHeight || 480);
			camera.aspect = rw / rh;
			camera.updateProjectionMatrix();
			renderer.setSize(rw, rh);
		};
		window.addEventListener("resize", onResize);

		let rafId = 0;
		const tick = () => {
			rafId = window.requestAnimationFrame(tick);
			orbit.update();
			renderer.render(scene, camera);
		};
		tick();

		return () => {
			window.cancelAnimationFrame(rafId);
			window.removeEventListener("resize", onResize);
			transform.dispose();
			orbit.dispose();
			for (const d of palette.disposables) {
				d.dispose();
			}
			renderer.dispose();
			if (renderer.domElement.parentElement === host) {
				host.removeChild(renderer.domElement);
			}
			threeRef.current = null;
		};
	}, []);

	// Rebuild part preview when metadata, geometry, or test signals change
	useEffect(() => {
		const ctx = threeRef.current;
		if (!ctx) return;

		ctx.transform.detach();
		while (ctx.partRoot.children.length > 0) {
			ctx.partRoot.remove(ctx.partRoot.children[0]);
		}

		const mappedKind: ElectricalCatalogTypes.PlacedFixture["kind"] =
			meta.kind === "lamp_base"
				? "lamp"
				: meta.kind === "switch" || meta.kind === "outlet" || meta.kind === "appliance"
					? meta.kind
					: "lamp";

		const previewFixture: ElectricalCatalogTypes.PlacedFixture = {
			id: "preview_fixture",
			kind: mappedKind,
			subType: meta.id,
			room: "vestibule",
			position: { x: 0, y: 0, z: 0 },
			normal: { x: 0, y: 0, z: 1 },
			coverRemoved: testCoverOpen,
			leftRockerOn: testSwitchOn,
			rightRockerOn: false,
			installedBulb:
				mappedKind === "lamp"
					? { bulbType: "incandescent_60", wear: 0, burnedOut: false, warmupProgress: 1 }
					: null,
			exploded: false,
			charred: false,
		};

		const handle = FixtureMeshes.buildFixture(previewFixture, ctx.palette, true, geo);
		ctx.handle = handle;
		ctx.partRoot.add(handle.group);

		// Compute dimming brightness from subpart emitter or test slider
		const dimFactor = PartSubpartUtils.computeSignalDimFactor(testVoltageV, 230, 85);
		const activeBrightness = testSwitchOn ? dimFactor : 0;

		FixtureMeshes.syncFixtureVisuals(
			handle,
			previewFixture,
			{
				voltageV: testSwitchOn ? testVoltageV : 0,
				currentA: testSwitchOn ? (meta.watts ?? 60) / 230 : 0,
				brightness: activeBrightness,
				heatingActive: testSwitchOn && testVoltageV >= 150,
			},
			false,
			GraphicsSettings.fromPreset("high"),
			false,
			true,
		);

		// Attach transform gizmo to selected element when editing elements
		if (inspectorTab === "elements") {
			const matchMesh = handle.partMeshes.find(
				(m) => m.userData.partElIndex === selectedElementIdx,
			);
			if (matchMesh) {
				ctx.transform.attach(matchMesh);
			}
		}
	}, [meta, geo, inspectorTab, selectedElementIdx, testVoltageV, testSwitchOn, testCoverOpen]);

	const handleCloneAsNew = () => {
		const slug = `${meta.id}_custom_${Date.now().toString(36).slice(-4)}`;
		setMeta((prev) => ({
			...prev,
			id: slug,
			name: `${prev.name} Custom`,
			geometryFile: `${slug}_geometry.json`,
			isCustom: true,
		}));
		setStatusMsg(`Cloned as new part ID "${slug}". Edit and click Save Part to add to catalog!`);
	};

	const handleSavePart = () => {
		const cleanId = meta.id.trim().replace(/\s+/g, "_") || `custom_part_${Date.now().toString(36).slice(-4)}`;
		const finalMeta: PartCatalogLoaderTypes.PartMetadataFile = {
			...meta,
			id: cleanId,
			geometryFile: `${cleanId}_geometry.json`,
			isCustom: true,
		};
		DeveloperContentStore.saveCustomPart(finalMeta, geo);
		ElectricalCatalog.reloadRegistry();
		const updatedChoices = listEditableParts();
		setChoices(updatedChoices);
		setSelectedChoiceKey(`${finalMeta.kind}:${finalMeta.id}`);
		setMeta(finalMeta);
		onPartSaved(cleanId);
		setStatusMsg(`Saved part "${finalMeta.name}" (${finalMeta.id}) and reloaded catalog!`);
	};

	const handleAddElement = (shape: PartCatalogLoaderTypes.GeometryShapeKind) => {
		const newEl: PartCatalogLoaderTypes.PartGeometryElement = {
			id: `el_${Date.now().toString(36).slice(-4)}`,
			role: "base",
			shape,
			material: "brassPolished",
			pos: [0, 0, 0.04],
			size: shape === "box" ? [0.1, 0.1, 0.03] : undefined,
			radiusTop: shape === "cylinder" ? 0.04 : undefined,
			radiusBottom: shape === "cylinder" ? 0.04 : undefined,
			height: shape === "cylinder" ? 0.04 : undefined,
			radius: shape === "dome" || shape === "torus" ? 0.08 : undefined,
		};
		setGeo((prev) => {
			const nextEls = [...prev.elements, newEl];
			setSelectedElementIdx(nextEls.length - 1);
			return { ...prev, elements: nextEls };
		});
		setInspectorTab("elements");
	};

	const handleAddSubpart = (template: PartCatalogLoaderTypes.SubpartTemplateKind) => {
		const node: PartCatalogLoaderTypes.PartSubpartNode =
			template === "light_source"
				? {
						id: `light_${Date.now().toString(36).slice(-4)}`,
						type: "subpart",
						template: "light_source",
						pos: [0, 0, 0.12],
						signalBindingIn: "voltage",
						templateArgs: {
							lightType: "point",
							watts: 60,
							ratedVoltage: 230,
							dimThresholdV: 85,
							intensity: 3.4,
							distance: 11,
							color: "#ffcf86",
							useInstalledBulb: meta.kind === "lamp_base",
							castShadow: true,
							flareEnabled: true,
							flareSize: 0.34,
						},
					}
				: template === "rocker_switch"
					? {
							id: `rocker_${Date.now().toString(36).slice(-4)}`,
							type: "subpart",
							template: "rocker_switch",
							role: "cover",
							pos: [0, 0, 0.03],
							signalBindingOut: "is_on",
							templateArgs: {
								color: "#f2eee6",
								bezelColor: "#262b34",
								size: [0.056, 0.068, 0.02],
								rockerIndex: 0,
							},
						}
					: {
							id: `ind_${Date.now().toString(36).slice(-4)}`,
							type: "subpart",
							template: "indicator_bulb",
							pos: [0, 0.04, 0.035],
							signalBindingIn: "is_on",
							templateArgs: {
								offColor: "#402016",
								onColor: "#ff6622",
								radius: 0.014,
								thresholdV: 110,
							},
						};

		setGeo((prev) => {
			const nextSubs = [...(prev.subparts ?? []), node];
			setSelectedSubpartIdx(nextSubs.length - 1);
			return { ...prev, subparts: nextSubs };
		});
		setInspectorTab("subparts");
	};

	const currentElement = geo.elements[selectedElementIdx] ?? null;
	const currentSubpart = (geo.subparts ?? [])[selectedSubpartIdx] ?? null;

	return (
		<div className="flex h-full min-h-0 flex-col gap-3">
			{/* Top Toolbar */}
			<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-700 bg-[#10141b] px-3 py-2">
				<div className="flex flex-wrap items-center gap-2">
					<select
						data-testid="part-editor-select"
						value={selectedChoiceKey}
						onChange={(e) => selectPartFromKey(e.target.value)}
						className="rounded border border-stone-600 bg-stone-900 px-2.5 py-1.5 text-xs font-semibold text-stone-100"
					>
						{choices.map((c) => (
							<option key={`${c.kind}:${c.id}`} value={`${c.kind}:${c.id}`}>
								{c.label}
							</option>
						))}
					</select>

					<button
						type="button"
						data-testid="btn-clone-part"
						onClick={handleCloneAsNew}
						className="inline-flex items-center gap-1 rounded border border-sky-500/50 bg-sky-950/70 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-900"
					>
						<Copy className="h-3.5 w-3.5" />
						<span>Clone as New</span>
					</button>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<button
						type="button"
						data-testid="btn-save-part"
						onClick={handleSavePart}
						className="inline-flex items-center gap-1 rounded bg-amber-500 px-3 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
					>
						<Save className="h-3.5 w-3.5" />
						<span>Save Custom Part</span>
					</button>
					<button
						type="button"
						onClick={() => setExportJson(JSON.stringify({ meta, geometry: geo }, null, "\t"))}
						className="inline-flex items-center gap-1 rounded border border-stone-600 bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
					>
						<Download className="h-3.5 w-3.5" />
						<span>JSON</span>
					</button>
				</div>
			</div>

			{/* Main Workbench Grid */}
			<div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
				{/* Left 3D Preview + Signal Bus Simulation Bar */}
				<div className="flex min-h-[340px] flex-col gap-2 lg:col-span-7">
					<div className="relative flex-1 overflow-hidden rounded-lg border border-stone-700 bg-[#0c1118]">
						<div ref={hostRef} className="h-full w-full" />
						<div className="pointer-events-none absolute bottom-2 left-2 rounded border border-stone-700 bg-black/75 px-2.5 py-1 text-[11px] text-stone-300">
							{statusMsg}
						</div>
					</div>

					{/* Live Signal Bus & Dimming Test Bench */}
					<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-700 bg-[#10141b] px-3 py-2 text-xs">
						<label className="flex flex-1 items-center gap-2 text-stone-300 min-w-[180px]">
							<Lightbulb className="h-4 w-4 text-amber-400 shrink-0" />
							<span className="whitespace-nowrap">Signal Voltage:</span>
							<input
								type="range"
								data-testid="part-voltage-slider"
								min={0}
								max={250}
								step={5}
								value={testVoltageV}
								onChange={(e) => setTestVoltageV(Number(e.target.value))}
								className="flex-1 accent-amber-500"
							/>
							<span className="w-12 text-right font-mono text-amber-300">{testVoltageV}V</span>
						</label>

						<label className="flex items-center gap-1.5 text-stone-200">
							<input
								type="checkbox"
								checked={testSwitchOn}
								onChange={(e) => setTestSwitchOn(e.target.checked)}
								className="h-3.5 w-3.5 accent-amber-500"
							/>
							<span>is_on / Rocker</span>
						</label>

						<label className="flex items-center gap-1.5 text-stone-200">
							<input
								type="checkbox"
								checked={testCoverOpen}
								onChange={(e) => setTestCoverOpen(e.target.checked)}
								className="h-3.5 w-3.5 accent-amber-500"
							/>
							<span>Cover Removed</span>
						</label>
					</div>
				</div>

				{/* Right Inspector */}
				<div className="flex min-h-0 flex-col gap-3 rounded-lg border border-stone-700 bg-[#10141b] p-3 lg:col-span-5 overflow-y-auto">
					<div className="flex gap-1.5">
						{(
							[
								["subparts", "Subparts & Signals"],
								["elements", "3D Elements"],
								["meta", "Metadata & Terminals"],
							] as const
						).map(([tKey, tLabel]) => (
							<button
								key={tKey}
								type="button"
								onClick={() => setInspectorTab(tKey)}
								className={`rounded px-2.5 py-1.5 text-xs font-semibold ${
									inspectorTab === tKey
										? "bg-amber-500 text-stone-950"
										: "bg-stone-800 text-stone-300 hover:bg-stone-700"
								}`}
							>
								{tLabel}
							</button>
						))}
					</div>

					{inspectorTab === "meta" && (
						<div className="space-y-2.5 text-xs">
							<div className="grid grid-cols-2 gap-2">
								<label className="text-[11px] text-stone-400">
									Part ID
									<input
										type="text"
										data-testid="part-meta-id"
										value={meta.id}
										onChange={(e) => setMeta({ ...meta, id: e.target.value })}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 font-mono text-stone-100"
									/>
								</label>
								<label className="text-[11px] text-stone-400">
									Kind
									<select
										value={meta.kind}
										onChange={(e) =>
											setMeta({
												...meta,
												kind: e.target.value as PartCatalogLoaderTypes.PartMetadataFile["kind"],
											})
										}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
									>
										<option value="switch">switch</option>
										<option value="lamp_base">lamp_base</option>
										<option value="outlet">outlet</option>
										<option value="appliance">appliance</option>
									</select>
								</label>
							</div>

							<label className="block text-[11px] text-stone-400">
								Display Name
								<input
									type="text"
									data-testid="part-meta-name"
									value={meta.name}
									onChange={(e) => setMeta({ ...meta, name: e.target.value })}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
								/>
							</label>

							<label className="block text-[11px] text-stone-400">
								Description
								<textarea
									rows={2}
									value={meta.description}
									onChange={(e) => setMeta({ ...meta, description: e.target.value })}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
								/>
							</label>

							<div className="grid grid-cols-3 gap-2">
								<label className="text-[11px] text-stone-400">
									Price ($)
									<input
										type="number"
										value={meta.price}
										onChange={(e) => setMeta({ ...meta, price: Number(e.target.value) || 0 })}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 font-mono text-stone-100"
									/>
								</label>
								<label className="text-[11px] text-stone-400">
									Rated Watts
									<input
										type="number"
										value={meta.watts ?? 60}
										onChange={(e) => setMeta({ ...meta, watts: Number(e.target.value) || 0 })}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 font-mono text-stone-100"
									/>
								</label>
								<label className="text-[11px] text-stone-400">
									Lid Name
									<input
										type="text"
										value={meta.lidName ?? ""}
										onChange={(e) => setMeta({ ...meta, lidName: e.target.value })}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
									/>
								</label>
							</div>

							<label className="flex items-center gap-2 text-xs text-stone-200">
								<input
									type="checkbox"
									checked={Boolean(meta.isConductiveChassis)}
									onChange={(e) => setMeta({ ...meta, isConductiveChassis: e.target.checked })}
									className="h-3.5 w-3.5 accent-amber-500"
								/>
								<span>Conductive Metal Chassis (Requires PE Earth)</span>
							</label>
						</div>
					)}

					{inspectorTab === "elements" && (
						<div className="space-y-2.5 text-xs">
							<div className="flex flex-wrap gap-1.5">
								{(["box", "cylinder", "dome", "torus"] as const).map((shape) => (
									<button
										key={shape}
										type="button"
										onClick={() => handleAddElement(shape)}
										className="inline-flex items-center gap-1 rounded bg-sky-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-sky-600"
									>
										<Plus className="h-3 w-3" />
										<span>{shape}</span>
									</button>
								))}
							</div>

							<div className="max-h-32 space-y-1 overflow-y-auto rounded border border-stone-800 bg-[#0b0e14] p-1.5">
								{geo.elements.map((el, idx) => (
									<div
										key={idx}
										className={`flex items-center justify-between rounded px-2 py-1 ${
											idx === selectedElementIdx
												? "border border-amber-500/50 bg-amber-500/20 text-amber-200"
												: "text-stone-300 hover:bg-stone-800"
										}`}
									>
										<button
											type="button"
											onClick={() => setSelectedElementIdx(idx)}
											className="flex-1 text-left"
										>
											#{idx + 1} {el.shape} · {el.role} · {el.material}
										</button>
										<button
											type="button"
											onClick={() => {
												setGeo((prev) => ({
													...prev,
													elements: prev.elements.filter((_, i) => i !== idx),
												}));
												setSelectedElementIdx(Math.max(0, idx - 1));
											}}
											className="text-rose-400 hover:text-rose-300"
										>
											<Trash2 className="h-3.5 w-3.5" />
										</button>
									</div>
								))}
							</div>

							{currentElement && (
								<div className="space-y-2 rounded border border-stone-800 bg-[#0b0e14] p-2.5">
									<div className="grid grid-cols-2 gap-2">
										<label className="text-[11px] text-stone-400">
											Role
											<select
												value={currentElement.role}
												onChange={(e) => {
													const role = e.target.value as PartCatalogLoaderTypes.GeometryElementRole;
													setGeo((prev) => {
														const next = structuredClone(prev);
														next.elements[selectedElementIdx].role = role;
														return next;
													});
												}}
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
											>
												<option value="base">base</option>
												<option value="cover">cover</option>
												<option value="leftRocker">leftRocker</option>
												<option value="rightRocker">rightRocker</option>
												<option value="heatIndicator">heatIndicator</option>
											</select>
										</label>
										<label className="text-[11px] text-stone-400">
											Material / #Hex
											<select
												value={currentElement.material}
												onChange={(e) => {
													const mat = e.target.value;
													setGeo((prev) => {
														const next = structuredClone(prev);
														next.elements[selectedElementIdx].material = mat;
														return next;
													});
												}}
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
											>
												{PART_MATERIALS.map((m) => (
													<option key={m} value={m}>
														{m}
													</option>
												))}
											</select>
										</label>
									</div>
									<div className="grid grid-cols-3 gap-1.5">
										{(["X", "Y", "Z"] as const).map((axis, i) => (
											<label key={axis} className="text-[11px] text-stone-400">
												Pos {axis}
												<input
													type="number"
													step={0.01}
													value={(currentElement.pos ?? [0, 0, 0])[i]}
													onChange={(e) => {
														const v = clampN(Number(e.target.value));
														setGeo((prev) => {
															const next = structuredClone(prev);
															const cur = next.elements[selectedElementIdx].pos ?? [0, 0, 0];
															cur[i] = v;
															next.elements[selectedElementIdx].pos = [...cur] as [number, number, number];
															return next;
														});
													}}
													className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
												/>
											</label>
										))}
									</div>
								</div>
							)}
						</div>
					)}

					{inspectorTab === "subparts" && (
						<div className="space-y-2.5 text-xs">
							<div className="flex flex-wrap gap-1.5">
								{(["light_source", "rocker_switch", "indicator_bulb"] as const).map((tpl) => (
									<button
										key={tpl}
										type="button"
										data-testid={`btn-add-subpart-${tpl}`}
										onClick={() => handleAddSubpart(tpl)}
										className="inline-flex items-center gap-1 rounded bg-sky-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-sky-600"
									>
										<Plus className="h-3 w-3" />
										<span>{tpl}</span>
									</button>
								))}
							</div>

							<div className="max-h-32 space-y-1 overflow-y-auto rounded border border-stone-800 bg-[#0b0e14] p-1.5">
								{(geo.subparts ?? []).length === 0 ? (
									<div className="px-2 py-1 text-stone-500">No modular subparts attached yet.</div>
								) : (
									(geo.subparts ?? []).map((sp, idx) => (
										<div
											key={idx}
											className={`flex items-center justify-between rounded px-2 py-1 ${
												idx === selectedSubpartIdx
													? "border border-amber-500/50 bg-amber-500/20 text-amber-200"
													: "text-stone-300 hover:bg-stone-800"
											}`}
										>
											<button
												type="button"
												onClick={() => setSelectedSubpartIdx(idx)}
												className="flex-1 text-left"
											>
												{sp.template} ({sp.signalBindingIn ?? sp.signalBindingOut ?? "none"})
											</button>
											<button
												type="button"
												onClick={() => {
													setGeo((prev) => ({
														...prev,
														subparts: (prev.subparts ?? []).filter((_, i) => i !== idx),
													}));
													setSelectedSubpartIdx(Math.max(0, idx - 1));
												}}
												className="text-rose-400 hover:text-rose-300"
											>
												<Trash2 className="h-3.5 w-3.5" />
											</button>
										</div>
									))
								)}
							</div>

							{currentSubpart && (
								<div className="space-y-2 rounded border border-stone-800 bg-[#0b0e14] p-2.5">
									<div className="grid grid-cols-2 gap-2">
										<label className="text-[11px] text-stone-400">
											Signal Out
											<input
												type="text"
												value={currentSubpart.signalBindingOut ?? ""}
												onChange={(e) => {
													const val = e.target.value;
													setGeo((prev) => {
														const next = structuredClone(prev);
														const sp = next.subparts?.[selectedSubpartIdx];
														if (sp) sp.signalBindingOut = val || undefined;
														return next;
													});
												}}
												placeholder="e.g. is_on"
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
											/>
										</label>
										<label className="text-[11px] text-stone-400">
											Signal In
											<input
												type="text"
												value={currentSubpart.signalBindingIn ?? ""}
												onChange={(e) => {
													const val = e.target.value;
													setGeo((prev) => {
														const next = structuredClone(prev);
														const sp = next.subparts?.[selectedSubpartIdx];
														if (sp) sp.signalBindingIn = val || undefined;
														return next;
													});
												}}
												placeholder="e.g. voltage"
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
											/>
										</label>
									</div>

									<div className="grid grid-cols-3 gap-1.5">
										{(["X", "Y", "Z"] as const).map((axis, i) => (
											<label key={axis} className="text-[11px] text-stone-400">
												Pos {axis}
												<input
													type="number"
													step={0.01}
													value={(currentSubpart.pos ?? [0, 0, 0])[i]}
													onChange={(e) => {
														const v = clampN(Number(e.target.value));
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = next.subparts?.[selectedSubpartIdx];
															if (sp) {
																const p = sp.pos ?? [0, 0, 0];
																p[i] = v;
																sp.pos = [...p] as [number, number, number];
															}
															return next;
														});
													}}
													className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
												/>
											</label>
										))}
									</div>

									{currentSubpart.template === "light_source" && (
										<div className="grid grid-cols-2 gap-2 border-t border-stone-800 pt-2">
											<label className="text-[11px] text-stone-400">
												Light Type
												<select
													value={currentSubpart.templateArgs?.lightType ?? "point"}
													onChange={(e) => {
														const lt = e.target.value as PartCatalogLoaderTypes.LightEmitterKind;
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = next.subparts?.[selectedSubpartIdx];
															if (sp) {
																sp.templateArgs = { ...sp.templateArgs, lightType: lt };
															}
															return next;
														});
													}}
													className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
												>
													<option value="point">point</option>
													<option value="spot">spot</option>
													<option value="directional">directional</option>
												</select>
											</label>
											<label className="text-[11px] text-stone-400">
												Emitter Watts
												<input
													type="number"
													min={1}
													value={currentSubpart.templateArgs?.watts ?? 60}
													onChange={(e) => {
														const w = Number(e.target.value) || 0;
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = next.subparts?.[selectedSubpartIdx];
															if (sp) sp.templateArgs = { ...sp.templateArgs, watts: w };
															return next;
														});
													}}
													className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
												/>
											</label>
											<label className="text-[11px] text-stone-400">
												Dim Threshold (V)
												<input
													type="number"
													min={0}
													max={230}
													value={currentSubpart.templateArgs?.dimThresholdV ?? 85}
													onChange={(e) => {
														const dv = Number(e.target.value) || 0;
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = next.subparts?.[selectedSubpartIdx];
															if (sp) sp.templateArgs = { ...sp.templateArgs, dimThresholdV: dv };
															return next;
														});
													}}
													className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
												/>
											</label>
											<label className="text-[11px] text-stone-400">
												Color Hex
												<input
													type="color"
													value={currentSubpart.templateArgs?.color ?? "#ffcf86"}
													onChange={(e) => {
														const col = e.target.value;
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = next.subparts?.[selectedSubpartIdx];
															if (sp) sp.templateArgs = { ...sp.templateArgs, color: col };
															return next;
														});
													}}
													className="mt-0.5 h-7 w-full rounded border border-stone-600 bg-stone-900"
												/>
											</label>
											<label className="flex items-center gap-2 text-[11px] text-stone-300">
												<input
													type="checkbox"
													checked={Boolean(currentSubpart.templateArgs?.useInstalledBulb)}
													onChange={(e) => {
														const chk = e.target.checked;
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = next.subparts?.[selectedSubpartIdx];
															if (sp) sp.templateArgs = { ...sp.templateArgs, useInstalledBulb: chk };
															return next;
														});
													}}
													className="h-3.5 w-3.5 accent-amber-500"
												/>
												<span>Use Installed Bulb</span>
											</label>
											<label className="flex items-center gap-2 text-[11px] text-stone-300">
												<input
													type="checkbox"
													checked={currentSubpart.templateArgs?.flareEnabled !== false}
													onChange={(e) => {
														const chk = e.target.checked;
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = next.subparts?.[selectedSubpartIdx];
															if (sp) sp.templateArgs = { ...sp.templateArgs, flareEnabled: chk };
															return next;
														});
													}}
													className="h-3.5 w-3.5 accent-amber-500"
												/>
												<span>Lens Flare Halo</span>
											</label>
										</div>
									)}

									{currentSubpart.template === "indicator_bulb" && (
										<div className="grid grid-cols-2 gap-2 border-t border-stone-800 pt-2">
											<label className="text-[11px] text-stone-400">
												Off Color
												<input
													type="color"
													value={currentSubpart.templateArgs?.offColor ?? "#402016"}
													onChange={(e) => {
														const c = e.target.value;
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = next.subparts?.[selectedSubpartIdx];
															if (sp) sp.templateArgs = { ...sp.templateArgs, offColor: c };
															return next;
														});
													}}
													className="mt-0.5 h-7 w-full rounded border border-stone-600 bg-stone-900"
												/>
											</label>
											<label className="text-[11px] text-stone-400">
												On Color
												<input
													type="color"
													value={currentSubpart.templateArgs?.onColor ?? "#ff6622"}
													onChange={(e) => {
														const c = e.target.value;
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = next.subparts?.[selectedSubpartIdx];
															if (sp) sp.templateArgs = { ...sp.templateArgs, onColor: c };
															return next;
														});
													}}
													className="mt-0.5 h-7 w-full rounded border border-stone-600 bg-stone-900"
												/>
											</label>
										</div>
									)}
								</div>
							)}
						</div>
					)}
				</div>
			</div>

			{exportJson !== null && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
					<div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-xl border border-stone-700 bg-[#151a22] p-4 text-stone-100 shadow-2xl">
						<div className="flex items-center justify-between pb-2">
							<h3 className="text-sm font-bold">Exported Part JSON ({meta.id})</h3>
							<button
								type="button"
								onClick={() => setExportJson(null)}
								className="rounded bg-stone-800 px-2.5 py-1 text-xs hover:bg-stone-700"
							>
								Close
							</button>
						</div>
						<textarea
							readOnly
							value={exportJson}
							className="h-80 w-full rounded border border-stone-700 bg-[#0b0e13] p-2 font-mono text-[11px] text-emerald-300"
						/>
					</div>
				</div>
			)}
		</div>
	);
};
