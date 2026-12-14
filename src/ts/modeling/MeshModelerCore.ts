import { RotationDegreesUtils } from "../simulation/RotationDegreesUtils";
import { MeshModelerTypes } from "./MeshModelerTypes";

function degToRad(deg: number): number {
	return (deg * Math.PI) / 180;
}

function rotateAndTranslateVec3(
	v: MeshModelerTypes.Vec3Tuple,
	scale: MeshModelerTypes.Vec3Tuple,
	rotDeg: MeshModelerTypes.Vec3Tuple,
	pos: MeshModelerTypes.Vec3Tuple,
): MeshModelerTypes.Vec3Tuple {
	let x = v[0] * scale[0];
	let y = v[1] * scale[1];
	let z = v[2] * scale[2];

	const rx = degToRad(rotDeg[0]);
	const ry = degToRad(rotDeg[1]);
	const rz = degToRad(rotDeg[2]);

	if (rx !== 0) {
		const c = Math.cos(rx);
		const s = Math.sin(rx);
		const ny = y * c - z * s;
		const nz = y * s + z * c;
		y = ny;
		z = nz;
	}
	if (ry !== 0) {
		const c = Math.cos(ry);
		const s = Math.sin(ry);
		const nx = x * c + z * s;
		const nz = -x * s + z * c;
		x = nx;
		z = nz;
	}
	if (rz !== 0) {
		const c = Math.cos(rz);
		const s = Math.sin(rz);
		const nx = x * c - y * s;
		const ny = x * s + y * c;
		x = nx;
		y = ny;
	}

	return [x + pos[0], y + pos[1], z + pos[2]];
}

function computePolygonNormal(
	mesh: MeshModelerTypes.EditableMeshData,
	face: MeshModelerTypes.MeshFace,
): MeshModelerTypes.Vec3Tuple {
	if (face.indices.length < 3) return [0, 1, 0];
	const a = mesh.vertices[face.indices[0]] ?? [0, 0, 0];
	const b = mesh.vertices[face.indices[1]] ?? [0, 0, 0];
	const c = mesh.vertices[face.indices[2]] ?? [0, 0, 0];
	const ax = b[0] - a[0];
	const ay = b[1] - a[1];
	const az = b[2] - a[2];
	const bx = c[0] - a[0];
	const by = c[1] - a[1];
	const bz = c[2] - a[2];
	const nx = ay * bz - az * by;
	const ny = az * bx - ax * bz;
	const nz = ax * by - ay * bx;
	const len = Math.hypot(nx, ny, nz) || 1;
	return [nx / len, ny / len, nz / len];
}

