import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { HouseLoader } from "../../simulation/HouseLoader";
import { HouseLoaderTypes } from "../../simulation/HouseLoaderTypes";
import { HouseLayout } from "../../simulation/HouseLayout";
import { ElectricalCatalog } from "../../simulation/ElectricalCatalog";
import { PartSubpartUtils } from "../../simulation/PartSubpartUtils";
import { GrandmaPathfinder } from "../../simulation/GrandmaPathfinder";
import { DeveloperContentStore } from "../../simulation/DeveloperContentStore";
import { HouseMaterials, HouseMaterialPalette } from "../../world/HouseMaterials";
import { HouseBuilder } from "../../world/HouseBuilder";
import { EditorCoreTypes } from "../../editor/EditorCoreTypes";
import { EditorLayerUtils } from "../../editor/EditorLayerUtils";
import { EditorGridHelper, HOUSE_GRID_PRESETS } from "../../editor/EditorGridHelper";
import { KeybindManager } from "../../input/KeybindManager";
import { RotationDegreesUtils } from "../../simulation/RotationDegreesUtils";
import { EditorLayerPanel } from "./EditorLayerPanel";
import { EditorHierarchyItem, EditorHierarchyPanel } from "./EditorHierarchyPanel";
import { EditorGridCameraBar } from "./EditorGridCameraBar";
import {
	Box,
	Download,
	Layers,
	ListTree,
	Move,
	Plus,
	RotateCw,
	Route,
	Save,
	Scale,
	ShieldCheck,
	Sliders,
	Trash2,
} from "lucide-react";

export interface HouseGeometryEditorProps {
	mode: "house" | "navmesh";
	initialHouseId: string;
	onHouseSaved: (bundle: HouseLoaderTypes.LoadedHouseBundle) => void;
}

type ElementCategory =
	| "walls"
	| "ceilingsAndFloors"
	| "furnishings"
	| "props"
	| "windows"
	| "upperRailing"
	| "colliders"
	| "recommendedSlots"
	| "rooms";

const HOUSE_MATERIALS = [
	"wallpaperWarm",
	"wallpaperHall",
	"woodFloor",
	"stairOak",
	"tileKitchen",
	"tileBath",
	"tileBathWall",
	"concreteBasement",
	"concreteWall",
	"plasterCeiling",
	"trimWood",
	"exteriorSiding",
	"rugFabric",
	"bedQuilt",
	"bedLinen",
	"steelBrushed",
];

function clampNum(v: number, fallback = 0): number {
	return Number.isFinite(v) ? Number(v.toFixed(3)) : fallback;
}

function makeHouseItemKey(cat: ElementCategory, idx: number): string {
	return `${cat}:${idx}`;
}

function parseHouseItemKey(key: string): { category: ElementCategory; idx: number } | null {
	const parts = key.split(":");
	if (parts.length !== 2) return null;
	const idx = Number(parts[1]);
	if (!Number.isInteger(idx) || idx < 0) return null;
	return { category: parts[0] as ElementCategory, idx };
}

function getHouseItemLayerId(
	bundle: HouseLoaderTypes.LoadedHouseBundle,
	cat: ElementCategory,
	idx: number,
	layers: EditorCoreTypes.EditorLayerDef[],
): string {
	const fallback = EditorLayerUtils.defaultHouseLayerForCategory(cat);
	let rawLayer: string | undefined;
	if (cat === "rooms") rawLayer = bundle.meta.rooms[idx]?.layerId;
	else if (cat === "recommendedSlots") rawLayer = bundle.meta.recommendedSlots[idx]?.layerId;
	else if (cat === "colliders") rawLayer = bundle.geometry.colliders[idx]?.layerId;
	else if (cat === "windows") rawLayer = bundle.geometry.windows[idx]?.layerId;
	else if (cat === "props") rawLayer = bundle.geometry.props?.[idx]?.layerId;
	else rawLayer = bundle.geometry[cat][idx]?.layerId;
	return EditorLayerUtils.resolveEffectiveLayerId(rawLayer, fallback, layers);
}

function getHouseItemWorldCenter(
	bundle: HouseLoaderTypes.LoadedHouseBundle,
	cat: ElementCategory,
	idx: number,
): THREE.Vector3 {
	if (cat === "colliders") {
		const c = bundle.geometry.colliders[idx];
		if (!c) return new THREE.Vector3();
		return new THREE.Vector3((c.minX + c.maxX) * 0.5, (c.minY + c.maxY) * 0.5, (c.minZ + c.maxZ) * 0.5);
	}
	if (cat === "recommendedSlots") {
		const s = bundle.meta.recommendedSlots[idx];
		return s ? new THREE.Vector3(s.position.x, s.position.y, s.position.z) : new THREE.Vector3();
	}
	if (cat === "rooms") {
		const r = bundle.meta.rooms[idx];
		if (!r) return new THREE.Vector3();
		return new THREE.Vector3((r.minX + r.maxX) * 0.5, (r.minY + r.maxY) * 0.5, (r.minZ + r.maxZ) * 0.5);
	}
	if (cat === "windows") {
		const w = bundle.geometry.windows[idx];
		return w ? new THREE.Vector3(w.pos[0], w.pos[1], w.pos[2]) : new THREE.Vector3();
	}
	if (cat === "props") {
		const p = bundle.geometry.props?.[idx];
		return p ? new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]) : new THREE.Vector3();
	}
	const item = bundle.geometry[cat][idx];
	return item ? new THREE.Vector3(item.pos[0], item.pos[1], item.pos[2]) : new THREE.Vector3();
}

