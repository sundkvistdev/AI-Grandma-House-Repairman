import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { HouseLayout } from "./HouseLayout";
import { HouseLoaderTypes } from "./HouseLoaderTypes";

interface NavNode {
	id: number;
	x: number;
	y: number;
	z: number;
	floorTag: "ground" | "upper" | "basement" | "stair" | "custom";
}

const NAV_RADIUS = 0.28;
const GRID_STEP = 0.5;

function isPointWalkable(x: number, y: number, z: number): boolean {
	return !HouseLayout.isPointBlockedByColliders(x, y, z, NAV_RADIUS, false);
}

function isSegmentClear(a: ElectricalCatalogTypes.Vec3, b: ElectricalCatalogTypes.Vec3): boolean {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const dz = b.z - a.z;
	const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
	if (dist < 1e-4) return true;
	const steps = Math.max(2, Math.ceil(dist / 0.18));
	for (let i = 1; i < steps; i++) {
		const t = i / steps;
		const px = a.x + dx * t;
		const py = a.y + dy * t;
		const pz = a.z + dz * t;
		if (!isPointWalkable(px, py, pz)) {
			return false;
		}
	}
	return true;
}

function buildNavGraphFromBundle(bundle: HouseLoaderTypes.LoadedHouseBundle): {
	nodes: NavNode[];
	adj: number[][];
} {
	const explicit = bundle.meta.navMesh;
	if (explicit && explicit.nodes.length > 0) {
		const nodes: NavNode[] = explicit.nodes.map((n, idx) => ({
			id: idx,
			x: n.x,
			y: n.y,
			z: n.z,
			floorTag: n.floorTag,
		}));
		const idToIdx = new Map<string, number>();
		explicit.nodes.forEach((n, idx) => idToIdx.set(n.id, idx));
		const adj: number[][] = Array.from({ length: nodes.length }, () => []);
		for (const edge of explicit.edges) {
			const iA = idToIdx.get(edge.a);
			const iB = idToIdx.get(edge.b);
			if (iA !== undefined && iB !== undefined && iA !== iB) {
				if (!adj[iA].includes(iB)) adj[iA].push(iB);
				if (!adj[iB].includes(iA)) adj[iB].push(iA);
			}
		}
		return { nodes, adj };
	}

	return buildProceduralGraphForBundle(bundle);
}

