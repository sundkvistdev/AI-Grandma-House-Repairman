import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { EditorCoreTypes } from "../../editor/EditorCoreTypes";
import { EditorLayerUtils } from "../../editor/EditorLayerUtils";
import { EditorGridHelper, PART_GRID_PRESETS } from "../../editor/EditorGridHelper";
import { KeybindManager } from "../../input/KeybindManager";
import { RotationDegreesUtils } from "../../simulation/RotationDegreesUtils";
import { MeshModelerTypes } from "../../modeling/MeshModelerTypes";
import { MeshModelerCore } from "../../modeling/MeshModelerCore";
import { CsgBooleanEngine } from "../../modeling/CsgBooleanEngine";
import { ObjCodec } from "../../modeling/ObjCodec";
import { MeshBakeCache } from "../../modeling/MeshBakeCache";
import { PartSubpartEngine } from "../../world/PartSubpartEngine";
import { EditorLayerPanel } from "./EditorLayerPanel";
import { EditorHierarchyItem, EditorHierarchyPanel } from "./EditorHierarchyPanel";
import { EditorGridCameraBar } from "./EditorGridCameraBar";
import { PartModelerPanel } from "./PartModelerPanel";
import {
	Box,
	Copy,
	Download,
	Layers,
	Lightbulb,
	ListTree,
	Move,
	Plus,
	RotateCw,
	Save,
	Scale,
	Sliders,
} from "lucide-react";

export interface PartAssetEditorProps {
	onPartSaved: (partId: string) => void;
}