export const MeshModelerCore = {
	cloneMesh(mesh: MeshModelerTypes.EditableMeshData): MeshModelerTypes.EditableMeshData {
		return {
			name: mesh.name,
			vertices: mesh.vertices.map((v) => [v[0], v[1], v[2]]),
			uvs: mesh.uvs ? mesh.uvs.map((u) => [u[0], u[1]]) : undefined,
			faces: mesh.faces.map((f) => ({
				indices: [...f.indices],
				materialIndex: f.materialIndex,
				groupName: f.groupName,
			})),
		};
	},

	transformMesh(
		mesh: MeshModelerTypes.EditableMeshData,
		pos: MeshModelerTypes.Vec3Tuple = [0, 0, 0],
		rotDeg: MeshModelerTypes.Vec3Tuple = [0, 0, 0],
		scale: MeshModelerTypes.Vec3Tuple = [1, 1, 1],
	): MeshModelerTypes.EditableMeshData {
		const out = MeshModelerCore.cloneMesh(mesh);
		out.vertices = out.vertices.map((v) => rotateAndTranslateVec3(v, scale, rotDeg, pos));
		return out;
	},

	createPrimitive(params: MeshModelerTypes.PrimitiveBuildParams): MeshModelerTypes.EditableMeshData {
		const pos = params.pos ?? [0, 0, 0];
		const rotDeg = params.rotDeg ?? [0, 0, 0];
		const scale = params.scale ?? [1, 1, 1];
		const vertices: MeshModelerTypes.Vec3Tuple[] = [];
		const faces: MeshModelerTypes.MeshFace[] = [];

		if (params.kind === "triangle") {
			const tri = params.triPoints ?? [
				[-0.1, 0, 0],
				[0.1, 0, 0],
				[0, 0.18, 0],
			];
			vertices.push([...tri[0]], [...tri[1]], [...tri[2]]);
			faces.push({ indices: [0, 1, 2] });
		} else if (params.kind === "box") {
			const [w, h, d] = params.size ?? [0.2, 0.2, 0.2];
			const hx = w * 0.5;
			const hy = h * 0.5;
			const hz = d * 0.5;
			vertices.push(
				[-hx, -hy, hz],
				[hx, -hy, hz],
				[hx, hy, hz],
				[-hx, hy, hz],
				[-hx, -hy, -hz],
				[hx, -hy, -hz],
				[hx, hy, -hz],
				[-hx, hy, -hz],
			);
			faces.push(
				{ indices: [0, 1, 2, 3] }, // +Z
				{ indices: [5, 4, 7, 6] }, // -Z
				{ indices: [1, 5, 6, 2] }, // +X
				{ indices: [4, 0, 3, 7] }, // -X
				{ indices: [3, 2, 6, 7] }, // +Y
				{ indices: [4, 5, 1, 0] }, // -Y
			);
		} else if (params.kind === "wedge") {
			const [w, h, d] = params.size ?? [0.24, 0.2, 0.24];
			const hx = w * 0.5;
			const hy = h * 0.5;
			const hz = d * 0.5;
			vertices.push(
				[-hx, -hy, hz],
				[hx, -hy, hz],
				[hx, -hy, -hz],
				[-hx, -hy, -hz],
				[-hx, hy, -hz],
				[hx, hy, -hz],
			);
			faces.push(
				{ indices: [0, 3, 2, 1] }, // bottom (-Y)
				{ indices: [2, 3, 4, 5] }, // back (-Z)
				{ indices: [0, 1, 5, 4] }, // sloped top
				{ indices: [0, 4, 3] }, // left tri (-X)
				{ indices: [1, 2, 5] }, // right tri (+X)
			);
		} else if (params.kind === "cylinder" || params.kind === "cone") {
			const segs = Math.max(5, Math.min(32, Math.round(params.segments ?? 12)));
			const h = params.height ?? 0.3;
			const hy = h * 0.5;
			const rTop = params.kind === "cone" ? 0 : (params.radiusTop ?? 0.1);
			const rBot = params.radiusBottom ?? 0.1;

			if (rTop <= 1e-5) {
				// Cone: apex + bottom ring
				const apexIdx = 0;
				vertices.push([0, hy, 0]);
				for (let i = 0; i < segs; i++) {
					const a = (i / segs) * Math.PI * 2;
					vertices.push([Math.cos(a) * rBot, -hy, Math.sin(a) * rBot]);
				}
				const botCenterIdx = vertices.length;
				vertices.push([0, -hy, 0]);
				for (let i = 0; i < segs; i++) {
					const next = (i + 1) % segs;
					faces.push({ indices: [apexIdx, 1 + next, 1 + i] });
					faces.push({ indices: [botCenterIdx, 1 + i, 1 + next] });
				}
			} else {
				for (let i = 0; i < segs; i++) {
					const a = (i / segs) * Math.PI * 2;
					vertices.push([Math.cos(a) * rBot, -hy, Math.sin(a) * rBot]);
				}
				for (let i = 0; i < segs; i++) {
					const a = (i / segs) * Math.PI * 2;
					vertices.push([Math.cos(a) * rTop, hy, Math.sin(a) * rTop]);
				}
				const botCenter = vertices.length;
				vertices.push([0, -hy, 0]);
				const topCenter = vertices.length;
				vertices.push([0, hy, 0]);

				for (let i = 0; i < segs; i++) {
					const next = (i + 1) % segs;
					const b0 = i;
					const b1 = next;
					const t0 = segs + i;
					const t1 = segs + next;
					faces.push({ indices: [b0, t0, t1, b1] });
					faces.push({ indices: [botCenter, b0, b1] });
					faces.push({ indices: [topCenter, t1, t0] });
				}
			}
		} else {
			// UV Sphere
			const radius = params.radiusTop ?? params.radiusBottom ?? 0.14;
			const rings = Math.max(4, Math.min(16, Math.round((params.segments ?? 12) * 0.75)));
			const sectors = Math.max(6, Math.min(24, Math.round(params.segments ?? 12)));

			const northPole = 0;
			vertices.push([0, radius, 0]);
			for (let r = 1; r < rings; r++) {
				const phi = (r / rings) * Math.PI;
				const y = Math.cos(phi) * radius;
				const rr = Math.sin(phi) * radius;
				for (let s = 0; s < sectors; s++) {
					const theta = (s / sectors) * Math.PI * 2;
					vertices.push([Math.cos(theta) * rr, y, Math.sin(theta) * rr]);
				}
			}
			const southPole = vertices.length;
			vertices.push([0, -radius, 0]);

			for (let s = 0; s < sectors; s++) {
				const next = (s + 1) % sectors;
				faces.push({ indices: [northPole, 1 + next, 1 + s] });
			}
			for (let r = 0; r < rings - 2; r++) {
				const rowA = 1 + r * sectors;
				const rowB = 1 + (r + 1) * sectors;
				for (let s = 0; s < sectors; s++) {
					const next = (s + 1) % sectors;
					faces.push({ indices: [rowA + s, rowA + next, rowB + next, rowB + s] });
				}
			}
			const lastRow = 1 + (rings - 2) * sectors;
			for (let s = 0; s < sectors; s++) {
				const next = (s + 1) % sectors;
				faces.push({ indices: [southPole, lastRow + s, lastRow + next] });
			}
		}

		const mesh: MeshModelerTypes.EditableMeshData = {
			name: `prim_${params.kind}`,
			vertices,
			faces,
		};
		return MeshModelerCore.transformMesh(mesh, pos, rotDeg, scale);
	},

	addTriangle(
		mesh: MeshModelerTypes.EditableMeshData,
		p0: MeshModelerTypes.Vec3Tuple,
		p1: MeshModelerTypes.Vec3Tuple,
		p2: MeshModelerTypes.Vec3Tuple,
	): MeshModelerTypes.EditableMeshData {
		const out = MeshModelerCore.cloneMesh(mesh);
		const i0 = out.vertices.length;
		out.vertices.push([p0[0], p0[1], p0[2]], [p1[0], p1[1], p1[2]], [p2[0], p2[1], p2[2]]);
		out.faces.push({ indices: [i0, i0 + 1, i0 + 2] });
		return out;
	},

	addFaceFromVertices(
		mesh: MeshModelerTypes.EditableMeshData,
		vertexIndices: number[],
	): MeshModelerTypes.EditableMeshData {
		if (vertexIndices.length < 3) return mesh;
		const out = MeshModelerCore.cloneMesh(mesh);
		const valid = vertexIndices.filter((vi) => vi >= 0 && vi < out.vertices.length);
		if (valid.length >= 3) {
			out.faces.push({ indices: valid });
		}
		return out;
	},

	listUniqueEdges(mesh: MeshModelerTypes.EditableMeshData): Array<[number, number]> {
		const seen = new Set<string>();
		const edges: Array<[number, number]> = [];
		for (const f of mesh.faces) {
			const n = f.indices.length;
			for (let i = 0; i < n; i++) {
				const a = f.indices[i];
				const b = f.indices[(i + 1) % n];
				if (a === b) continue;
				const lo = Math.min(a, b);
				const hi = Math.max(a, b);
				const key = `${lo}:${hi}`;
				if (!seen.has(key)) {
					seen.add(key);
					edges.push([lo, hi]);
				}
			}
		}
		return edges;
	},

	translateVertices(
		mesh: MeshModelerTypes.EditableMeshData,
		vertexIndices: number[],
		delta: MeshModelerTypes.Vec3Tuple,
	): MeshModelerTypes.EditableMeshData {
		const out = MeshModelerCore.cloneMesh(mesh);
		const unique = new Set(vertexIndices);
		for (const vi of unique) {
			if (vi < 0 || vi >= out.vertices.length) continue;
			out.vertices[vi][0] += delta[0];
			out.vertices[vi][1] += delta[1];
			out.vertices[vi][2] += delta[2];
		}
		return out;
	},

	translateEdges(
		mesh: MeshModelerTypes.EditableMeshData,
		edgePairs: Array<[number, number]>,
		delta: MeshModelerTypes.Vec3Tuple,
	): MeshModelerTypes.EditableMeshData {
		const verts: number[] = [];
		for (const [a, b] of edgePairs) {
			verts.push(a, b);
		}
		return MeshModelerCore.translateVertices(mesh, verts, delta);
	},

	translateFaces(
		mesh: MeshModelerTypes.EditableMeshData,
		faceIndices: number[],
		delta: MeshModelerTypes.Vec3Tuple,
	): MeshModelerTypes.EditableMeshData {
		const verts: number[] = [];
		for (const fi of faceIndices) {
			const f = mesh.faces[fi];
			if (!f) continue;
			verts.push(...f.indices);
		}
		return MeshModelerCore.translateVertices(mesh, verts, delta);
	},

	extrudeFaces(
		mesh: MeshModelerTypes.EditableMeshData,
		faceIndices: number[],
		distance = 0.08,
		inset = 0,
	): { mesh: MeshModelerTypes.EditableMeshData; newFaceIndices: number[] } {
		const out = MeshModelerCore.cloneMesh(mesh);
		const targetFaces = new Set(faceIndices.filter((i) => i >= 0 && i < out.faces.length));
		if (targetFaces.size === 0) {
			return { mesh: out, newFaceIndices: [] };
		}

		const newFaceIndices: number[] = [];
		for (const fi of Array.from(targetFaces)) {
			const f = out.faces[fi];
			if (!f || f.indices.length < 3) continue;
			const normal = computePolygonNormal(out, f);
			// Compute face centroid for optional inset
			let cx = 0;
			let cy = 0;
			let cz = 0;
			for (const vi of f.indices) {
				const v = out.vertices[vi];
				cx += v[0];
				cy += v[1];
				cz += v[2];
			}
			const count = f.indices.length;
			cx /= count;
			cy /= count;
			cz /= count;

			const oldIndices = [...f.indices];
			const extrudedIndices: number[] = [];
			const clampInset = Math.max(-0.5, Math.min(0.85, inset));

			for (const vi of oldIndices) {
				const v = out.vertices[vi];
				const ix = v[0] + (cx - v[0]) * clampInset;
				const iy = v[1] + (cy - v[1]) * clampInset;
				const iz = v[2] + (cz - v[2]) * clampInset;
				const newIdx = out.vertices.length;
				out.vertices.push([
					ix + normal[0] * distance,
					iy + normal[1] * distance,
					iz + normal[2] * distance,
				]);
				extrudedIndices.push(newIdx);
			}

			// Replace original cap face with extruded cap
			f.indices = extrudedIndices;
			newFaceIndices.push(fi);

			// Add side quad walls connecting old loop -> new loop
			for (let i = 0; i < count; i++) {
				const next = (i + 1) % count;
				out.faces.push({
					indices: [oldIndices[i], oldIndices[next], extrudedIndices[next], extrudedIndices[i]],
					materialIndex: f.materialIndex,
				});
			}
		}

		return { mesh: out, newFaceIndices };
	},

	extrudeEdges(
		mesh: MeshModelerTypes.EditableMeshData,
		edgePairs: Array<[number, number]>,
		delta: MeshModelerTypes.Vec3Tuple,
	): MeshModelerTypes.EditableMeshData {
		const out = MeshModelerCore.cloneMesh(mesh);
		const remap = new Map<number, number>();
		const getDuplicatedVertex = (vi: number): number => {
			const existing = remap.get(vi);
			if (existing !== undefined) return existing;
			const v = out.vertices[vi];
			const idx = out.vertices.length;
			out.vertices.push([v[0] + delta[0], v[1] + delta[1], v[2] + delta[2]]);
			remap.set(vi, idx);
			return idx;
		};

		for (const [a, b] of edgePairs) {
			if (a < 0 || a >= out.vertices.length || b < 0 || b >= out.vertices.length) continue;
			const a2 = getDuplicatedVertex(a);
			const b2 = getDuplicatedVertex(b);
			out.faces.push({ indices: [a, b, b2, a2] });
		}
		return out;
	},

	subdivideFaces(
		mesh: MeshModelerTypes.EditableMeshData,
		faceIndices?: number[],
	): MeshModelerTypes.EditableMeshData {
		const out = MeshModelerCore.cloneMesh(mesh);
		const targetSet = faceIndices ? new Set(faceIndices) : null;
		const nextFaces: MeshModelerTypes.MeshFace[] = [];

		out.faces.forEach((f, idx) => {
			if ((targetSet && !targetSet.has(idx)) || f.indices.length < 3) {
				nextFaces.push(f);
				return;
			}
			// Compute face centroid and split into n triangles/fans around centroid
			let cx = 0;
			let cy = 0;
			let cz = 0;
			for (const vi of f.indices) {
				const v = out.vertices[vi];
				cx += v[0];
				cy += v[1];
				cz += v[2];
			}
			const n = f.indices.length;
			const centerIdx = out.vertices.length;
			out.vertices.push([cx / n, cy / n, cz / n]);
			for (let i = 0; i < n; i++) {
				const a = f.indices[i];
				const b = f.indices[(i + 1) % n];
				nextFaces.push({ indices: [a, b, centerIdx], materialIndex: f.materialIndex });
			}
		});

		out.faces = nextFaces;
		return out;
	},

	triangulate(mesh: MeshModelerTypes.EditableMeshData): MeshModelerTypes.EditableMeshData {
		const out = MeshModelerCore.cloneMesh(mesh);
		const tris: MeshModelerTypes.MeshFace[] = [];
		for (const f of out.faces) {
			if (f.indices.length < 3) continue;
			if (f.indices.length === 3) {
				tris.push(f);
				continue;
			}
			for (let i = 1; i < f.indices.length - 1; i++) {
				tris.push({
					indices: [f.indices[0], f.indices[i], f.indices[i + 1]],
					materialIndex: f.materialIndex,
					groupName: f.groupName,
				});
			}
		}
		out.faces = tris;
		return out;
	},

	flipNormals(
		mesh: MeshModelerTypes.EditableMeshData,
		faceIndices?: number[],
	): MeshModelerTypes.EditableMeshData {
		const out = MeshModelerCore.cloneMesh(mesh);
		const targetSet = faceIndices ? new Set(faceIndices) : null;
		out.faces.forEach((f, idx) => {
			if (!targetSet || targetSet.has(idx)) {
				f.indices.reverse();
			}
		});
		return out;
	},

	weldVertices(
		mesh: MeshModelerTypes.EditableMeshData,
		epsilon = 1e-4,
	): MeshModelerTypes.EditableMeshData {
		const grid = Math.max(1e-6, epsilon);
		const keyToNewIdx = new Map<string, number>();
		const oldToNew = new Array<number>(mesh.vertices.length);
		const newVerts: MeshModelerTypes.Vec3Tuple[] = [];

		mesh.vertices.forEach((v, i) => {
			const kx = Math.round(v[0] / grid);
			const ky = Math.round(v[1] / grid);
			const kz = Math.round(v[2] / grid);
			const key = `${kx}:${ky}:${kz}`;
			let mapped = keyToNewIdx.get(key);
			if (mapped === undefined) {
				mapped = newVerts.length;
				newVerts.push([v[0], v[1], v[2]]);
				keyToNewIdx.set(key, mapped);
			}
			oldToNew[i] = mapped;
		});

		const newFaces: MeshModelerTypes.MeshFace[] = [];
		for (const f of mesh.faces) {
			const mappedIndices: number[] = [];
			for (const oldIdx of f.indices) {
				const ni = oldToNew[oldIdx];
				if (mappedIndices.length === 0 || mappedIndices[mappedIndices.length - 1] !== ni) {
					mappedIndices.push(ni);
				}
			}
			if (mappedIndices.length > 1 && mappedIndices[0] === mappedIndices[mappedIndices.length - 1]) {
				mappedIndices.pop();
			}
			if (mappedIndices.length >= 3) {
				newFaces.push({ indices: mappedIndices, materialIndex: f.materialIndex, groupName: f.groupName });
			}
		}

		return {
			name: mesh.name,
			vertices: newVerts,
			faces: newFaces,
		};
	},

	mergeMeshes(
		meshes: MeshModelerTypes.EditableMeshData[],
		name = "MergedMesh",
	): MeshModelerTypes.EditableMeshData {
		const vertices: MeshModelerTypes.Vec3Tuple[] = [];
		const faces: MeshModelerTypes.MeshFace[] = [];
		for (const m of meshes) {
			const offset = vertices.length;
			for (const v of m.vertices) {
				vertices.push([v[0], v[1], v[2]]);
			}
			for (const f of m.faces) {
				faces.push({
					indices: f.indices.map((i) => i + offset),
					materialIndex: f.materialIndex,
					groupName: f.groupName,
				});
			}
		}
		return { name, vertices, faces };
	},

	fromRotRadians(
		pos?: MeshModelerTypes.Vec3Tuple,
		rotDeg?: MeshModelerTypes.Vec3Tuple,
		rotRad?: MeshModelerTypes.Vec3Tuple,
	): { pos: MeshModelerTypes.Vec3Tuple; rotDeg: MeshModelerTypes.Vec3Tuple } {
		return {
			pos: pos ?? [0, 0, 0],
			rotDeg: RotationDegreesUtils.resolveEulerDegrees(rotDeg, rotRad),
		};
	},
};