function buildProceduralGraphForBundle(bundle: HouseLoaderTypes.LoadedHouseBundle): {
	nodes: NavNode[];
	adj: number[][];
} {
	const nodes: NavNode[] = [];
	const pushNode = (x: number, y: number, z: number, floorTag: NavNode["floorTag"]) => {
		const rx = Number(x.toFixed(2));
		const ry = Number(y.toFixed(2));
		const rz = Number(z.toFixed(2));
		if (!isPointWalkable(rx, ry, rz)) return;
		const existing = nodes.find(
			(n) => Math.abs(n.x - rx) < 0.16 && Math.abs(n.y - ry) < 0.25 && Math.abs(n.z - rz) < 0.16,
		);
		if (existing) return;
		nodes.push({ id: nodes.length, x: rx, y: ry, z: rz, floorTag });
	};

	// Scan all declared rooms on the active house
	for (const room of bundle.meta.rooms) {
		const yMid = (room.minY + room.maxY) * 0.5;
		let floorY = 0;
		let tag: NavNode["floorTag"] = "ground";
		if (room.maxY <= 0.2) {
			floorY = -bundle.meta.floorHeight;
			tag = "basement";
		} else if (room.minY >= 2.0) {
			floorY = bundle.meta.floorHeight;
			tag = "upper";
		} else if (yMid > 1.5 && room.maxY - room.minY > 4.0) {
			floorY = 0;
			tag = "ground";
		}

		for (let x = room.minX + 0.35; x <= room.maxX - 0.35; x += GRID_STEP) {
			for (let z = room.minZ + 0.35; z <= room.maxZ - 0.35; z += GRID_STEP) {
				pushNode(x, floorY, z, tag);
			}
		}
	}

	// Sample upper floor zones explicitly if rooms had mixed heights
	for (const uz of bundle.meta.upperFloorZones) {
		for (let x = uz.minX + 0.35; x <= uz.maxX - 0.35; x += GRID_STEP) {
			for (let z = uz.minZ + 0.35; z <= uz.maxZ - 0.35; z += GRID_STEP) {
				pushNode(x, uz.y, z, "upper");
			}
		}
	}

	// Stair ramp nodes
	for (const ramp of bundle.meta.stairRamps) {
		const midX = (ramp.minX + ramp.maxX) * 0.5;
		const steps = 6;
		for (let i = 0; i <= steps; i++) {
			const t = i / steps;
			const z = ramp.startZ + (ramp.endZ - ramp.startZ) * t;
			const y = ramp.startY + (ramp.endY - ramp.startY) * t;
			pushNode(midX, y, z, "stair");
		}
	}

	// Doorway & Grandma anchors + waypoints
	pushNode(
		bundle.meta.grandmaDoorSpawn.position.x,
		bundle.meta.grandmaDoorSpawn.position.y,
		bundle.meta.grandmaDoorSpawn.position.z,
		"ground",
	);
	pushNode(
		bundle.meta.grandmaDoorSpawn.doorEntryPoint.x,
		bundle.meta.grandmaDoorSpawn.doorEntryPoint.y,
		bundle.meta.grandmaDoorSpawn.doorEntryPoint.z,
		"ground",
	);
	pushNode(
		bundle.meta.grandmaDoorSpawn.doorEntryPoint.x,
		bundle.meta.grandmaDoorSpawn.doorEntryPoint.y,
		7.0,
		"ground",
	);

	if (bundle.meta.id === "house0") {
		const house0Anchors: Array<[number, number, number, NavNode["floorTag"]]> = [
			[0, 0, 3.0, "ground"],
			[3.25, 0, 2.2, "ground"],
			[-4.5, 0, 0.0, "ground"],
			[-2.9, 0, -3.0, "ground"],
			[0, 0, -3.0, "ground"],
			[3.25, 3.0, -2.7, "upper"],
			[1.5, 3.0, -2.7, "upper"],
		];
		for (const [ax, ay, az, tag] of house0Anchors) {
			pushNode(ax, ay, az, tag);
		}
	}

	for (const wp of bundle.meta.grandmaWaypoints) {
		const tag: NavNode["floorTag"] =
			wp.position.y >= 2.0 ? "upper" : wp.position.y <= -1.0 ? "basement" : "ground";
		pushNode(wp.position.x, wp.position.y, wp.position.z, tag);
	}

	const adj: number[][] = Array.from({ length: nodes.length }, () => []);
	for (let i = 0; i < nodes.length; i++) {
		const a = nodes[i];
		for (let j = i + 1; j < nodes.length; j++) {
			const b = nodes[j];
			const dx = a.x - b.x;
			const dy = a.y - b.y;
			const dz = a.z - b.z;
			const horiz = Math.hypot(dx, dz);
			const maxHoriz = a.floorTag === "stair" || b.floorTag === "stair" ? 1.55 : 0.95;
			const maxDy = a.floorTag === "stair" || b.floorTag === "stair" ? 1.6 : 0.35;
			if (horiz <= maxHoriz && Math.abs(dy) <= maxDy) {
				if (isSegmentClear(a, b)) {
					adj[i].push(j);
					adj[j].push(i);
				}
			}
		}
	}

	return { nodes, adj };
}

let cachedSig = "";
let cachedGraph: { nodes: NavNode[]; adj: number[][] } | null = null;

function computeBundleNavSig(bundle: HouseLoaderTypes.LoadedHouseBundle): string {
	const exp = bundle.meta.navMesh;
	const expSig = exp ? `${exp.nodes.length}:${exp.edges.length}:${exp.nodes[0]?.x ?? 0}` : "proc";
	return `${bundle.meta.id}:${bundle.geometry.colliders.length}:${expSig}`;
}

function getGraph() {
	const bundle = HouseLayout.getHouseBundle();
	const sig = computeBundleNavSig(bundle);
	if (!cachedGraph || cachedSig !== sig) {
		cachedSig = sig;
		cachedGraph = buildNavGraphFromBundle(bundle);
	}
	return cachedGraph;
}

function findNearestNode(pos: ElectricalCatalogTypes.Vec3, nodes: NavNode[]): number {
	let bestIdx = 0;
	let bestScore = Infinity;
	for (let i = 0; i < nodes.length; i++) {
		const n = nodes[i];
		const d = Math.hypot(n.x - pos.x, n.z - pos.z) + Math.abs(n.y - pos.y) * 2.5;
		if (d < bestScore) {
			bestScore = d;
			bestIdx = i;
		}
	}
	return bestIdx;
}