interface PartEntryChoice {
	id: string;
	kind: "switch" | "lamp_base" | "outlet" | "appliance" | "prop";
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
	"exteriorSiding",
	"concreteWall",
	"concreteBasement",
	"nightLawn",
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
	Object.values(ElectricalCatalog.PROPS).forEach((p) =>
		out.push({ id: p.id, kind: "prop", label: `[Prop] ${p.name}` }),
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
	const normalizeGeo = (g: PartCatalogLoaderTypes.FixtureGeometryDefinition) => ({
		...structuredClone(g),
		layers: EditorLayerUtils.ensurePartLayers(g.layers),
	});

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
			geo: normalizeGeo(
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
			geo: normalizeGeo(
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
			geo: normalizeGeo(
				reg.applianceGeometries[id] ?? {
					hitboxSize: [0.6, 0.6, 0.26],
					terminalPostMode: "linear",
					elements: [],
					subparts: [],
				},
			),
		};
	}

	if (kind === "prop" && reg.props[id]) {
		const p = reg.props[id];
		const fullMeta = reg.partMetas?.[id];
		return {
			meta: {
				id: p.id,
				kind: "prop",
				name: p.name,
				codeName: p.codeName,
				description: p.description,
				price: p.price,
				category: p.category ?? fullMeta?.category ?? "exterior",
				interactable: p.interactable ? structuredClone(p.interactable) : undefined,
				geometryFile: `${p.id}_geometry.json`,
				isCustom: fullMeta?.isCustom,
			},
			geo: normalizeGeo(
				reg.propGeometries[id] ?? {
					hitboxSize: [0.8, 1.8, 0.8],
					terminalPostMode: "none",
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
		geo: normalizeGeo(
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
	return Number.isFinite(v) ? Number(v.toFixed(4)) : fallback;
}

function getSubpartByPath(
	subparts: PartCatalogLoaderTypes.PartSubpartNode[] | undefined,
	pathStr: string,
): PartCatalogLoaderTypes.PartSubpartNode | null {
	if (!subparts || !pathStr) return null;
	const parts = pathStr.split(".").map((s) => Number(s));
	let curList: PartCatalogLoaderTypes.PartSubpartNode[] | undefined = subparts;
	let node: PartCatalogLoaderTypes.PartSubpartNode | undefined;
	for (const p of parts) {
		if (!curList || !Number.isInteger(p) || p < 0 || p >= curList.length) return null;
		node = curList[p];
		curList = node.children;
	}
	return node ?? null;
}

function mapAllSubparts(
	subparts: PartCatalogLoaderTypes.PartSubpartNode[] | undefined,
	fn: (node: PartCatalogLoaderTypes.PartSubpartNode, pathStr: string) => void,
	prefix = "",
): void {
	if (!subparts) return;
	subparts.forEach((node, idx) => {
		const pathStr = prefix ? `${prefix}.${idx}` : `${idx}`;
		fn(node, pathStr);
		if (node.children) {
			mapAllSubparts(node.children, fn, pathStr);
		}
	});
}

function getParentSubpartPath(pathStr: string): string {
	const dot = pathStr.lastIndexOf(".");
	return dot === -1 ? "" : pathStr.slice(0, dot);
}

function isAncestorOrSameSubPath(candidateParentPath: string, nodePath: string): boolean {
	if (!candidateParentPath) return false;
	return candidateParentPath === nodePath || candidateParentPath.startsWith(`${nodePath}.`);
}

function removeSubpartAtPath(
	subparts: PartCatalogLoaderTypes.PartSubpartNode[] | undefined,
	pathStr: string,
): PartCatalogLoaderTypes.PartSubpartNode | null {
	if (!subparts || !pathStr) return null;
	const parts = pathStr.split(".").map((s) => Number(s));
	const lastIdx = parts[parts.length - 1];
	if (parts.length === 1) {
		if (!Number.isInteger(lastIdx) || lastIdx < 0 || lastIdx >= subparts.length) return null;
		const [removed] = subparts.splice(lastIdx, 1);
		return removed ?? null;
	}
	const parentPath = parts.slice(0, -1).join(".");
	const parent = getSubpartByPath(subparts, parentPath);
	if (!parent?.children || !Number.isInteger(lastIdx) || lastIdx < 0 || lastIdx >= parent.children.length) {
		return null;
	}
	const [removed] = parent.children.splice(lastIdx, 1);
	return removed ?? null;
}

function insertSubpartAtParent(
	geo: PartCatalogLoaderTypes.FixtureGeometryDefinition,
	parentPath: string,
	node: PartCatalogLoaderTypes.PartSubpartNode,
): string {
	if (!parentPath) {
		geo.subparts = [...(geo.subparts ?? []), node];
		return `${geo.subparts.length - 1}`;
	}
	const parent = getSubpartByPath(geo.subparts, parentPath);
	if (!parent) {
		geo.subparts = [...(geo.subparts ?? []), node];
		return `${geo.subparts.length - 1}`;
	}
	parent.children = [...(parent.children ?? []), node];
	return `${parentPath}.${parent.children.length - 1}`;
}

function listSubpartParentOptions(
	subparts: PartCatalogLoaderTypes.PartSubpartNode[] | undefined,
	excludeSubtreePath: string,
): Array<{ path: string; label: string }> {
	const opts: Array<{ path: string; label: string }> = [{ path: "", label: "Root (Part Origin)" }];
	mapAllSubparts(subparts, (node, p) => {
		if (isAncestorOrSameSubPath(p, excludeSubtreePath)) return;
		const depth = p.split(".").length - 1;
		const indent = "\u00A0\u00A0".repeat(depth);
		opts.push({
			path: p,
			label: `${indent}[${node.template}] ${node.label ?? node.id ?? p}`,
		});
	});
	return opts;
}

function createDefaultSubpartNode(
	template: PartCatalogLoaderTypes.SubpartTemplateKind,
	activeLayerId: string,
	isLampBase: boolean,
): PartCatalogLoaderTypes.PartSubpartNode {
	const uid = Date.now().toString(36).slice(-4);
	switch (template) {
		case "empty":
			return {
				id: `pivot_${uid}`,
				label: "Empty Pivot Group",
				layerId: activeLayerId,
				type: "subpart",
				template: "empty",
				pos: [0, 0, 0],
				rotDeg: [0, 0, 0],
				children: [],
			};
		case "collider":
			return {
				id: `col_${uid}`,
				label: "Collider Volume",
				layerId: "colliders",
				type: "subpart",
				template: "collider",
				pos: [0, 0, 0.04],
				rotDeg: [0, 0, 0],
				templateArgs: {
					size: [0.16, 0.16, 0.1],
					colliderEnabled: true,
				},
			};
		case "interactable":
			return {
				id: `act_${uid}`,
				label: "Interactable Trigger",
				layerId: activeLayerId,
				type: "subpart",
				template: "interactable",
				pos: [0, 0, 0.05],
				rotDeg: [0, 0, 0],
				interactable: {
					enabled: true,
					label: "Interact",
					outlineColor: "#ffffff",
					routineId: "",
				},
				templateArgs: {
					interactSize: [0.12, 0.12, 0.1],
					interactLabel: "Interact",
					outlineColor: "#ffffff",
					routineId: "",
				},
			};
		case "housing_panel":
			return {
				id: `panel_${uid}`,
				label: "Housing Panel",
				layerId: activeLayerId,
				type: "subpart",
				template: "housing_panel",
				role: "base",
				pos: [0, 0, 0.02],
				rotDeg: [0, 0, 0],
				templateArgs: {
					shape: "box",
					size: [0.14, 0.14, 0.025],
					material: "plasticCheap",
				},
			};
		case "light_source":
			return {
				id: `light_${uid}`,
				label: "Light Source Emitter",
				layerId: activeLayerId,
				type: "subpart",
				template: "light_source",
				pos: [0, 0, 0.12],
				rotDeg: [0, 0, 0],
				signalBindingIn: "voltage",
				templateArgs: {
					lightType: "point",
					watts: 60,
					ratedVoltage: 230,
					dimThresholdV: 85,
					intensity: 14.5,
					distance: 14,
					color: "#ffcf86",
					useInstalledBulb: isLampBase,
					castShadow: true,
					flareEnabled: true,
					flareSize: 0.34,
				},
			};
		case "rocker_switch":
			return {
				id: `rocker_${uid}`,
				label: "Rocker Paddle",
				layerId: activeLayerId,
				type: "subpart",
				template: "rocker_switch",
				role: "cover",
				pos: [0, 0, 0.03],
				rotDeg: [0, 0, 0],
				signalBindingOut: "is_on",
				templateArgs: {
					color: "#f2eee6",
					bezelColor: "#262b34",
					size: [0.056, 0.068, 0.02],
					rockerIndex: 0,
				},
			};
		default:
			return {
				id: `ind_${uid}`,
				label: "Neon Indicator Bulb",
				layerId: activeLayerId,
				type: "subpart",
				template: "indicator_bulb",
				pos: [0, 0.04, 0.035],
				rotDeg: [0, 0, 0],
				signalBindingIn: "is_on",
				templateArgs: {
					offColor: "#402016",
					onColor: "#ff6622",
					radius: 0.014,
					thresholdV: 110,
				},
			};
	}
}

function getItemLayerId(
	geo: PartCatalogLoaderTypes.FixtureGeometryDefinition,
	key: string,
	layers: EditorCoreTypes.EditorLayerDef[],
): string {
	if (key.startsWith("el:")) {
		const idx = Number(key.slice(3));
		const el = geo.elements[idx];
		const fallback = EditorLayerUtils.defaultPartLayerForKind("element", el?.role);
		return EditorLayerUtils.resolveEffectiveLayerId(el?.layerId, fallback, layers);
	}
	if (key.startsWith("sub:")) {
		const sub = getSubpartByPath(geo.subparts, key.slice(4));
		const fallback = EditorLayerUtils.defaultPartLayerForKind("subpart", sub?.role);
		return EditorLayerUtils.resolveEffectiveLayerId(sub?.layerId, fallback, layers);
	}
	return layers[0]?.id ?? "housing";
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

	// Layers & Selection State
	const layers = useMemo(() => EditorLayerUtils.ensurePartLayers(geo.layers), [geo.layers]);
	const [activeLayerId, setActiveLayerId] = useState<string>("housing");
	const [limitSelectionToActiveLayer, setLimitSelectionToActiveLayer] = useState<boolean>(false);

	const initialFirstKey = (initialPair.geo.subparts?.length ?? 0) > 0
		? "sub:0"
		: initialPair.geo.elements.length > 0
			? "el:0"
			: null;
	const [primaryKey, setPrimaryKey] = useState<string | null>(initialFirstKey);
	const [selectedKeys, setSelectedKeys] = useState<string[]>(initialFirstKey ? [initialFirstKey] : []);
	const [lastClickedKey, setLastClickedKey] = useState<string | null>(initialFirstKey);
	const [expandedSubPaths, setExpandedSubPaths] = useState<Record<string, boolean>>({});
	const [childTemplateChoice, setChildTemplateChoice] =
		useState<PartCatalogLoaderTypes.SubpartTemplateKind>("indicator_bulb");
	const [selectionMode, setSelectionMode] = useState<EditorCoreTypes.EditorSelectionMode>("click");
	const [marqueeRect, setMarqueeRect] = useState<{
		left: number;
		top: number;
		width: number;
		height: number;
	} | null>(null);

	// Transform, Grid, Camera & Workbench UI State
	const [inspectorTab, setInspectorTab] = useState<"hierarchy" | "layers" | "inspector" | "modeler" | "meta">("hierarchy");
	const [meshEditMode, setMeshEditMode] = useState<MeshModelerTypes.MeshEditSelectionMode>("object");
	const [selectedVerts, setSelectedVerts] = useState<number[]>([]);
	const [selectedEdges, setSelectedEdges] = useState<number[]>([]);
	const [selectedFaces, setSelectedFaces] = useState<number[]>([]);
	const [gizmoMode, setGizmoMode] = useState<"translate" | "rotate" | "scale">("translate");
	const [axisConstraint, setAxisConstraint] = useState<EditorCoreTypes.EditorAxisConstraint>("free");
	const [gridConfig, setGridConfig] = useState<EditorCoreTypes.EditorGridConfig>(() =>
		EditorGridHelper.createDefaultPartGridConfig(),
	);
	const [cameraState, setCameraState] = useState<EditorCoreTypes.EditorCameraState>({
		mode: "orbit_fixed",
		fixedOrigin: [0, 0, 0.06],
		showOriginGizmo: true,
		flySpeed: 1.4,
	});
	const [testVoltageV, setTestVoltageV] = useState<number>(230);
	const [testSwitchOn, setTestSwitchOn] = useState<boolean>(true);
	const [testCoverOpen, setTestCoverOpen] = useState<boolean>(false);
	const [statusMsg, setStatusMsg] = useState<string>(
		"Click or Box-Select any element or subpart. Gizmo axis lock & drag supported.",
	);
	const [hoveredHudInfo, setHoveredHudInfo] = useState<string>("Hover part mesh or pick in Hierarchy");
	const [liveTransformReadout, setLiveTransformReadout] = useState<{
		pos: [number, number, number];
		rotDeg: [number, number, number];
		activeAxis: string | null;
		dragging: boolean;
	} | null>(null);
	const [exportJson, setExportJson] = useState<string | null>(null);

	const [keybindSummary, setKeybindSummary] = useState<{ group: string; layers: string[] }>(() => ({
		group: KeybindManager.getActiveGroupId(),
		layers: KeybindManager.getActiveLayersSorted().map((l) => `${l.id}(${l.priority})`),
	}));

	const hostRef = useRef<HTMLDivElement | null>(null);
	const threeRef = useRef<{
		renderer: THREE.WebGLRenderer;
		scene: THREE.Scene;
		camera: THREE.PerspectiveCamera;
		orbit: OrbitControls;
		transform: TransformControls;
		palette: HouseMaterialPalette;
		wallBack: THREE.Mesh;
		partRoot: THREE.Group;
		selectionGroup: THREE.Group;
		meshSubObjGroup: THREE.Group;
		gridGroup: THREE.Group;
		pivotGizmo: THREE.Group;
		objectMap: Map<string, THREE.Object3D>;
		handle: FixtureVisualHandle | null;
	} | null>(null);

	const isTransformingRef = useRef<boolean>(false);
	const dragSnapshotRef = useRef<{
		startPos: THREE.Vector3;
		siblingStarts: Map<string, THREE.Vector3>;
	} | null>(null);
	const geoRef = useRef(geo);
	geoRef.current = geo;
	const metaKindRef = useRef(meta.kind);
	metaKindRef.current = meta.kind;
	const layersRef = useRef(layers);
	layersRef.current = layers;
	const activeLayerIdRef = useRef(activeLayerId);
	activeLayerIdRef.current = activeLayerId;
	const limitLayerRef = useRef(limitSelectionToActiveLayer);
	limitLayerRef.current = limitSelectionToActiveLayer;
	const primaryKeyRef = useRef(primaryKey);
	primaryKeyRef.current = primaryKey;
	const selectedKeysRef = useRef(selectedKeys);
	selectedKeysRef.current = selectedKeys;
	const selectionModeRef = useRef(selectionMode);
	selectionModeRef.current = selectionMode;
	const meshEditModeRef = useRef(meshEditMode);
	meshEditModeRef.current = meshEditMode;
	const selectedVertsRef = useRef(selectedVerts);
	selectedVertsRef.current = selectedVerts;
	const selectedEdgesRef = useRef(selectedEdges);
	selectedEdgesRef.current = selectedEdges;
	const selectedFacesRef = useRef(selectedFaces);
	selectedFacesRef.current = selectedFaces;
	const cameraStateRef = useRef(cameraState);
	cameraStateRef.current = cameraState;
	const flyKeysRef = useRef<Set<string>>(new Set());

	// Sync KeybindManager group & fly layer
	useEffect(() => {
		KeybindManager.setActiveGroup("part_editor");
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

	// Build Hierarchy items (Layers -> Elements + Nested Subparts)
	const hierarchyItems = useMemo<EditorHierarchyItem[]>(() => {
		const out: EditorHierarchyItem[] = [];
		geo.elements.forEach((el, idx) => {
			const key = `el:${idx}`;
			out.push({
				key,
				label: el.label ?? el.id ?? `${el.shape} (${el.role}) #${idx + 1}`,
				typeLabel: el.shape,
				layerId: getItemLayerId(geo, key, layers),
				depth: 0,
			});
		});

		const pushSub = (node: PartCatalogLoaderTypes.PartSubpartNode, pathStr: string, depth: number) => {
			const key = `sub:${pathStr}`;
			const hasChildren = Boolean(node.children && node.children.length > 0);
			const isExpanded = expandedSubPaths[key] !== false;
			out.push({
				key,
				label: node.label ?? node.id ?? `${node.template} (${node.signalBindingIn ?? node.signalBindingOut ?? "node"})`,
				typeLabel: node.template,
				layerId: getItemLayerId(geo, key, layers),
				depth,
				hasChildren,
				isExpanded,
			});
			if (hasChildren && isExpanded) {
				node.children!.forEach((ch, cIdx) => pushSub(ch, `${pathStr}.${cIdx}`, depth + 1));
			}
		};
		(geo.subparts ?? []).forEach((sp, idx) => pushSub(sp, `${idx}`, 0));
		return out;
	}, [geo, layers, expandedSubPaths]);

	const itemCountsByLayer = useMemo(() => {
		const counts: Record<string, number> = {};
		for (const l of layers) counts[l.id] = 0;
		for (const it of hierarchyItems) {
			counts[it.layerId] = (counts[it.layerId] ?? 0) + 1;
		}
		return counts;
	}, [layers, hierarchyItems]);

	const currentElement = primaryKey?.startsWith("el:") ? geo.elements[Number(primaryKey.slice(3))] ?? null : null;
	const currentSubpart = primaryKey?.startsWith("sub:")
		? getSubpartByPath(geo.subparts, primaryKey.slice(4))
		: null;

	const currentEditableMesh = useMemo(
		() => (currentElement ? MeshBakeCache.buildEditableFromElement(currentElement, false) : null),
		[currentElement],
	);

	const currentEdges = useMemo(
		() => (currentEditableMesh ? MeshModelerCore.listUniqueEdges(currentEditableMesh) : []),
		[currentEditableMesh],
	);

	useEffect(() => {
		setSelectedVerts([]);
		setSelectedEdges([]);
		setSelectedFaces([]);
	}, [primaryKey]);

	const selectPartFromKey = useCallback((key: string) => {
		const [kindStr, ...rest] = key.split(":");
		const kind = kindStr as PartEntryChoice["kind"];
		const id = rest.join(":");
		const pair = loadPartPair(kind, id);
		setSelectedChoiceKey(key);
		setMeta(pair.meta);
		setGeo(pair.geo);
		setMeshEditMode("object");
		const firstK =
			pair.geo.elements.length > 0
				? "el:0"
				: (pair.geo.subparts?.length ?? 0) > 0
					? "sub:0"
					: null;
		setPrimaryKey(firstK);
		setSelectedKeys(firstK ? [firstK] : []);
		setLastClickedKey(firstK);
		const ctx = threeRef.current;
		if (ctx) {
			if (pair.meta.kind === "prop") {
				const tall = (pair.geo.hitboxSize?.[1] ?? 1.8) > 2.4;
				const pivotY = tall ? 1.7 : 0.75;
				ctx.camera.position.set(tall ? 2.6 : 1.6, pivotY + (tall ? 1.2 : 0.7), tall ? 4.2 : 2.5);
				setCameraState((p) => ({ ...p, fixedOrigin: [0, pivotY, 0] }));
			} else {
				ctx.camera.position.set(0.45, 0.35, 0.72);
				setCameraState((p) => ({ ...p, fixedOrigin: [0, 0, 0.06] }));
			}
			ctx.orbit.update();
		}
		setStatusMsg(`Loaded ${pair.meta.kind} "${pair.meta.name}" (${pair.meta.id}).`);
	}, []);

	// Sync gizmo mode, axis lock & grid snapping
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

	// Rebuild studio grid
	useEffect(() => {
		const ctx = threeRef.current;
		if (!ctx) return;
		while (ctx.gridGroup.children.length > 0) {
			ctx.gridGroup.remove(ctx.gridGroup.children[0]);
		}
		ctx.gridGroup.add(EditorGridHelper.buildGridObject(gridConfig, -0.35));
	}, [gridConfig]);

	// Sync camera navigation mode & Fixed Orbit Origin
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

	// Commit transforms back to geo only when drag ends
	const commitTransformedPartObjects = useCallback(() => {
		const ctx = threeRef.current;
		if (!ctx) return;
		const keysToCommit = new Set<string>(selectedKeysRef.current);
		if (primaryKeyRef.current) keysToCommit.add(primaryKeyRef.current);

		setGeo((prev) => {
			const next = structuredClone(prev);
			for (const k of keysToCommit) {
				const obj = ctx.objectMap.get(k);
				if (!obj) continue;
				const p: [number, number, number] = [
					clampN(obj.position.x),
					clampN(obj.position.y),
					clampN(obj.position.z),
				];
				const rotDeg = RotationDegreesUtils.radTupleToDegTuple([
					obj.rotation.x,
					obj.rotation.y,
					obj.rotation.z,
				]);
				if (k.startsWith("el:")) {
					const idx = Number(k.slice(3));
					const el = next.elements[idx];
					if (el) {
						el.pos = p;
						el.rotDeg = rotDeg;
						delete el.rot;
						if (
							el.size &&
							(Math.abs(obj.scale.x - 1) > 1e-3 ||
								Math.abs(obj.scale.y - 1) > 1e-3 ||
								Math.abs(obj.scale.z - 1) > 1e-3)
						) {
							el.size = [
								clampN(Math.max(0.004, el.size[0] * obj.scale.x)),
								clampN(Math.max(0.004, el.size[1] * obj.scale.y)),
								clampN(Math.max(0.004, el.size[2] * obj.scale.z)),
							];
							obj.scale.set(1, 1, 1);
						}
					}
				} else if (k.startsWith("sub:")) {
					const sub = getSubpartByPath(next.subparts, k.slice(4));
					if (sub) {
						sub.pos = p;
						sub.rotDeg = rotDeg;
						delete sub.rot;
						if (
							Math.abs(obj.scale.x - 1) > 1e-3 ||
							Math.abs(obj.scale.y - 1) > 1e-3 ||
							Math.abs(obj.scale.z - 1) > 1e-3
						) {
							sub.scale = [clampN(obj.scale.x, 1), clampN(obj.scale.y, 1), clampN(obj.scale.z, 1)];
						}
					}
				}
			}
			return next;
		});
	}, []);

	// Initialize Part Studio Viewport ONCE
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

		const camera = new THREE.PerspectiveCamera(45, w / h, 0.01, 40);
		camera.position.set(0.45, 0.35, 0.72);

		const orbit = new OrbitControls(camera, renderer.domElement);
		orbit.enableDamping = true;
		orbit.enablePan = false;
		orbit.target.set(0, 0, 0.06);
		orbit.update();

		const transform = new TransformControls(camera, renderer.domElement);
		transform.setSize(0.75);
		scene.add(transform.getHelper());

		const hemi = new THREE.HemisphereLight(0xcbe0ff, 0x26211c, 0.85);
		scene.add(hemi);
		const keyLight = new THREE.DirectionalLight(0xfff4df, 1.15);
		keyLight.position.set(2.5, 3.5, 3.0);
		scene.add(keyLight);

		const wallBack = new THREE.Mesh(
			new THREE.BoxGeometry(1.1, 1.1, 0.04),
			new THREE.MeshStandardMaterial({ color: 0x202630, roughness: 0.85 }),
		);
		wallBack.position.set(0, 0, -0.025);
		wallBack.receiveShadow = true;
		scene.add(wallBack);

		const gridGroup = new THREE.Group();
		const pivotGizmo = EditorGridHelper.createPivotGizmo(0.08);
		pivotGizmo.position.set(0, 0, 0.06);
		const partRoot = new THREE.Group();
		const selectionGroup = new THREE.Group();
		const meshSubObjGroup = new THREE.Group();
		scene.add(gridGroup, pivotGizmo, partRoot, selectionGroup, meshSubObjGroup);

		const state = {
			renderer,
			scene,
			camera,
			orbit,
			transform,
			palette: HouseMaterials.create(renderer, false),
			wallBack,
			partRoot,
			selectionGroup,
			meshSubObjGroup,
			gridGroup,
			pivotGizmo,
			objectMap: new Map<string, THREE.Object3D>(),
			handle: null as FixtureVisualHandle | null,
		};
		threeRef.current = state;

		transform.addEventListener("dragging-changed", (ev) => {
			const dragging = Boolean(ev.value);
			isTransformingRef.current = dragging;
			if (dragging) {
				orbit.enabled = false;
				const attached = transform.object;
				if (attached) {
					const siblingStarts = new Map<string, THREE.Vector3>();
					for (const k of selectedKeysRef.current) {
						const sib = state.objectMap.get(k);
						if (sib && sib !== attached) {
							siblingStarts.set(k, sib.position.clone());
						}
					}
					dragSnapshotRef.current = {
						startPos: attached.position.clone(),
						siblingStarts,
					};
				}
			} else {
				if (cameraStateRef.current.mode !== "fly_wasd") {
					orbit.enabled = true;
				}
				commitTransformedPartObjects();
				dragSnapshotRef.current = null;
				setLiveTransformReadout((p) => (p ? { ...p, dragging: false } : null));
			}
		});

		transform.addEventListener("objectChange", () => {
			const attached = transform.object;
			if (!attached) return;
			const snap = dragSnapshotRef.current;
			if (snap && transform.getMode() === "translate") {
				const delta = attached.position.clone().sub(snap.startPos);
				for (const [sibK, origPos] of snap.siblingStarts) {
					const sibObj = state.objectMap.get(sibK);
					if (sibObj) {
						sibObj.position.copy(origPos).add(delta);
					}
				}
			}
			setLiveTransformReadout({
				pos: [clampN(attached.position.x), clampN(attached.position.y), clampN(attached.position.z)],
				rotDeg: RotationDegreesUtils.radTupleToDegTuple([
					attached.rotation.x,
					attached.rotation.y,
					attached.rotation.z,
				]),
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

		const resolvePartPick = (hits: THREE.Intersection[]): { key: string; layerId: string } | null => {
			for (const h of hits) {
				let cur: THREE.Object3D | null = h.object;
				while (cur && cur.userData.partSubPath === undefined && cur.userData.partElIndex === undefined) {
					cur = cur.parent;
				}
				if (!cur || !cur.visible) continue;
				const key =
					cur.userData.partSubPath !== undefined
						? `sub:${cur.userData.partSubPath as string}`
						: `el:${cur.userData.partElIndex as number}`;
				const layerId = getItemLayerId(geoRef.current, key, layersRef.current);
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
				return { key, layerId };
			}
			return null;
		};

		const onPointerDown = (e: PointerEvent) => {
			downX = e.clientX;
			downY = e.clientY;

			if (transform.axis !== null || isTransformingRef.current) {
				orbit.enabled = false;
				try {
					renderer.domElement.setPointerCapture(e.pointerId);
				} catch {
					// Ignore
				}
				return;
			}

			if (cameraStateRef.current.mode === "fly_wasd" && e.button === 2) {
				flyRmbLooking = true;
				lastFlyX = e.clientX;
				lastFlyY = e.clientY;
				return;
			}

			if (selectionModeRef.current === "marquee" && e.button === 0) {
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
			if (transform.axis !== null) {
				setHoveredHudInfo(`Gizmo Axis Locked: ${transform.axis}`);
				return;
			}

			const rect = renderer.domElement.getBoundingClientRect();
			pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
			pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
			raycaster.setFromCamera(pointer, camera);
			const hits = raycaster.intersectObjects(state.partRoot.children, true);
			const picked = resolvePartPick(hits);
			setHoveredHudInfo(
				picked ? `Hover: ${picked.key} · Layer [${picked.layerId}]` : "Hover: Studio Backdrop",
			);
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
					const matched: string[] = [];
					for (const [k, obj] of state.objectMap) {
						if (!obj.visible) continue;
						const layerId = getItemLayerId(geoRef.current, k, layersRef.current);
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
						const wp = new THREE.Vector3();
						obj.getWorldPosition(wp);
						const scr = EditorGridHelper.projectToScreenRect(wp, camera, rect.width, rect.height);
						if (scr.visible && scr.x >= x1 && scr.x <= x2 && scr.y >= y1 && scr.y <= y2) {
							matched.push(k);
						}
					}
					if (matched.length > 0) {
						const finalKeys =
							e.ctrlKey || e.metaKey || e.shiftKey
								? Array.from(new Set([...selectedKeysRef.current, ...matched]))
								: matched;
						setPrimaryKey(finalKeys[0]);
						setSelectedKeys(finalKeys);
						setStatusMsg(`Box-selected ${finalKeys.length} part node(s).`);
					}
					return;
				}
			}

			if (isTransformingRef.current || transform.axis !== null) return;
			if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
			if (e.button !== 0) return;

			const rect = renderer.domElement.getBoundingClientRect();
			pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
			pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
			raycaster.setFromCamera(pointer, camera);

			if (meshEditModeRef.current !== "object" && state.meshSubObjGroup.children.length > 0) {
				const subHits = raycaster.intersectObjects(state.meshSubObjGroup.children, true);
				const firstSub = subHits.find((h) => h.object.userData.subObjIndex !== undefined);
				if (firstSub) {
					const idx = firstSub.object.userData.subObjIndex as number;
					const sType = firstSub.object.userData.subObjType as string;
					const toggle = (prev: number[]) =>
						e.shiftKey || e.ctrlKey || e.metaKey
							? prev.includes(idx)
								? prev.filter((x) => x !== idx)
								: [...prev, idx]
							: [idx];
					if (sType === "vertex") setSelectedVerts(toggle);
					else if (sType === "edge") setSelectedEdges(toggle);
					else if (sType === "face") setSelectedFaces(toggle);
					setStatusMsg(`Picked ${sType} #${idx} in 3D viewport.`);
					return;
				}
			}

			const hits = raycaster.intersectObjects(state.partRoot.children, true);
			const picked = resolvePartPick(hits);
			if (picked) {
				if (e.ctrlKey || e.metaKey) {
					const exists = selectedKeysRef.current.includes(picked.key);
					const nextList = exists
						? selectedKeysRef.current.filter((x) => x !== picked.key)
						: [...selectedKeysRef.current, picked.key];
					setPrimaryKey(picked.key);
					setSelectedKeys(nextList.length > 0 ? nextList : [picked.key]);
				} else {
					setPrimaryKey(picked.key);
					setSelectedKeys([picked.key]);
				}
				setLastClickedKey(picked.key);
				setStatusMsg(`Selected ${picked.key} (Layer: ${picked.layerId}).`);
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
			const rw = host.clientWidth || 640;
			const rh = Math.max(320, host.clientHeight || 480);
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
				orbit.target.copy(camera.position).addScaledVector(fwd, 0.7);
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
			for (const d of state.palette.disposables) {
				d.dispose();
			}
			renderer.dispose();
			if (renderer.domElement.parentElement === host) {
				host.removeChild(renderer.domElement);
			}
			threeRef.current = null;
		};
	}, [commitTransformedPartObjects]);

	// Rebuild part preview ONLY when NOT mid-drag
	useEffect(() => {
		const ctx = threeRef.current;
		if (!ctx || isTransformingRef.current) return;

		ctx.transform.detach();
		ctx.objectMap.clear();
		ctx.wallBack.visible = meta.kind !== "prop";
		while (ctx.partRoot.children.length > 0) {
			ctx.partRoot.remove(ctx.partRoot.children[0]);
		}
		while (ctx.selectionGroup.children.length > 0) {
			ctx.selectionGroup.remove(ctx.selectionGroup.children[0]);
		}
		while (ctx.meshSubObjGroup.children.length > 0) {
			ctx.meshSubObjGroup.remove(ctx.meshSubObjGroup.children[0]);
		}

		const mappedKind: ElectricalCatalogTypes.PlacedFixture["kind"] =
			meta.kind === "lamp_base"
				? "lamp"
				: meta.kind === "switch" || meta.kind === "outlet" || meta.kind === "appliance"
					? meta.kind
					: "outlet";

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

		const dimFactor = PartSubpartUtils.computeSignalDimFactor(testVoltageV, 230, 85);
		const activeBrightness = testSwitchOn ? dimFactor : 0;

		if (meta.kind === "prop") {
			PartSubpartEngine.syncSubparts(
				handle.subpartHandles,
				{
					voltage: testSwitchOn ? testVoltageV : 0,
					normalized_voltage: testSwitchOn ? Math.min(1.5, testVoltageV / 230) : 0,
					current: 0,
					is_energized: testSwitchOn && testVoltageV >= 100,
					heating_active: false,
					left_rocker: testSwitchOn,
					right_rocker: false,
					is_on: testSwitchOn,
					cover_closed: true,
					bulb_brightness: activeBrightness,
					bulb_color: "#ffd182",
					bulb_watts: 120,
					street_light_on: testSwitchOn,
					mains_on: testSwitchOn && testVoltageV >= 100,
					door_open: testSwitchOn,
				},
				{
					allowShadowCast: false,
					allowLightEmission: true,
					shadowMapSize: 512,
					flaresEnabled: true,
					flareIntensity: 1,
					exploded: false,
				},
			);
		} else {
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
		}

		// Index Elements & Subparts, show light proxies, and enforce Layer Visibility
		handle.group.traverse((obj) => {
			if (obj.userData.isEditorOnlyProxy) {
				obj.visible = true;
			}
			if (obj.userData.partElIndex !== undefined) {
				const k = `el:${obj.userData.partElIndex as number}`;
				const lId = getItemLayerId(geo, k, layers);
				obj.visible = EditorLayerUtils.isLayerVisible(lId, layers);
				ctx.objectMap.set(k, obj);
			} else if (obj.type === "Group" && obj.userData.partSubPath !== undefined) {
				const k = `sub:${obj.userData.partSubPath as string}`;
				const lId = getItemLayerId(geo, k, layers);
				obj.visible = EditorLayerUtils.isLayerVisible(lId, layers);
				ctx.objectMap.set(k, obj);
			}
		});

		// Selection BoxHelpers
		for (const sKey of selectedKeys) {
			const obj = ctx.objectMap.get(sKey);
			if (obj && obj.visible) {
				ctx.selectionGroup.add(new THREE.BoxHelper(obj, sKey === primaryKey ? 0xf59e0b : 0x38bdf8));
			}
		}

		// Attach TransformControls in Object mode
		if (primaryKey && meshEditMode === "object") {
			const target = ctx.objectMap.get(primaryKey);
			if (target && target.visible) {
				const lId = getItemLayerId(geo, primaryKey, layers);
				const lDef = layers.find((l) => l.id === lId);
				if (!lDef?.locked) {
					ctx.transform.attach(target);
				}
			}
		}

		// Render Vertex / Edge / Face sub-object picking overlay for selected element
		if (meshEditMode !== "object" && primaryKey?.startsWith("el:") && currentEditableMesh) {
			const elObj = ctx.objectMap.get(primaryKey);
			if (elObj) {
				ctx.partRoot.updateMatrixWorld(true);
				const subGroup = new THREE.Group();
				subGroup.matrixAutoUpdate = false;
				subGroup.matrix.copy(elObj.matrixWorld);
				subGroup.matrixWorldNeedsUpdate = true;

				const verts = currentEditableMesh.vertices;
				const scaleHint = meta.kind === "prop" ? 0.032 : 0.014;

				if (meshEditMode === "vertex") {
					const geoBox = new THREE.BoxGeometry(scaleHint, scaleHint, scaleHint);
					const matDefault = new THREE.MeshBasicMaterial({ color: 0x38bdf8, depthTest: false });
					const matSelected = new THREE.MeshBasicMaterial({ color: 0xfbbf24, depthTest: false });
					const selSet = new Set(selectedVerts);
					verts.slice(0, 200).forEach((v, vi) => {
						const dot = new THREE.Mesh(geoBox, selSet.has(vi) ? matSelected : matDefault);
						dot.position.set(v[0], v[1], v[2]);
						dot.renderOrder = 10;
						dot.userData.subObjType = "vertex";
						dot.userData.subObjIndex = vi;
						subGroup.add(dot);
					});
				} else if (meshEditMode === "edge") {
					const selSet = new Set(selectedEdges);
					const matDefault = new THREE.MeshBasicMaterial({ color: 0x38bdf8, depthTest: false });
					const matSelected = new THREE.MeshBasicMaterial({ color: 0xfbbf24, depthTest: false });
					const cylGeo = new THREE.CylinderGeometry(scaleHint * 0.25, scaleHint * 0.25, 1, 6);
					const upVec = new THREE.Vector3(0, 1, 0);
					currentEdges.slice(0, 240).forEach(([a, b], ei) => {
						const va = verts[a];
						const vb = verts[b];
						if (!va || !vb) return;
						const pA = new THREE.Vector3(va[0], va[1], va[2]);
						const pB = new THREE.Vector3(vb[0], vb[1], vb[2]);
						const dir = pB.clone().sub(pA);
						const len = dir.length();
						if (len < 1e-5) return;
						const edgeMesh = new THREE.Mesh(cylGeo, selSet.has(ei) ? matSelected : matDefault);
						edgeMesh.position.copy(pA).addScaledVector(dir, 0.5);
						edgeMesh.scale.set(1, len, 1);
						edgeMesh.quaternion.setFromUnitVectors(upVec, dir.normalize());
						edgeMesh.renderOrder = 10;
						edgeMesh.userData.subObjType = "edge";
						edgeMesh.userData.subObjIndex = ei;
						subGroup.add(edgeMesh);
					});
				} else if (meshEditMode === "face") {
					const selSet = new Set(selectedFaces);
					const matDefault = new THREE.MeshBasicMaterial({ color: 0x34d399, depthTest: false });
					const matSelected = new THREE.MeshBasicMaterial({ color: 0xfbbf24, depthTest: false });
					const octGeo = new THREE.OctahedronGeometry(scaleHint * 0.65, 0);
					currentEditableMesh.faces.slice(0, 200).forEach((f, fi) => {
						if (f.indices.length < 3) return;
						let cx = 0;
						let cy = 0;
						let cz = 0;
						for (const vi of f.indices) {
							const v = verts[vi];
							if (!v) continue;
							cx += v[0];
							cy += v[1];
							cz += v[2];
						}
						const n = f.indices.length;
						const handleDot = new THREE.Mesh(octGeo, selSet.has(fi) ? matSelected : matDefault);
						handleDot.position.set(cx / n, cy / n, cz / n);
						handleDot.renderOrder = 10;
						handleDot.userData.subObjType = "face";
						handleDot.userData.subObjIndex = fi;
						subGroup.add(handleDot);
					});
				}

				ctx.meshSubObjGroup.add(subGroup);
			}
		}
	}, [
		meta,
		geo,
		layers,
		primaryKey,
		selectedKeys,
		testVoltageV,
		testSwitchOn,
		testCoverOpen,
		meshEditMode,
		currentEditableMesh,
		currentEdges,
		selectedVerts,
		selectedEdges,
		selectedFaces,
	]);

	const handleSnapCameraView = useCallback((preset: EditorCoreTypes.EditorCameraViewPreset) => {
		const ctx = threeRef.current;
		if (!ctx) return;
		const pivot = cameraStateRef.current.fixedOrigin;
		const origin = new THREE.Vector3(pivot[0], pivot[1], pivot[2]);
		const dist = metaKindRef.current === "prop" ? 3.2 : 0.85;
		if (preset === "top") ctx.camera.position.set(origin.x, origin.y + dist, origin.z + 0.005);
		else if (preset === "front") ctx.camera.position.set(origin.x, origin.y, origin.z + dist);
		else if (preset === "side") ctx.camera.position.set(origin.x + dist, origin.y, origin.z);
		else ctx.camera.position.set(origin.x + dist * 0.55, origin.y + dist * 0.42, origin.z + dist * 0.85);
		ctx.orbit.target.copy(origin);
		ctx.camera.lookAt(origin);
		ctx.orbit.update();
	}, []);

	const handleFocusSelection = useCallback(() => {
		const ctx = threeRef.current;
		if (!ctx || !primaryKeyRef.current) return;
		const obj = ctx.objectMap.get(primaryKeyRef.current);
		if (!obj) return;
		const center = new THREE.Vector3();
		obj.getWorldPosition(center);
		const dir = ctx.camera.position.clone().sub(ctx.orbit.target).normalize();
		if (dir.lengthSq() < 0.01) dir.set(0.5, 0.3, 0.8).normalize();
		ctx.camera.position.copy(center).addScaledVector(dir, 0.55);
		if (cameraStateRef.current.mode === "orbit_fixed") {
			setCameraState((p) => ({
				...p,
				fixedOrigin: [clampN(center.x), clampN(center.y), clampN(center.z)],
			}));
		} else {
			ctx.orbit.target.copy(center);
			ctx.orbit.update();
		}
	}, []);

	const handleDuplicateSelected = useCallback(() => {
		const addedKeys: string[] = [];
		setGeo((prev) => {
			const next = structuredClone(prev);
			for (const k of selectedKeysRef.current) {
				if (k.startsWith("el:")) {
					const idx = Number(k.slice(3));
					const src = next.elements[idx];
					if (src) {
						const copy = structuredClone(src);
						copy.id = `${src.id ?? "el"}_dup`;
						copy.pos = [clampN((copy.pos?.[0] ?? 0) + 0.03), copy.pos?.[1] ?? 0, copy.pos?.[2] ?? 0];
						next.elements.push(copy);
						addedKeys.push(`el:${next.elements.length - 1}`);
					}
				} else if (k.startsWith("sub:")) {
					const path = k.slice(4);
					const src = getSubpartByPath(next.subparts, path);
					if (src) {
						const copy = structuredClone(src);
						copy.id = `${src.id ?? "sub"}_dup`;
						copy.pos = [clampN((copy.pos?.[0] ?? 0) + 0.03), copy.pos?.[1] ?? 0, copy.pos?.[2] ?? 0];
						const parentPath = getParentSubpartPath(path);
						const newPath = insertSubpartAtParent(next, parentPath, copy);
						addedKeys.push(`sub:${newPath}`);
					}
				}
			}
			return next;
		});
		if (addedKeys.length > 0) {
			setPrimaryKey(addedKeys[0]);
			setSelectedKeys(addedKeys);
			setStatusMsg(`Duplicated ${addedKeys.length} node(s).`);
		}
	}, []);

	const handleDeleteSelected = useCallback(() => {
		if (selectedKeysRef.current.length === 0) return;
		const elIdxs: number[] = [];
		const subPaths: string[] = [];
		for (const k of selectedKeysRef.current) {
			const lId = getItemLayerId(geoRef.current, k, layersRef.current);
			if (layersRef.current.find((l) => l.id === lId)?.locked) continue;
			if (k.startsWith("el:")) elIdxs.push(Number(k.slice(3)));
			else if (k.startsWith("sub:")) subPaths.push(k.slice(4));
		}
		if (elIdxs.length === 0 && subPaths.length === 0) return;
		subPaths.sort((a, b) => {
			const pa = a.split(".").map(Number);
			const pb = b.split(".").map(Number);
			if (pb.length !== pa.length) return pb.length - pa.length;
			for (let i = 0; i < pa.length; i++) {
				if (pb[i] !== pa[i]) return pb[i] - pa[i];
			}
			return 0;
		});
		setGeo((prev) => {
			const next = structuredClone(prev);
			for (const i of elIdxs.sort((a, b) => b - a)) {
				next.elements.splice(i, 1);
			}
			for (const sp of subPaths) {
				removeSubpartAtPath(next.subparts, sp);
			}
			return next;
		});
		setPrimaryKey(null);
		setSelectedKeys([]);
		setStatusMsg("Deleted selected unlocked element/subpart(s).");
	}, []);

	const handleSavePart = useCallback(() => {
		const cleanId = meta.id.trim().replace(/\s+/g, "_") || `custom_part_${Date.now().toString(36).slice(-4)}`;
		const finalMeta: PartCatalogLoaderTypes.PartMetadataFile = {
			...meta,
			id: cleanId,
			geometryFile: `${cleanId}_geometry.json`,
			isCustom: true,
		};
		const finalGeo: PartCatalogLoaderTypes.FixtureGeometryDefinition = {
			...geo,
			layers,
		};
		MeshBakeCache.clear();
		DeveloperContentStore.saveCustomPart(finalMeta, finalGeo);
		// Persist baked OBJ snapshots for baked/CSG elements
		finalGeo.elements.forEach((el, idx) => {
			const baked = MeshBakeCache.bakeElement(cleanId, idx, el);
			if (baked) {
				DeveloperContentStore.saveBakedObj(`${cleanId}__el_${idx}.obj`, baked.objData);
			}
		});
		ElectricalCatalog.reloadRegistry();
		const updatedChoices = listEditableParts();
		setChoices(updatedChoices);
		setSelectedChoiceKey(`${finalMeta.kind}:${finalMeta.id}`);
		setMeta(finalMeta);
		setGeo(finalGeo);
		onPartSaved(cleanId);
		setStatusMsg(`Saved part "${finalMeta.name}" (${finalMeta.id}) to IndexedDB & baked OBJ cache!`);
	}, [meta, geo, layers, onPartSaved]);

	// KeybindManager listener for Part Studio
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			flyKeysRef.current.add(e.code);
			const match = KeybindManager.resolveEvent(e, { groupId: "part_editor" });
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
				if (eligible[0]) setPrimaryKey(eligible[0]);
			} else if (act === "delete_selected") {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleDeleteSelected();
			} else if (act === "editor_save") {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleSavePart();
			} else if (act === "part_toggle_power") {
				e.preventDefault();
				e.stopImmediatePropagation();
				setTestSwitchOn((p) => !p);
			} else if (act === "part_toggle_cover") {
				e.preventDefault();
				e.stopImmediatePropagation();
				setTestCoverOpen((p) => !p);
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
		handleSavePart,
		handleSnapCameraView,
	]);

	const handleCloneAsNew = () => {
		const slug = `${meta.id}_custom_${Date.now().toString(36).slice(-4)}`;
		setMeta((prev) => ({
			...prev,
			id: slug,
			name: `${prev.name} Custom`,
			geometryFile: `${slug}_geometry.json`,
			isCustom: true,
		}));
		setStatusMsg(`Cloned as new part ID "${slug}".`);
	};

	const handleCreateNewPart = () => {
		const slug = `custom_prop_${Date.now().toString(36).slice(-4)}`;
		setMeta({
			id: slug,
			kind: "prop",
			name: "Custom Workshop Prop",
			codeName: "CUSTOM-PROP",
			description: "Procedural 3D modeled / CSG-carved prop part.",
			price: 45,
			category: "exterior",
			geometryFile: `${slug}_geometry.json`,
			isCustom: true,
		});
		setGeo({
			layers: EditorLayerUtils.ensurePartLayers(undefined),
			hitboxSize: [0.8, 1.0, 0.8],
			terminalPostMode: "none",
			colliders: [
				{
					id: `${slug}_col`,
					label: "Prop Collider",
					enabled: true,
					pos: [0, 0.5, 0],
					size: [0.6, 1.0, 0.6],
				},
			],
			elements: [
				{
					id: "base_block",
					label: "Starter Block",
					layerId: "housing",
					role: "base",
					shape: "box",
					material: "steelBrushed",
					pos: [0, 0.5, 0],
					size: [0.6, 0.6, 0.6],
					castShadow: true,
				},
			],
			subparts: [],
		});
		setPrimaryKey("el:0");
		setSelectedKeys(["el:0"]);
		setMeshEditMode("object");
		setInspectorTab("modeler");
		const ctx = threeRef.current;
		if (ctx) {
			ctx.camera.position.set(1.6, 1.4, 2.5);
			setCameraState((p) => ({ ...p, fixedOrigin: [0, 0.5, 0] }));
		}
		setStatusMsg(`Created blank prop "${slug}". Sculpt with primitives, CSG & OBJ bake, then Save!`);
	};

	const handleApplyMeshEdit = (
		mutator: (mesh: MeshModelerTypes.EditableMeshData) => MeshModelerTypes.EditableMeshData,
		summary: string,
	) => {
		if (!primaryKey?.startsWith("el:")) return;
		const idx = Number(primaryKey.slice(3));
		const el = geo.elements[idx];
		if (!el) return;
		const baseMesh = MeshBakeCache.buildEditableFromElement(el, false);
		const edited = mutator(baseMesh);
		const bakedObj = ObjCodec.serializeToObj(edited, el.label ?? el.id ?? `${meta.id}_el_${idx}`);
		setGeo((prev) => {
			const next = structuredClone(prev);
			const target = next.elements[idx];
			if (target) {
				target.shape = "baked_obj";
				target.objData = bakedObj;
				delete target.csgRecipe;
			}
			return next;
		});
		setStatusMsg(`${summary} (${edited.vertices.length} verts, ${edited.faces.length} faces).`);
	};

	const handleSpawnPrimitiveElement = (
		params: MeshModelerTypes.PrimitiveBuildParams,
		material: string,
		label: string,
	) => {
		const uid = Date.now().toString(36).slice(-4);
		let newEl: PartCatalogLoaderTypes.PartGeometryElement;
		if (params.kind === "triangle" || (params.scale && params.scale.some((s) => Math.abs(s - 1) > 1e-4))) {
			const primMesh = MeshModelerCore.createPrimitive({ ...params, pos: [0, 0, 0] });
			const objData = ObjCodec.serializeToObj(primMesh, `${params.kind}_${uid}`);
			newEl = {
				id: `prim_${uid}`,
				label,
				layerId: activeLayerId,
				role: "base",
				shape: "baked_obj",
				material,
				pos: params.pos ?? [0, 0.25, 0],
				objData,
				castShadow: true,
			};
		} else {
			newEl = {
				id: `prim_${uid}`,
				label,
				layerId: activeLayerId,
				role: "base",
				shape: params.kind === "sphere" ? "dome" : params.kind,
				material,
				pos: params.pos ?? [0, 0.25, 0],
				size: params.size,
				radiusTop: params.radiusTop,
				radiusBottom: params.radiusBottom,
				height: params.height,
				radius: params.radiusTop,
				thetaLength: params.kind === "sphere" ? Math.PI : undefined,
				segments: params.segments ?? 12,
				castShadow: true,
			};
		}
		const nextIdx = geo.elements.length;
		setGeo((prev) => ({ ...prev, elements: [...prev.elements, newEl] }));
		const k = `el:${nextIdx}`;
		setPrimaryKey(k);
		setSelectedKeys([k]);
		setStatusMsg(`Spawned ${label} (${k}).`);
	};

	const handleRunCsgOperation = (
		op: MeshModelerTypes.CsgBooleanOp,
		sourceMode: "primitive" | "element",
		primParams: MeshModelerTypes.PrimitiveBuildParams,
		targetElIndex: number,
		removeTargetElement: boolean,
	) => {
		if (!primaryKey?.startsWith("el:")) return;
		const idxA = Number(primaryKey.slice(3));
		const elA = geo.elements[idxA];
		if (!elA) return;

		const meshA = MeshBakeCache.buildEditableFromElement(elA, false);
		let meshB: MeshModelerTypes.EditableMeshData;

		if (sourceMode === "element") {
			const elB = geo.elements[targetElIndex];
			if (!elB || targetElIndex === idxA) {
				setStatusMsg("Pick a different second element as CSG Operand B.");
				return;
			}
			const rawB = MeshBakeCache.buildEditableFromElement(elB, false);
			const makeMatrix = (el: PartCatalogLoaderTypes.PartGeometryElement): THREE.Matrix4 => {
				const p = el.pos ?? [0, 0, 0];
				const [rx, ry, rz] = RotationDegreesUtils.resolveEulerRadians(el.rotDeg, el.rot);
				const s = el.scale ?? [1, 1, 1];
				return new THREE.Matrix4().compose(
					new THREE.Vector3(p[0], p[1], p[2]),
					new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
					new THREE.Vector3(s[0], s[1], s[2]),
				);
			};
			const invMatA = makeMatrix(elA).invert();
			const relMat = invMatA.multiply(makeMatrix(elB));
			const vTmp = new THREE.Vector3();
			meshB = {
				name: rawB.name,
				vertices: rawB.vertices.map((v) => {
					vTmp.set(v[0], v[1], v[2]).applyMatrix4(relMat);
					return [vTmp.x, vTmp.y, vTmp.z];
				}),
				faces: rawB.faces.map((f) => ({ indices: [...f.indices] })),
			};
		} else {
			meshB = MeshModelerCore.createPrimitive(primParams);
		}

		const result = CsgBooleanEngine.performBoolean(meshA, meshB, op, `${elA.id ?? "el"}_${op}`);
		const objData = ObjCodec.serializeToObj(result, result.name);

		setGeo((prev) => {
			const next = structuredClone(prev);
			const tgt = next.elements[idxA];
			if (tgt) {
				tgt.shape = "baked_obj";
				tgt.objData = objData;
				delete tgt.csgRecipe;
			}
			if (sourceMode === "element" && removeTargetElement && next.elements[targetElIndex]) {
				next.elements.splice(targetElIndex, 1);
				const newIdxA = targetElIndex < idxA ? idxA - 1 : idxA;
				setPrimaryKey(`el:${newIdxA}`);
				setSelectedKeys([`el:${newIdxA}`]);
			}
			return next;
		});
		setStatusMsg(`CSG ${op.toUpperCase()} baked (${result.vertices.length} verts, ${result.faces.length} faces).`);
	};

	const handleBakeElementObj = () => {
		if (!primaryKey?.startsWith("el:")) return;
		const idx = Number(primaryKey.slice(3));
		const el = geo.elements[idx];
		if (!el) return;
		const mesh = MeshBakeCache.buildEditableFromElement(el, false);
		const objData = ObjCodec.serializeToObj(mesh, el.label ?? el.id ?? `${meta.id}_el_${idx}`);
		DeveloperContentStore.saveBakedObj(`${meta.id}__el_${idx}.obj`, objData);
		setGeo((prev) => {
			const next = structuredClone(prev);
			const tgt = next.elements[idx];
			if (tgt) {
				tgt.shape = "baked_obj";
				tgt.objData = objData;
				delete tgt.csgRecipe;
			}
			return next;
		});
		setStatusMsg(`Baked element el:${idx} to Wavefront .OBJ and saved to IndexedDB cache!`);
	};

	const handleBakeWholePartObj = () => {
		const meshes = geo.elements.map((el) => MeshBakeCache.buildEditableFromElement(el, true));
		const merged = MeshModelerCore.mergeMeshes(meshes, meta.id);
		const objData = ObjCodec.serializeToObj(merged, meta.id);
		DeveloperContentStore.saveBakedObj(`${meta.id}__merged.obj`, objData);
		setExportJson(objData);
		setStatusMsg(`Baked whole part "${meta.id}" (${merged.vertices.length} verts, ${merged.faces.length} tris) to .OBJ!`);
	};

	const handleAddElement = (shape: PartCatalogLoaderTypes.GeometryShapeKind) => {
		const newEl: PartCatalogLoaderTypes.PartGeometryElement = {
			id: `el_${Date.now().toString(36).slice(-4)}`,
			label: `Custom ${shape}`,
			layerId: activeLayerId,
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
		const nextIdx = geo.elements.length;
		setGeo((prev) => ({ ...prev, elements: [...prev.elements, newEl] }));
		const k = `el:${nextIdx}`;
		setPrimaryKey(k);
		setSelectedKeys([k]);
		setInspectorTab("inspector");
	};

	const handleAddSubpart = (template: PartCatalogLoaderTypes.SubpartTemplateKind) => {
		const node = createDefaultSubpartNode(template, activeLayerId, meta.kind === "lamp_base");
		const nextIdx = (geo.subparts ?? []).length;
		setGeo((prev) => ({ ...prev, subparts: [...(prev.subparts ?? []), node] }));
		const k = `sub:${nextIdx}`;
		setPrimaryKey(k);
		setSelectedKeys([k]);
		setInspectorTab("inspector");
	};

	const migratePartLayerIds = (
		draft: PartCatalogLoaderTypes.FixtureGeometryDefinition,
		oldId: string,
		newId: string,
	) => {
		for (const el of draft.elements) {
			if ((el.layerId ?? EditorLayerUtils.defaultPartLayerForKind("element", el.role)) === oldId) {
				el.layerId = newId;
			}
		}
		mapAllSubparts(draft.subparts, (sp) => {
			if ((sp.layerId ?? EditorLayerUtils.defaultPartLayerForKind("subpart", sp.role)) === oldId) {
				sp.layerId = newId;
			}
		});
	};

	const assignKeysToLayer = (keys: string[], layerId: string) => {
		setGeo((prev) => {
			const next = structuredClone(prev);
			for (const k of keys) {
				if (k.startsWith("el:")) {
					const idx = Number(k.slice(3));
					if (next.elements[idx]) next.elements[idx].layerId = layerId;
				} else if (k.startsWith("sub:")) {
					const sp = getSubpartByPath(next.subparts, k.slice(4));
					if (sp) sp.layerId = layerId;
				}
			}
			return next;
		});
	};

	return (
		<div className="flex h-full min-h-0 flex-col gap-1">
			{/* Top Toolbar */}
			<div className="flex flex-wrap items-center justify-between gap-1 rounded border border-stone-700 bg-[#10141b] px-1.5 py-1">
				<div className="flex flex-wrap items-center gap-1">
					<select
						data-testid="part-editor-select"
						value={selectedChoiceKey}
						onChange={(e) => selectPartFromKey(e.target.value)}
						className="rounded border border-stone-600 bg-stone-900 px-1.5 py-0.5 text-[11px] font-semibold text-stone-100"
					>
						{choices.map((c) => (
							<option key={`${c.kind}:${c.id}`} value={`${c.kind}:${c.id}`}>
								{c.label}
							</option>
						))}
					</select>

					<button
						type="button"
						data-testid="btn-new-part"
						onClick={handleCreateNewPart}
						className="inline-flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/70 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900"
					>
						<Plus className="h-3 w-3" />
						<span>New Part</span>
					</button>

					<button
						type="button"
						data-testid="btn-clone-part"
						onClick={handleCloneAsNew}
						className="inline-flex items-center gap-1 rounded border border-sky-500/50 bg-sky-950/70 px-1.5 py-0.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-900"
					>
						<Copy className="h-3 w-3" />
						<span>Clone</span>
					</button>

					<div className="flex items-center gap-1 border-l border-stone-700 pl-1.5">
						{(
							[
								["translate", Move, "Move [G]"],
								["rotate", RotateCw, "Rotate [R]"],
								["scale", Scale, "Scale [S]"],
							] as const
						).map(([gm, Icon, label]) => (
							<button
								key={gm}
								type="button"
								data-testid={`part-btn-gizmo-${gm}`}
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
				</div>

				<div className="flex flex-wrap items-center gap-1">
					<button
						type="button"
						data-testid="btn-save-part"
						onClick={handleSavePart}
						className="inline-flex items-center gap-1 rounded bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-stone-950 hover:bg-amber-400"
					>
						<Save className="h-3 w-3" />
						<span>Save Part</span>
					</button>
					<button
						type="button"
						onClick={() => setExportJson(JSON.stringify({ meta, geometry: geo }, null, "\t"))}
						className="inline-flex items-center gap-1 rounded border border-stone-600 bg-stone-800 px-1.5 py-0.5 text-[11px] font-semibold text-stone-200 hover:bg-stone-700"
					>
						<Download className="h-3 w-3" />
						<span>JSON</span>
					</button>
				</div>
			</div>

			{/* Advanced Grid, Camera, Fixed Pivot, Selection & Keybind Bar */}
			<EditorGridCameraBar
				gridConfig={gridConfig}
				gridPresets={PART_GRID_PRESETS}
				cameraState={cameraState}
				selectionMode={selectionMode}
				axisConstraint={axisConstraint}
				activeKeybindGroup={keybindSummary.group}
				activeKeybindLayers={keybindSummary.layers}
				onChangeGridConfig={setGridConfig}
				onChangeCameraState={setCameraState}
				onSnapCameraView={handleSnapCameraView}
				onSetPivotToSelection={() => {
					const obj = primaryKey ? threeRef.current?.objectMap.get(primaryKey) : null;
					if (!obj) return;
					const wp = new THREE.Vector3();
					obj.getWorldPosition(wp);
					setCameraState((p) => ({ ...p, fixedOrigin: [clampN(wp.x), clampN(wp.y), clampN(wp.z)] }));
				}}
				onResetPivot={() => setCameraState((p) => ({ ...p, fixedOrigin: [0, 0, 0.06] }))}
				onChangeSelectionMode={setSelectionMode}
				onChangeAxisConstraint={setAxisConstraint}
			/>

			{/* Main Workbench Grid */}
			<div className="flex min-h-0 flex-1 flex-col gap-1.5 lg:flex-row">
				<div className="flex min-h-[360px] min-w-0 flex-1 flex-col gap-1">
					<div className="relative flex-1 overflow-hidden rounded border border-stone-700 bg-[#0c1118]">
						<div ref={hostRef} data-testid="part-editor-canvas-host" className="h-full w-full" />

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

						<div className="pointer-events-none absolute left-1.5 top-1.5 rounded border border-stone-700/90 bg-black/80 px-2 py-0.5 font-mono text-[10px] text-stone-200">
							<div className="flex items-center gap-1.5">
								<span className="font-bold text-amber-300">
									Sel ({selectedKeys.length}): {primaryKey ?? "none"}
								</span>
								<span>·</span>
								<span className="text-sky-300">
									Layer: {activeLayerId}
									{limitSelectionToActiveLayer ? " [LOCKED]" : ""}
								</span>
							</div>
							{liveTransformReadout && (
								<div className="text-[10px] text-emerald-300">
									Pos: [{liveTransformReadout.pos.join(", ")}] · RotDeg: [
									{liveTransformReadout.rotDeg.join(", ")}] · Axis:{" "}
									{liveTransformReadout.activeAxis ?? axisConstraint}
									{liveTransformReadout.dragging ? " (DRAGGING)" : ""}
								</div>
							)}
							<div className="text-[10px] text-stone-400">{hoveredHudInfo}</div>
						</div>

						<div className="pointer-events-none absolute bottom-1.5 left-1.5 rounded border border-stone-700 bg-black/80 px-2 py-0.5 text-[10px] text-stone-300">
							{statusMsg}
						</div>
					</div>

					{/* Signal Test Bench */}
					<div className="flex flex-wrap items-center justify-between gap-2 rounded border border-stone-700 bg-[#10141b] px-2 py-1 text-[11px]">
						<label className="flex min-w-[160px] flex-1 items-center gap-1.5 text-stone-300">
							<Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-400" />
							<span className="whitespace-nowrap">Voltage:</span>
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
							<span className="w-10 text-right font-mono text-amber-300">{testVoltageV}V</span>
						</label>

						<label className="flex items-center gap-1 text-stone-200">
							<input
								type="checkbox"
								checked={testSwitchOn}
								onChange={(e) => setTestSwitchOn(e.target.checked)}
								className="h-3 w-3 accent-amber-500"
							/>
							<span>is_on [Space]</span>
						</label>

						<label className="flex items-center gap-1 text-stone-200">
							<input
								type="checkbox"
								checked={testCoverOpen}
								onChange={(e) => setTestCoverOpen(e.target.checked)}
								className="h-3 w-3 accent-amber-500"
							/>
							<span>Cover Removed [C]</span>
						</label>
					</div>
				</div>

				{/* Right Panel: Hierarchy / Layers / Inspector / Metadata */}
				<div className="flex min-h-0 w-full shrink-0 flex-col gap-1.5 overflow-y-auto rounded border border-stone-700 bg-[#10141b] p-1.5 lg:w-[355px] xl:w-[390px]">
					<div className="flex flex-wrap items-center gap-1">
						{(
							[
								["hierarchy", ListTree, "Hierarchy"],
								["layers", Layers, `Layers (${layers.length})`],
								["inspector", Sliders, "Inspector"],
								["modeler", Box, "Modeler"],
								["meta", Copy, "Meta"],
							] as const
						).map(([tKey, Icon, tLabel]) => (
							<button
								key={tKey}
								type="button"
								data-testid={`part-side-tab-${tKey}`}
								onClick={() => setInspectorTab(tKey)}
								className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
									inspectorTab === tKey
										? "bg-amber-500 text-stone-950"
										: "bg-stone-800 text-stone-300 hover:bg-stone-700"
								}`}
							>
								<Icon className="h-3 w-3" />
								<span>{tLabel}</span>
							</button>
						))}
					</div>

					{/* Quick Add Row */}
					<div className="flex flex-wrap items-center gap-1 rounded border border-stone-800 bg-[#0b0e14] p-1 text-[10px]">
						<span className="px-0.5 font-bold text-stone-400">+Sub:</span>
						{(
							[
								"empty",
								"light_source",
								"rocker_switch",
								"indicator_bulb",
								"housing_panel",
								"collider",
								"interactable",
							] as const
						).map((tpl) => (
							<button
								key={tpl}
								type="button"
								data-testid={`btn-add-subpart-${tpl}`}
								onClick={() => handleAddSubpart(tpl)}
								className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold ${
									tpl === "empty"
										? "bg-cyan-700 text-white hover:bg-cyan-600"
										: tpl === "collider"
											? "bg-emerald-700 text-white hover:bg-emerald-600"
											: tpl === "interactable"
												? "bg-amber-600 text-stone-950 hover:bg-amber-500"
												: "bg-sky-700 text-white hover:bg-sky-600"
								}`}
							>
								<Plus className="h-2.5 w-2.5" />
								<span>{tpl}</span>
							</button>
						))}
						<span className="ml-0.5 px-0.5 font-bold text-stone-400">+Mesh:</span>
						{(["box", "cylinder", "dome"] as const).map((sh) => (
							<button
								key={sh}
								type="button"
								onClick={() => handleAddElement(sh)}
								className="inline-flex items-center gap-0.5 rounded bg-stone-700 px-1 py-0.5 text-[10px] font-semibold text-stone-100 hover:bg-stone-600"
							>
								<Plus className="h-2.5 w-2.5" />
								<span>{sh}</span>
							</button>
						))}
					</div>

					{inspectorTab === "layers" && (
						<EditorLayerPanel
							layers={layers}
							activeLayerId={activeLayerId}
							limitSelectionToActiveLayer={limitSelectionToActiveLayer}
							itemCountsByLayer={itemCountsByLayer}
							selectedCount={selectedKeys.length}
							onSelectActiveLayer={(id) => setActiveLayerId(id)}
							onToggleLimitToActiveLayer={setLimitSelectionToActiveLayer}
							onToggleLayerVisible={(id) =>
								setGeo((prev) => ({
									...prev,
									layers: EditorLayerUtils.ensurePartLayers(prev.layers).map((l) =>
										l.id === id ? { ...l, visible: !l.visible } : l,
									),
								}))
							}
							onToggleLayerLocked={(id) =>
								setGeo((prev) => ({
									...prev,
									layers: EditorLayerUtils.ensurePartLayers(prev.layers).map((l) =>
										l.id === id ? { ...l, locked: !l.locked } : l,
									),
								}))
							}
							onCreateLayer={(idInput, labelInput) => {
								const res = EditorLayerUtils.createLayer(layers, idInput, labelInput);
								setGeo((prev) => ({ ...prev, layers: res.nextLayers }));
								setActiveLayerId(res.created.id);
							}}
							onEditLayer={(targetId, patch) => {
								let errOut: string | undefined;
								let resolved = targetId;
								setGeo((prev) => {
									const next = structuredClone(prev);
									const curLayers = EditorLayerUtils.ensurePartLayers(next.layers);
									const res = EditorLayerUtils.updateLayer(
										curLayers,
										targetId,
										patch,
										(oldId, newId) => migratePartLayerIds(next, oldId, newId),
									);
									if (res.error) {
										errOut = res.error;
										return prev;
									}
									resolved = res.resolvedId;
									next.layers = res.nextLayers;
									return next;
								});
								if (errOut) return { error: errOut };
								if (activeLayerId === targetId && resolved !== targetId) setActiveLayerId(resolved);
								return {};
							}}
							onDeleteLayer={(deleteId) => {
								let fallback = activeLayerId;
								setGeo((prev) => {
									const next = structuredClone(prev);
									const curLayers = EditorLayerUtils.ensurePartLayers(next.layers);
									const res = EditorLayerUtils.deleteLayer(curLayers, deleteId, (oldId, fbId) =>
										migratePartLayerIds(next, oldId, fbId),
									);
									if (res.error) return prev;
									fallback = res.fallbackId;
									next.layers = res.nextLayers;
									return next;
								});
								if (activeLayerId === deleteId) setActiveLayerId(fallback);
							}}
							onAssignSelectedToLayer={(layerId) => assignKeysToLayer(selectedKeys, layerId)}
							onSelectAllInLayer={(layerId) => {
								const list = hierarchyItems.filter((it) => it.layerId === layerId).map((it) => it.key);
								if (list.length > 0) {
									setPrimaryKey(list[0]);
									setSelectedKeys(list);
								}
							}}
						/>
					)}

					{inspectorTab === "hierarchy" && (
						<EditorHierarchyPanel
							layers={layers}
							activeLayerId={activeLayerId}
							limitSelectionToActiveLayer={limitSelectionToActiveLayer}
							items={hierarchyItems}
							selectedKeys={selectedKeys}
							primaryKey={primaryKey}
							onToggleExpandItem={(key) =>
								setExpandedSubPaths((prev) => ({ ...prev, [key]: prev[key] === false }))
							}
							onSelectItem={(key, mods) => {
								const it = hierarchyItems.find((i) => i.key === key);
								if (
									it &&
									!EditorLayerUtils.isItemSelectable(
										it.layerId,
										layers,
										activeLayerId,
										limitSelectionToActiveLayer,
									)
								) {
									setStatusMsg(`Blocked by layer lock/visibility/filter ("${it.layerId}").`);
									return;
								}
								if (mods.shift && lastClickedKey) {
									const a = hierarchyItems.findIndex((i) => i.key === lastClickedKey);
									const b = hierarchyItems.findIndex((i) => i.key === key);
									if (a !== -1 && b !== -1) {
										const lo = Math.min(a, b);
										const hi = Math.max(a, b);
										const range = hierarchyItems
											.slice(lo, hi + 1)
											.filter((x) =>
												EditorLayerUtils.isItemSelectable(
													x.layerId,
													layers,
													activeLayerId,
													limitSelectionToActiveLayer,
												),
											)
											.map((x) => x.key);
										setPrimaryKey(key);
										setSelectedKeys(Array.from(new Set([...selectedKeys, ...range])));
										return;
									}
								}
								if (mods.ctrl) {
									const exists = selectedKeys.includes(key);
									const next = exists ? selectedKeys.filter((x) => x !== key) : [...selectedKeys, key];
									setPrimaryKey(key);
									setSelectedKeys(next.length > 0 ? next : [key]);
									return;
								}
								setPrimaryKey(key);
								setSelectedKeys([key]);
								setLastClickedKey(key);
							}}
							onSelectAll={() => {
								const list = hierarchyItems
									.filter((i) =>
										EditorLayerUtils.isItemSelectable(
											i.layerId,
											layers,
											activeLayerId,
											limitSelectionToActiveLayer,
										),
									)
									.map((i) => i.key);
								if (list.length > 0) {
									setPrimaryKey(list[0]);
									setSelectedKeys(list);
								}
							}}
							onInvertSelection={() => {
								const s = new Set(selectedKeys);
								const inv = hierarchyItems
									.filter(
										(i) =>
											!s.has(i.key) &&
											EditorLayerUtils.isItemSelectable(
												i.layerId,
												layers,
												activeLayerId,
												limitSelectionToActiveLayer,
											),
									)
									.map((i) => i.key);
								setPrimaryKey(inv[0] ?? null);
								setSelectedKeys(inv);
							}}
							onDeselectAll={() => {
								setPrimaryKey(null);
								setSelectedKeys([]);
							}}
							onDuplicateSelected={handleDuplicateSelected}
							onDeleteSelected={handleDeleteSelected}
							onFocusSelected={handleFocusSelection}
						/>
					)}

					{inspectorTab === "modeler" && (
						<PartModelerPanel
							meta={meta}
							geo={geo}
							primaryKey={primaryKey}
							currentElement={currentElement}
							currentEditableMesh={currentEditableMesh}
							currentEdges={currentEdges}
							meshEditMode={meshEditMode}
							selectedVerts={selectedVerts}
							selectedEdges={selectedEdges}
							selectedFaces={selectedFaces}
							materialsList={PART_MATERIALS}
							onChangeMeshEditMode={setMeshEditMode}
							onChangeSelectedVerts={setSelectedVerts}
							onChangeSelectedEdges={setSelectedEdges}
							onChangeSelectedFaces={setSelectedFaces}
							onApplyMeshEdit={handleApplyMeshEdit}
							onSpawnPrimitiveElement={handleSpawnPrimitiveElement}
							onRunCsgOperation={handleRunCsgOperation}
							onBakeElementObj={handleBakeElementObj}
							onBakeWholePartObj={handleBakeWholePartObj}
						/>
					)}

					{inspectorTab === "meta" && (
						<div className="space-y-1.5 text-xs">
							<div className="grid grid-cols-2 gap-1.5">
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
										<option value="prop">prop</option>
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

							{/* Part-Level Interactable Settings */}
							<div className="space-y-1.5 rounded border border-stone-700 bg-stone-900/50 p-2">
								<label className="flex items-center justify-between text-[11px] font-semibold text-stone-200">
									<span>Part Interactable Component</span>
									<input
										type="checkbox"
										checked={Boolean(meta.interactable?.enabled)}
										onChange={(e) =>
											setMeta({
												...meta,
												interactable: e.target.checked
													? {
															enabled: true,
															label: meta.interactable?.label ?? meta.name,
															outlineColor: meta.interactable?.outlineColor ?? "#ffffff",
															routineId: meta.interactable?.routineId ?? "",
														}
													: { ...(meta.interactable ?? {}), enabled: false },
											})
										}
										className="h-3.5 w-3.5 accent-amber-500"
									/>
								</label>
								{meta.interactable?.enabled && (
									<div className="grid grid-cols-2 gap-1.5">
										<label className="text-[10px] text-stone-400">
											Hover Label
											<input
												type="text"
												value={meta.interactable.label ?? ""}
												onChange={(e) =>
													setMeta({
														...meta,
														interactable: { ...meta.interactable!, label: e.target.value },
													})
												}
												className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1.5 py-0.5 text-[10px] text-stone-100"
											/>
										</label>
										<label className="text-[10px] text-stone-400">
											Routine ID
											<input
												type="text"
												value={meta.interactable.routineId ?? ""}
												onChange={(e) =>
													setMeta({
														...meta,
														interactable: { ...meta.interactable!, routineId: e.target.value },
													})
												}
												className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1.5 py-0.5 font-mono text-[10px] text-stone-100"
											/>
										</label>
									</div>
								)}
							</div>

							{/* Part Colliders Array */}
							<div className="space-y-1 rounded border border-emerald-500/30 bg-emerald-950/20 p-1.5">
								<div className="flex items-center justify-between">
									<span className="text-[11px] font-semibold text-emerald-300">
										Part Colliders ({(geo.colliders ?? []).length})
									</span>
									<button
										type="button"
										onClick={() =>
											setGeo((prev) => ({
												...prev,
												colliders: [
													...(prev.colliders ?? []),
													{
														id: `part_col_${Date.now().toString(36).slice(-4)}`,
														pos: [0, 0, 0.05],
														size: [0.24, 0.24, 0.16],
														rotDeg: [0, 0, 0],
														enabled: true,
													},
												],
											}))
										}
										className="rounded bg-emerald-700 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-600"
									>
										+ Collider
									</button>
								</div>
								{(geo.colliders ?? []).map((col, cIdx) => (
									<div key={col.id ?? cIdx} className="space-y-1 rounded border border-stone-800 bg-stone-950/70 p-1.5">
										<div className="flex items-center justify-between gap-2">
											<span className="font-mono text-[10px] text-emerald-200">{col.id ?? `col_${cIdx}`}</span>
											<button
												type="button"
												onClick={() =>
													setGeo((prev) => ({
														...prev,
														colliders: (prev.colliders ?? []).filter((_, idx) => idx !== cIdx),
													}))
												}
												className="text-[10px] text-rose-400 hover:text-rose-200"
											>
												Remove
											</button>
										</div>
										<div className="grid grid-cols-3 gap-1">
											{(["W", "H", "D"] as const).map((lbl, i) => (
												<label key={lbl} className="text-[10px] text-stone-400">
													{lbl}
													<input
														type="number"
														step={0.02}
														min={0.02}
														value={col.size[i]}
														onChange={(e) => {
															const sz: [number, number, number] = [...col.size] as [number, number, number];
															sz[i] = Math.max(0.02, clampN(Number(e.target.value), 0.1));
															setGeo((prev) => ({
																...prev,
																colliders: (prev.colliders ?? []).map((c, idx) =>
																	idx === cIdx ? { ...c, size: sz } : c,
																),
															}));
														}}
														className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
													/>
												</label>
											))}
										</div>
									</div>
								))}
							</div>
						</div>
					)}

					{/* Selected Element or Subpart Property Inspector */}
					{inspectorTab !== "meta" && inspectorTab !== "modeler" && currentElement && primaryKey && (
						<div className="space-y-1.5 rounded border border-stone-800 bg-[#0b0e14] p-1.5 text-xs">
							<div className="font-bold text-amber-200">
								Mesh Element: {currentElement.label ?? currentElement.id ?? primaryKey}
							</div>
							<div className="grid grid-cols-2 gap-1.5">
								<label className="text-[11px] text-stone-400">
									ID (Routine Target)
									<input
										type="text"
										value={currentElement.id ?? ""}
										onChange={(e) => {
											const idx = Number(primaryKey.slice(3));
											const val = e.target.value;
											setGeo((prev) => {
												const next = structuredClone(prev);
												if (next.elements[idx]) next.elements[idx].id = val;
												return next;
											});
										}}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
									/>
								</label>
								<label className="text-[11px] text-stone-400">
									Label
									<input
										type="text"
										value={currentElement.label ?? ""}
										onChange={(e) => {
											const idx = Number(primaryKey.slice(3));
											const val = e.target.value;
											setGeo((prev) => {
												const next = structuredClone(prev);
												if (next.elements[idx]) next.elements[idx].label = val;
												return next;
											});
										}}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
									/>
								</label>
							</div>
							<div className="grid grid-cols-3 gap-1.5">
								<label className="text-[11px] text-stone-400">
									Layer
									<select
										value={getItemLayerId(geo, primaryKey, layers)}
										onChange={(e) => assignKeysToLayer([primaryKey], e.target.value)}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1 py-1 font-mono text-stone-100"
									>
										{layers.map((l) => (
											<option key={l.id} value={l.id}>
												{l.id}
											</option>
										))}
									</select>
								</label>
								<label className="text-[11px] text-stone-400">
									Role
									<select
										value={currentElement.role}
										onChange={(e) => {
											const idx = Number(primaryKey.slice(3));
											const role = e.target.value as PartCatalogLoaderTypes.GeometryElementRole;
											setGeo((prev) => {
												const next = structuredClone(prev);
												if (next.elements[idx]) next.elements[idx].role = role;
												return next;
											});
										}}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1 py-1 text-stone-100"
									>
										<option value="base">base</option>
										<option value="cover">cover</option>
										<option value="leftRocker">leftRocker</option>
										<option value="rightRocker">rightRocker</option>
										<option value="heatIndicator">heatIndicator</option>
									</select>
								</label>
								<label className="text-[11px] text-stone-400">
									Material
									<select
										value={currentElement.material}
										onChange={(e) => {
											const idx = Number(primaryKey.slice(3));
											const mat = e.target.value;
											setGeo((prev) => {
												const next = structuredClone(prev);
												if (next.elements[idx]) next.elements[idx].material = mat;
												return next;
											});
										}}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1 py-1 text-stone-100"
									>
										{(PART_MATERIALS.includes(currentElement.material)
											? PART_MATERIALS
											: [...PART_MATERIALS, currentElement.material]
										).map((m) => (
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
											step={0.005}
											value={(currentElement.pos ?? [0, 0, 0])[i]}
											onChange={(e) => {
												const idx = Number(primaryKey.slice(3));
												const v = clampN(Number(e.target.value));
												setGeo((prev) => {
													const next = structuredClone(prev);
													if (next.elements[idx]) {
														const cur = next.elements[idx].pos ?? [0, 0, 0];
														cur[i] = v;
														next.elements[idx].pos = [...cur] as [number, number, number];
													}
													return next;
												});
											}}
											className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
										/>
									</label>
								))}
							</div>
							<div className="grid grid-cols-3 gap-1.5">
								{(() => {
									const elRotDeg = RotationDegreesUtils.resolveEulerDegrees(
										currentElement.rotDeg,
										currentElement.rot,
									);
									return (["X°", "Y°", "Z°"] as const).map((lbl, i) => (
										<label key={lbl} className="text-[11px] text-stone-400">
											Rot {lbl}
											<input
												type="number"
												step={5}
												data-testid={`part-el-rot-${i}`}
												value={elRotDeg[i]}
												onChange={(e) => {
													const idx = Number(primaryKey.slice(3));
													const nextDeg: [number, number, number] = [...elRotDeg] as [
														number,
														number,
														number,
													];
													nextDeg[i] = RotationDegreesUtils.roundDeg(Number(e.target.value) || 0);
													setGeo((prev) => {
														const next = structuredClone(prev);
														if (next.elements[idx]) {
															next.elements[idx].rotDeg = nextDeg;
															delete next.elements[idx].rot;
														}
														return next;
													});
												}}
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
											/>
										</label>
									));
								})()}
							</div>
						</div>
					)}

					{inspectorTab !== "meta" && inspectorTab !== "modeler" && currentSubpart && primaryKey && (
						<div className="space-y-1.5 rounded border border-stone-800 bg-[#0b0e14] p-1.5 text-xs">
							<div className="flex flex-wrap items-center justify-between gap-1">
								<span className="font-bold text-lime-200">
									Subpart ({currentSubpart.template}): {primaryKey}
								</span>
								<div className="flex items-center gap-1">
									<select
										data-testid="part-child-template-select"
										value={childTemplateChoice}
										onChange={(e) =>
											setChildTemplateChoice(e.target.value as PartCatalogLoaderTypes.SubpartTemplateKind)
										}
										className="rounded border border-stone-600 bg-stone-900 px-1 py-0.5 text-[10px] text-stone-100"
									>
										<option value="empty">empty (pivot)</option>
										<option value="rocker_switch">rocker_switch</option>
										<option value="indicator_bulb">indicator_bulb</option>
										<option value="light_source">light_source</option>
										<option value="housing_panel">housing_panel</option>
										<option value="collider">collider</option>
										<option value="interactable">interactable</option>
									</select>
									<button
										type="button"
										data-testid="btn-add-child-node"
										onClick={() => {
											const path = primaryKey.slice(4);
											const childNode = createDefaultSubpartNode(
												childTemplateChoice,
												activeLayerId,
												meta.kind === "lamp_base",
											);
											let newChildKey = "";
											setGeo((prev) => {
												const next = structuredClone(prev);
												const childPath = insertSubpartAtParent(next, path, childNode);
												newChildKey = `sub:${childPath}`;
												return next;
											});
											setExpandedSubPaths((prev) => ({ ...prev, [primaryKey]: true }));
											if (newChildKey) {
												setPrimaryKey(newChildKey);
												setSelectedKeys([newChildKey]);
											}
										}}
										className="rounded border border-sky-500/40 bg-sky-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-900"
									>
										+ Child Node
									</button>
								</div>
							</div>

							<div className="grid grid-cols-2 gap-1.5">
								<label className="text-[11px] text-stone-400">
									ID (Routine Target)
									<input
										type="text"
										value={currentSubpart.id ?? ""}
										onChange={(e) => {
											const val = e.target.value;
											const path = primaryKey.slice(4);
											setGeo((prev) => {
												const next = structuredClone(prev);
												const sp = getSubpartByPath(next.subparts, path);
												if (sp) sp.id = val || undefined;
												return next;
											});
										}}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
									/>
								</label>
								<label className="text-[11px] text-stone-400">
									Label
									<input
										type="text"
										value={currentSubpart.label ?? ""}
										onChange={(e) => {
											const val = e.target.value;
											const path = primaryKey.slice(4);
											setGeo((prev) => {
												const next = structuredClone(prev);
												const sp = getSubpartByPath(next.subparts, path);
												if (sp) sp.label = val || undefined;
												return next;
											});
										}}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
									/>
								</label>
							</div>

							<label className="block text-[11px] text-stone-400">
								Parent Node (Reparent under Empty Pivot or Root)
								<select
									data-testid="part-subpart-parent-select"
									value={getParentSubpartPath(primaryKey.slice(4))}
									onChange={(e) => {
										const oldPath = primaryKey.slice(4);
										const newParentPath = e.target.value;
										let resolvedNewKey = primaryKey;
										setGeo((prev) => {
											const next = structuredClone(prev);
											const moved = removeSubpartAtPath(next.subparts, oldPath);
											if (!moved) return prev;
											const np = insertSubpartAtParent(next, newParentPath, moved);
											resolvedNewKey = `sub:${np}`;
											return next;
										});
										setPrimaryKey(resolvedNewKey);
										setSelectedKeys([resolvedNewKey]);
										setStatusMsg(`Reparented node to ${newParentPath || "Root"}.`);
									}}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								>
									{listSubpartParentOptions(geo.subparts, primaryKey.slice(4)).map((opt) => (
										<option key={opt.path || "root"} value={opt.path}>
											{opt.label}
										</option>
									))}
								</select>
							</label>

							<div className="grid grid-cols-3 gap-2">
								<label className="text-[11px] text-stone-400">
									Layer
									<select
										value={getItemLayerId(geo, primaryKey, layers)}
										onChange={(e) => assignKeysToLayer([primaryKey], e.target.value)}
										className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1 py-1 font-mono text-stone-100"
									>
										{layers.map((l) => (
											<option key={l.id} value={l.id}>
												{l.id}
											</option>
										))}
									</select>
								</label>
								<label className="text-[11px] text-stone-400">
									Signal Out
									<input
										type="text"
										value={currentSubpart.signalBindingOut ?? ""}
										onChange={(e) => {
											const val = e.target.value;
											const path = primaryKey.slice(4);
											setGeo((prev) => {
												const next = structuredClone(prev);
												const sp = getSubpartByPath(next.subparts, path);
												if (sp) sp.signalBindingOut = val || undefined;
												return next;
											});
										}}
										placeholder="is_on"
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
											const path = primaryKey.slice(4);
											setGeo((prev) => {
												const next = structuredClone(prev);
												const sp = getSubpartByPath(next.subparts, path);
												if (sp) sp.signalBindingIn = val || undefined;
												return next;
											});
										}}
										placeholder="voltage"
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
											step={0.005}
											value={(currentSubpart.pos ?? [0, 0, 0])[i]}
											onChange={(e) => {
												const v = clampN(Number(e.target.value));
												const path = primaryKey.slice(4);
												setGeo((prev) => {
													const next = structuredClone(prev);
													const sp = getSubpartByPath(next.subparts, path);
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
							<div className="grid grid-cols-3 gap-1.5">
								{(() => {
									const subRotDeg = RotationDegreesUtils.resolveEulerDegrees(
										currentSubpart.rotDeg,
										currentSubpart.rot,
									);
									return (["X°", "Y°", "Z°"] as const).map((lbl, i) => (
										<label key={lbl} className="text-[11px] text-stone-400">
											Rot {lbl}
											<input
												type="number"
												step={5}
												data-testid={`part-sub-rot-${i}`}
												value={subRotDeg[i]}
												onChange={(e) => {
													const path = primaryKey.slice(4);
													const nextDeg: [number, number, number] = [...subRotDeg] as [
														number,
														number,
														number,
													];
													nextDeg[i] = RotationDegreesUtils.roundDeg(Number(e.target.value) || 0);
													setGeo((prev) => {
														const next = structuredClone(prev);
														const sp = getSubpartByPath(next.subparts, path);
														if (sp) {
															sp.rotDeg = nextDeg;
															delete sp.rot;
														}
														return next;
													});
												}}
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
											/>
										</label>
									));
								})()}
							</div>

							{currentSubpart.template === "empty" && (
								<div className="rounded border border-cyan-500/30 bg-cyan-950/30 p-2 text-[10px] text-cyan-200">
									Empty pivot transform group. Place child subparts under this node (via Parent Node or + Child Node) to offset their rotation origin.
								</div>
							)}

							{currentSubpart.template === "collider" && (
								<div className="space-y-1.5 border-t border-stone-800 pt-2">
									<div className="grid grid-cols-3 gap-1.5">
										{(["Size W", "Size H", "Size D"] as const).map((lbl, i) => (
											<label key={lbl} className="text-[10px] text-stone-400">
												{lbl}
												<input
													type="number"
													step={0.01}
													min={0.02}
													value={(currentSubpart.templateArgs?.size ?? [0.16, 0.16, 0.1])[i]}
													onChange={(e) => {
														const path = primaryKey.slice(4);
														const val = Math.max(0.02, clampN(Number(e.target.value), 0.1));
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = getSubpartByPath(next.subparts, path);
															if (sp) {
																const sz: [number, number, number] = [
																	...(sp.templateArgs?.size ?? [0.16, 0.16, 0.1]),
																] as [number, number, number];
																sz[i] = val;
																sp.templateArgs = { ...sp.templateArgs, size: sz };
															}
															return next;
														});
													}}
													className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
												/>
											</label>
										))}
									</div>
									<label className="flex items-center gap-2 text-[11px] text-stone-300">
										<input
											type="checkbox"
											checked={currentSubpart.templateArgs?.colliderEnabled !== false}
											onChange={(e) => {
												const chk = e.target.checked;
												const path = primaryKey.slice(4);
												setGeo((prev) => {
													const next = structuredClone(prev);
													const sp = getSubpartByPath(next.subparts, path);
													if (sp) sp.templateArgs = { ...sp.templateArgs, colliderEnabled: chk };
													return next;
												});
											}}
											className="h-3.5 w-3.5 accent-emerald-500"
										/>
										<span>Collider Active in Gameplay</span>
									</label>
								</div>
							)}

							{currentSubpart.template === "housing_panel" && (
								<div className="space-y-1.5 border-t border-stone-800 pt-2">
									<div className="grid grid-cols-2 gap-1.5">
										<label className="text-[10px] text-stone-400">
											Shape
											<select
												value={currentSubpart.templateArgs?.shape ?? "box"}
												onChange={(e) => {
													const sh = e.target.value as "box" | "cylinder" | "dome";
													const path = primaryKey.slice(4);
													setGeo((prev) => {
														const next = structuredClone(prev);
														const sp = getSubpartByPath(next.subparts, path);
														if (sp) sp.templateArgs = { ...sp.templateArgs, shape: sh };
														return next;
													});
												}}
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
											>
												<option value="box">box</option>
												<option value="cylinder">cylinder</option>
												<option value="dome">dome</option>
											</select>
										</label>
										<label className="text-[10px] text-stone-400">
											Material
											<select
												value={currentSubpart.templateArgs?.material ?? "plasticCheap"}
												onChange={(e) => {
													const mat = e.target.value;
													const path = primaryKey.slice(4);
													setGeo((prev) => {
														const next = structuredClone(prev);
														const sp = getSubpartByPath(next.subparts, path);
														if (sp) sp.templateArgs = { ...sp.templateArgs, material: mat };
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
										{(["W", "H", "D"] as const).map((lbl, i) => (
											<label key={lbl} className="text-[10px] text-stone-400">
												Size {lbl}
												<input
													type="number"
													step={0.01}
													min={0.01}
													value={(currentSubpart.templateArgs?.size ?? [0.14, 0.14, 0.025])[i]}
													onChange={(e) => {
														const path = primaryKey.slice(4);
														const val = Math.max(0.01, clampN(Number(e.target.value), 0.05));
														setGeo((prev) => {
															const next = structuredClone(prev);
															const sp = getSubpartByPath(next.subparts, path);
															if (sp) {
																const sz: [number, number, number] = [
																	...(sp.templateArgs?.size ?? [0.14, 0.14, 0.025]),
																] as [number, number, number];
																sz[i] = val;
																sp.templateArgs = { ...sp.templateArgs, size: sz };
															}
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

							{currentSubpart.template === "light_source" && (
								<div className="grid grid-cols-2 gap-2 border-t border-stone-800 pt-2">
									<label className="text-[11px] text-stone-400">
										Light Type
										<select
											value={currentSubpart.templateArgs?.lightType ?? "point"}
											onChange={(e) => {
												const lt = e.target.value as PartCatalogLoaderTypes.LightEmitterKind;
												const path = primaryKey.slice(4);
												setGeo((prev) => {
													const next = structuredClone(prev);
													const sp = getSubpartByPath(next.subparts, path);
													if (sp) sp.templateArgs = { ...sp.templateArgs, lightType: lt };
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
												const path = primaryKey.slice(4);
												setGeo((prev) => {
													const next = structuredClone(prev);
													const sp = getSubpartByPath(next.subparts, path);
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
												const path = primaryKey.slice(4);
												setGeo((prev) => {
													const next = structuredClone(prev);
													const sp = getSubpartByPath(next.subparts, path);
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
												const path = primaryKey.slice(4);
												setGeo((prev) => {
													const next = structuredClone(prev);
													const sp = getSubpartByPath(next.subparts, path);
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
												const path = primaryKey.slice(4);
												setGeo((prev) => {
													const next = structuredClone(prev);
													const sp = getSubpartByPath(next.subparts, path);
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
												const path = primaryKey.slice(4);
												setGeo((prev) => {
													const next = structuredClone(prev);
													const sp = getSubpartByPath(next.subparts, path);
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

							{/* Interactable Flag & Routine Binding */}
							<div className="space-y-1.5 border-t border-stone-800 pt-2">
								<label className="flex items-center justify-between text-[11px] font-semibold text-stone-200">
									<span>Interactable Tag / Routine</span>
									<input
										type="checkbox"
										checked={
											currentSubpart.template === "interactable" ||
											Boolean(currentSubpart.interactable?.enabled)
										}
										onChange={(e) => {
											const chk = e.target.checked;
											const path = primaryKey.slice(4);
											setGeo((prev) => {
												const next = structuredClone(prev);
												const sp = getSubpartByPath(next.subparts, path);
												if (sp) {
													sp.interactable = chk
														? {
																enabled: true,
																label:
																	sp.interactable?.label ??
																	sp.templateArgs?.interactLabel ??
																	sp.label ??
																	"Interact",
																outlineColor:
																	sp.interactable?.outlineColor ??
																	sp.templateArgs?.outlineColor ??
																	"#ffffff",
																routineId:
																	sp.interactable?.routineId ?? sp.templateArgs?.routineId ?? "",
															}
														: { ...(sp.interactable ?? {}), enabled: false };
												}
												return next;
											});
										}}
										className="h-3.5 w-3.5 accent-amber-500"
									/>
								</label>
								{(currentSubpart.template === "interactable" || currentSubpart.interactable?.enabled) && (
									<div className="grid grid-cols-2 gap-1.5">
										<label className="text-[10px] text-stone-400">
											Crosshair Label
											<input
												type="text"
												value={
													currentSubpart.interactable?.label ??
													currentSubpart.templateArgs?.interactLabel ??
													""
												}
												onChange={(e) => {
													const val = e.target.value;
													const path = primaryKey.slice(4);
													setGeo((prev) => {
														const next = structuredClone(prev);
														const sp = getSubpartByPath(next.subparts, path);
														if (sp) {
															sp.interactable = {
																enabled: true,
																...sp.interactable,
																label: val,
															};
															if (sp.template === "interactable") {
																sp.templateArgs = { ...sp.templateArgs, interactLabel: val };
															}
														}
														return next;
													});
												}}
												className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1.5 py-0.5 text-[10px] text-stone-100"
											/>
										</label>
										<label className="text-[10px] text-stone-400">
											Routine ID
											<input
												type="text"
												value={
													currentSubpart.interactable?.routineId ??
													currentSubpart.templateArgs?.routineId ??
													""
												}
												onChange={(e) => {
													const val = e.target.value;
													const path = primaryKey.slice(4);
													setGeo((prev) => {
														const next = structuredClone(prev);
														const sp = getSubpartByPath(next.subparts, path);
														if (sp) {
															sp.interactable = {
																enabled: true,
																...sp.interactable,
																routineId: val,
															};
															if (sp.template === "interactable") {
																sp.templateArgs = { ...sp.templateArgs, routineId: val };
															}
														}
														return next;
													});
												}}
												className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1.5 py-0.5 font-mono text-[10px] text-stone-100"
											/>
										</label>
									</div>
								)}
							</div>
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
