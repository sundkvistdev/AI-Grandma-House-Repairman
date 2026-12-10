import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { HouseLayout } from "./HouseLayout";

interface NavNode {
	id: number;
	x: number;
	y: number;
	z: number;
	floorTag: "ground" | "upper" | "basement" | "stair";
}

const NAV_RADIUS = 0.28;
const GRID_STEP = 0.5;

function isPointWalkable(x: number, y: number, z: number): boolean {
	const colliders = HouseLayout.getWallColliders(false);
	for (const box of colliders) {
		if (y + 1.5 <= box.minY || y + 0.25 >= box.maxY) {
			continue;
		}
		if (
			x + NAV_RADIUS > box.minX &&
			x - NAV_RADIUS < box.maxX &&
			z + NAV_RADIUS > box.minZ &&
			z - NAV_RADIUS < box.maxZ
		) {
			return false;
		}
	}
	return true;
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

function buildNavGraph(): { nodes: NavNode[]; adj: number[][] } {
	const nodes: NavNode[] = [];
	const pushNode = (x: number, y: number, z: number, floorTag: NavNode["floorTag"]) => {
		const rx = Number(x.toFixed(2));
		const ry = Number(y.toFixed(2));
		const rz = Number(z.toFixed(2));
		if (!isPointWalkable(rx, ry, rz)) return;
		const existing = nodes.find(
			(n) => Math.abs(n.x - rx) < 0.16 && Math.abs(n.y - ry) < 0.2 && Math.abs(n.z - rz) < 0.16,
		);
		if (existing) return;
		nodes.push({ id: nodes.length, x: rx, y: ry, z: rz, floorTag });
	};

	// Ground floor grid (Vestibule, Porch Entry, Lobby, Kitchen, Bathroom)
	for (let x = -8.0; x <= 4.0; x += GRID_STEP) {
		for (let z = -7.0; z <= 8.5; z += GRID_STEP) {
			const inPorch = z > 7.0 && Math.abs(x) <= 0.5;
			const inVestibule = z >= 3.0 && z <= 6.8 && Math.abs(x) <= 2.7;
			const inLobby = z >= -2.8 && z <= 2.8 && x >= -4.2 && x <= 4.2 && !(x >= 1.5 && z < 1.5);
			const inKitchen = z >= -2.7 && z <= 2.7 && x >= -8.2 && x <= -4.5;
			const inBath = z >= -7.0 && z <= -3.0 && x >= -4.2 && x <= -1.7;
			if (inPorch || inVestibule || inLobby || inKitchen || inBath) {
				pushNode(x, 0, z, "ground");
			}
		}
	}

	// Explicit doorway anchor nodes so grid paths never clip door jambs
	const anchors: Array<[number, number, number, NavNode["floorTag"]]> = [
		[0, 0, 8.15, "ground"],
		[0, 0, 7.0, "ground"],
		[0, 0, 6.2, "ground"],
		[0, 0, 3.0, "ground"],
		[3.25, 0, 2.2, "ground"],
		[-4.5, 0, 0.0, "ground"],
		[-2.9, 0, -3.0, "ground"],
		[0, 0, -3.0, "ground"],
		// Main stairs up (ground -> upper landing)
		[3.25, 0.0, 1.5, "stair"],
		[3.25, 0.75, 0.75, "stair"],
		[3.25, 1.5, 0.0, "stair"],
		[3.25, 2.25, -0.75, "stair"],
		[3.25, 3.0, -1.5, "stair"],
		// Upper floor landing & bedroom doorway
		[3.25, 3.0, -2.7, "upper"],
		[1.5, 3.0, -2.7, "upper"],
		// Basement stairs down
		[0, 0.0, -3.1, "stair"],
		[0, -1.5, -4.7, "stair"],
		[0, -3.0, -6.3, "stair"],
	];
	for (const [ax, ay, az, tag] of anchors) {
		pushNode(ax, ay, az, tag);
	}

	// Upper floor grid (Landing + Upstairs Bedroom)
	for (let x = -4.2; x <= 4.2; x += GRID_STEP) {
		for (let z = -4.2; z <= 0.2; z += GRID_STEP) {
			const inLanding = x >= 1.5 && z <= -1.6;
			const inBedroom = x <= 1.5;
			if (inLanding || inBedroom) {
				pushNode(x, 3.0, z, "upper");
			}
		}
	}

	// Basement grid
	for (let x = -4.2; x <= 4.2; x += GRID_STEP) {
		for (let z = -7.2; z <= -1.8; z += GRID_STEP) {
			if (Math.abs(x) <= 1.4 && z > -6.0) continue;
			pushNode(x, -3.0, z, "basement");
		}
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

let cachedGraph: { nodes: NavNode[]; adj: number[][] } | null = null;

function getGraph() {
	if (!cachedGraph) {
		cachedGraph = buildNavGraph();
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

		// Direct fallback if disconnected (should not occur on valid house0 graph)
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
