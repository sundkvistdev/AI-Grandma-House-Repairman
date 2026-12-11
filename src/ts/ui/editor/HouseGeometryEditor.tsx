import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { HouseLoader } from "../../simulation/HouseLoader";
import { HouseLoaderTypes } from "../../simulation/HouseLoaderTypes";
import { HouseLayout } from "../../simulation/HouseLayout";
import { GrandmaPathfinder } from "../../simulation/GrandmaPathfinder";
import { DeveloperContentStore } from "../../simulation/DeveloperContentStore";
import { HouseMaterials, HouseMaterialPalette } from "../../world/HouseMaterials";
import { HouseBuilder } from "../../world/HouseBuilder";
import {
	Box,
	Download,
	Move,
	Plus,
	RotateCw,
	Route,
	Save,
	Scale,
	ShieldCheck,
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

export const HouseGeometryEditor: React.FC<HouseGeometryEditorProps> = ({
	mode,
	initialHouseId,
	onHouseSaved,
}) => {
	const [houseIds, setHouseIds] = useState<string[]>(() => HouseLoader.listHouseIds());
	const [selectedHouseId, setSelectedHouseId] = useState<string>(initialHouseId);
	const [bundle, setBundle] = useState<HouseLoaderTypes.LoadedHouseBundle>(() =>
		HouseLoader.loadHouse(initialHouseId),
	);
	const [category, setCategory] = useState<ElementCategory>("walls");
	const [selectedIndex, setSelectedIndex] = useState<number>(0);
	const [gizmoMode, setGizmoMode] = useState<"translate" | "rotate" | "scale">("translate");
	const [showColliders, setShowColliders] = useState<boolean>(true);
	const [statusMsg, setStatusMsg] = useState<string>("Click any wall, collider, or list entry to edit in 3D.");
	const [exportJson, setExportJson] = useState<string | null>(null);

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
		elementMeshes: Map<string, THREE.Object3D>;
		navNodeMeshes: Map<string, THREE.Mesh>;
		floorPickMeshes: THREE.Object3D[];
	} | null>(null);

	const bundleRef = useRef(bundle);
	bundleRef.current = bundle;
	const modeRef = useRef(mode);
	modeRef.current = mode;
	const categoryRef = useRef(category);
	categoryRef.current = category;
	const selectedIndexRef = useRef(selectedIndex);
	selectedIndexRef.current = selectedIndex;
	const selectedNodeIdRef = useRef(selectedNodeId);
	selectedNodeIdRef.current = selectedNodeId;
	const connectSourceRef = useRef(connectSourceNodeId);
	connectSourceRef.current = connectSourceNodeId;
	const placeOnClickRef = useRef(placeOnFloorClick);
	placeOnClickRef.current = placeOnFloorClick;

	const switchHouse = useCallback((id: string) => {
		const loaded = HouseLoader.loadHouse(id);
		setSelectedHouseId(id);
		setBundle(loaded);
		setSelectedIndex(0);
		setSelectedNodeId(loaded.meta.navMesh?.nodes[0]?.id ?? null);
		setConnectSourceNodeId(null);
		setTestPathPoints([]);
		setStatusMsg(`Loaded house "${loaded.meta.name}" (${id}).`);
	}, []);

	// Sync gizmo mode on TransformControls
	useEffect(() => {
		const t = threeRef.current?.transform;
		if (t) {
			t.setMode(gizmoMode);
		}
	}, [gizmoMode]);

	// Initialize isolated Three.js editor viewport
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

		const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 120);
		camera.position.set(11, 10, 12);

		const orbit = new OrbitControls(camera, renderer.domElement);
		orbit.enableDamping = true;
		orbit.target.set(0, 1.4, 0);
		orbit.update();

		const transform = new TransformControls(camera, renderer.domElement);
		transform.setSize(0.75);
		scene.add(transform.getHelper());

		const hemi = new THREE.HemisphereLight(0xdce8ff, 0x3b352d, 1.35);
		scene.add(hemi);
		const dir = new THREE.DirectionalLight(0xfff5e0, 1.2);
		dir.position.set(10, 16, 10);
		scene.add(dir);

		const grid = new THREE.GridHelper(32, 32, 0x3b4859, 0x1c2531);
		grid.position.y = -0.06;
		scene.add(grid);

		const palette = HouseMaterials.create(renderer, false);
		const houseGroup = new THREE.Group();
		const colliderGroup = new THREE.Group();
		const navGroup = new THREE.Group();
		const selectionGroup = new THREE.Group();
		scene.add(houseGroup, colliderGroup, navGroup, selectionGroup);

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
			elementMeshes: new Map<string, THREE.Object3D>(),
			navNodeMeshes: new Map<string, THREE.Mesh>(),
			floorPickMeshes: [] as THREE.Object3D[],
		};
		threeRef.current = state;

		transform.addEventListener("dragging-changed", (ev) => {
			orbit.enabled = !ev.value;
		});

		transform.addEventListener("objectChange", () => {
			const attached = transform.object;
			if (!attached) return;

			if (modeRef.current === "navmesh" && attached.userData.navNodeId) {
				const nodeId = attached.userData.navNodeId as string;
				setBundle((prev) => {
					if (!prev.meta.navMesh) return prev;
					const nextNodes = prev.meta.navMesh.nodes.map((n) =>
						n.id === nodeId
							? {
									...n,
									x: clampNum(attached.position.x),
									y: clampNum(attached.position.y),
									z: clampNum(attached.position.z),
								}
							: n,
					);
					return {
						...prev,
						meta: {
							...prev.meta,
							navMesh: { ...prev.meta.navMesh, nodes: nextNodes },
						},
					};
				});
				return;
			}

			const cat = attached.userData.editorCategory as ElementCategory | undefined;
			const idx = attached.userData.editorIdx as number | undefined;
			if (!cat || idx === undefined) return;

			setBundle((prev) => {
				const next = structuredClone(prev);
				const px = clampNum(attached.position.x);
				const py = clampNum(attached.position.y);
				const pz = clampNum(attached.position.z);
				const ry = clampNum(attached.rotation.y);
				const sx = Math.max(0.05, attached.scale.x);
				const sy = Math.max(0.05, attached.scale.y);
				const sz = Math.max(0.05, attached.scale.z);

				if (cat === "walls" || cat === "ceilingsAndFloors" || cat === "furnishings" || cat === "upperRailing") {
					const list = next.geometry[cat];
					const item = list[idx];
					if (item) {
						item.pos = [px, py, pz];
						item.rotY = ry;
						if (Math.abs(sx - 1) > 1e-3 || Math.abs(sy - 1) > 1e-3 || Math.abs(sz - 1) > 1e-3) {
							item.size = [
								clampNum(item.size[0] * sx, 0.2),
								clampNum(item.size[1] * sy, 0.2),
								clampNum(item.size[2] * sz, 0.2),
							];
							attached.scale.set(1, 1, 1);
						}
					}
				} else if (cat === "windows") {
					const wItem = next.geometry.windows[idx];
					if (wItem) {
						wItem.pos = [px, py, pz];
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
						col.rotY = ry;
						attached.scale.set(1, 1, 1);
					}
				} else if (cat === "recommendedSlots") {
					const slot = next.meta.recommendedSlots[idx];
					if (slot) {
						slot.position = { x: px, y: py, z: pz };
					}
				}
				return next;
			});
		});

		const raycaster = new THREE.Raycaster();
		const pointer = new THREE.Vector2();
		let downX = 0;
		let downY = 0;

		const onPointerDown = (e: PointerEvent) => {
			downX = e.clientX;
			downY = e.clientY;
		};

		const onPointerUp = (e: PointerEvent) => {
			if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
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
						setStatusMsg(`Added NavMesh node ${newId} at (${pt.x.toFixed(2)}, ${ySnap}, ${pt.z.toFixed(2)}).`);
					}
				}
				return;
			}

			// House & Colliders click selection
			const pickables = [...state.colliderGroup.children, ...state.houseGroup.children];
			const hits = raycaster.intersectObjects(pickables, true);
			for (const h of hits) {
				let cur: THREE.Object3D | null = h.object;
				while (cur && !cur.userData.editorElementType && !cur.userData.colliderIndex && !cur.userData.slotIndex) {
					cur = cur.parent;
				}
				if (!cur) continue;
				if (cur.userData.colliderIndex !== undefined) {
					setCategory("colliders");
					setSelectedIndex(cur.userData.colliderIndex as number);
					return;
				}
				if (cur.userData.slotIndex !== undefined) {
					setCategory("recommendedSlots");
					setSelectedIndex(cur.userData.slotIndex as number);
					return;
				}
				const elType = cur.userData.editorElementType as string | undefined;
				const elIdx = cur.userData.editorIndex as number | undefined;
				if (elType && elIdx !== undefined) {
					const mapped: ElementCategory =
						elType === "floor"
							? "ceilingsAndFloors"
							: elType === "wall"
								? "walls"
								: elType === "furnishing"
									? "furnishings"
									: elType === "railing"
										? "upperRailing"
										: "windows";
					setCategory(mapped);
					setSelectedIndex(elIdx);
					return;
				}
			}
		};

		renderer.domElement.addEventListener("pointerdown", onPointerDown);
		renderer.domElement.addEventListener("pointerup", onPointerUp);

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
		const tick = () => {
			rafId = window.requestAnimationFrame(tick);
			orbit.update();
			renderer.render(scene, camera);
		};
		tick();

		return () => {
			window.cancelAnimationFrame(rafId);
			window.removeEventListener("resize", onResize);
			renderer.domElement.removeEventListener("pointerdown", onPointerDown);
			renderer.domElement.removeEventListener("pointerup", onPointerUp);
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

	// Rebuild Three.js scene preview whenever bundle, mode, category, selection, or colliders change
	useEffect(() => {
		const ctx = threeRef.current;
		if (!ctx) return;

		ctx.transform.detach();
		ctx.elementMeshes.clear();
		ctx.navNodeMeshes.clear();
		ctx.floorPickMeshes = [];

		const clearGroup = (grp: THREE.Group) => {
			while (grp.children.length > 0) {
				const ch = grp.children[0];
				grp.remove(ch);
			}
		};
		clearGroup(ctx.houseGroup);
		clearGroup(ctx.colliderGroup);
		clearGroup(ctx.navGroup);
		clearGroup(ctx.selectionGroup);

		const built = HouseBuilder.build(ctx.palette, bundle);
		ctx.houseGroup.add(built.root);
		ctx.floorPickMeshes = built.surfaceMeshes;

		// Tag recommended slot rings with indices
		bundle.meta.recommendedSlots.forEach((slot, idx) => {
			const ring = built.slotRings.get(slot.id);
			if (ring) {
				ring.userData.slotIndex = idx;
				ctx.elementMeshes.set(`recommendedSlots:${idx}`, ring);
			}
		});

		// Index built meshes for TransformControls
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
							: t === "railing"
								? "upperRailing"
								: "windows";
			obj.userData.editorCategory = cat;
			obj.userData.editorIdx = idx;
			ctx.elementMeshes.set(`${cat}:${idx}`, obj);
		});

		// Collider Wireframes
		if (showColliders || mode === "house") {
			bundle.geometry.colliders.forEach((col, idx) => {
				if (!showColliders && !(category === "colliders" && idx === selectedIndex)) {
					return;
				}
				const w = Math.max(0.05, col.maxX - col.minX);
				const h = Math.max(0.05, col.maxY - col.minY);
				const d = Math.max(0.05, col.maxZ - col.minZ);
				const cx = (col.minX + col.maxX) * 0.5;
				const cy = (col.minY + col.maxY) * 0.5;
				const cz = (col.minZ + col.maxZ) * 0.5;

				const isSel = mode === "house" && category === "colliders" && idx === selectedIndex;
				const isEnabled = col.enabled !== false;
				const colorHex = isSel ? 0xa3e635 : isEnabled ? 0x22c55e : 0x64748b;

				const boxGeo = new THREE.BoxGeometry(w, h, d);
				const wireMesh = new THREE.Mesh(
					boxGeo,
					new THREE.MeshBasicMaterial({
						color: colorHex,
						wireframe: true,
						transparent: true,
						opacity: isSel ? 0.95 : 0.42,
					}),
				);
				wireMesh.position.set(cx, cy, cz);
				wireMesh.rotation.y = col.rotY ?? 0;
				wireMesh.userData.colliderIndex = idx;
				wireMesh.userData.editorCategory = "colliders";
				wireMesh.userData.editorIdx = idx;
				ctx.colliderGroup.add(wireMesh);
				ctx.elementMeshes.set(`colliders:${idx}`, wireMesh);
			});
		}

		// Attach TransformControls in house mode
		if (mode === "house") {
			const target = ctx.elementMeshes.get(`${category}:${selectedIndex}`);
			if (target) {
				ctx.transform.attach(target);
			}
		}

		// NavMesh spheres + edges
		if (mode === "navmesh" && bundle.meta.navMesh) {
			const nm = bundle.meta.navMesh;
			const nodeById = new Map(nm.nodes.map((n) => [n.id, n]));

			// Edge segments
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
				const edgeLines = new THREE.LineSegments(
					edgeGeo,
					new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 }),
				);
				ctx.navGroup.add(edgeLines);
			}

			// Node spheres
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
				const mat = new THREE.MeshBasicMaterial({ color: col });
				const mesh = new THREE.Mesh(sphereGeo, mat);
				mesh.position.set(n.x, n.y + 0.15, n.z);
				mesh.userData.navNodeId = n.id;
				ctx.navGroup.add(mesh);
				ctx.navNodeMeshes.set(n.id, mesh);
				if (isSel) {
					ctx.transform.attach(mesh);
				}
			}

			// Tested A* path visualization
			if (testPathPoints.length >= 2) {
				const pts = testPathPoints.map((p) => new THREE.Vector3(p.x, p.y + 0.25, p.z));
				const pathGeo = new THREE.BufferGeometry().setFromPoints(pts);
				const pathLine = new THREE.Line(
					pathGeo,
					new THREE.LineBasicMaterial({ color: 0x4ade80 }),
				);
				ctx.navGroup.add(pathLine);
			}
		}
	}, [bundle, mode, category, selectedIndex, showColliders, selectedNodeId, connectSourceNodeId, testPathPoints]);

	const handleSaveHouse = () => {
		const trimmedId = bundle.meta.id.trim() || `custom_house_${Date.now().toString(36).slice(-4)}`;
		const toSave: HouseLoaderTypes.LoadedHouseBundle = {
			...bundle,
			meta: {
				...bundle.meta,
				id: trimmedId,
				isCustom: true,
			},
		};
		DeveloperContentStore.saveCustomHouse(toSave);
		setBundle(toSave);
		setHouseIds(HouseLoader.listHouseIds());
		setSelectedHouseId(trimmedId);
		onHouseSaved(toSave);
		setStatusMsg(`Saved house "${toSave.meta.name}" (${trimmedId}) and synced physics colliders!`);
	};

	const handleAutoGenerateColliders = () => {
		const generated = HouseLayout.rebuildCollidersFromGeometry(bundle.geometry);
		setBundle((prev) => ({
			...prev,
			geometry: { ...prev.geometry, colliders: generated },
		}));
		setCategory("colliders");
		setSelectedIndex(0);
		setStatusMsg(`Generated ${generated.length} colliders from walls, railings, furnishings & front door.`);
	};

	const handleAddElement = () => {
		setBundle((prev) => {
			const next = structuredClone(prev);
			if (category === "walls" || category === "ceilingsAndFloors" || category === "furnishings" || category === "upperRailing") {
				const newBox: HouseLoaderTypes.HouseBoxElement =
					category === "walls"
						? {
								id: `wall_${Date.now().toString(36).slice(-4)}`,
								label: "Custom Wall",
								size: [2.4, 2.8, 0.22],
								pos: [0, 1.4, 0],
								rotY: 0,
								material: "wallpaperWarm",
								mount: true,
							}
						: category === "ceilingsAndFloors"
							? {
									id: `floor_${Date.now().toString(36).slice(-4)}`,
									label: "Custom Floor Slab",
									size: [4.0, 0.2, 4.0],
									pos: [0, -0.1, 0],
									rotY: 0,
									material: "woodFloor",
									mount: true,
								}
							: {
									id: `obj_${Date.now().toString(36).slice(-4)}`,
									label: category === "upperRailing" ? "Custom Railing" : "Custom Prop",
									size: [1.2, 0.85, 0.7],
									pos: [0, 0.43, 0],
									rotY: 0,
									material: "trimWood",
								};
				next.geometry[category].push(newBox);
				setSelectedIndex(next.geometry[category].length - 1);
			} else if (category === "windows") {
				next.geometry.windows.push({
					id: `win_${Date.now().toString(36).slice(-4)}`,
					pos: [0, 1.5, 5.2],
					rotY: 0,
					width: 1.36,
					height: 1.36,
				});
				setSelectedIndex(next.geometry.windows.length - 1);
			} else if (category === "colliders") {
				next.geometry.colliders.push({
					id: `col_${Date.now().toString(36).slice(-4)}`,
					label: "Custom Collider",
					minX: -0.6,
					maxX: 0.6,
					minY: 0,
					maxY: 2.8,
					minZ: -0.2,
					maxZ: 0.2,
					rotY: 0,
					enabled: true,
				});
				setSelectedIndex(next.geometry.colliders.length - 1);
			} else if (category === "recommendedSlots") {
				next.meta.recommendedSlots.push({
					id: `slot_${Date.now().toString(36).slice(-4)}`,
					room: next.meta.rooms[0]?.id ?? "vestibule",
					kind: "lamp",
					label: "Custom Mount Slot",
					hintSubType: "fixed_brass",
					position: { x: 0, y: 2.88, z: 0 },
					normal: { x: 0, y: -1, z: 0 },
				});
				setSelectedIndex(next.meta.recommendedSlots.length - 1);
			} else if (category === "rooms") {
				next.meta.rooms.push({
					id: `room_${next.meta.rooms.length + 1}`,
					label: "New Room",
					minX: -2,
					maxX: 2,
					minY: 0,
					maxY: 3,
					minZ: -2,
					maxZ: 2,
				});
				setSelectedIndex(next.meta.rooms.length - 1);
			}
			return next;
		});
		setStatusMsg(`Added item to ${category}.`);
	};

	const handleDeleteElement = (idx: number) => {
		setBundle((prev) => {
			const next = structuredClone(prev);
			if (
				category === "walls" ||
				category === "ceilingsAndFloors" ||
				category === "furnishings" ||
				category === "upperRailing" ||
				category === "windows" ||
				category === "colliders"
			) {
				next.geometry[category].splice(idx, 1);
			} else if (category === "recommendedSlots") {
				next.meta.recommendedSlots.splice(idx, 1);
			} else if (category === "rooms") {
				next.meta.rooms.splice(idx, 1);
			}
			return next;
		});
		setSelectedIndex(Math.max(0, idx - 1));
	};

	// NavMesh actions
	const handleGenerateNavMesh = () => {
		const nm = GrandmaPathfinder.generateNavMeshFromBundle(bundle);
		setBundle((prev) => ({
			...prev,
			meta: { ...prev.meta, navMesh: nm },
		}));
		setSelectedNodeId(nm.nodes[0]?.id ?? null);
		setTestPathPoints([]);
		setStatusMsg(`Generated NavMesh with ${nm.nodes.length} nodes and ${nm.edges.length} edges.`);
	};

	const handleClearNavMesh = () => {
		setBundle((prev) => ({
			...prev,
			meta: { ...prev.meta, navMesh: { nodes: [], edges: [] } },
		}));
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
		setStatusMsg(`Added NavMesh node ${id}.`);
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

	// Selected record helpers
	const listLength =
		category === "rooms"
			? bundle.meta.rooms.length
			: category === "recommendedSlots"
				? bundle.meta.recommendedSlots.length
				: bundle.geometry[category].length;

	const selectedNavNode =
		bundle.meta.navMesh?.nodes.find((n) => n.id === selectedNodeId) ?? null;

	const renderSelectedInspector = () => {
		if (category === "walls" || category === "ceilingsAndFloors" || category === "furnishings" || category === "upperRailing") {
			const item = bundle.geometry[category][selectedIndex];
			if (!item) return <div className="text-xs text-stone-400">No item selected.</div>;
			const updateBox = (patch: Partial<HouseLoaderTypes.HouseBoxElement>) => {
				setBundle((prev) => {
					const next = structuredClone(prev);
					Object.assign(next.geometry[category][selectedIndex], patch);
					return next;
				});
			};
			return (
				<div className="space-y-2.5 text-xs">
					<div className="font-bold text-stone-100">
						{item.label ?? item.id ?? `Item #${selectedIndex + 1}`}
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
					<div className="grid grid-cols-2 gap-2">
						<label className="text-[11px] text-stone-400">
							Rot Y (rad)
							<input
								type="number"
								step={0.1}
								value={item.rotY ?? 0}
								onChange={(e) => updateBox({ rotY: clampNum(Number(e.target.value)) })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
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
					</div>
					<label className="flex items-center gap-2 text-xs text-stone-300">
						<input
							type="checkbox"
							checked={Boolean(item.mount)}
							onChange={(e) => updateBox({ mount: e.target.checked })}
							className="h-3.5 w-3.5 accent-amber-500"
						/>
						<span>Fixture &amp; Cable Mountable Surface</span>
					</label>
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

			const updateCol = (patch: Partial<HouseLoaderTypes.HouseColliderDef>) => {
				setBundle((prev) => {
					const next = structuredClone(prev);
					Object.assign(next.geometry.colliders[selectedIndex], patch);
					return next;
				});
			};

			return (
				<div className="space-y-2.5 text-xs">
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
					<div className="flex items-center justify-between gap-2">
						<label className="flex-1 text-[11px] text-stone-400">
							Rot Y (rad)
							<input
								type="number"
								step={0.1}
								value={col.rotY ?? 0}
								onChange={(e) => updateCol({ rotY: clampNum(Number(e.target.value)) })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="mt-4 flex items-center gap-2 text-xs text-stone-200">
							<input
								type="checkbox"
								checked={col.enabled !== false}
								onChange={(e) => updateCol({ enabled: e.target.checked })}
								className="h-3.5 w-3.5 accent-emerald-500"
							/>
							<span>Enabled</span>
						</label>
					</div>
				</div>
			);
		}

		if (category === "windows") {
			const wItem = bundle.geometry.windows[selectedIndex];
			if (!wItem) return <div className="text-xs text-stone-400">No window selected.</div>;
			const updateWin = (patch: Partial<HouseLoaderTypes.HouseWindowDef>) => {
				setBundle((prev) => {
					const next = structuredClone(prev);
					Object.assign(next.geometry.windows[selectedIndex], patch);
					return next;
				});
			};
			return (
				<div className="space-y-2 text-xs">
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
					<div className="grid grid-cols-3 gap-1.5">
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
						<label className="text-[11px] text-stone-400">
							Rot Y
							<input
								type="number"
								step={0.1}
								value={wItem.rotY}
								onChange={(e) => updateWin({ rotY: clampNum(Number(e.target.value)) })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
							/>
						</label>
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
					<label className="block text-[11px] text-stone-400">
						Slot Label
						<input
							type="text"
							value={slot.label}
							onChange={(e) => updateSlot({ label: e.target.value })}
							className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
						/>
					</label>
					<div className="grid grid-cols-2 gap-2">
						<label className="text-[11px] text-stone-400">
							Room ID
							<input
								type="text"
								value={slot.room}
								onChange={(e) => updateSlot({ room: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Fixture Kind
							<select
								value={slot.kind}
								onChange={(e) =>
									updateSlot({ kind: e.target.value as "switch" | "lamp" | "outlet" | "appliance" })
								}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
							>
								<option value="switch">switch</option>
								<option value="lamp">lamp</option>
								<option value="outlet">outlet</option>
								<option value="appliance">appliance</option>
							</select>
						</label>
					</div>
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
			const updateRoom = (patch: Partial<HouseLoaderTypes.RoomBoundsDef>) => {
				setBundle((prev) => {
					const next = structuredClone(prev);
					Object.assign(next.meta.rooms[selectedIndex], patch);
					return next;
				});
			};
			return (
				<div className="space-y-2 text-xs">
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
					<div className="grid grid-cols-2 gap-1.5">
						{(["minX", "maxX", "minY", "maxY", "minZ", "maxZ"] as const).map((field) => (
							<label key={field} className="text-[11px] text-stone-400">
								{field}
								<input
									type="number"
									step={0.25}
									value={rm[field]}
									onChange={(e) => updateRoom({ [field]: clampNum(Number(e.target.value)) })}
									className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
								/>
							</label>
						))}
					</div>
				</div>
			);
		}

		return null;
	};

	return (
		<div className="flex h-full min-h-0 flex-col gap-3">
			{/* Top Toolbar */}
			<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-700 bg-[#10141b] px-3 py-2">
				<div className="flex flex-wrap items-center gap-2">
					<select
						data-testid="house-editor-select"
						value={selectedHouseId}
						onChange={(e) => switchHouse(e.target.value)}
						className="rounded border border-stone-600 bg-stone-900 px-2.5 py-1.5 text-xs font-semibold text-stone-100"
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
						placeholder="house_id"
						className="w-32 rounded border border-stone-600 bg-stone-900 px-2 py-1.5 font-mono text-xs text-stone-100"
					/>
					<input
						type="text"
						aria-label="House Name"
						value={bundle.meta.name}
						onChange={(e) =>
							setBundle((prev) => ({ ...prev, meta: { ...prev.meta, name: e.target.value } }))
						}
						placeholder="House Display Name"
						className="w-44 rounded border border-stone-600 bg-stone-900 px-2 py-1.5 text-xs text-stone-100"
					/>

					{mode === "house" && (
						<div className="flex items-center gap-1 border-l border-stone-700 pl-2">
							{(
								[
									["translate", Move, "Move"],
									["rotate", RotateCw, "Rotate"],
									["scale", Scale, "Resize"],
								] as const
							).map(([gm, Icon, label]) => (
								<button
									key={gm}
									type="button"
									onClick={() => setGizmoMode(gm)}
									className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold ${
										gizmoMode === gm
											? "bg-amber-500 text-stone-950"
											: "bg-stone-800 text-stone-300 hover:bg-stone-700"
									}`}
								>
									<Icon className="h-3.5 w-3.5" />
									<span>{label}</span>
								</button>
							))}
						</div>
					)}
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<label className="inline-flex items-center gap-1.5 rounded border border-stone-700 bg-stone-900 px-2.5 py-1 text-xs text-stone-200">
						<input
							type="checkbox"
							data-testid="toggle-show-colliders"
							checked={showColliders}
							onChange={(e) => setShowColliders(e.target.checked)}
							className="h-3.5 w-3.5 accent-emerald-500"
						/>
						<Box className="h-3.5 w-3.5 text-emerald-400" />
						<span>Colliders ({bundle.geometry.colliders.length})</span>
					</label>

					{mode === "house" && (
						<button
							type="button"
							data-testid="btn-autogen-colliders"
							onClick={handleAutoGenerateColliders}
							className="inline-flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/70 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900"
						>
							<ShieldCheck className="h-3.5 w-3.5" />
							<span>Auto Colliders</span>
						</button>
					)}

					<button
						type="button"
						data-testid="btn-save-house"
						onClick={handleSaveHouse}
						className="inline-flex items-center gap-1 rounded bg-amber-500 px-3 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
					>
						<Save className="h-3.5 w-3.5" />
						<span>Save House</span>
					</button>

					<button
						type="button"
						onClick={() => setExportJson(JSON.stringify(bundle, null, "\t"))}
						className="inline-flex items-center gap-1 rounded border border-stone-600 bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
					>
						<Download className="h-3.5 w-3.5" />
						<span>JSON</span>
					</button>
				</div>
			</div>

			{/* Main Split: 3D Viewport + Sidebar */}
			<div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
				<div className="relative min-h-[340px] overflow-hidden rounded-lg border border-stone-700 bg-[#0b1017] lg:col-span-8">
					<div ref={canvasHostRef} className="h-full w-full" />
					<div className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/75 px-2.5 py-1 text-[11px] text-stone-300 border border-stone-700">
						{statusMsg}
					</div>
				</div>

				<div className="flex min-h-0 flex-col gap-3 rounded-lg border border-stone-700 bg-[#10141b] p-3 lg:col-span-4 overflow-y-auto">
					{mode === "house" ? (
						<>
							<div className="flex flex-wrap gap-1">
								{(
									[
										["walls", "Walls"],
										["ceilingsAndFloors", "Floors"],
										["furnishings", "Props"],
										["windows", "Windows"],
										["upperRailing", "Rails"],
										["colliders", "Colliders"],
										["recommendedSlots", "Slots"],
										["rooms", "Rooms"],
									] as const
								).map(([k, label]) => (
									<button
										key={k}
										type="button"
										onClick={() => {
											setCategory(k);
											setSelectedIndex(0);
										}}
										className={`rounded px-2 py-1 text-[11px] font-semibold ${
											category === k
												? "bg-amber-500 text-stone-950"
												: "bg-stone-800 text-stone-300 hover:bg-stone-700"
										}`}
									>
										{label}
									</button>
								))}
							</div>

							<div className="flex items-center justify-between">
								<span className="text-xs font-bold text-stone-300">
									{category} ({listLength})
								</span>
								<button
									type="button"
									data-testid="btn-add-house-el"
									onClick={handleAddElement}
									className="inline-flex items-center gap-1 rounded bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-500"
								>
									<Plus className="h-3.5 w-3.5" />
									<span>Add</span>
								</button>
							</div>

							<div className="max-h-40 space-y-1 overflow-y-auto rounded border border-stone-800 bg-[#0b0e14] p-1.5">
								{Array.from({ length: listLength }).map((_, idx) => {
									const label =
										category === "rooms"
											? bundle.meta.rooms[idx].label ?? bundle.meta.rooms[idx].id
											: category === "recommendedSlots"
												? bundle.meta.recommendedSlots[idx].label
												: category === "windows"
													? `Window #${idx + 1} (${bundle.geometry.windows[idx].pos.map((v) => v.toFixed(1)).join(", ")})`
													: category === "colliders"
														? `${bundle.geometry.colliders[idx].label ?? `Collider #${idx + 1}`}${bundle.geometry.colliders[idx].enabled === false ? " (OFF)" : ""}`
														: bundle.geometry[category][idx].label ??
															bundle.geometry[category][idx].id ??
															`${category} #${idx + 1}`;
									const active = idx === selectedIndex;
									return (
										<div
											key={idx}
											className={`flex items-center justify-between rounded px-2 py-1 text-xs ${
												active
													? "bg-amber-500/20 text-amber-200 border border-amber-500/50"
													: "text-stone-300 hover:bg-stone-800"
											}`}
										>
											<button
												type="button"
												onClick={() => setSelectedIndex(idx)}
												className="flex-1 truncate text-left"
											>
												{label}
											</button>
											<button
												type="button"
												onClick={() => handleDeleteElement(idx)}
												className="ml-2 text-rose-400 hover:text-rose-300"
												title="Delete element"
											>
												<Trash2 className="h-3.5 w-3.5" />
											</button>
										</div>
									);
								})}
							</div>

							<div className="rounded border border-stone-800 bg-[#0b0e14] p-2.5">
								{renderSelectedInspector()}
							</div>
						</>
					) : (
						<div className="space-y-3">
							<div className="rounded border border-stone-800 bg-[#0b0e14] p-3">
								<div className="flex items-center justify-between">
									<span className="text-xs font-bold text-stone-200">
										NavMesh Graph
									</span>
									<span
										data-testid="navmesh-stats"
										className="font-mono text-[11px] text-amber-300"
									>
										{bundle.meta.navMesh?.nodes.length ?? 0} nodes ·{" "}
										{bundle.meta.navMesh?.edges.length ?? 0} edges
									</span>
								</div>
								<div className="mt-2.5 grid grid-cols-2 gap-2">
									<button
										type="button"
										data-testid="btn-generate-navmesh"
										onClick={handleGenerateNavMesh}
										className="rounded bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
									>
										Generate NavMesh
									</button>
									<button
										type="button"
										data-testid="btn-clear-navmesh"
										onClick={handleClearNavMesh}
										className="rounded border border-rose-500/50 bg-rose-950/60 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900"
									>
										Clear NavMesh
									</button>
									<button
										type="button"
										onClick={handleAddNavNode}
										className="rounded border border-stone-600 bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
									>
										+ Add Node (0,0,0)
									</button>
									<button
										type="button"
										data-testid="btn-test-navpath"
										onClick={handleTestNavMeshPath}
										className="inline-flex items-center justify-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/70 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900"
									>
										<Route className="h-3.5 w-3.5" />
										<span>Test A* Path</span>
									</button>
								</div>
								<label className="mt-2.5 flex items-center gap-2 text-xs text-stone-300">
									<input
										type="checkbox"
										checked={placeOnFloorClick}
										onChange={(e) => setPlaceOnFloorClick(e.target.checked)}
										className="h-3.5 w-3.5 accent-amber-500"
									/>
									<span>Click house floor in 3D to drop new node</span>
								</label>
							</div>

							{selectedNavNode && (
								<div className="space-y-2 rounded border border-stone-800 bg-[#0b0e14] p-3 text-xs">
									<div className="flex items-center justify-between">
										<span className="font-mono font-bold text-lime-300">
											Node {selectedNavNode.id}
										</span>
										<button
											type="button"
											onClick={handleDeleteSelectedNavNode}
											className="inline-flex items-center gap-1 rounded bg-rose-900/70 px-2 py-0.5 text-[11px] text-rose-200 hover:bg-rose-800"
										>
											<Trash2 className="h-3 w-3" />
											<span>Delete Node</span>
										</button>
									</div>
									<div className="grid grid-cols-3 gap-1.5">
										{(["x", "y", "z"] as const).map((k) => (
											<label key={k} className="text-[11px] text-stone-400">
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
													className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
												/>
											</label>
										))}
									</div>
									<div className="flex items-center justify-between gap-2">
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
											className="rounded border border-stone-600 bg-stone-900 px-2 py-1 text-xs text-stone-100"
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
											className={`rounded px-2.5 py-1 text-xs font-semibold ${
												connectSourceNodeId === selectedNavNode.id
													? "bg-rose-500 text-white"
													: "bg-sky-600 text-white hover:bg-sky-500"
											}`}
										>
											{connectSourceNodeId === selectedNavNode.id
												? "Click Target Node..."
												: "Connect / Cut Edge"}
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
