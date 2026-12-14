import { MeshModelerCore } from "./MeshModelerCore";
import { MeshModelerTypes } from "./MeshModelerTypes";

const EPSILON = 1e-5;
const MAX_BSP_DEPTH = 48;

interface Vec3 {
	x: number;
	y: number;
	z: number;
}

interface CsgVertex {
	pos: Vec3;
	normal: Vec3;
}

interface CsgPlane {
	normal: Vec3;
	w: number;
}

interface CsgPolygon {
	vertices: CsgVertex[];
	plane: CsgPlane;
}

function vecSub(a: Vec3, b: Vec3): Vec3 {
	return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function vecAdd(a: Vec3, b: Vec3): Vec3 {
	return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function vecScale(a: Vec3, t: number): Vec3 {
	return { x: a.x * t, y: a.y * t, z: a.z * t };
}

function vecDot(a: Vec3, b: Vec3): number {
	return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vecCross(a: Vec3, b: Vec3): Vec3 {
	return {
		x: a.y * b.z - a.z * b.y,
		y: a.z * b.x - a.x * b.z,
		z: a.x * b.y - a.y * b.x,
	};
}

function vecNorm(a: Vec3): Vec3 {
	const len = Math.hypot(a.x, a.y, a.z);
	if (len < 1e-12) return { x: 0, y: 1, z: 0 };
	return { x: a.x / len, y: a.y / len, z: a.z / len };
}

function vecLerp(a: Vec3, b: Vec3, t: number): Vec3 {
	return {
		x: a.x + (b.x - a.x) * t,
		y: a.y + (b.y - a.y) * t,
		z: a.z + (b.z - a.z) * t,
	};
}

function cloneVertex(v: CsgVertex): CsgVertex {
	return {
		pos: { ...v.pos },
		normal: { ...v.normal },
	};
}

function flipVertex(v: CsgVertex): CsgVertex {
	return {
		pos: { ...v.pos },
		normal: { x: -v.normal.x, y: -v.normal.y, z: -v.normal.z },
	};
}

function interpolateVertex(a: CsgVertex, b: CsgVertex, t: number): CsgVertex {
	return {
		pos: vecLerp(a.pos, b.pos, t),
		normal: vecNorm(vecLerp(a.normal, b.normal, t)),
	};
}

function makePlane(a: Vec3, b: Vec3, c: Vec3): CsgPlane | null {
	const cross = vecCross(vecSub(b, a), vecSub(c, a));
	const len = Math.hypot(cross.x, cross.y, cross.z);
	if (len < 1e-10) return null;
	const normal = { x: cross.x / len, y: cross.y / len, z: cross.z / len };
	return { normal, w: vecDot(normal, a) };
}

function clonePlane(p: CsgPlane): CsgPlane {
	return { normal: { ...p.normal }, w: p.w };
}

function flipPlane(p: CsgPlane): CsgPlane {
	return { normal: { x: -p.normal.x, y: -p.normal.y, z: -p.normal.z }, w: -p.w };
}

function clonePolygon(poly: CsgPolygon): CsgPolygon {
	return {
		vertices: poly.vertices.map(cloneVertex),
		plane: clonePlane(poly.plane),
	};
}

function flipPolygon(poly: CsgPolygon): void {
	poly.vertices.reverse();
	poly.vertices = poly.vertices.map(flipVertex);
	poly.plane = flipPlane(poly.plane);
}

const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;

function splitPolygon(
	plane: CsgPlane,
	polygon: CsgPolygon,
	coplanarFront: CsgPolygon[],
	coplanarBack: CsgPolygon[],
	front: CsgPolygon[],
	back: CsgPolygon[],
): void {
	let polygonType = 0;
	const types: number[] = [];

	for (let i = 0; i < polygon.vertices.length; i++) {
		const t = vecDot(plane.normal, polygon.vertices[i].pos) - plane.w;
		const type = t < -EPSILON ? BACK : t > EPSILON ? FRONT : COPLANAR;
		polygonType |= type;
		types.push(type);
	}

	switch (polygonType) {
		case COPLANAR: {
			if (vecDot(plane.normal, polygon.plane.normal) > 0) {
				coplanarFront.push(polygon);
			} else {
				coplanarBack.push(polygon);
			}
			break;
		}
		case FRONT:
			front.push(polygon);
			break;
		case BACK:
			back.push(polygon);
			break;
		case SPANNING: {
			const f: CsgVertex[] = [];
			const b: CsgVertex[] = [];
			const n = polygon.vertices.length;
			for (let i = 0; i < n; i++) {
				const j = (i + 1) % n;
				const ti = types[i];
				const tj = types[j];
				const vi = polygon.vertices[i];
				const vj = polygon.vertices[j];
				if (ti !== BACK) f.push(vi);
				if (ti !== FRONT) b.push(ti !== BACK ? cloneVertex(vi) : vi);
				if ((ti | tj) === SPANNING) {
					const denom = vecDot(plane.normal, vecSub(vj.pos, vi.pos));
					if (Math.abs(denom) > 1e-12) {
						const t = (plane.w - vecDot(plane.normal, vi.pos)) / denom;
						const clampedT = Math.max(0, Math.min(1, t));
						const v = interpolateVertex(vi, vj, clampedT);
						f.push(v);
						b.push(cloneVertex(v));
					}
				}
			}
			if (f.length >= 3) {
				front.push({ vertices: f, plane: clonePlane(polygon.plane) });
			}
			if (b.length >= 3) {
				back.push({ vertices: b, plane: clonePlane(polygon.plane) });
			}
			break;
		}
	}
}

class BspNode {
	public plane: CsgPlane | null = null;
	public front: BspNode | null = null;
	public back: BspNode | null = null;
	public polygons: CsgPolygon[] = [];

	constructor(polygons?: CsgPolygon[], depth = 0) {
		if (polygons && polygons.length > 0) {
			this.build(polygons, depth);
		}
	}

	public clone(): BspNode {
		const node = new BspNode();
		node.plane = this.plane ? clonePlane(this.plane) : null;
		node.polygons = this.polygons.map(clonePolygon);
		node.front = this.front ? this.front.clone() : null;
		node.back = this.back ? this.back.clone() : null;
		return node;
	}

	public invert(): void {
		for (const p of this.polygons) {
			flipPolygon(p);
		}
		if (this.plane) {
			this.plane = flipPlane(this.plane);
		}
		this.front?.invert();
		this.back?.invert();
		const tmp = this.front;
		this.front = this.back;
		this.back = tmp;
	}

	public clipPolygons(polygons: CsgPolygon[]): CsgPolygon[] {
		if (!this.plane) return polygons.map(clonePolygon);
		let front: CsgPolygon[] = [];
		let back: CsgPolygon[] = [];
		for (const poly of polygons) {
			splitPolygon(this.plane, poly, front, back, front, back);
		}
		if (this.front) front = this.front.clipPolygons(front);
		if (this.back) {
			back = this.back.clipPolygons(back);
		} else {
			back = [];
		}
		return front.concat(back);
	}

	public clipTo(bsp: BspNode): void {
		this.polygons = bsp.clipPolygons(this.polygons);
		this.front?.clipTo(bsp);
		this.back?.clipTo(bsp);
	}

	public allPolygons(): CsgPolygon[] {
		let result = this.polygons.slice();
		if (this.front) result = result.concat(this.front.allPolygons());
		if (this.back) result = result.concat(this.back.allPolygons());
		return result;
	}

	public build(polygons: CsgPolygon[], depth = 0): void {
		if (polygons.length === 0) return;
		if (!this.plane) {
			this.plane = clonePlane(polygons[0].plane);
		}
		if (depth >= MAX_BSP_DEPTH) {
			this.polygons.push(...polygons);
			return;
		}
		const front: CsgPolygon[] = [];
		const back: CsgPolygon[] = [];
		for (const poly of polygons) {
			splitPolygon(this.plane, poly, this.polygons, this.polygons, front, back);
		}
		if (front.length > 0) {
			if (!this.front) this.front = new BspNode(undefined, depth + 1);
			this.front.build(front, depth + 1);
		}
		if (back.length > 0) {
			if (!this.back) this.back = new BspNode(undefined, depth + 1);
			this.back.build(back, depth + 1);
		}
	}
}

function meshToPolygons(mesh: MeshModelerTypes.EditableMeshData): CsgPolygon[] {
	const polygons: CsgPolygon[] = [];
	const triMesh = MeshModelerCore.triangulate(mesh);
	for (const face of triMesh.faces) {
		if (face.indices.length < 3) continue;
		const aArr = triMesh.vertices[face.indices[0]];
		const bArr = triMesh.vertices[face.indices[1]];
		const cArr = triMesh.vertices[face.indices[2]];
		if (!aArr || !bArr || !cArr) continue;
		const a: Vec3 = { x: aArr[0], y: aArr[1], z: aArr[2] };
		const b: Vec3 = { x: bArr[0], y: bArr[1], z: bArr[2] };
		const c: Vec3 = { x: cArr[0], y: cArr[1], z: cArr[2] };
		const plane = makePlane(a, b, c);
		if (!plane) continue;
		polygons.push({
			plane,
			vertices: [
				{ pos: a, normal: { ...plane.normal } },
				{ pos: b, normal: { ...plane.normal } },
				{ pos: c, normal: { ...plane.normal } },
			],
		});
	}
	return polygons;
}

function polygonsToEditableMesh(
	polygons: CsgPolygon[],
	name: string,
): MeshModelerTypes.EditableMeshData {
	const rawVertices: MeshModelerTypes.Vec3Tuple[] = [];
	const rawFaces: MeshModelerTypes.MeshFace[] = [];

	for (const poly of polygons) {
		if (poly.vertices.length < 3) continue;
		const baseIdx = rawVertices.length;
		const faceIndices: number[] = [];
		for (let i = 0; i < poly.vertices.length; i++) {
			const p = poly.vertices[i].pos;
			rawVertices.push([p.x, p.y, p.z]);
			faceIndices.push(baseIdx + i);
		}
		rawFaces.push({ indices: faceIndices });
	}

	const welded = MeshModelerCore.weldVertices(
		{ name, vertices: rawVertices, faces: rawFaces },
		1e-4,
	);
	return MeshModelerCore.triangulate(welded);
}

function bspUnion(aPolys: CsgPolygon[], bPolys: CsgPolygon[]): CsgPolygon[] {
	const a = new BspNode(aPolys.map(clonePolygon));
	const b = new BspNode(bPolys.map(clonePolygon));
	a.clipTo(b);
	b.clipTo(a);
	b.invert();
	b.clipTo(a);
	b.invert();
	a.build(b.allPolygons());
	return a.allPolygons();
}

function bspSubtract(aPolys: CsgPolygon[], bPolys: CsgPolygon[]): CsgPolygon[] {
	const a = new BspNode(aPolys.map(clonePolygon));
	const b = new BspNode(bPolys.map(clonePolygon));
	a.invert();
	a.clipTo(b);
	b.clipTo(a);
	b.invert();
	b.clipTo(a);
	b.invert();
	a.build(b.allPolygons());
	a.invert();
	return a.allPolygons();
}

function bspIntersect(aPolys: CsgPolygon[], bPolys: CsgPolygon[]): CsgPolygon[] {
	const a = new BspNode(aPolys.map(clonePolygon));
	const b = new BspNode(bPolys.map(clonePolygon));
	a.invert();
	b.clipTo(a);
	b.invert();
	a.clipTo(b);
	b.clipTo(a);
	a.build(b.allPolygons());
	a.invert();
	return a.allPolygons();
}

export const CsgBooleanEngine = {
	performBoolean(
		meshA: MeshModelerTypes.EditableMeshData,
		meshB: MeshModelerTypes.EditableMeshData,
		op: MeshModelerTypes.CsgBooleanOp,
		resultName?: string,
	): MeshModelerTypes.EditableMeshData {
		const polysA = meshToPolygons(meshA);
		const polysB = meshToPolygons(meshB);
		if (polysA.length === 0) {
			return op === "union" || op === "xor"
				? MeshModelerCore.cloneMesh(meshB)
				: { name: resultName ?? `${meshA.name}_${op}`, vertices: [], faces: [] };
		}
		if (polysB.length === 0) {
			return op === "intersect"
				? { name: resultName ?? `${meshA.name}_${op}`, vertices: [], faces: [] }
				: MeshModelerCore.cloneMesh(meshA);
		}

		let resultPolys: CsgPolygon[];
		if (op === "union") {
			resultPolys = bspUnion(polysA, polysB);
		} else if (op === "subtract") {
			resultPolys = bspSubtract(polysA, polysB);
		} else if (op === "intersect") {
			resultPolys = bspIntersect(polysA, polysB);
		} else {
			// XOR = (A \ B) union (B \ A)
			const aMinusB = bspSubtract(polysA, polysB);
			const bMinusA = bspSubtract(polysB, polysA);
			resultPolys = [...aMinusB, ...bMinusA];
		}

		return polygonsToEditableMesh(resultPolys, resultName ?? `${meshA.name}_${op}`);
	},

	applyCsgRecipe(
		baseMesh: MeshModelerTypes.EditableMeshData,
		steps: MeshModelerTypes.CsgRecipeStep[],
		parseObjFn?: (objText: string, name: string) => MeshModelerTypes.EditableMeshData,
	): MeshModelerTypes.EditableMeshData {
		let current = MeshModelerCore.cloneMesh(baseMesh);
		for (let i = 0; i < steps.length; i++) {
			const step = steps[i];
			let operandMesh: MeshModelerTypes.EditableMeshData;
			if ("objData" in step.operand) {
				const parsed = parseObjFn
					? parseObjFn(step.operand.objData, `csg_obj_${i}`)
					: { name: `csg_obj_${i}`, vertices: [], faces: [] };
				operandMesh = MeshModelerCore.transformMesh(
					parsed,
					step.operand.pos,
					step.operand.rotDeg,
					step.operand.scale,
				);
			} else {
				operandMesh = MeshModelerCore.createPrimitive(step.operand);
			}
			current = CsgBooleanEngine.performBoolean(current, operandMesh, step.op, baseMesh.name);
		}
		return current;
	},
};