export const HouseGeometryEditor: React.FC<HouseGeometryEditorProps> = ({
	mode,
	initialHouseId,
	onHouseSaved,
}) => {
	const [houseIds, setHouseIds] = useState<string[]>(() => HouseLoader.listHouseIds());
	const [selectedHouseId, setSelectedHouseId] = useState<string>(initialHouseId);
	const [bundle, setBundle] = useState<HouseLoaderTypes.LoadedHouseBundle>(() => {
		const loaded = HouseLoader.loadHouse(initialHouseId);
		return {
			...loaded,
			geometry: {
				...loaded.geometry,
				layers: EditorLayerUtils.ensureHouseLayers(loaded.geometry.layers),
			},
		};
	});

	// Selection & Hierarchy State
	const [category, setCategory] = useState<ElementCategory>("walls");
	const [selectedIndex, setSelectedIndex] = useState<number>(0);
	const [selectedKeys, setSelectedKeys] = useState<string[]>(["walls:0"]);
	const [lastClickedKey, setLastClickedKey] = useState<string | null>("walls:0");
	const [selectionMode, setSelectionMode] = useState<EditorCoreTypes.EditorSelectionMode>("click");
	const [marqueeRect, setMarqueeRect] = useState<{
		left: number;
		top: number;
		width: number;
		height: number;
	} | null>(null);

	// Layer State
	const layers = useMemo(
		() => EditorLayerUtils.ensureHouseLayers(bundle.geometry.layers),
		[bundle.geometry.layers],
	);
	const [activeLayerId, setActiveLayerId] = useState<string>("structure");
	const [limitSelectionToActiveLayer, setLimitSelectionToActiveLayer] = useState<boolean>(false);

	// Transform, Grid, Camera & Sidebar Tabs
	const [gizmoMode, setGizmoMode] = useState<"translate" | "rotate" | "scale">("translate");
	const [axisConstraint, setAxisConstraint] = useState<EditorCoreTypes.EditorAxisConstraint>("free");
	const [gridConfig, setGridConfig] = useState<EditorCoreTypes.EditorGridConfig>(() =>
		EditorGridHelper.createDefaultHouseGridConfig(),
	);
	const [cameraState, setCameraState] = useState<EditorCoreTypes.EditorCameraState>({
		mode: "orbit_fixed",
		fixedOrigin: [0, 1.4, 0],
		showOriginGizmo: true,
		flySpeed: 6.5,
	});
	const [sidePanelTab, setSidePanelTab] = useState<"hierarchy" | "layers" | "inspector">("hierarchy");
	const [showColliders, setShowColliders] = useState<boolean>(true);
	const [statusMsg, setStatusMsg] = useState<string>(
		"Click or Box-Select geometry. Drag gizmo handles smoothly; X/Y/Z locks axis.",
	);
	const [hoveredHudInfo, setHoveredHudInfo] = useState<string>("Hover viewport object to inspect");
	const [liveTransformReadout, setLiveTransformReadout] = useState<{
		pos: [number, number, number];
		rotDeg: [number, number, number];
		size: [number, number, number];
		activeAxis: string | null;
		dragging: boolean;
	} | null>(null);
	const [exportJson, setExportJson] = useState<string | null>(null);
	const propCatalogList = useMemo(() => Object.values(ElectricalCatalog.PROPS), []);
	const [selectedAddPropId, setSelectedAddPropId] = useState<string>(
		() => Object.keys(ElectricalCatalog.PROPS)[0] ?? "pine_tree",
	);

	// Keybind Group/Layers Live Readout
	const [keybindSummary, setKeybindSummary] = useState<{ group: string; layers: string[] }>(() => ({
		group: KeybindManager.getActiveGroupId(),
		layers: KeybindManager.getActiveLayersSorted().map((l) => `${l.id}(${l.priority})`),
	}));

	// NavMesh state
	const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
	const [connectSourceNodeId, setConnectSourceNodeId] = useState<string | null>(null);
	const [placeOnFloorClick, setPlaceOnFloorClick] = useState<boolean>(false);
	const [testPathPoints, setTestPathPoints] = useState<Array<{ x: number; y: number; z: number }>>([]);

	const canvasHostRef = useRef<HTMLDivElement | null>(null);
	const threeRef = useRef<{
		renderer: THREE.WebGLRenderer;
		scene: THREE.Scene;
		camera: THREE.PerspectiveCamera;
		orbit: OrbitControls;
		transform: TransformControls;
		palette: HouseMaterialPalette;
		houseGroup: THREE.Group;
		colliderGroup: THREE.Group;
		navGroup: THREE.Group;
		selectionGroup: THREE.Group;
		gridGroup: THREE.Group;
		pivotGizmo: THREE.Group;
		elementMeshes: Map<string, THREE.Object3D>;
		navNodeMeshes: Map<string, THREE.Mesh>;
		floorPickMeshes: THREE.Object3D[];
	} | null>(null);

	// Refs synced for Three.js event handlers without tearing down scene
	const isTransformingRef = useRef<boolean>(false);
	const dragSnapshotRef = useRef<{
		primaryKey: string;
		startPos: THREE.Vector3;
		siblingStarts: Map<string, THREE.Vector3>;
	} | null>(null);
	const bundleRef = useRef(bundle);
	bundleRef.current = bundle;
	const layersRef = useRef(layers);
	layersRef.current = layers;
	const activeLayerIdRef = useRef(activeLayerId);
	activeLayerIdRef.current = activeLayerId;
	const limitLayerRef = useRef(limitSelectionToActiveLayer);
	limitLayerRef.current = limitSelectionToActiveLayer;
	const modeRef = useRef(mode);
	modeRef.current = mode;
	const selectedKeysRef = useRef(selectedKeys);
	selectedKeysRef.current = selectedKeys;
	const categoryRef = useRef(category);
	categoryRef.current = category;
	const selectedIndexRef = useRef(selectedIndex);
	selectedIndexRef.current = selectedIndex;
	const selectionModeRef = useRef(selectionMode);
	selectionModeRef.current = selectionMode;
	const cameraStateRef = useRef(cameraState);
	cameraStateRef.current = cameraState;
	const selectedNodeIdRef = useRef(selectedNodeId);
	selectedNodeIdRef.current = selectedNodeId;
	const connectSourceRef = useRef(connectSourceNodeId);
	connectSourceRef.current = connectSourceNodeId;
	const placeOnClickRef = useRef(placeOnFloorClick);
	placeOnClickRef.current = placeOnFloorClick;
	const flyKeysRef = useRef<Set<string>>(new Set());

	const primaryKey = makeHouseItemKey(category, selectedIndex);

	// Sync KeybindManager group & fly layer
	useEffect(() => {
		KeybindManager.setActiveGroup("house_editor");
		const refresh = () => {
			setKeybindSummary({
				group: KeybindManager.getActiveGroupId(),
				layers: KeybindManager.getActiveLayersSorted().map((l) => `${l.id}(${l.priority})`),
			});
		};
		refresh();
		return KeybindManager.subscribe(refresh);
	}, []);

	useEffect(() => {
		KeybindManager.setRuntimeLayerEnabled("editor_fly_cam", cameraState.mode === "fly_wasd");
		return () => {
			KeybindManager.clearRuntimeLayerOverride("editor_fly_cam");
		};
	}, [cameraState.mode]);

	// Hierarchy Tree Flat List
	const hierarchyItems = useMemo<EditorHierarchyItem[]>(() => {
		const out: EditorHierarchyItem[] = [];
		const cats: Array<[ElementCategory, string]> = [
			["walls", "Wall"],
			["ceilingsAndFloors", "Floor/Slab"],
			["windows", "Window"],
			["upperRailing", "Railing"],
			["furnishings", "Furniture"],
			["props", "3D Prop"],
			["colliders", "Collider"],
			["recommendedSlots", "Slot"],
			["rooms", "Room"],
		];
		for (const [cat, tLbl] of cats) {
			const count =
				cat === "rooms"
					? bundle.meta.rooms.length
					: cat === "recommendedSlots"
						? bundle.meta.recommendedSlots.length
						: cat === "props"
							? (bundle.geometry.props ?? []).length
							: bundle.geometry[cat].length;
			for (let i = 0; i < count; i++) {
				const key = makeHouseItemKey(cat, i);
				const layerId = getHouseItemLayerId(bundle, cat, i, layers);
				const propList = bundle.geometry.props ?? [];
				const label =
					cat === "rooms"
						? bundle.meta.rooms[i].label ?? bundle.meta.rooms[i].id
						: cat === "recommendedSlots"
							? bundle.meta.recommendedSlots[i].label
							: cat === "windows"
								? bundle.geometry.windows[i].label ??
									bundle.geometry.windows[i].id ??
									`Window #${i + 1}`
								: cat === "props"
									? propList[i]?.label ??
										propList[i]?.id ??
										`${propList[i]?.partId ?? "Prop"} #${i + 1}`
									: cat === "colliders"
										? `${bundle.geometry.colliders[i].label ?? `Collider #${i + 1}`}${
												bundle.geometry.colliders[i].enabled === false ? " (OFF)" : ""
											}`
										: bundle.geometry[cat][i].label ??
											bundle.geometry[cat][i].id ??
											`${tLbl} #${i + 1}`;
				out.push({ key, label, typeLabel: tLbl, layerId });
			}
		}
		return out;
	}, [bundle, layers]);

	const itemCountsByLayer = useMemo(() => {
		const counts: Record<string, number> = {};
		for (const l of layers) counts[l.id] = 0;
		for (const it of hierarchyItems) {
			counts[it.layerId] = (counts[it.layerId] ?? 0) + 1;
		}
		return counts;
	}, [layers, hierarchyItems]);

	const applyPrimarySelection = useCallback((key: string, nextMultiKeys?: string[]) => {
		const parsed = parseHouseItemKey(key);
		if (!parsed) return;
		setCategory(parsed.category);
		setSelectedIndex(parsed.idx);
		setSelectedKeys(nextMultiKeys ?? [key]);
		setLastClickedKey(key);
	}, []);

	const switchHouse = useCallback((id: string) => {
		const loaded = HouseLoader.loadHouse(id);
		const normalized: HouseLoaderTypes.LoadedHouseBundle = {
			...loaded,
			geometry: {
				...loaded.geometry,
				layers: EditorLayerUtils.ensureHouseLayers(loaded.geometry.layers),
			},
		};
		setSelectedHouseId(id);
		setBundle(normalized);
		setActiveLayerId(normalized.geometry.layers![0]?.id ?? "structure");
		setCategory("walls");
		setSelectedIndex(0);
		setSelectedKeys(["walls:0"]);
		setSelectedNodeId(normalized.meta.navMesh?.nodes[0]?.id ?? null);
		setConnectSourceNodeId(null);
		setTestPathPoints([]);
		setStatusMsg(`Loaded house "${normalized.meta.name}" (${id}).`);
	}, []);

	// Sync gizmo mode & axis constraints & snapping on TransformControls
	useEffect(() => {
		const t = threeRef.current?.transform;
		if (!t) return;
		t.setMode(gizmoMode);
		t.showX = axisConstraint === "free" || axisConstraint === "X";
		t.showY = axisConstraint === "free" || axisConstraint === "Y";
		t.showZ = axisConstraint === "free" || axisConstraint === "Z";
		if (gridConfig.snapEnabled) {
			t.setTranslationSnap(gridConfig.spacing);
			t.setRotationSnap(THREE.MathUtils.degToRad(gridConfig.rotationSnapDeg));
			t.setScaleSnap(gridConfig.scaleSnap);
		} else {
			t.setTranslationSnap(null);
			t.setRotationSnap(null);
			t.setScaleSnap(null);
		}
	}, [gizmoMode, axisConstraint, gridConfig]);

	// Rebuild viewport GridHelper & Pivot Gizmo
	useEffect(() => {
		const ctx = threeRef.current;
		if (!ctx) return;
		while (ctx.gridGroup.children.length > 0) {
			ctx.gridGroup.remove(ctx.gridGroup.children[0]);
		}
		ctx.gridGroup.add(EditorGridHelper.buildGridObject(gridConfig, -0.055));
	}, [gridConfig]);

	useEffect(() => {
		const ctx = threeRef.current;
		if (!ctx) return;
		ctx.pivotGizmo.visible = cameraState.showOriginGizmo;
		ctx.pivotGizmo.position.set(
			cameraState.fixedOrigin[0],
			cameraState.fixedOrigin[1],
			cameraState.fixedOrigin[2],
		);
		if (cameraState.mode === "orbit_fixed") {
			ctx.orbit.enablePan = false;
			ctx.orbit.target.set(
				cameraState.fixedOrigin[0],
				cameraState.fixedOrigin[1],
				cameraState.fixedOrigin[2],
			);
			ctx.orbit.update();
		} else if (cameraState.mode === "orbit_target") {
			ctx.orbit.enablePan = true;
			ctx.orbit.update();
		}
	}, [cameraState]);

	// Helper: commit Three.js transforms on pointer release back to React bundle state cleanly
	const commitTransformedObjectsToBundle = useCallback(() => {
		const ctx = threeRef.current;
		if (!ctx) return;
		const keysToCommit = new Set<string>(selectedKeysRef.current);
		const primary = ctx.transform.object;
		if (primary?.userData.editorCategory && primary.userData.editorIdx !== undefined) {
			keysToCommit.add(
				makeHouseItemKey(primary.userData.editorCategory as ElementCategory, primary.userData.editorIdx as number),
			);
		}

		if (modeRef.current === "navmesh" && primary?.userData.navNodeId) {
			const nodeId = primary.userData.navNodeId as string;
			const nx = clampNum(primary.position.x);
			const ny = clampNum(primary.position.y - 0.15);
			const nz = clampNum(primary.position.z);
			setBundle((prev) => {
				if (!prev.meta.navMesh) return prev;
				return {
					...prev,
					meta: {
						...prev.meta,
						navMesh: {
							...prev.meta.navMesh,
							nodes: prev.meta.navMesh.nodes.map((n) =>
								n.id === nodeId ? { ...n, x: nx, y: ny, z: nz } : n,
							),
						},
					},
				};
			});
			return;
		}

		setBundle((prev) => {
			const next = structuredClone(prev);
			for (const key of keysToCommit) {
				const mesh = ctx.elementMeshes.get(key);
				const parsed = parseHouseItemKey(key);
				if (!mesh || !parsed) continue;
				const { category: cat, idx } = parsed;
				const px = clampNum(mesh.position.x);
				const py = clampNum(mesh.position.y);
				const pz = clampNum(mesh.position.z);
				const rotDeg = RotationDegreesUtils.radTupleToDegTuple([
					mesh.rotation.x,
					mesh.rotation.y,
					mesh.rotation.z,
				]);
				const ry = clampNum(mesh.rotation.y);
				const sx = Math.max(0.05, mesh.scale.x);
				const sy = Math.max(0.05, mesh.scale.y);
				const sz = Math.max(0.05, mesh.scale.z);

				if (cat === "walls" || cat === "ceilingsAndFloors" || cat === "furnishings" || cat === "upperRailing") {
					const item = next.geometry[cat][idx];
					if (item) {
						item.pos = [px, py, pz];
						item.rotDeg = rotDeg;
						item.rotY = ry;
						delete item.rot;
						if (Math.abs(sx - 1) > 1e-3 || Math.abs(sy - 1) > 1e-3 || Math.abs(sz - 1) > 1e-3) {
							item.size = [
								clampNum(item.size[0] * sx, 0.2),
								clampNum(item.size[1] * sy, 0.2),
								clampNum(item.size[2] * sz, 0.2),
							];
							mesh.scale.set(1, 1, 1);
						}
					}
				} else if (cat === "props") {
					const propItem = next.geometry.props?.[idx];
					if (propItem) {
						propItem.pos = [px, py, pz];
						propItem.rotDeg = rotDeg;
						propItem.scale = [clampNum(sx, 1), clampNum(sy, 1), clampNum(sz, 1)];
					}
				} else if (cat === "windows") {
					const wItem = next.geometry.windows[idx];
					if (wItem) {
						wItem.pos = [px, py, pz];
						wItem.rotDeg = rotDeg;
						wItem.rotY = ry;
					}
				} else if (cat === "colliders") {
					const col = next.geometry.colliders[idx];
					if (col) {
						const halfX = ((col.maxX - col.minX) * 0.5) * sx;
						const halfY = ((col.maxY - col.minY) * 0.5) * sy;
						const halfZ = ((col.maxZ - col.minZ) * 0.5) * sz;
						col.minX = clampNum(px - halfX);
						col.maxX = clampNum(px + halfX);
						col.minY = clampNum(py - halfY);
						col.maxY = clampNum(py + halfY);
						col.minZ = clampNum(pz - halfZ);
						col.maxZ = clampNum(pz + halfZ);
						col.rotDeg = rotDeg;
						col.rotY = ry;
						mesh.scale.set(1, 1, 1);
					}
				} else if (cat === "recommendedSlots") {
					const slot = next.meta.recommendedSlots[idx];
					if (slot) {
						slot.position = { x: px, y: py, z: pz };
					}
				} else if (cat === "rooms") {
					const rm = next.meta.rooms[idx];
					if (rm) {
						const halfX = Math.max(0.2, ((rm.maxX - rm.minX) * 0.5) * sx);
						const halfY = Math.max(0.2, ((rm.maxY - rm.minY) * 0.5) * sy);
						const halfZ = Math.max(0.2, ((rm.maxZ - rm.minZ) * 0.5) * sz);
						rm.minX = clampNum(px - halfX);
						rm.maxX = clampNum(px + halfX);
						rm.minY = clampNum(py - halfY);
						rm.maxY = clampNum(py + halfY);
						rm.minZ = clampNum(pz - halfZ);
						rm.maxZ = clampNum(pz + halfZ);
						rm.rotDeg = rotDeg;
						mesh.scale.set(1, 1, 1);
					}
				}
			}
			return next;
		});
	}, []);

	// Initialize isolated Three.js editor viewport ONCE
	useEffect(() => {
		const host = canvasHostRef.current;
		if (!host) return;

		const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
		const w = host.clientWidth || 720;
		const h = Math.max(320, host.clientHeight || 540);
		renderer.setSize(w, h);
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		host.appendChild(renderer.domElement);

		const scene = new THREE.Scene();
		scene.background = new THREE.Color(0x0b1017);

		const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 140);
		camera.position.set(11, 10, 12);

		const orbit = new OrbitControls(camera, renderer.domElement);
		orbit.enableDamping = true;
		orbit.enablePan = false;
		orbit.target.set(0, 1.4, 0);
		orbit.update();

		const transform = new TransformControls(camera, renderer.domElement);
		transform.setSize(0.8);
		scene.add(transform.getHelper());

		const hemi = new THREE.HemisphereLight(0xdce8ff, 0x3b352d, 1.35);
		scene.add(hemi);
		const dir = new THREE.DirectionalLight(0xfff5e0, 1.2);
		dir.position.set(10, 16, 10);
		scene.add(dir);

		const palette = HouseMaterials.create(renderer, false);
		const gridGroup = new THREE.Group();
		const pivotGizmo = EditorGridHelper.createPivotGizmo(0.42);
		pivotGizmo.position.set(0, 1.4, 0);
		const houseGroup = new THREE.Group();
		const colliderGroup = new THREE.Group();
		const navGroup = new THREE.Group();
		const selectionGroup = new THREE.Group();
		scene.add(gridGroup, pivotGizmo, houseGroup, colliderGroup, navGroup, selectionGroup);

		const state = {
			renderer,
			scene,
			camera,
			orbit,
			transform,
			palette,
			houseGroup,
			colliderGroup,
			navGroup,
			selectionGroup,
			gridGroup,
			pivotGizmo,
			elementMeshes: new Map<string, THREE.Object3D>(),
			navNodeMeshes: new Map<string, THREE.Mesh>(),
			floorPickMeshes: [] as THREE.Object3D[],
		};
		threeRef.current = state;

		// Lock axis/transform cleanly: NEVER rebuild scene mid-drag!
		transform.addEventListener("dragging-changed", (ev) => {
			const dragging = Boolean(ev.value);
			isTransformingRef.current = dragging;
			if (dragging) {
				orbit.enabled = false;
				const attached = transform.object;
				if (attached) {
					const siblingStarts = new Map<string, THREE.Vector3>();
					for (const k of selectedKeysRef.current) {
						const sib = state.elementMeshes.get(k);
						if (sib && sib !== attached) {
							siblingStarts.set(k, sib.position.clone());
						}
					}
					const pKey = attached.userData.editorCategory
						? makeHouseItemKey(
								attached.userData.editorCategory as ElementCategory,
								attached.userData.editorIdx as number,
							)
						: "nav";
					dragSnapshotRef.current = {
						primaryKey: pKey,
						startPos: attached.position.clone(),
						siblingStarts,
					};
				}
			} else {
				if (cameraStateRef.current.mode !== "fly_wasd") {
					orbit.enabled = true;
				}
				commitTransformedObjectsToBundle();
				dragSnapshotRef.current = null;
				setLiveTransformReadout((prev) => (prev ? { ...prev, dragging: false } : null));
			}
		});

		transform.addEventListener("objectChange", () => {
			const attached = transform.object;
			if (!attached) return;

			// Move any extra multi-selected objects by identical delta without tearing down scene
			const snap = dragSnapshotRef.current;
			if (snap && transform.getMode() === "translate") {
				const delta = attached.position.clone().sub(snap.startPos);
				for (const [sibKey, origPos] of snap.siblingStarts) {
					const sibObj = state.elementMeshes.get(sibKey);
					if (sibObj) {
						sibObj.position.copy(origPos).add(delta);
					}
				}
			}

			const cat = attached.userData.editorCategory as ElementCategory | undefined;
			const idx = attached.userData.editorIdx as number | undefined;
			let baseSize: [number, number, number] = [1, 1, 1];
			if (cat && idx !== undefined) {
				const b = bundleRef.current;
				if (cat === "walls" || cat === "ceilingsAndFloors" || cat === "furnishings" || cat === "upperRailing") {
					const it = b.geometry[cat][idx];
					if (it) baseSize = it.size;
				} else if (cat === "colliders") {
					const c = b.geometry.colliders[idx];
					if (c) baseSize = [c.maxX - c.minX, c.maxY - c.minY, c.maxZ - c.minZ];
				} else if (cat === "rooms") {
					const rm = b.meta.rooms[idx];
					if (rm) baseSize = [rm.maxX - rm.minX, rm.maxY - rm.minY, rm.maxZ - rm.minZ];
				} else if (cat === "windows") {
					const w = b.geometry.windows[idx];
					if (w) baseSize = [w.width ?? 1.36, w.height ?? 1.36, 0.24];
				}
			}

			setLiveTransformReadout({
				pos: [clampNum(attached.position.x), clampNum(attached.position.y), clampNum(attached.position.z)],
				rotDeg: RotationDegreesUtils.radTupleToDegTuple([
					attached.rotation.x,
					attached.rotation.y,
					attached.rotation.z,
				]),
				size: [
					clampNum(baseSize[0] * attached.scale.x),
					clampNum(baseSize[1] * attached.scale.y),
					clampNum(baseSize[2] * attached.scale.z),
				],
				activeAxis: transform.axis,
				dragging: true,
			});
		});

		const raycaster = new THREE.Raycaster();
		const pointer = new THREE.Vector2();
		let downX = 0;
		let downY = 0;
		let marqueeDragging = false;
		let flyRmbLooking = false;
		let lastFlyX = 0;
		let lastFlyY = 0;

		const resolvePickFromHit = (
			hits: THREE.Intersection[],
		): { key: string; label: string; layerId: string; posText: string } | null => {
			let roomFallback: { key: string; label: string; layerId: string; posText: string } | null = null;
			for (const h of hits) {
				let cur: THREE.Object3D | null = h.object;
				while (
					cur &&
					!cur.userData.editorElementType &&
					cur.userData.colliderIndex === undefined &&
					cur.userData.slotIndex === undefined &&
					cur.userData.roomIndex === undefined
				) {
					cur = cur.parent;
				}
				if (!cur || !cur.visible) continue;
				let cat: ElementCategory | null = null;
				let idx = -1;
				if (cur.userData.colliderIndex !== undefined) {
					cat = "colliders";
					idx = cur.userData.colliderIndex as number;
				} else if (cur.userData.slotIndex !== undefined) {
					cat = "recommendedSlots";
					idx = cur.userData.slotIndex as number;
				} else if (cur.userData.roomIndex !== undefined) {
					cat = "rooms";
					idx = cur.userData.roomIndex as number;
				} else if (cur.userData.editorElementType && cur.userData.editorIndex !== undefined) {
					const elType = cur.userData.editorElementType as string;
					cat =
						elType === "floor"
							? "ceilingsAndFloors"
							: elType === "wall"
								? "walls"
								: elType === "furnishing"
									? "furnishings"
									: elType === "prop"
										? "props"
										: elType === "railing"
											? "upperRailing"
											: "windows";
					idx = cur.userData.editorIndex as number;
				}
				if (!cat || idx < 0) continue;
				const layerId = getHouseItemLayerId(bundleRef.current, cat, idx, layersRef.current);
				if (
					!EditorLayerUtils.isItemSelectable(
						layerId,
						layersRef.current,
						activeLayerIdRef.current,
						limitLayerRef.current,
					)
				) {
					continue;
				}
				const cPos = getHouseItemWorldCenter(bundleRef.current, cat, idx);
				const resolved = {
					key: makeHouseItemKey(cat, idx),
					label: `${cat} #${idx + 1}`,
					layerId,
					posText: `(${cPos.x.toFixed(2)}, ${cPos.y.toFixed(2)}, ${cPos.z.toFixed(2)})`,
				};
				if (cat === "rooms" && categoryRef.current !== "rooms") {
					if (!roomFallback) roomFallback = resolved;
					continue;
				}
				return resolved;
			}
			return roomFallback;
		};

		const onPointerDown = (e: PointerEvent) => {
			downX = e.clientX;
			downY = e.clientY;

			// If pointer is over a gizmo handle, yield completely to TransformControls & capture pointer!
			if (transform.axis !== null || isTransformingRef.current) {
				orbit.enabled = false;
				try {
					renderer.domElement.setPointerCapture(e.pointerId);
				} catch {
					// Ignore capture failures
				}
				return;
			}

			if (cameraStateRef.current.mode === "fly_wasd" && e.button === 2) {
				flyRmbLooking = true;
				lastFlyX = e.clientX;
				lastFlyY = e.clientY;
				return;
			}

			if (
				modeRef.current === "house" &&
				selectionModeRef.current === "marquee" &&
				e.button === 0
			) {
				marqueeDragging = true;
				orbit.enabled = false;
				const rect = renderer.domElement.getBoundingClientRect();
				setMarqueeRect({
					left: Math.max(0, downX - rect.left),
					top: Math.max(0, downY - rect.top),
					width: 0,
					height: 0,
				});
			}
		};

		const onPointerMove = (e: PointerEvent) => {
			if (flyRmbLooking) {
				const dx = e.clientX - lastFlyX;
				const dy = e.clientY - lastFlyY;
				lastFlyX = e.clientX;
				lastFlyY = e.clientY;
				const euler = new THREE.Euler(0, 0, 0, "YXZ").setFromQuaternion(camera.quaternion);
				euler.y -= dx * 0.0045;
				euler.x = THREE.MathUtils.clamp(euler.x - dy * 0.0045, -1.45, 1.45);
				camera.quaternion.setFromEuler(euler);
				return;
			}

			if (marqueeDragging) {
				const rect = renderer.domElement.getBoundingClientRect();
				const x1 = Math.max(0, Math.min(rect.width, downX - rect.left));
				const y1 = Math.max(0, Math.min(rect.height, downY - rect.top));
				const x2 = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
				const y2 = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
				setMarqueeRect({
					left: Math.min(x1, x2),
					top: Math.min(y1, y2),
					width: Math.abs(x2 - x1),
					height: Math.abs(y2 - y1),
				});
				return;
			}

			if (isTransformingRef.current) return;

			// Hover HUD telemetry
			if (transform.axis !== null) {
				setHoveredHudInfo(`Gizmo Handle Locked/Hovered: Axis ${transform.axis}`);
				return;
			}

			const rect = renderer.domElement.getBoundingClientRect();
			pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
			pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
			raycaster.setFromCamera(pointer, camera);

			if (modeRef.current === "house") {
				const pickables = [...state.colliderGroup.children, ...state.houseGroup.children];
				const hits = raycaster.intersectObjects(pickables, true);
				const picked = resolvePickFromHit(hits);
				setHoveredHudInfo(
					picked
						? `Hover: ${picked.label} · Layer [${picked.layerId}] · ${picked.posText}`
						: "Hover: Empty Space",
				);
			}
		};

		const onPointerUp = (e: PointerEvent) => {
			if (renderer.domElement.hasPointerCapture?.(e.pointerId)) {
				try {
					renderer.domElement.releasePointerCapture(e.pointerId);
				} catch {
					// Ignore
				}
			}

			if (flyRmbLooking && e.button === 2) {
				flyRmbLooking = false;
				return;
			}

			if (marqueeDragging) {
				marqueeDragging = false;
				if (cameraStateRef.current.mode !== "fly_wasd") {
					orbit.enabled = true;
				}
				const rect = renderer.domElement.getBoundingClientRect();
				const x1 = Math.min(downX - rect.left, e.clientX - rect.left);
				const x2 = Math.max(downX - rect.left, e.clientX - rect.left);
				const y1 = Math.min(downY - rect.top, e.clientY - rect.top);
				const y2 = Math.max(downY - rect.top, e.clientY - rect.top);
				setMarqueeRect(null);

				if (Math.hypot(x2 - x1, y2 - y1) > 6) {
					const matchedKeys: string[] = [];
					for (const [k, obj] of state.elementMeshes) {
						if (!obj.visible) continue;
						const parsed = parseHouseItemKey(k);
						if (!parsed) continue;
						const layerId = getHouseItemLayerId(
							bundleRef.current,
							parsed.category,
							parsed.idx,
							layersRef.current,
						);
						if (
							!EditorLayerUtils.isItemSelectable(
								layerId,
								layersRef.current,
								activeLayerIdRef.current,
								limitLayerRef.current,
							)
						) {
							continue;
						}
						const worldPos = new THREE.Vector3();
						obj.getWorldPosition(worldPos);
						const scr = EditorGridHelper.projectToScreenRect(
							worldPos,
							camera,
							rect.width,
							rect.height,
						);
						if (scr.visible && scr.x >= x1 && scr.x <= x2 && scr.y >= y1 && scr.y <= y2) {
							matchedKeys.push(k);
						}
					}
					if (matchedKeys.length > 0) {
						const finalKeys =
							e.ctrlKey || e.metaKey || e.shiftKey
								? Array.from(new Set([...selectedKeysRef.current, ...matchedKeys]))
								: matchedKeys;
						const parsedFirst = parseHouseItemKey(matchedKeys[0]);
						if (parsedFirst) {
							setCategory(parsedFirst.category);
							setSelectedIndex(parsedFirst.idx);
							setSelectedKeys(finalKeys);
							setStatusMsg(`Box-selected ${finalKeys.length} object(s).`);
						}
					}
					return;
				}
			}

			// Never trigger click selection if gizmo was active or pointer dragged
			if (isTransformingRef.current || transform.axis !== null) return;
			if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
			if (e.button !== 0) return;

			const rect = renderer.domElement.getBoundingClientRect();
			pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
			pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
			raycaster.setFromCamera(pointer, camera);

			if (modeRef.current === "navmesh") {
				const nodeTargets = Array.from(state.navNodeMeshes.values());
				const nodeHits = raycaster.intersectObjects(nodeTargets, false);
				if (nodeHits.length > 0) {
					const hitId = nodeHits[0].object.userData.navNodeId as string;
					const src = connectSourceRef.current;
					if (src && src !== hitId) {
						setBundle((prev) => {
							const nm = prev.meta.navMesh;
							if (!nm) return prev;
							const exists = nm.edges.some(
								(edge) =>
									(edge.a === src && edge.b === hitId) ||
									(edge.a === hitId && edge.b === src),
							);
							const nextEdges = exists
								? nm.edges.filter(
										(edge) =>
											!(
												(edge.a === src && edge.b === hitId) ||
												(edge.a === hitId && edge.b === src)
											),
									)
								: [...nm.edges, { a: src, b: hitId }];
							return {
								...prev,
								meta: { ...prev.meta, navMesh: { ...nm, edges: nextEdges } },
							};
						});
						setConnectSourceNodeId(null);
						setStatusMsg(`Toggled NavMesh edge ${src} ↔ ${hitId}.`);
						return;
					}
					setSelectedNodeId(hitId);
					setStatusMsg(`Selected NavMesh node ${hitId}.`);
					return;
				}

				if (placeOnClickRef.current) {
					const floorHits = raycaster.intersectObjects(state.floorPickMeshes, true);
					if (floorHits.length > 0) {
						const pt = floorHits[0].point;
						const ySnap = pt.y > 2.2 ? 3.0 : pt.y < -1.0 ? -3.0 : 0;
						const newId = `nm_custom_${Date.now().toString(36).slice(-5)}`;
						setBundle((prev) => {
							const nm = prev.meta.navMesh ?? { nodes: [], edges: [] };
							const newNode: HouseLoaderTypes.HouseNavNodeDef = {
								id: newId,
								x: clampNum(pt.x),
								y: ySnap,
								z: clampNum(pt.z),
								floorTag: ySnap > 2 ? "upper" : ySnap < -1 ? "basement" : "ground",
							};
							return {
								...prev,
								meta: {
									...prev.meta,
									navMesh: { nodes: [...nm.nodes, newNode], edges: nm.edges },
								},
							};
						});
						setSelectedNodeId(newId);
						setStatusMsg(`Added NavMesh node ${newId}.`);
					}
				}
				return;
			}

			// House & Colliders click selection (with Ctrl/Shift multi-select & layer filter)
			const pickables = [...state.colliderGroup.children, ...state.houseGroup.children];
			const hits = raycaster.intersectObjects(pickables, true);
			const picked = resolvePickFromHit(hits);
			if (picked) {
				const parsed = parseHouseItemKey(picked.key);
				if (!parsed) return;
				if (e.ctrlKey || e.metaKey) {
					const exists = selectedKeysRef.current.includes(picked.key);
					const nextList = exists
						? selectedKeysRef.current.filter((k) => k !== picked.key)
						: [...selectedKeysRef.current, picked.key];
					setCategory(parsed.category);
					setSelectedIndex(parsed.idx);
					setSelectedKeys(nextList.length > 0 ? nextList : [picked.key]);
				} else {
					setCategory(parsed.category);
					setSelectedIndex(parsed.idx);
					setSelectedKeys([picked.key]);
				}
				setLastClickedKey(picked.key);
				setStatusMsg(`Selected ${picked.label} (Layer: ${picked.layerId}).`);
			}
		};

		const onContextMenu = (e: MouseEvent) => e.preventDefault();
		const onKeyUpFly = (e: KeyboardEvent) => flyKeysRef.current.delete(e.code);

		renderer.domElement.addEventListener("pointerdown", onPointerDown);
		window.addEventListener("pointermove", onPointerMove);
		window.addEventListener("pointerup", onPointerUp);
		renderer.domElement.addEventListener("contextmenu", onContextMenu);
		window.addEventListener("keyup", onKeyUpFly);

		const onResize = () => {
			if (!host) return;
			const rw = host.clientWidth || 720;
			const rh = Math.max(320, host.clientHeight || 540);
			camera.aspect = rw / rh;
			camera.updateProjectionMatrix();
			renderer.setSize(rw, rh);
		};
		window.addEventListener("resize", onResize);

		let rafId = 0;
		let prevMs = performance.now();
		const tick = () => {
			rafId = window.requestAnimationFrame(tick);
			const nowMs = performance.now();
			const dt = Math.min(0.05, (nowMs - prevMs) / 1000);
			prevMs = nowMs;

			if (cameraStateRef.current.mode === "fly_wasd" && !isTransformingRef.current) {
				orbit.enabled = false;
				const spd = cameraStateRef.current.flySpeed * dt;
				const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
				const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
				const up = new THREE.Vector3(0, 1, 0);
				if (KeybindManager.isActionHeld("fly_forward", flyKeysRef.current)) camera.position.addScaledVector(fwd, spd);
				if (KeybindManager.isActionHeld("fly_back", flyKeysRef.current)) camera.position.addScaledVector(fwd, -spd);
				if (KeybindManager.isActionHeld("fly_right", flyKeysRef.current)) camera.position.addScaledVector(right, spd);
				if (KeybindManager.isActionHeld("fly_left", flyKeysRef.current)) camera.position.addScaledVector(right, -spd);
				if (KeybindManager.isActionHeld("fly_up", flyKeysRef.current)) camera.position.addScaledVector(up, spd);
				if (KeybindManager.isActionHeld("fly_down", flyKeysRef.current)) camera.position.addScaledVector(up, -spd);
				orbit.target.copy(camera.position).addScaledVector(fwd, 4);
			} else if (!isTransformingRef.current) {
				orbit.enabled = true;
				if (cameraStateRef.current.mode === "orbit_fixed") {
					orbit.target.set(
						cameraStateRef.current.fixedOrigin[0],
						cameraStateRef.current.fixedOrigin[1],
						cameraStateRef.current.fixedOrigin[2],
					);
				}
				orbit.update();
			}

			renderer.render(scene, camera);
		};
		tick();

		return () => {
			window.cancelAnimationFrame(rafId);
			window.removeEventListener("resize", onResize);
			renderer.domElement.removeEventListener("pointerdown", onPointerDown);
			window.removeEventListener("pointermove", onPointerMove);
			window.removeEventListener("pointerup", onPointerUp);
			renderer.domElement.removeEventListener("contextmenu", onContextMenu);
			window.removeEventListener("keyup", onKeyUpFly);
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
	}, [commitTransformedObjectsToBundle]);

	// Rebuild Three.js scene preview ONLY when NOT mid-drag!
	useEffect(() => {
		const ctx = threeRef.current;
		if (!ctx || isTransformingRef.current) return;

		ctx.transform.detach();
		ctx.elementMeshes.clear();
		ctx.navNodeMeshes.clear();
		ctx.floorPickMeshes = [];

		const clearGroup = (grp: THREE.Group) => {
			while (grp.children.length > 0) {
				grp.remove(grp.children[0]);
			}
		};
		clearGroup(ctx.houseGroup);
		clearGroup(ctx.colliderGroup);
		clearGroup(ctx.navGroup);
		clearGroup(ctx.selectionGroup);

		const built = HouseBuilder.build(ctx.palette, bundle);
		ctx.houseGroup.add(built.root);
		ctx.floorPickMeshes = built.surfaceMeshes;

		const selSet = new Set(selectedKeys);

		// Tag recommended slot rings with layer visibility & selection
		bundle.meta.recommendedSlots.forEach((slot, idx) => {
			const ring = built.slotRings.get(slot.id);
			if (ring) {
				const lId = getHouseItemLayerId(bundle, "recommendedSlots", idx, layers);
				ring.visible = EditorLayerUtils.isLayerVisible(lId, layers);
				ring.userData.slotIndex = idx;
				ring.userData.editorCategory = "recommendedSlots";
				ring.userData.editorIdx = idx;
				ctx.elementMeshes.set(makeHouseItemKey("recommendedSlots", idx), ring);
			}
		});

		// Index built meshes and enforce layer visibility
		built.root.traverse((obj) => {
			const t = obj.userData.editorElementType as string | undefined;
			const idx = obj.userData.editorIndex as number | undefined;
			if (!t || idx === undefined) return;
			const cat: ElementCategory =
				t === "floor"
					? "ceilingsAndFloors"
					: t === "wall"
						? "walls"
						: t === "furnishing"
							? "furnishings"
							: t === "prop"
								? "props"
								: t === "railing"
									? "upperRailing"
									: "windows";
			const lId = getHouseItemLayerId(bundle, cat, idx, layers);
			obj.visible = EditorLayerUtils.isLayerVisible(lId, layers);
			obj.userData.editorCategory = cat;
			obj.userData.editorIdx = idx;
			ctx.elementMeshes.set(makeHouseItemKey(cat, idx), obj);
		});

		// Collider Wireframes
		bundle.geometry.colliders.forEach((col, idx) => {
			const lId = getHouseItemLayerId(bundle, "colliders", idx, layers);
			const layerVis = EditorLayerUtils.isLayerVisible(lId, layers);
			const key = makeHouseItemKey("colliders", idx);
			const isSel = mode === "house" && selSet.has(key);
			if (!layerVis || (!showColliders && !isSel)) {
				return;
			}
			const w = Math.max(0.05, col.maxX - col.minX);
			const h = Math.max(0.05, col.maxY - col.minY);
			const d = Math.max(0.05, col.maxZ - col.minZ);
			const cx = (col.minX + col.maxX) * 0.5;
			const cy = (col.minY + col.maxY) * 0.5;
			const cz = (col.minZ + col.maxZ) * 0.5;

			const isEnabled = col.enabled !== false;
			const colorHex = isSel ? 0xa3e635 : isEnabled ? 0x22c55e : 0x64748b;

			const wireMesh = new THREE.Mesh(
				new THREE.BoxGeometry(w, h, d),
				new THREE.MeshBasicMaterial({
					color: colorHex,
					wireframe: true,
					transparent: true,
					opacity: isSel ? 0.95 : 0.42,
				}),
			);
			wireMesh.position.set(cx, cy, cz);
			const [crx, cry, crz] = RotationDegreesUtils.resolveEulerRadians(
				col.rotDeg,
				undefined,
				col.rotY,
			);
			wireMesh.rotation.set(crx, cry, crz);
			wireMesh.userData.colliderIndex = idx;
			wireMesh.userData.editorCategory = "colliders";
			wireMesh.userData.editorIdx = idx;
			ctx.colliderGroup.add(wireMesh);
			ctx.elementMeshes.set(key, wireMesh);
		});

		// Element-attached Collider Component wireframes
		if (showColliders) {
			const boxCats = ["walls", "ceilingsAndFloors", "furnishings", "upperRailing"] as const;
			for (const bCat of boxCats) {
				bundle.geometry[bCat].forEach((el, idx) => {
					if (!el.collider?.enabled) return;
					const lId = getHouseItemLayerId(bundle, bCat, idx, layers);
					if (!EditorLayerUtils.isLayerVisible(lId, layers)) return;
					const compSize = el.collider.size ?? el.size;
					const compOff = el.collider.offset ?? [0, 0, 0];
					const [erx, ery, erz] = RotationDegreesUtils.resolveEulerRadians(
						el.rotDeg,
						el.rot,
						el.rotY,
					);
					const [crx, cry, crz] = RotationDegreesUtils.resolveEulerRadians(el.collider.rotDeg);
					const offVec = new THREE.Vector3(compOff[0], compOff[1], compOff[2]).applyEuler(
						new THREE.Euler(erx, ery, erz, "XYZ"),
					);
					const compWire = new THREE.Mesh(
						new THREE.BoxGeometry(
							Math.max(0.04, compSize[0]),
							Math.max(0.04, compSize[1]),
							Math.max(0.04, compSize[2]),
						),
						new THREE.MeshBasicMaterial({
							color: 0x34d399,
							wireframe: true,
							transparent: true,
							opacity: 0.65,
						}),
					);
					compWire.position.set(el.pos[0] + offVec.x, el.pos[1] + offVec.y, el.pos[2] + offVec.z);
					compWire.rotation.set(erx + crx, ery + cry, erz + crz);
					ctx.colliderGroup.add(compWire);
				});
			}

			// 3D Prop Colliders wireframe preview
			(bundle.geometry.props ?? []).forEach((prop, idx) => {
				if (prop.colliderEnabled === false) return;
				const lId = getHouseItemLayerId(bundle, "props", idx, layers);
				if (!EditorLayerUtils.isLayerVisible(lId, layers)) return;
				const geoDef = ElectricalCatalog.getGeometryForProp(prop.partId);
				const cols = PartSubpartUtils.collectPropColliders(geoDef, prop);
				for (const col of cols) {
					const cw = Math.max(0.04, col.maxX - col.minX);
					const ch = Math.max(0.04, col.maxY - col.minY);
					const cd = Math.max(0.04, col.maxZ - col.minZ);
					const compWire = new THREE.Mesh(
						new THREE.BoxGeometry(cw, ch, cd),
						new THREE.MeshBasicMaterial({
							color: 0x34d399,
							wireframe: true,
							transparent: true,
							opacity: 0.65,
						}),
					);
					compWire.position.set(
						(col.minX + col.maxX) * 0.5,
						(col.minY + col.maxY) * 0.5,
						(col.minZ + col.maxZ) * 0.5,
					);
					const [crx, cry, crz] = RotationDegreesUtils.resolveEulerRadians(col.rotDeg, undefined, col.rotY);
					compWire.rotation.set(crx, cry, crz);
					ctx.colliderGroup.add(compWire);
				}
			});
		}

		// Rooms as unified pickable, resizable, rotatable 3D volumes
		bundle.meta.rooms.forEach((rm, idx) => {
			const key = makeHouseItemKey("rooms", idx);
			const lId = getHouseItemLayerId(bundle, "rooms", idx, layers);
			if (!EditorLayerUtils.isLayerVisible(lId, layers)) return;
			const isSel = mode === "house" && selSet.has(key);
			const w = Math.max(0.2, rm.maxX - rm.minX);
			const h = Math.max(0.2, rm.maxY - rm.minY);
			const d = Math.max(0.2, rm.maxZ - rm.minZ);
			const boxGeo = new THREE.BoxGeometry(w, h, d);
			const roomMesh = new THREE.Mesh(
				boxGeo,
				new THREE.MeshBasicMaterial({
					color: isSel ? 0xfb7185 : 0x38bdf8,
					transparent: true,
					opacity: isSel ? 0.14 : 0.035,
					depthWrite: false,
				}),
			);
			const edges = new THREE.EdgesGeometry(boxGeo);
			const edgeLines = new THREE.LineSegments(
				edges,
				new THREE.LineBasicMaterial({
					color: isSel ? 0xfb7185 : 0x38bdf8,
					transparent: true,
					opacity: isSel ? 0.95 : 0.34,
				}),
			);
			roomMesh.add(edgeLines);
			roomMesh.position.set(
				(rm.minX + rm.maxX) * 0.5,
				(rm.minY + rm.maxY) * 0.5,
				(rm.minZ + rm.maxZ) * 0.5,
			);
			const [rrx, rry, rrz] = RotationDegreesUtils.resolveEulerRadians(rm.rotDeg);
			roomMesh.rotation.set(rrx, rry, rrz);
			roomMesh.userData.roomIndex = idx;
			roomMesh.userData.editorCategory = "rooms";
			roomMesh.userData.editorIdx = idx;
			ctx.houseGroup.add(roomMesh);
			ctx.elementMeshes.set(key, roomMesh);
		});

		// Outline BoxHelpers for all multi-selected items
		if (mode === "house") {
			for (const sKey of selectedKeys) {
				const obj = ctx.elementMeshes.get(sKey);
				if (obj && obj.visible) {
					const helper = new THREE.BoxHelper(obj, sKey === primaryKey ? 0xf59e0b : 0x38bdf8);
					ctx.selectionGroup.add(helper);
				}
			}

			const target = ctx.elementMeshes.get(primaryKey);
			if (target && target.visible) {
				const targetLayer = getHouseItemLayerId(bundle, category, selectedIndex, layers);
				const lDef = layers.find((l) => l.id === targetLayer);
				if (!lDef?.locked) {
					ctx.transform.attach(target);
				}
			}
		}

		// NavMesh spheres + edges
		if (mode === "navmesh" && bundle.meta.navMesh) {
			const nm = bundle.meta.navMesh;
			const nodeById = new Map(nm.nodes.map((n) => [n.id, n]));
			const linePos: number[] = [];
			for (const edge of nm.edges) {
				const a = nodeById.get(edge.a);
				const b = nodeById.get(edge.b);
				if (!a || !b) continue;
				linePos.push(a.x, a.y + 0.14, a.z, b.x, b.y + 0.14, b.z);
			}
			if (linePos.length > 0) {
				const edgeGeo = new THREE.BufferGeometry();
				edgeGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePos, 3));
				ctx.navGroup.add(
					new THREE.LineSegments(
						edgeGeo,
						new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 }),
					),
				);
			}

			const sphereGeo = new THREE.SphereGeometry(0.14, 12, 10);
			for (const n of nm.nodes) {
				const isSel = n.id === selectedNodeId;
				const isSrc = n.id === connectSourceNodeId;
				const col = isSel
					? 0x84cc16
					: isSrc
						? 0xf43f5e
						: n.floorTag === "upper"
							? 0x38bdf8
							: n.floorTag === "basement"
								? 0xa855f7
								: n.floorTag === "stair"
									? 0xf97316
									: 0xfacc15;
				const mesh = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: col }));
				mesh.position.set(n.x, n.y + 0.15, n.z);
				mesh.userData.navNodeId = n.id;
				ctx.navGroup.add(mesh);
				ctx.navNodeMeshes.set(n.id, mesh);
				if (isSel) {
					ctx.transform.attach(mesh);
				}
			}

			if (testPathPoints.length >= 2) {
				const pts = testPathPoints.map((p) => new THREE.Vector3(p.x, p.y + 0.25, p.z));
				ctx.navGroup.add(
					new THREE.Line(
						new THREE.BufferGeometry().setFromPoints(pts),
						new THREE.LineBasicMaterial({ color: 0x4ade80 }),
					),
				);
			}
		}
	}, [
		bundle,
		layers,
		mode,
		category,
		selectedIndex,
		primaryKey,
		selectedKeys,
		showColliders,
		selectedNodeId,
		connectSourceNodeId,
		testPathPoints,
	]);

	const handleSnapCameraView = useCallback((preset: EditorCoreTypes.EditorCameraViewPreset) => {
		const ctx = threeRef.current;
		if (!ctx) return;
		const pivot = cameraStateRef.current.fixedOrigin;
		const origin = new THREE.Vector3(pivot[0], pivot[1], pivot[2]);
		if (preset === "top") {
			ctx.camera.position.set(origin.x, origin.y + 18, origin.z + 0.01);
		} else if (preset === "front") {
			ctx.camera.position.set(origin.x, origin.y + 1.2, origin.z + 17);
		} else if (preset === "side") {
			ctx.camera.position.set(origin.x + 17, origin.y + 1.2, origin.z);
		} else {
			ctx.camera.position.set(origin.x + 11, origin.y + 8.6, origin.z + 12);
		}
		ctx.orbit.target.copy(origin);
		ctx.camera.lookAt(origin);
		ctx.orbit.update();
	}, []);

	const handleFocusSelection = useCallback(() => {
		const ctx = threeRef.current;
		if (!ctx) return;
		const center = getHouseItemWorldCenter(bundleRef.current, categoryRef.current, selectedIndexRef.current);
		const dir = ctx.camera.position.clone().sub(ctx.orbit.target).normalize();
		if (dir.lengthSq() < 0.01) dir.set(1, 0.8, 1).normalize();
		const nextCamPos = center.clone().addScaledVector(dir, 5.5);
		ctx.camera.position.copy(nextCamPos);
		if (cameraStateRef.current.mode === "orbit_fixed") {
			setCameraState((prev) => ({
				...prev,
				fixedOrigin: [clampNum(center.x), clampNum(center.y), clampNum(center.z)],
			}));
		} else {
			ctx.orbit.target.copy(center);
			ctx.orbit.update();
		}
		setStatusMsg(`Focused camera on (${center.x.toFixed(2)}, ${center.y.toFixed(2)}, ${center.z.toFixed(2)}).`);
	}, []);

	const handleDuplicateSelected = useCallback(() => {
		const addedKeys: string[] = [];
		setBundle((prev) => {
			const next = structuredClone(prev);
			for (const key of selectedKeysRef.current) {
				const parsed = parseHouseItemKey(key);
				if (!parsed) continue;
				const { category: cat, idx } = parsed;
				if (cat === "walls" || cat === "ceilingsAndFloors" || cat === "furnishings" || cat === "upperRailing") {
					const src = next.geometry[cat][idx];
					if (src) {
						const copy = structuredClone(src);
						copy.id = `${src.id ?? cat}_dup_${Date.now().toString(36).slice(-4)}`;
						copy.label = `${src.label ?? src.id ?? cat} Copy`;
						copy.pos = [clampNum(src.pos[0] + 0.5), src.pos[1], clampNum(src.pos[2] + 0.5)];
						next.geometry[cat].push(copy);
						addedKeys.push(makeHouseItemKey(cat, next.geometry[cat].length - 1));
					}
				} else if (cat === "props") {
					const src = next.geometry.props?.[idx];
					if (src) {
						next.geometry.props = next.geometry.props ?? [];
						const copy = structuredClone(src);
						copy.id = `${src.id}_dup_${Date.now().toString(36).slice(-4)}`;
						copy.label = `${src.label ?? src.partId} Copy`;
						copy.pos = [clampNum(src.pos[0] + 0.6), src.pos[1], clampNum(src.pos[2] + 0.6)];
						next.geometry.props.push(copy);
						addedKeys.push(makeHouseItemKey("props", next.geometry.props.length - 1));
					}
				} else if (cat === "colliders") {
					const src = next.geometry.colliders[idx];
					if (src) {
						const copy = structuredClone(src);
						copy.id = `col_dup_${Date.now().toString(36).slice(-4)}`;
						copy.minX += 0.5;
						copy.maxX += 0.5;
						next.geometry.colliders.push(copy);
						addedKeys.push(makeHouseItemKey(cat, next.geometry.colliders.length - 1));
					}
				} else if (cat === "windows") {
					const src = next.geometry.windows[idx];
					if (src) {
						const copy = structuredClone(src);
						copy.id = `win_dup_${Date.now().toString(36).slice(-4)}`;
						copy.pos = [clampNum(src.pos[0] + 0.5), src.pos[1], src.pos[2]];
						next.geometry.windows.push(copy);
						addedKeys.push(makeHouseItemKey(cat, next.geometry.windows.length - 1));
					}
				}
			}
			return next;
		});
		if (addedKeys.length > 0) {
			const first = parseHouseItemKey(addedKeys[0]);
			if (first) {
				setCategory(first.category);
				setSelectedIndex(first.idx);
			}
			setSelectedKeys(addedKeys);
			setStatusMsg(`Duplicated ${addedKeys.length} item(s).`);
		}
	}, []);

	const handleDeleteSelected = useCallback(() => {
		if (selectedKeysRef.current.length === 0) return;
		const byCat = new Map<ElementCategory, number[]>();
		for (const k of selectedKeysRef.current) {
			const parsed = parseHouseItemKey(k);
			if (!parsed) continue;
			const lId = getHouseItemLayerId(bundleRef.current, parsed.category, parsed.idx, layersRef.current);
			if (layersRef.current.find((l) => l.id === lId)?.locked) continue;
			const arr = byCat.get(parsed.category) ?? [];
			arr.push(parsed.idx);
			byCat.set(parsed.category, arr);
		}
		if (byCat.size === 0) {
			setStatusMsg("Cannot delete: selected layer is locked.");
			return;
		}
		setBundle((prev) => {
			const next = structuredClone(prev);
			for (const [cat, idxs] of byCat) {
				const sortedDesc = [...idxs].sort((a, b) => b - a);
				for (const idx of sortedDesc) {
					if (cat === "rooms") next.meta.rooms.splice(idx, 1);
					else if (cat === "recommendedSlots") next.meta.recommendedSlots.splice(idx, 1);
					else if (cat === "props") next.geometry.props?.splice(idx, 1);
					else next.geometry[cat].splice(idx, 1);
				}
			}
			return next;
		});
		setSelectedIndex(0);
		setSelectedKeys([]);
		setStatusMsg("Deleted selected unlocked element(s).");
	}, []);

	const handleSaveHouse = useCallback(() => {
		const trimmedId = bundle.meta.id.trim() || `custom_house_${Date.now().toString(36).slice(-4)}`;
		const toSave: HouseLoaderTypes.LoadedHouseBundle = {
			...bundle,
			meta: {
				...bundle.meta,
				id: trimmedId,
				isCustom: true,
			},
			geometry: {
				...bundle.geometry,
				layers,
			},
		};
		DeveloperContentStore.saveCustomHouse(toSave);
		setBundle(toSave);
		setHouseIds(HouseLoader.listHouseIds());
		setSelectedHouseId(trimmedId);
		onHouseSaved(toSave);
		setStatusMsg(`Saved house "${toSave.meta.name}" (${trimmedId}) with layers & colliders!`);
	}, [bundle, layers, onHouseSaved]);

	// Keyboard handler via layered KeybindManager!
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			flyKeysRef.current.add(e.code);
			const match = KeybindManager.resolveEvent(e, { groupId: "house_editor" });
			if (!match) return;

			const act = match.binding.action;
			if (act === "axis_lock_x") {
				e.preventDefault();
				setAxisConstraint((p) => (p === "X" ? "free" : "X"));
			} else if (act === "axis_lock_y") {
				e.preventDefault();
				setAxisConstraint((p) => (p === "Y" ? "free" : "Y"));
			} else if (act === "axis_lock_z") {
				e.preventDefault();
				setAxisConstraint((p) => (p === "Z" ? "free" : "Z"));
			} else if (act === "cancel_transform") {
				if (axisConstraint !== "free" || selectionMode === "marquee") {
					e.preventDefault();
					e.stopImmediatePropagation();
					setAxisConstraint("free");
					setSelectionMode("click");
				}
			} else if (act === "mode_translate") {
				e.preventDefault();
				e.stopImmediatePropagation();
				setGizmoMode("translate");
			} else if (act === "mode_rotate") {
				e.preventDefault();
				e.stopImmediatePropagation();
				setGizmoMode("rotate");
			} else if (act === "mode_scale") {
				e.preventDefault();
				e.stopImmediatePropagation();
				setGizmoMode("scale");
			} else if (act === "toggle_marquee") {
				e.preventDefault();
				e.stopImmediatePropagation();
				setSelectionMode((m) => (m === "click" ? "marquee" : "click"));
			} else if (act === "focus_selection") {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleFocusSelection();
			} else if (act === "toggle_snap") {
				e.preventDefault();
				e.stopImmediatePropagation();
				setGridConfig((g) => ({ ...g, snapEnabled: !g.snapEnabled }));
			} else if (act === "toggle_grid") {
				e.preventDefault();
				e.stopImmediatePropagation();
				setGridConfig((g) => ({ ...g, enabled: !g.enabled }));
			} else if (act === "toggle_limit_layer") {
				e.preventDefault();
				e.stopImmediatePropagation();
				setLimitSelectionToActiveLayer((l) => !l);
			} else if (act === "duplicate_selected") {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleDuplicateSelected();
			} else if (act === "select_all") {
				e.preventDefault();
				e.stopImmediatePropagation();
				const eligible = hierarchyItems
					.filter((it) =>
						EditorLayerUtils.isItemSelectable(it.layerId, layers, activeLayerId, limitSelectionToActiveLayer),
					)
					.map((it) => it.key);
				setSelectedKeys(eligible);
				if (eligible[0]) {
					const parsed = parseHouseItemKey(eligible[0]);
					if (parsed) {
						setCategory(parsed.category);
						setSelectedIndex(parsed.idx);
					}
				}
			} else if (act === "delete_selected") {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleDeleteSelected();
			} else if (act === "editor_save") {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleSaveHouse();
			} else if (act === "cam_persp") {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleSnapCameraView("persp");
			} else if (act === "cam_top") {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleSnapCameraView("top");
			} else if (act === "cam_front") {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleSnapCameraView("front");
			} else if (act === "cam_side") {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleSnapCameraView("side");
			}
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [
		axisConstraint,
		hierarchyItems,
		layers,
		activeLayerId,
		limitSelectionToActiveLayer,
		handleFocusSelection,
		handleDuplicateSelected,
		handleDeleteSelected,
		handleSaveHouse,
		handleSnapCameraView,
	]);

	// Layer CRUD handlers
	const handleAssignKeysToLayer = useCallback((keys: string[], targetLayerId: string) => {
		setBundle((prev) => {
			const next = structuredClone(prev);
			for (const k of keys) {
				const parsed = parseHouseItemKey(k);
				if (!parsed) continue;
				const { category: cat, idx } = parsed;
				if (cat === "rooms" && next.meta.rooms[idx]) next.meta.rooms[idx].layerId = targetLayerId;
				else if (cat === "recommendedSlots" && next.meta.recommendedSlots[idx])
					next.meta.recommendedSlots[idx].layerId = targetLayerId;
				else if (cat === "colliders" && next.geometry.colliders[idx])
					next.geometry.colliders[idx].layerId = targetLayerId;
				else if (cat === "windows" && next.geometry.windows[idx])
					next.geometry.windows[idx].layerId = targetLayerId;
				else if (cat === "props" && next.geometry.props?.[idx])
					next.geometry.props[idx].layerId = targetLayerId;
				else if (
					(cat === "walls" || cat === "ceilingsAndFloors" || cat === "furnishings" || cat === "upperRailing") &&
					next.geometry[cat][idx]
				) {
					next.geometry[cat][idx].layerId = targetLayerId;
				}
			}
			return next;
		});
		setStatusMsg(`Moved ${keys.length} item(s) to layer "${targetLayerId}".`);
	}, []);

	const migrateBundleLayerIds = (
		draft: HouseLoaderTypes.LoadedHouseBundle,
		oldId: string,
		newId: string,
	) => {
		const cats: Array<"walls" | "ceilingsAndFloors" | "furnishings" | "upperRailing"> = [
			"walls",
			"ceilingsAndFloors",
			"furnishings",
			"upperRailing",
		];
		for (const c of cats) {
			for (const el of draft.geometry[c]) {
				if ((el.layerId ?? EditorLayerUtils.defaultHouseLayerForCategory(c)) === oldId) {
					el.layerId = newId;
				}
			}
		}
		for (const p of draft.geometry.props ?? []) {
			if ((p.layerId ?? "furnishings") === oldId) p.layerId = newId;
		}
		for (const w of draft.geometry.windows) {
			if ((w.layerId ?? "openings") === oldId) w.layerId = newId;
		}
		for (const col of draft.geometry.colliders) {
			if ((col.layerId ?? "colliders") === oldId) col.layerId = newId;
		}
		for (const slot of draft.meta.recommendedSlots) {
			if ((slot.layerId ?? "slots") === oldId) slot.layerId = newId;
		}
		for (const rm of draft.meta.rooms) {
			if ((rm.layerId ?? "slots") === oldId) rm.layerId = newId;
		}
	};

	const handleAutoGenerateColliders = () => {
		const generated = HouseLayout.rebuildCollidersFromGeometry(bundle.geometry).map((c) => ({
			...c,
			layerId: "colliders",
		}));
		setBundle((prev) => ({
			...prev,
			geometry: { ...prev.geometry, colliders: generated },
		}));
		applyPrimarySelection("colliders:0");
		setStatusMsg(`Generated ${generated.length} colliders.`);
	};

	const handleAddElement = () => {
		const targetLayer = activeLayerId;
		let nextLen = 0;
		setBundle((prev) => {
			const next = structuredClone(prev);
			if (category === "walls" || category === "ceilingsAndFloors" || category === "furnishings" || category === "upperRailing") {
				const newBox: HouseLoaderTypes.HouseBoxElement =
					category === "walls"
						? {
								id: `wall_${Date.now().toString(36).slice(-4)}`,
								label: "Custom Wall",
								layerId: targetLayer,
								size: [2.4, 2.8, 0.22],
								pos: [0, 1.4, 0],
								rotDeg: [0, 0, 0],
								rotY: 0,
								material: "wallpaperWarm",
								mount: true,
							}
						: category === "ceilingsAndFloors"
							? {
									id: `floor_${Date.now().toString(36).slice(-4)}`,
									label: "Custom Floor Slab",
									layerId: targetLayer,
									size: [4.0, 0.2, 4.0],
									pos: [0, -0.1, 0],
									rotDeg: [0, 0, 0],
									rotY: 0,
									material: "woodFloor",
									mount: true,
								}
							: {
									id: `obj_${Date.now().toString(36).slice(-4)}`,
									label: category === "upperRailing" ? "Custom Railing" : "Custom Prop",
									layerId: targetLayer,
									size: [1.2, 0.85, 0.7],
									pos: [0, 0.43, 0],
									rotDeg: [0, 0, 0],
									rotY: 0,
									material: "trimWood",
								};
				next.geometry[category].push(newBox);
				nextLen = next.geometry[category].length;
			} else if (category === "props") {
				const propMeta = ElectricalCatalog.PROPS[selectedAddPropId];
				next.geometry.props = next.geometry.props ?? [];
				next.geometry.props.push({
					id: `prop_${selectedAddPropId}_${Date.now().toString(36).slice(-4)}`,
					partId: selectedAddPropId,
					label: propMeta?.name ?? selectedAddPropId,
					layerId: targetLayer,
					pos: [0, 0, 8.2],
					rotDeg: [0, 0, 0],
					scale: [1, 1, 1],
					colliderEnabled: true,
					castShadow: true,
					interactable: propMeta?.interactable ? structuredClone(propMeta.interactable) : undefined,
				});
				nextLen = next.geometry.props.length;
			} else if (category === "windows") {
				next.geometry.windows.push({
					id: `win_${Date.now().toString(36).slice(-4)}`,
					label: "Custom Window",
					layerId: targetLayer,
					pos: [0, 1.5, 5.2],
					rotDeg: [0, 0, 0],
					rotY: 0,
					width: 1.36,
					height: 1.36,
				});
				nextLen = next.geometry.windows.length;
			} else if (category === "colliders") {
				next.geometry.colliders.push({
					id: `col_${Date.now().toString(36).slice(-4)}`,
					label: "Custom Collider",
					layerId: targetLayer,
					minX: -0.6,
					maxX: 0.6,
					minY: 0,
					maxY: 2.8,
					minZ: -0.2,
					maxZ: 0.2,
					rotDeg: [0, 0, 0],
					rotY: 0,
					enabled: true,
				});
				nextLen = next.geometry.colliders.length;
			} else if (category === "recommendedSlots") {
				next.meta.recommendedSlots.push({
					id: `slot_${Date.now().toString(36).slice(-4)}`,
					room: next.meta.rooms[0]?.id ?? "vestibule",
					kind: "lamp",
					label: "Custom Mount Slot",
					layerId: targetLayer,
					hintSubType: "fixed_brass",
					position: { x: 0, y: 2.88, z: 0 },
					normal: { x: 0, y: -1, z: 0 },
				});
				nextLen = next.meta.recommendedSlots.length;
			} else if (category === "rooms") {
				next.meta.rooms.push({
					id: `room_${next.meta.rooms.length + 1}`,
					label: "New Room",
					layerId: targetLayer,
					minX: -2,
					maxX: 2,
					minY: 0,
					maxY: 3,
					minZ: -2,
					maxZ: 2,
					rotDeg: [0, 0, 0],
				});
				nextLen = next.meta.rooms.length;
			}
			return next;
		});
		const newIdx = Math.max(0, nextLen - 1);
		applyPrimarySelection(makeHouseItemKey(category, newIdx));
		setStatusMsg(`Added item to ${category} (Layer: ${targetLayer}).`);
	};

	// NavMesh handlers
	const handleGenerateNavMesh = () => {
		const nm = GrandmaPathfinder.generateNavMeshFromBundle(bundle);
		setBundle((prev) => ({ ...prev, meta: { ...prev.meta, navMesh: nm } }));
		setSelectedNodeId(nm.nodes[0]?.id ?? null);
		setTestPathPoints([]);
		setStatusMsg(`Generated NavMesh with ${nm.nodes.length} nodes and ${nm.edges.length} edges.`);
	};

	const handleClearNavMesh = () => {
		setBundle((prev) => ({ ...prev, meta: { ...prev.meta, navMesh: { nodes: [], edges: [] } } }));
		setSelectedNodeId(null);
		setConnectSourceNodeId(null);
		setTestPathPoints([]);
		setStatusMsg("Cleared house NavMesh.");
	};

	const handleAddNavNode = () => {
		const id = `nm_${Date.now().toString(36).slice(-5)}`;
		setBundle((prev) => {
			const nm = prev.meta.navMesh ?? { nodes: [], edges: [] };
			return {
				...prev,
				meta: {
					...prev.meta,
					navMesh: {
						nodes: [...nm.nodes, { id, x: 0, y: 0, z: 0, floorTag: "ground" }],
						edges: nm.edges,
					},
				},
			};
		});
		setSelectedNodeId(id);
	};

	const handleDeleteSelectedNavNode = () => {
		if (!selectedNodeId) return;
		setBundle((prev) => {
			const nm = prev.meta.navMesh;
			if (!nm) return prev;
			return {
				...prev,
				meta: {
					...prev.meta,
					navMesh: {
						nodes: nm.nodes.filter((n) => n.id !== selectedNodeId),
						edges: nm.edges.filter((e) => e.a !== selectedNodeId && e.b !== selectedNodeId),
					},
				},
			};
		});
		setSelectedNodeId(null);
		setConnectSourceNodeId(null);
	};

	const handleTestNavMeshPath = () => {
		const prevActive = HouseLayout.getHouseBundle();
		HouseLayout.setActiveHouse(bundle.meta.id, bundle);
		GrandmaPathfinder.invalidateCache();
		const start = bundle.meta.grandmaDoorSpawn.doorEntryPoint;
		const end =
			bundle.meta.grandmaWaypoints[bundle.meta.grandmaWaypoints.length - 1]?.position ??
			bundle.meta.grandmaBedPose.position;
		const pts = GrandmaPathfinder.findPath(start, end);
		HouseLayout.setActiveHouse(prevActive.meta.id, prevActive);
		GrandmaPathfinder.invalidateCache();
		setTestPathPoints(pts);
		setStatusMsg(`A* path solved with ${pts.length} waypoints from door to bedroom.`);
	};

	const selectedNavNode = bundle.meta.navMesh?.nodes.find((n) => n.id === selectedNodeId) ?? null;

	const renderSelectedInspector = () => {
		const currentLayer = getHouseItemLayerId(bundle, category, selectedIndex, layers);
		const layerSelector = (onChangeLayer: (nextId: string) => void) => (
			<label className="block text-[11px] text-stone-400">
				Assigned Layer
				<select
					data-testid="inspector-item-layer-select"
					value={currentLayer}
					onChange={(e) => onChangeLayer(e.target.value)}
					className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
				>
					{layers.map((l) => (
						<option key={l.id} value={l.id}>
							{l.label} ({l.id})
						</option>
					))}
				</select>
			</label>
		);

		if (category === "walls" || category === "ceilingsAndFloors" || category === "furnishings" || category === "upperRailing") {
			const item = bundle.geometry[category][selectedIndex];
			if (!item) return <div className="text-xs text-stone-400">No item selected.</div>;
			const curRotDeg = RotationDegreesUtils.resolveEulerDegrees(item.rotDeg, item.rot, item.rotY);
			const updateBox = (patch: Partial<HouseLoaderTypes.HouseBoxElement>) => {
				setBundle((prev) => {
					const next = structuredClone(prev);
					Object.assign(next.geometry[category][selectedIndex], patch);
					return next;
				});
			};
			return (
				<div className="space-y-2.5 text-xs">
					<div className="flex items-center justify-between gap-2">
						<span className="font-bold text-stone-100">
							{item.label ?? item.id ?? `Item #${selectedIndex + 1}`}
						</span>
						<span className="font-mono text-[10px] text-stone-400">ID: {item.id ?? "none"}</span>
					</div>
					{layerSelector((layerId) => updateBox({ layerId }))}
					<div className="grid grid-cols-2 gap-1.5">
						<label className="text-[11px] text-stone-400">
							ID (Routine Target)
							<input
								type="text"
								value={item.id ?? ""}
								onChange={(e) => updateBox({ id: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Label
							<input
								type="text"
								value={item.label ?? ""}
								onChange={(e) => updateBox({ label: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
							/>
						</label>
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						{(["X", "Y", "Z"] as const).map((axis, i) => (
							<label key={axis} className="text-[11px] text-stone-400">
								Pos {axis}
								<input
									type="number"
									step={0.1}
									value={item.pos[i]}
									onChange={(e) => {
										const nextPos: [number, number, number] = [...item.pos] as [number, number, number];
										nextPos[i] = clampNum(Number(e.target.value));
										updateBox({ pos: nextPos });
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						{(["W", "H", "D"] as const).map((dim, i) => (
							<label key={dim} className="text-[11px] text-stone-400">
								Size {dim}
								<input
									type="number"
									step={0.05}
									min={0.05}
									value={item.size[i]}
									onChange={(e) => {
										const nextSize: [number, number, number] = [...item.size] as [number, number, number];
										nextSize[i] = Math.max(0.05, clampNum(Number(e.target.value), 0.1));
										updateBox({ size: nextSize });
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						{(["X°", "Y°", "Z°"] as const).map((lbl, i) => (
							<label key={lbl} className="text-[11px] text-stone-400">
								Rot {lbl}
								<input
									type="number"
									step={5}
									data-testid={`house-box-rot-${i}`}
									value={curRotDeg[i]}
									onChange={(e) => {
										const nextDeg: [number, number, number] = [...curRotDeg] as [number, number, number];
										nextDeg[i] = RotationDegreesUtils.roundDeg(Number(e.target.value) || 0);
										updateBox({
											rotDeg: nextDeg,
											rotY: clampNum(RotationDegreesUtils.degToRad(nextDeg[1])),
											rot: undefined,
										});
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
					<label className="block text-[11px] text-stone-400">
						Material
						<select
							value={item.material}
							onChange={(e) => updateBox({ material: e.target.value })}
							className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
						>
							{HOUSE_MATERIALS.map((m) => (
								<option key={m} value={m}>
									{m}
								</option>
							))}
						</select>
					</label>
					<label className="flex items-center gap-2 text-xs text-stone-300">
						<input
							type="checkbox"
							checked={Boolean(item.mount)}
							onChange={(e) => updateBox({ mount: e.target.checked })}
							className="h-3.5 w-3.5 accent-amber-500"
						/>
						<span>Fixture &amp; Cable Mountable Surface</span>
					</label>

					{/* Collider Component */}
					<div className="space-y-1.5 rounded border border-emerald-500/30 bg-emerald-950/20 p-2">
						<label className="flex items-center justify-between text-[11px] font-semibold text-emerald-300">
							<span>Collider Component</span>
							<input
								type="checkbox"
								data-testid="house-el-collider-toggle"
								checked={Boolean(item.collider?.enabled)}
								onChange={(e) =>
									updateBox({
										collider: e.target.checked
											? {
													enabled: true,
													offset: item.collider?.offset ?? [0, 0, 0],
													size: item.collider?.size ?? [...item.size],
													rotDeg: item.collider?.rotDeg ?? [0, 0, 0],
													isTrigger: item.collider?.isTrigger ?? false,
												}
											: { ...(item.collider ?? {}), enabled: false },
									})
								}
								className="h-3.5 w-3.5 accent-emerald-500"
							/>
						</label>
						{item.collider?.enabled && (
							<div className="space-y-1.5">
								<div className="grid grid-cols-3 gap-1">
									{(["Off X", "Off Y", "Off Z"] as const).map((lbl, i) => (
										<label key={lbl} className="text-[10px] text-stone-400">
											{lbl}
											<input
												type="number"
												step={0.05}
												value={item.collider?.offset?.[i] ?? 0}
												onChange={(e) => {
													const off: [number, number, number] = [
														...(item.collider?.offset ?? [0, 0, 0]),
													] as [number, number, number];
													off[i] = clampNum(Number(e.target.value));
													updateBox({ collider: { ...item.collider!, offset: off } });
												}}
												className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
											/>
										</label>
									))}
								</div>
								<div className="grid grid-cols-3 gap-1">
									{(["Col W", "Col H", "Col D"] as const).map((lbl, i) => (
										<label key={lbl} className="text-[10px] text-stone-400">
											{lbl}
											<input
												type="number"
												step={0.05}
												min={0.05}
												value={item.collider?.size?.[i] ?? item.size[i]}
												onChange={(e) => {
													const sz: [number, number, number] = [
														...(item.collider?.size ?? item.size),
													] as [number, number, number];
													sz[i] = Math.max(0.05, clampNum(Number(e.target.value), 0.1));
													updateBox({ collider: { ...item.collider!, size: sz } });
												}}
												className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
											/>
										</label>
									))}
								</div>
								<label className="flex items-center gap-1.5 text-[10px] text-stone-300">
									<input
										type="checkbox"
										checked={Boolean(item.collider.isTrigger)}
										onChange={(e) =>
											updateBox({ collider: { ...item.collider!, isTrigger: e.target.checked } })
										}
										className="h-3 w-3 accent-emerald-500"
									/>
									<span>Trigger only (non-blocking volume)</span>
								</label>
							</div>
						)}
					</div>

					{/* Interactable Component */}
					<div className="space-y-1.5 rounded border border-stone-700 bg-stone-900/50 p-2">
						<label className="flex items-center justify-between text-[11px] font-semibold text-stone-200">
							<span>Interactable Component</span>
							<input
								type="checkbox"
								checked={Boolean(item.interactable?.enabled)}
								onChange={(e) =>
									updateBox({
										interactable: e.target.checked
											? {
													enabled: true,
													label: item.interactable?.label ?? item.label ?? "Interact",
													outlineColor: item.interactable?.outlineColor ?? "#ffffff",
													routineId: item.interactable?.routineId ?? "",
												}
											: { ...(item.interactable ?? {}), enabled: false },
									})
								}
								className="h-3.5 w-3.5 accent-amber-500"
							/>
						</label>
						{item.interactable?.enabled && (
							<div className="grid grid-cols-2 gap-1.5">
								<label className="text-[10px] text-stone-400">
									Hover Label
									<input
										type="text"
										value={item.interactable.label ?? ""}
										onChange={(e) =>
											updateBox({ interactable: { ...item.interactable!, label: e.target.value } })
										}
										className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1.5 py-0.5 text-[10px] text-stone-100"
									/>
								</label>
								<label className="text-[10px] text-stone-400">
									Routine ID
									<input
										type="text"
										value={item.interactable.routineId ?? ""}
										onChange={(e) =>
											updateBox({ interactable: { ...item.interactable!, routineId: e.target.value } })
										}
										className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1.5 py-0.5 font-mono text-[10px] text-stone-100"
									/>
								</label>
							</div>
						)}
					</div>
				</div>
			);
		}

		if (category === "props") {
			const propItem = bundle.geometry.props?.[selectedIndex];
			if (!propItem) return <div className="text-xs text-stone-400">No 3D prop selected.</div>;
			const curRotDeg = RotationDegreesUtils.resolveEulerDegrees(propItem.rotDeg);
			const curScale = propItem.scale ?? [1, 1, 1];
			const updateProp = (patch: Partial<HouseLoaderTypes.HousePropPlacementDef>) => {
				setBundle((prev) => {
					const next = structuredClone(prev);
					if (next.geometry.props?.[selectedIndex]) {
						Object.assign(next.geometry.props[selectedIndex], patch);
					}
					return next;
				});
			};
			return (
				<div className="space-y-2.5 text-xs">
					<div className="flex items-center justify-between gap-2">
						<span className="font-bold text-amber-200">
							3D Part Prop: {propItem.label ?? propItem.id}
						</span>
						<span className="font-mono text-[10px] text-stone-400">{propItem.partId}</span>
					</div>
					{layerSelector((layerId) => updateProp({ layerId }))}
					<label className="block text-[11px] text-stone-400">
						Part Asset
						<select
							data-testid="house-prop-part-select"
							value={propItem.partId}
							onChange={(e) => {
								const nextPartId = e.target.value;
								const pMeta = ElectricalCatalog.PROPS[nextPartId];
								updateProp({
									partId: nextPartId,
									label: pMeta?.name ?? propItem.label,
									interactable: pMeta?.interactable ? structuredClone(pMeta.interactable) : propItem.interactable,
								});
							}}
							className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
						>
							{propCatalogList.map((p) => (
								<option key={p.id} value={p.id}>
									{p.name} ({p.id})
								</option>
							))}
						</select>
					</label>
					<div className="grid grid-cols-2 gap-1.5">
						<label className="text-[11px] text-stone-400">
							Prop ID (Routine Target)
							<input
								type="text"
								value={propItem.id}
								onChange={(e) => updateProp({ id: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Label
							<input
								type="text"
								value={propItem.label ?? ""}
								onChange={(e) => updateProp({ label: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
							/>
						</label>
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						{(["X", "Y", "Z"] as const).map((axis, i) => (
							<label key={axis} className="text-[11px] text-stone-400">
								Pos {axis}
								<input
									type="number"
									step={0.1}
									value={propItem.pos[i]}
									onChange={(e) => {
										const nextPos: [number, number, number] = [...propItem.pos] as [number, number, number];
										nextPos[i] = clampNum(Number(e.target.value));
										updateProp({ pos: nextPos });
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						{(["X°", "Y°", "Z°"] as const).map((lbl, i) => (
							<label key={lbl} className="text-[11px] text-stone-400">
								Rot {lbl}
								<input
									type="number"
									step={5}
									value={curRotDeg[i]}
									onChange={(e) => {
										const nextDeg: [number, number, number] = [...curRotDeg] as [number, number, number];
										nextDeg[i] = RotationDegreesUtils.roundDeg(Number(e.target.value) || 0);
										updateProp({ rotDeg: nextDeg });
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						{(["Scale X", "Scale Y", "Scale Z"] as const).map((lbl, i) => (
							<label key={lbl} className="text-[11px] text-stone-400">
								{lbl}
								<input
									type="number"
									step={0.1}
									min={0.1}
									value={curScale[i]}
									onChange={(e) => {
										const nextSc: [number, number, number] = [...curScale] as [number, number, number];
										nextSc[i] = Math.max(0.1, clampNum(Number(e.target.value), 1));
										updateProp({ scale: nextSc });
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
					<div className="flex flex-wrap items-center gap-3 pt-1">
						<label className="flex items-center gap-1.5 text-xs text-stone-200">
							<input
								type="checkbox"
								data-testid="house-prop-collider-toggle"
								checked={propItem.colliderEnabled !== false}
								onChange={(e) => updateProp({ colliderEnabled: e.target.checked })}
								className="h-3.5 w-3.5 accent-emerald-500"
							/>
							<span>Part Colliders Active</span>
						</label>
						<label className="flex items-center gap-1.5 text-xs text-stone-200">
							<input
								type="checkbox"
								checked={propItem.castShadow !== false}
								onChange={(e) => updateProp({ castShadow: e.target.checked })}
								className="h-3.5 w-3.5 accent-amber-500"
							/>
							<span>Cast Shadow</span>
						</label>
					</div>
					<div className="space-y-1.5 rounded border border-stone-700 bg-stone-900/50 p-2">
						<label className="flex items-center justify-between text-[11px] font-semibold text-stone-200">
							<span>Interactable Component</span>
							<input
								type="checkbox"
								checked={Boolean(propItem.interactable?.enabled)}
								onChange={(e) =>
									updateProp({
										interactable: e.target.checked
											? {
													enabled: true,
													label: propItem.interactable?.label ?? propItem.label ?? "Inspect Prop",
													outlineColor: propItem.interactable?.outlineColor ?? "#ffffff",
													routineId: propItem.interactable?.routineId ?? "",
												}
											: { ...(propItem.interactable ?? {}), enabled: false },
									})
								}
								className="h-3.5 w-3.5 accent-amber-500"
							/>
						</label>
						{propItem.interactable?.enabled && (
							<div className="grid grid-cols-2 gap-1.5">
								<label className="text-[10px] text-stone-400">
									Hover Label
									<input
										type="text"
										value={propItem.interactable.label ?? ""}
										onChange={(e) =>
											updateProp({ interactable: { ...propItem.interactable!, label: e.target.value } })
										}
										className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1.5 py-0.5 text-[10px] text-stone-100"
									/>
								</label>
								<label className="text-[10px] text-stone-400">
									Routine ID
									<input
										type="text"
										value={propItem.interactable.routineId ?? ""}
										onChange={(e) =>
											updateProp({
												interactable: { ...propItem.interactable!, routineId: e.target.value },
											})
										}
										className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1.5 py-0.5 font-mono text-[10px] text-stone-100"
									/>
								</label>
							</div>
						)}
					</div>
				</div>
			);
		}

		if (category === "colliders") {
			const col = bundle.geometry.colliders[selectedIndex];
			if (!col) return <div className="text-xs text-stone-400">No collider selected.</div>;
			const cx = clampNum((col.minX + col.maxX) * 0.5);
			const cy = clampNum((col.minY + col.maxY) * 0.5);
			const cz = clampNum((col.minZ + col.maxZ) * 0.5);
			const sx = clampNum(col.maxX - col.minX, 0.2);
			const sy = clampNum(col.maxY - col.minY, 0.2);
			const sz = clampNum(col.maxZ - col.minZ, 0.2);
			const curRotDeg = RotationDegreesUtils.resolveEulerDegrees(col.rotDeg, undefined, col.rotY);

			const updateCol = (patch: Partial<HouseLoaderTypes.HouseColliderDef>) => {
				setBundle((prev) => {
					const next = structuredClone(prev);
					Object.assign(next.geometry.colliders[selectedIndex], patch);
					return next;
				});
			};

			return (
				<div className="space-y-2.5 text-xs">
					{layerSelector((layerId) => updateCol({ layerId }))}
					<label className="block text-[11px] text-stone-400">
						Collider Label
						<input
							type="text"
							value={col.label ?? col.id ?? ""}
							onChange={(e) => updateCol({ label: e.target.value })}
							className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
						/>
					</label>
					<div className="grid grid-cols-3 gap-1.5">
						<label className="text-[11px] text-stone-400">
							Center X
							<input
								type="number"
								step={0.1}
								value={cx}
								onChange={(e) => {
									const v = clampNum(Number(e.target.value));
									updateCol({ minX: clampNum(v - sx * 0.5), maxX: clampNum(v + sx * 0.5) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Center Y
							<input
								type="number"
								step={0.1}
								value={cy}
								onChange={(e) => {
									const v = clampNum(Number(e.target.value));
									updateCol({ minY: clampNum(v - sy * 0.5), maxY: clampNum(v + sy * 0.5) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Center Z
							<input
								type="number"
								step={0.1}
								value={cz}
								onChange={(e) => {
									const v = clampNum(Number(e.target.value));
									updateCol({ minZ: clampNum(v - sz * 0.5), maxZ: clampNum(v + sz * 0.5) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						<label className="text-[11px] text-stone-400">
							Width
							<input
								type="number"
								step={0.1}
								min={0.1}
								value={sx}
								onChange={(e) => {
									const h = Math.max(0.05, clampNum(Number(e.target.value)) * 0.5);
									updateCol({ minX: clampNum(cx - h), maxX: clampNum(cx + h) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Height
							<input
								type="number"
								step={0.1}
								min={0.1}
								value={sy}
								onChange={(e) => {
									const h = Math.max(0.05, clampNum(Number(e.target.value)) * 0.5);
									updateCol({ minY: clampNum(cy - h), maxY: clampNum(cy + h) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Depth
							<input
								type="number"
								step={0.1}
								min={0.1}
								value={sz}
								onChange={(e) => {
									const h = Math.max(0.05, clampNum(Number(e.target.value)) * 0.5);
									updateCol({ minZ: clampNum(cz - h), maxZ: clampNum(cz + h) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						{(["X°", "Y°", "Z°"] as const).map((lbl, i) => (
							<label key={lbl} className="text-[11px] text-stone-400">
								Rot {lbl}
								<input
									type="number"
									step={5}
									value={curRotDeg[i]}
									onChange={(e) => {
										const nextDeg: [number, number, number] = [...curRotDeg] as [number, number, number];
										nextDeg[i] = RotationDegreesUtils.roundDeg(Number(e.target.value) || 0);
										updateCol({
											rotDeg: nextDeg,
											rotY: clampNum(RotationDegreesUtils.degToRad(nextDeg[1])),
										});
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
					<label className="flex items-center gap-2 text-xs text-stone-200">
						<input
							type="checkbox"
							checked={col.enabled !== false}
							onChange={(e) => updateCol({ enabled: e.target.checked })}
							className="h-3.5 w-3.5 accent-emerald-500"
						/>
						<span>Collider Enabled</span>
					</label>
				</div>
			);
		}

		if (category === "windows") {
			const wItem = bundle.geometry.windows[selectedIndex];
			if (!wItem) return <div className="text-xs text-stone-400">No window selected.</div>;
			const curRotDeg = RotationDegreesUtils.resolveEulerDegrees(wItem.rotDeg, undefined, wItem.rotY);
			const updateWin = (patch: Partial<HouseLoaderTypes.HouseWindowDef>) => {
				setBundle((prev) => {
					const next = structuredClone(prev);
					Object.assign(next.geometry.windows[selectedIndex], patch);
					return next;
				});
			};
			return (
				<div className="space-y-2 text-xs">
					{layerSelector((layerId) => updateWin({ layerId }))}
					<div className="grid grid-cols-3 gap-1.5">
						{(["X", "Y", "Z"] as const).map((axis, i) => (
							<label key={axis} className="text-[11px] text-stone-400">
								Pos {axis}
								<input
									type="number"
									step={0.1}
									value={wItem.pos[i]}
									onChange={(e) => {
										const p: [number, number, number] = [...wItem.pos] as [number, number, number];
										p[i] = clampNum(Number(e.target.value));
										updateWin({ pos: p });
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
					<div className="grid grid-cols-2 gap-1.5">
						<label className="text-[11px] text-stone-400">
							Width
							<input
								type="number"
								step={0.1}
								min={0.4}
								value={wItem.width ?? 1.36}
								onChange={(e) => updateWin({ width: Math.max(0.4, clampNum(Number(e.target.value), 1.36)) })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Height
							<input
								type="number"
								step={0.1}
								min={0.4}
								value={wItem.height ?? 1.36}
								onChange={(e) => updateWin({ height: Math.max(0.4, clampNum(Number(e.target.value), 1.36)) })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						{(["X°", "Y°", "Z°"] as const).map((lbl, i) => (
							<label key={lbl} className="text-[11px] text-stone-400">
								Rot {lbl}
								<input
									type="number"
									step={5}
									value={curRotDeg[i]}
									onChange={(e) => {
										const nextDeg: [number, number, number] = [...curRotDeg] as [number, number, number];
										nextDeg[i] = RotationDegreesUtils.roundDeg(Number(e.target.value) || 0);
										updateWin({
											rotDeg: nextDeg,
											rotY: clampNum(RotationDegreesUtils.degToRad(nextDeg[1])),
										});
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
				</div>
			);
		}

		if (category === "recommendedSlots") {
			const slot = bundle.meta.recommendedSlots[selectedIndex];
			if (!slot) return <div className="text-xs text-stone-400">No mount slot selected.</div>;
			const updateSlot = (patch: Partial<HouseLoaderTypes.RecommendedMountSlotDef>) => {
				setBundle((prev) => {
					const next = structuredClone(prev);
					Object.assign(next.meta.recommendedSlots[selectedIndex], patch);
					return next;
				});
			};
			return (
				<div className="space-y-2 text-xs">
					{layerSelector((layerId) => updateSlot({ layerId }))}
					<label className="block text-[11px] text-stone-400">
						Slot Label
						<input
							type="text"
							value={slot.label}
							onChange={(e) => updateSlot({ label: e.target.value })}
							className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
						/>
					</label>
					<div className="grid grid-cols-3 gap-1.5">
						{(["x", "y", "z"] as const).map((k) => (
							<label key={k} className="text-[11px] text-stone-400">
								Pos {k.toUpperCase()}
								<input
									type="number"
									step={0.1}
									value={slot.position[k]}
									onChange={(e) =>
										updateSlot({ position: { ...slot.position, [k]: clampNum(Number(e.target.value)) } })
									}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
				</div>
			);
		}

		if (category === "rooms") {
			const rm = bundle.meta.rooms[selectedIndex];
			if (!rm) return <div className="text-xs text-stone-400">No room selected.</div>;
			const cx = clampNum((rm.minX + rm.maxX) * 0.5);
			const cy = clampNum((rm.minY + rm.maxY) * 0.5);
			const cz = clampNum((rm.minZ + rm.maxZ) * 0.5);
			const sx = clampNum(Math.max(0.2, rm.maxX - rm.minX), 1);
			const sy = clampNum(Math.max(0.2, rm.maxY - rm.minY), 1);
			const sz = clampNum(Math.max(0.2, rm.maxZ - rm.minZ), 1);
			const curRotDeg = RotationDegreesUtils.resolveEulerDegrees(rm.rotDeg);
			const updateRoom = (patch: Partial<HouseLoaderTypes.RoomBoundsDef>) => {
				setBundle((prev) => {
					const next = structuredClone(prev);
					Object.assign(next.meta.rooms[selectedIndex], patch);
					return next;
				});
			};
			return (
				<div className="space-y-2 text-xs">
					{layerSelector((layerId) => updateRoom({ layerId }))}
					<div className="grid grid-cols-2 gap-2">
						<label className="text-[11px] text-stone-400">
							Room ID
							<input
								type="text"
								value={rm.id}
								onChange={(e) => updateRoom({ id: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Label
							<input
								type="text"
								value={rm.label ?? rm.id}
								onChange={(e) => updateRoom({ label: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
							/>
						</label>
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						<label className="text-[11px] text-stone-400">
							Pos X
							<input
								type="number"
								step={0.25}
								value={cx}
								onChange={(e) => {
									const v = clampNum(Number(e.target.value));
									updateRoom({ minX: clampNum(v - sx * 0.5), maxX: clampNum(v + sx * 0.5) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Pos Y
							<input
								type="number"
								step={0.25}
								value={cy}
								onChange={(e) => {
									const v = clampNum(Number(e.target.value));
									updateRoom({ minY: clampNum(v - sy * 0.5), maxY: clampNum(v + sy * 0.5) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Pos Z
							<input
								type="number"
								step={0.25}
								value={cz}
								onChange={(e) => {
									const v = clampNum(Number(e.target.value));
									updateRoom({ minZ: clampNum(v - sz * 0.5), maxZ: clampNum(v + sz * 0.5) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						<label className="text-[11px] text-stone-400">
							Size W
							<input
								type="number"
								step={0.25}
								min={0.4}
								data-testid="room-size-w"
								value={sx}
								onChange={(e) => {
									const h = Math.max(0.2, clampNum(Number(e.target.value)) * 0.5);
									updateRoom({ minX: clampNum(cx - h), maxX: clampNum(cx + h) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Size H
							<input
								type="number"
								step={0.25}
								min={0.4}
								value={sy}
								onChange={(e) => {
									const h = Math.max(0.2, clampNum(Number(e.target.value)) * 0.5);
									updateRoom({ minY: clampNum(cy - h), maxY: clampNum(cy + h) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Size D
							<input
								type="number"
								step={0.25}
								min={0.4}
								value={sz}
								onChange={(e) => {
									const h = Math.max(0.2, clampNum(Number(e.target.value)) * 0.5);
									updateRoom({ minZ: clampNum(cz - h), maxZ: clampNum(cz + h) });
								}}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
					</div>
					<div className="grid grid-cols-3 gap-1.5">
						{(["X°", "Y°", "Z°"] as const).map((lbl, i) => (
							<label key={lbl} className="text-[11px] text-stone-400">
								Rot {lbl}
								<input
									type="number"
									step={5}
									value={curRotDeg[i]}
									onChange={(e) => {
										const nextDeg: [number, number, number] = [...curRotDeg] as [number, number, number];
										nextDeg[i] = RotationDegreesUtils.roundDeg(Number(e.target.value) || 0);
										updateRoom({ rotDeg: nextDeg });
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
					<details className="rounded border border-stone-800 bg-stone-900/50 p-1.5">
						<summary className="cursor-pointer text-[10px] text-stone-400">Raw Bounds (min/max)</summary>
						<div className="mt-1.5 grid grid-cols-2 gap-1.5">
							{(["minX", "maxX", "minY", "maxY", "minZ", "maxZ"] as const).map((field) => (
								<label key={field} className="text-[10px] text-stone-400">
									{field}
									<input
										type="number"
										step={0.25}
										value={rm[field]}
										onChange={(e) => updateRoom({ [field]: clampNum(Number(e.target.value)) })}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-0.5 font-mono text-[10px] text-stone-100"
									/>
								</label>
							))}
						</div>
					</details>
				</div>
			);
		}
		return null;
	};

	const activeDisplayTransform = useMemo(() => {
		if (liveTransformReadout?.dragging) {
			return liveTransformReadout;
		}
		const c = getHouseItemWorldCenter(bundle, category, selectedIndex);
		let rotDeg: [number, number, number] = [0, 0, 0];
		if (
			category === "walls" ||
			category === "ceilingsAndFloors" ||
			category === "furnishings" ||
			category === "upperRailing"
		) {
			const it = bundle.geometry[category][selectedIndex];
			if (it) rotDeg = RotationDegreesUtils.resolveEulerDegrees(it.rotDeg, it.rot, it.rotY);
		} else if (category === "props") {
			const pr = bundle.geometry.props?.[selectedIndex];
			if (pr) rotDeg = RotationDegreesUtils.resolveEulerDegrees(pr.rotDeg);
		} else if (category === "windows") {
			const w = bundle.geometry.windows[selectedIndex];
			if (w) rotDeg = RotationDegreesUtils.resolveEulerDegrees(w.rotDeg, undefined, w.rotY);
		} else if (category === "colliders") {
			const col = bundle.geometry.colliders[selectedIndex];
			if (col) rotDeg = RotationDegreesUtils.resolveEulerDegrees(col.rotDeg, undefined, col.rotY);
		} else if (category === "rooms") {
			const rm = bundle.meta.rooms[selectedIndex];
			if (rm) rotDeg = RotationDegreesUtils.resolveEulerDegrees(rm.rotDeg);
		}
		return {
			pos: [clampNum(c.x), clampNum(c.y), clampNum(c.z)] as [number, number, number],
			rotDeg,
			size: [1, 1, 1] as [number, number, number],
			activeAxis: axisConstraint === "free" ? null : axisConstraint,
			dragging: false,
		};
	}, [liveTransformReadout, bundle, category, selectedIndex, axisConstraint]);

	return (
		<div className="flex h-full min-h-0 flex-col gap-1">
			{/* Top Toolbar */}
			<div className="flex flex-wrap items-center justify-between gap-1 rounded border border-stone-700 bg-[#10141b] px-1.5 py-1">
				<div className="flex flex-wrap items-center gap-1">
					<select
						data-testid="house-editor-select"
						value={selectedHouseId}
						onChange={(e) => switchHouse(e.target.value)}
						className="rounded border border-stone-600 bg-stone-900 px-1.5 py-0.5 text-[11px] font-semibold text-stone-100"
					>
						{houseIds.map((hid) => (
							<option key={hid} value={hid}>
								House: {hid}
							</option>
						))}
					</select>

					<input
						type="text"
						aria-label="House ID"
						value={bundle.meta.id}
						onChange={(e) =>
							setBundle((prev) => ({ ...prev, meta: { ...prev.meta, id: e.target.value } }))
						}
						className="w-24 rounded border border-stone-600 bg-stone-900 px-1.5 py-0.5 font-mono text-[11px] text-stone-100"
					/>
					<input
						type="text"
						aria-label="House Name"
						value={bundle.meta.name}
						onChange={(e) =>
							setBundle((prev) => ({ ...prev, meta: { ...prev.meta, name: e.target.value } }))
						}
						className="w-32 rounded border border-stone-600 bg-stone-900 px-1.5 py-0.5 text-[11px] text-stone-100"
					/>

					{mode === "house" && (
						<div className="flex items-center gap-1 border-l border-stone-700 pl-1.5">
							{(
								[
									["translate", Move, "Move [G]"],
									["rotate", RotateCw, "Rotate [R]"],
									["scale", Scale, "Resize [S]"],
								] as const
							).map(([gm, Icon, label]) => (
								<button
									key={gm}
									type="button"
									data-testid={`btn-gizmo-${gm}`}
									onClick={() => setGizmoMode(gm)}
									className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
										gizmoMode === gm
											? "bg-amber-500 text-stone-950"
											: "bg-stone-800 text-stone-300 hover:bg-stone-700"
									}`}
								>
									<Icon className="h-3 w-3" />
									<span>{label}</span>
								</button>
							))}
						</div>
					)}
				</div>

				<div className="flex flex-wrap items-center gap-1">
					<label className="inline-flex items-center gap-1 rounded border border-stone-700 bg-stone-900 px-1.5 py-0.5 text-[11px] text-stone-200">
						<input
							type="checkbox"
							data-testid="toggle-show-colliders"
							checked={showColliders}
							onChange={(e) => setShowColliders(e.target.checked)}
							className="h-3 w-3 accent-emerald-500"
						/>
						<Box className="h-3 w-3 text-emerald-400" />
						<span>Colliders ({bundle.geometry.colliders.length})</span>
					</label>

					{mode === "house" && (
						<button
							type="button"
							data-testid="btn-autogen-colliders"
							onClick={handleAutoGenerateColliders}
							className="inline-flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900"
						>
							<ShieldCheck className="h-3 w-3" />
							<span>Auto Colliders</span>
						</button>
					)}

					<button
						type="button"
						data-testid="btn-save-house"
						onClick={handleSaveHouse}
						className="inline-flex items-center gap-1 rounded bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-stone-950 hover:bg-amber-400"
					>
						<Save className="h-3 w-3" />
						<span>Save House</span>
					</button>

					<button
						type="button"
						onClick={() => setExportJson(JSON.stringify(bundle, null, "\t"))}
						className="inline-flex items-center gap-1 rounded border border-stone-600 bg-stone-800 px-1.5 py-0.5 text-[11px] font-semibold text-stone-200 hover:bg-stone-700"
					>
						<Download className="h-3 w-3" />
						<span>JSON</span>
					</button>
				</div>
			</div>

			{/* Advanced Grid, Snap, Camera Mode, Fixed Origin & Keybind Status Bar */}
			<EditorGridCameraBar
				gridConfig={gridConfig}
				gridPresets={HOUSE_GRID_PRESETS}
				cameraState={cameraState}
				selectionMode={selectionMode}
				axisConstraint={axisConstraint}
				activeKeybindGroup={keybindSummary.group}
				activeKeybindLayers={keybindSummary.layers}
				onChangeGridConfig={setGridConfig}
				onChangeCameraState={setCameraState}
				onSnapCameraView={handleSnapCameraView}
				onSetPivotToSelection={() => {
					const c = getHouseItemWorldCenter(bundle, category, selectedIndex);
					setCameraState((prev) => ({
						...prev,
						fixedOrigin: [clampNum(c.x), clampNum(c.y), clampNum(c.z)],
					}));
				}}
				onResetPivot={() =>
					setCameraState((prev) => ({ ...prev, fixedOrigin: [0, 1.4, 0] }))
				}
				onChangeSelectionMode={setSelectionMode}
				onChangeAxisConstraint={setAxisConstraint}
			/>

			{/* Main Split: 3D Viewport + Sidebar */}
			<div className="flex min-h-0 flex-1 flex-col gap-1.5 lg:flex-row">
				<div className="relative min-h-[360px] min-w-0 flex-1 overflow-hidden rounded border border-stone-700 bg-[#0b1017]">
					<div ref={canvasHostRef} data-testid="house-editor-canvas-host" className="h-full w-full" />

					{/* Box Marquee Overlay */}
					{marqueeRect && (
						<div
							className="pointer-events-none absolute border border-sky-400 bg-sky-400/20"
							style={{
								left: `${marqueeRect.left}px`,
								top: `${marqueeRect.top}px`,
								width: `${marqueeRect.width}px`,
								height: `${marqueeRect.height}px`,
							}}
						/>
					)}

					{/* Top-Left Live Information HUD */}
					<div className="pointer-events-none absolute left-1.5 top-1.5 flex flex-col gap-0.5">
						<div
							data-testid="house-editor-info-hud"
							className="rounded border border-stone-700/90 bg-black/80 px-2 py-0.5 font-mono text-[10px] text-stone-200"
						>
							<div className="flex items-center gap-1.5">
								<span className="font-bold text-amber-300">
									Sel ({selectedKeys.length}): {primaryKey}
								</span>
								<span>·</span>
								<span className="text-sky-300">
									Layer: {activeLayerId}
									{limitSelectionToActiveLayer ? " [LOCKED]" : ""}
								</span>
							</div>
							<div className="text-[10px] text-stone-300">
								Pos: [{activeDisplayTransform.pos.join(", ")}] · Rot°: [{activeDisplayTransform.rotDeg.join(", ")}] · Axis:{" "}
								<strong className="text-emerald-300">
									{activeDisplayTransform.activeAxis ?? axisConstraint}
								</strong>
								{activeDisplayTransform.dragging ? " · DRAGGING LOCKED" : ""}
							</div>
							<div className="text-[10px] text-stone-400">{hoveredHudInfo}</div>
						</div>
					</div>

					<div className="pointer-events-none absolute bottom-1.5 left-1.5 rounded border border-stone-700 bg-black/80 px-2 py-0.5 text-[10px] text-stone-300">
						{statusMsg}
					</div>
				</div>

				<div className="flex min-h-0 w-full shrink-0 flex-col gap-1.5 overflow-y-auto rounded border border-stone-700 bg-[#10141b] p-1.5 lg:w-[345px] xl:w-[375px]">
					{mode === "house" ? (
						<>
							{/* Sidebar Mode Tabs: Hierarchy / Layers / Inspector + Add Element */}
							<div className="flex flex-wrap items-center justify-between gap-1">
								<div className="flex gap-1">
									{(
										[
											["hierarchy", ListTree, "Hierarchy"],
											["layers", Layers, `Layers (${layers.length})`],
											["inspector", Sliders, "Inspector"],
										] as const
									).map(([tId, Icon, lbl]) => (
										<button
											key={tId}
											type="button"
											data-testid={`house-side-tab-${tId}`}
											onClick={() => setSidePanelTab(tId)}
											className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
												sidePanelTab === tId
													? "bg-amber-500 text-stone-950"
													: "bg-stone-800 text-stone-300 hover:bg-stone-700"
											}`}
										>
											<Icon className="h-3 w-3" />
											<span>{lbl}</span>
										</button>
									))}
								</div>

								<div className="flex items-center gap-1">
									<select
										data-testid="select-house-add-category"
										value={category}
										onChange={(e) => setCategory(e.target.value as ElementCategory)}
										className="rounded border border-stone-700 bg-stone-900 px-1 py-0.5 text-[10px] text-stone-200"
									>
										<option value="walls">Wall</option>
										<option value="ceilingsAndFloors">Floor/Slab</option>
										<option value="windows">Window</option>
										<option value="upperRailing">Railing</option>
										<option value="furnishings">Furniture</option>
										<option value="props">3D Prop</option>
										<option value="colliders">Collider</option>
										<option value="recommendedSlots">Slot</option>
										<option value="rooms">Room</option>
									</select>
									{category === "props" && (
										<select
											data-testid="select-add-prop-type"
											value={selectedAddPropId}
											onChange={(e) => setSelectedAddPropId(e.target.value)}
											className="max-w-[84px] rounded border border-amber-500/40 bg-stone-900 px-1 py-0.5 text-[10px] text-amber-200"
										>
											{propCatalogList.map((p) => (
												<option key={p.id} value={p.id}>
													{p.name}
												</option>
											))}
										</select>
									)}
									<button
										type="button"
										data-testid="btn-add-house-el"
										onClick={handleAddElement}
										className="inline-flex items-center gap-0.5 rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-sky-500"
									>
										<Plus className="h-3 w-3" />
										<span>Add</span>
									</button>
								</div>
							</div>

							{sidePanelTab === "layers" && (
								<EditorLayerPanel
									layers={layers}
									activeLayerId={activeLayerId}
									limitSelectionToActiveLayer={limitSelectionToActiveLayer}
									itemCountsByLayer={itemCountsByLayer}
									selectedCount={selectedKeys.length}
									onSelectActiveLayer={(id) => {
										setActiveLayerId(id);
										setStatusMsg(`Active Layer set to "${id}".`);
									}}
									onToggleLimitToActiveLayer={setLimitSelectionToActiveLayer}
									onToggleLayerVisible={(id) => {
										setBundle((prev) => {
											const next = structuredClone(prev);
											next.geometry.layers = EditorLayerUtils.ensureHouseLayers(next.geometry.layers).map((l) =>
												l.id === id ? { ...l, visible: !l.visible } : l,
											);
											return next;
										});
									}}
									onToggleLayerLocked={(id) => {
										setBundle((prev) => {
											const next = structuredClone(prev);
											next.geometry.layers = EditorLayerUtils.ensureHouseLayers(next.geometry.layers).map((l) =>
												l.id === id ? { ...l, locked: !l.locked } : l,
											);
											return next;
										});
									}}
									onCreateLayer={(idInput, labelInput) => {
										const res = EditorLayerUtils.createLayer(layers, idInput, labelInput);
										setBundle((prev) => ({
											...prev,
											geometry: { ...prev.geometry, layers: res.nextLayers },
										}));
										setActiveLayerId(res.created.id);
										setStatusMsg(`Created layer "${res.created.label}" (${res.created.id}).`);
									}}
									onEditLayer={(targetId, patch) => {
										let errOut: string | undefined;
										let resolved = targetId;
										setBundle((prev) => {
											const next = structuredClone(prev);
											const curLayers = EditorLayerUtils.ensureHouseLayers(next.geometry.layers);
											const res = EditorLayerUtils.updateLayer(
												curLayers,
												targetId,
												patch,
												(oldId, newId) => migrateBundleLayerIds(next, oldId, newId),
											);
											if (res.error) {
												errOut = res.error;
												return prev;
											}
											resolved = res.resolvedId;
											next.geometry.layers = res.nextLayers;
											return next;
										});
										if (errOut) return { error: errOut };
										if (activeLayerId === targetId && resolved !== targetId) {
											setActiveLayerId(resolved);
										}
										setStatusMsg(`Updated layer "${resolved}".`);
										return {};
									}}
									onDeleteLayer={(deleteId) => {
										let fallback = activeLayerId;
										setBundle((prev) => {
											const next = structuredClone(prev);
											const curLayers = EditorLayerUtils.ensureHouseLayers(next.geometry.layers);
											const res = EditorLayerUtils.deleteLayer(curLayers, deleteId, (oldId, fbId) =>
												migrateBundleLayerIds(next, oldId, fbId),
											);
											if (res.error) return prev;
											fallback = res.fallbackId;
											next.geometry.layers = res.nextLayers;
											return next;
										});
										if (activeLayerId === deleteId) {
											setActiveLayerId(fallback);
										}
										setStatusMsg(`Deleted layer "${deleteId}"; reassigned items to "${fallback}".`);
									}}
									onAssignSelectedToLayer={(layerId) => handleAssignKeysToLayer(selectedKeys, layerId)}
									onSelectAllInLayer={(layerId) => {
										const inLayer = hierarchyItems
											.filter((it) => it.layerId === layerId)
											.map((it) => it.key);
										if (inLayer.length > 0) {
											applyPrimarySelection(inLayer[0], inLayer);
											setStatusMsg(`Selected ${inLayer.length} object(s) in layer "${layerId}".`);
										}
									}}
								/>
							)}

							{sidePanelTab === "hierarchy" && (
								<EditorHierarchyPanel
									layers={layers}
									activeLayerId={activeLayerId}
									limitSelectionToActiveLayer={limitSelectionToActiveLayer}
									items={hierarchyItems}
									selectedKeys={selectedKeys}
									primaryKey={primaryKey}
									onSelectItem={(key, mods) => {
										const item = hierarchyItems.find((i) => i.key === key);
										if (
											item &&
											!EditorLayerUtils.isItemSelectable(
												item.layerId,
												layers,
												activeLayerId,
												limitSelectionToActiveLayer,
											)
										) {
											setStatusMsg(
												`Blocked: item is in layer "${item.layerId}" (locked/hidden or filtered to active layer "${activeLayerId}").`,
											);
											return;
										}
										if (mods.shift && lastClickedKey) {
											const aIdx = hierarchyItems.findIndex((i) => i.key === lastClickedKey);
											const bIdx = hierarchyItems.findIndex((i) => i.key === key);
											if (aIdx !== -1 && bIdx !== -1) {
												const lo = Math.min(aIdx, bIdx);
												const hi = Math.max(aIdx, bIdx);
												const rangeKeys = hierarchyItems
													.slice(lo, hi + 1)
													.filter((i) =>
														EditorLayerUtils.isItemSelectable(
															i.layerId,
															layers,
															activeLayerId,
															limitSelectionToActiveLayer,
														),
													)
													.map((i) => i.key);
												applyPrimarySelection(key, Array.from(new Set([...selectedKeys, ...rangeKeys])));
												return;
											}
										}
										if (mods.ctrl) {
											const exists = selectedKeys.includes(key);
											const nextList = exists
												? selectedKeys.filter((k) => k !== key)
												: [...selectedKeys, key];
											applyPrimarySelection(key, nextList.length > 0 ? nextList : [key]);
											return;
										}
										applyPrimarySelection(key);
									}}
									onSelectAll={() => {
										const eligible = hierarchyItems
											.filter((it) =>
												EditorLayerUtils.isItemSelectable(
													it.layerId,
													layers,
													activeLayerId,
													limitSelectionToActiveLayer,
												),
											)
											.map((it) => it.key);
										if (eligible.length > 0) {
											applyPrimarySelection(eligible[0], eligible);
										}
									}}
									onInvertSelection={() => {
										const sel = new Set(selectedKeys);
										const inverted = hierarchyItems
											.filter(
												(it) =>
													!sel.has(it.key) &&
													EditorLayerUtils.isItemSelectable(
														it.layerId,
														layers,
														activeLayerId,
														limitSelectionToActiveLayer,
													),
											)
											.map((it) => it.key);
										if (inverted.length > 0) {
											applyPrimarySelection(inverted[0], inverted);
										} else {
											setSelectedKeys([]);
										}
									}}
									onDeselectAll={() => setSelectedKeys([])}
									onDuplicateSelected={handleDuplicateSelected}
									onDeleteSelected={handleDeleteSelected}
									onFocusSelected={handleFocusSelection}
								/>
							)}

							<div className="rounded border border-stone-800 bg-[#0b0e14] p-1.5">
								{renderSelectedInspector()}
							</div>
						</>
					) : (
						<div className="space-y-1.5">
							<div className="rounded border border-stone-800 bg-[#0b0e14] p-1.5">
								<div className="flex items-center justify-between">
									<span className="text-[11px] font-bold text-stone-200">NavMesh Graph</span>
									<span data-testid="navmesh-stats" className="font-mono text-[10px] text-amber-300">
										{bundle.meta.navMesh?.nodes.length ?? 0} nodes ·{" "}
										{bundle.meta.navMesh?.edges.length ?? 0} edges
									</span>
								</div>
								<div className="mt-1.5 grid grid-cols-2 gap-1.5">
									<button
										type="button"
										data-testid="btn-generate-navmesh"
										onClick={handleGenerateNavMesh}
										className="rounded bg-amber-500 px-2 py-1 text-[11px] font-bold text-stone-950 hover:bg-amber-400"
									>
										Generate NavMesh
									</button>
									<button
										type="button"
										data-testid="btn-clear-navmesh"
										onClick={handleClearNavMesh}
										className="rounded border border-rose-500/50 bg-rose-950/60 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900"
									>
										Clear NavMesh
									</button>
									<button
										type="button"
										onClick={handleAddNavNode}
										className="rounded border border-stone-600 bg-stone-800 px-2 py-1 text-[11px] font-semibold text-stone-200 hover:bg-stone-700"
									>
										+ Add Node (0,0,0)
									</button>
									<button
										type="button"
										data-testid="btn-test-navpath"
										onClick={handleTestNavMeshPath}
										className="inline-flex items-center justify-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/70 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900"
									>
										<Route className="h-3 w-3" />
										<span>Test A* Path</span>
									</button>
								</div>
								<label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-stone-300">
									<input
										type="checkbox"
										checked={placeOnFloorClick}
										onChange={(e) => setPlaceOnFloorClick(e.target.checked)}
										className="h-3 w-3 accent-amber-500"
									/>
									<span>Click house floor in 3D to drop new node</span>
								</label>
							</div>

							{selectedNavNode && (
								<div className="space-y-1.5 rounded border border-stone-800 bg-[#0b0e14] p-1.5 text-[11px]">
									<div className="flex items-center justify-between">
										<span className="font-mono font-bold text-lime-300">Node {selectedNavNode.id}</span>
										<button
											type="button"
											onClick={handleDeleteSelectedNavNode}
											className="inline-flex items-center gap-1 rounded bg-rose-900/70 px-1.5 py-0.5 text-[10px] text-rose-200 hover:bg-rose-800"
										>
											<Trash2 className="h-3 w-3" />
											<span>Delete Node</span>
										</button>
									</div>
									<div className="grid grid-cols-3 gap-1">
										{(["x", "y", "z"] as const).map((k) => (
											<label key={k} className="text-[10px] text-stone-400">
												{k.toUpperCase()}
												<input
													type="number"
													step={0.15}
													value={selectedNavNode[k]}
													onChange={(e) => {
														const v = clampNum(Number(e.target.value));
														setBundle((prev) => {
															if (!prev.meta.navMesh) return prev;
															return {
																...prev,
																meta: {
																	...prev.meta,
																	navMesh: {
																		...prev.meta.navMesh,
																		nodes: prev.meta.navMesh.nodes.map((n) =>
																			n.id === selectedNavNode.id ? { ...n, [k]: v } : n,
																		),
																	},
																},
															};
														});
													}}
													className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1 py-0.5 font-mono text-stone-100"
												/>
											</label>
										))}
									</div>
									<div className="flex items-center justify-between gap-1.5">
										<select
											value={selectedNavNode.floorTag}
											onChange={(e) => {
												const tag = e.target.value as HouseLoaderTypes.HouseNavNodeDef["floorTag"];
												setBundle((prev) => {
													if (!prev.meta.navMesh) return prev;
													return {
														...prev,
														meta: {
															...prev.meta,
															navMesh: {
																...prev.meta.navMesh,
																nodes: prev.meta.navMesh.nodes.map((n) =>
																	n.id === selectedNavNode.id ? { ...n, floorTag: tag } : n,
																),
															},
														},
													};
												});
											}}
											className="rounded border border-stone-600 bg-stone-900 px-1.5 py-0.5 text-[11px] text-stone-100"
										>
											<option value="ground">ground</option>
											<option value="upper">upper</option>
											<option value="basement">basement</option>
											<option value="stair">stair</option>
											<option value="custom">custom</option>
										</select>
										<button
											type="button"
											onClick={() =>
												setConnectSourceNodeId((prev) =>
													prev === selectedNavNode.id ? null : selectedNavNode.id,
												)
											}
											className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
												connectSourceNodeId === selectedNavNode.id
													? "bg-rose-500 text-white"
													: "bg-sky-600 text-white hover:bg-sky-500"
											}`}
										>
											{connectSourceNodeId === selectedNavNode.id ? "Click Target Node..." : "Connect / Cut Edge"}
										</button>
									</div>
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
							<h3 className="text-sm font-bold">Exported House JSON ({bundle.meta.id})</h3>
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