export const GrandmaPathfinder = {
	invalidateCache(): void {
		cachedGraph = null;
		cachedSig = "";
	},

	generateNavMeshFromBundle(bundle: HouseLoaderTypes.LoadedHouseBundle): HouseLoaderTypes.HouseNavMeshDef {
		const prevBundle = HouseLayout.getHouseBundle();
		const swapped = prevBundle !== bundle;
		if (swapped) {
			HouseLayout.setActiveHouse(bundle.meta.id, bundle);
		}
		const { nodes, adj } = buildProceduralGraphForBundle(bundle);
		if (swapped) {
			HouseLayout.setActiveHouse(prevBundle.meta.id, prevBundle);
		}
		const navNodes: HouseLoaderTypes.HouseNavNodeDef[] = nodes.map((n) => ({
			id: `nm_${n.id}`,
			x: n.x,
			y: n.y,
			z: n.z,
			floorTag: n.floorTag,
		}));
		const navEdges: HouseLoaderTypes.HouseNavEdgeDef[] = [];
		const seen = new Set<string>();
		for (let i = 0; i < adj.length; i++) {
			for (const j of adj[i]) {
				const a = Math.min(i, j);
				const b = Math.max(i, j);
				const key = `${a}_${b}`;
				if (seen.has(key)) continue;
				seen.add(key);
				navEdges.push({ a: `nm_${a}`, b: `nm_${b}` });
			}
		}
		return {
			nodes: navNodes,
			edges: navEdges,
		};
	},

	findPath(
		start: ElectricalCatalogTypes.Vec3,
		goal: ElectricalCatalogTypes.Vec3,
	): ElectricalCatalogTypes.Vec3[] {
		const { nodes, adj } = getGraph();
		if (nodes.length === 0) {
			return [goal];
		}
		const startIdx = findNearestNode(start, nodes);
		const goalIdx = findNearestNode(goal, nodes);

		if (startIdx === goalIdx) {
			return [goal];
		}

		const open = new Set<number>([startIdx]);
		const cameFrom = new Int32Array(nodes.length).fill(-1);
		const gScore = new Float64Array(nodes.length).fill(Infinity);
		const fScore = new Float64Array(nodes.length).fill(Infinity);

		gScore[startIdx] = 0;
		const goalNode = nodes[goalIdx];
		fScore[startIdx] = Math.hypot(
			nodes[startIdx].x - goalNode.x,
			nodes[startIdx].y - goalNode.y,
			nodes[startIdx].z - goalNode.z,
		);

		while (open.size > 0) {
			let current = -1;
			let bestF = Infinity;
			for (const id of open) {
				if (fScore[id] < bestF) {
					bestF = fScore[id];
					current = id;
				}
			}
			if (current === -1) break;
			if (current === goalIdx) {
				const raw: ElectricalCatalogTypes.Vec3[] = [];
				let cur = current;
				while (cur !== -1) {
					const n = nodes[cur];
					raw.push({ x: n.x, y: n.y, z: n.z });
					cur = cameFrom[cur];
				}
				raw.reverse();
				if (raw.length > 0 && isSegmentClear(raw[raw.length - 1], goal)) {
					raw.push(goal);
				} else if (raw.length > 0) {
					raw[raw.length - 1] = goal;
				}
				return GrandmaPathfinder.smoothPath(raw);
			}

			open.delete(current);
			const curNode = nodes[current];

			for (const neighbor of adj[current]) {
				const nb = nodes[neighbor];
				const stepDist = Math.hypot(curNode.x - nb.x, curNode.y - nb.y, curNode.z - nb.z);
				const tentativeG = gScore[current] + stepDist;
				if (tentativeG < gScore[neighbor]) {
					cameFrom[neighbor] = current;
					gScore[neighbor] = tentativeG;
					fScore[neighbor] =
						tentativeG + Math.hypot(nb.x - goalNode.x, nb.y - goalNode.y, nb.z - goalNode.z);
					open.add(neighbor);
				}
			}
		}

		return [goal];
	},

	smoothPath(raw: ElectricalCatalogTypes.Vec3[]): ElectricalCatalogTypes.Vec3[] {
		if (raw.length <= 2) return raw;
		const out: ElectricalCatalogTypes.Vec3[] = [raw[0]];
		let anchorIdx = 0;
		while (anchorIdx < raw.length - 1) {
			let farthest = anchorIdx + 1;
			for (let probe = raw.length - 1; probe > anchorIdx + 1; probe--) {
				const dy = Math.abs(raw[probe].y - raw[anchorIdx].y);
				if (dy < 0.25 && isSegmentClear(raw[anchorIdx], raw[probe])) {
					farthest = probe;
					break;
				}
			}
			out.push(raw[farthest]);
			anchorIdx = farthest;
		}
		return out;
	},

	isSegmentClear,
};
