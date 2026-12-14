import test from "node:test";
import assert from "node:assert/strict";
import { MeshModelerCore } from "./MeshModelerCore";
import { CsgBooleanEngine } from "./CsgBooleanEngine";
import { ObjCodec } from "./ObjCodec";
import { MeshBakeCache } from "./MeshBakeCache";
import { ElectricalCatalog } from "../simulation/ElectricalCatalog";
import { ZipArchiveCodec } from "../storage/ZipArchiveCodec";
import { DeveloperContentStoreTypes } from "../simulation/DeveloperContentStoreTypes";

function computeBounds(verts: Array<[number, number, number]>): {
	min: [number, number, number];
	max: [number, number, number];
} {
	const min: [number, number, number] = [Infinity, Infinity, Infinity];
	const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
	for (const v of verts) {
		for (let i = 0; i < 3; i++) {
			if (v[i] < min[i]) min[i] = v[i];
			if (v[i] > max[i]) max[i] = v[i];
		}
	}
	return { min, max };
}

test("MeshModelerCore builds scaled primitives, triangles, extrusions, subdivisions, and translates verts/edges/faces", () => {
	const box = MeshModelerCore.createPrimitive({
		kind: "box",
		size: [1, 1, 1],
		scale: [2, 1, 0.5],
		pos: [0, 0.5, 0],
	});
	assert.equal(box.vertices.length, 8);
	assert.equal(box.faces.length, 6);
	const b = computeBounds(box.vertices);
	assert.ok(Math.abs(b.min[0] - -1) < 1e-5 && Math.abs(b.max[0] - 1) < 1e-5);
	assert.ok(Math.abs(b.min[1] - 0) < 1e-5 && Math.abs(b.max[1] - 1) < 1e-5);
	assert.ok(Math.abs(b.min[2] - -0.25) < 1e-5 && Math.abs(b.max[2] - 0.25) < 1e-5);

	const cone = MeshModelerCore.createPrimitive({ kind: "cone", radiusBottom: 0.4, height: 1.0, segments: 8 });
	assert.equal(cone.faces.length, 16);

	const wedge = MeshModelerCore.createPrimitive({ kind: "wedge", size: [0.4, 0.3, 0.5] });
	assert.equal(wedge.vertices.length, 6);
	assert.equal(wedge.faces.length, 5);

	const sphere = MeshModelerCore.createPrimitive({ kind: "sphere", radiusTop: 0.2, segments: 8 });
	assert.ok(sphere.faces.length > 20);

	// Custom triangle creation & edge listing
	let triAdded = MeshModelerCore.addTriangle(box, [0, 1, 0], [0.5, 1, 0], [0.25, 1.5, 0]);
	assert.equal(triAdded.vertices.length, 11);
	assert.equal(triAdded.faces.length, 7);

	const edges = MeshModelerCore.listUniqueEdges(box);
	assert.equal(edges.length, 12);

	// Vertex, Edge, Face movement
	const movedVert = MeshModelerCore.translateVertices(box, [0], [0, 0.2, 0]);
	assert.ok(Math.abs(movedVert.vertices[0][1] - (box.vertices[0][1] + 0.2)) < 1e-6);

	const movedEdge = MeshModelerCore.translateEdges(box, [edges[0]], [0.15, 0, 0]);
	assert.ok(Math.abs(movedEdge.vertices[edges[0][0]][0] - (box.vertices[edges[0][0]][0] + 0.15)) < 1e-6);

	const movedFace = MeshModelerCore.translateFaces(box, [0], [0, 0, 0.4]);
	for (const vi of box.faces[0].indices) {
		assert.ok(Math.abs(movedFace.vertices[vi][2] - (box.vertices[vi][2] + 0.4)) < 1e-6);
	}

	// Face extrusion adds 4 side quads & new vertex loop (+4 verts, +4 faces)
	const extFace = MeshModelerCore.extrudeFaces(box, [4], 0.3, 0.2);
	assert.equal(extFace.mesh.vertices.length, 12);
	assert.equal(extFace.mesh.faces.length, 10);
	assert.deepEqual(extFace.newFaceIndices, [4]);

	// Edge extrusion appends a quad face
	const extEdge = MeshModelerCore.extrudeEdges(box, [edges[0]], [0, 0.3, 0]);
	assert.equal(extEdge.faces.length, 7);

	// Subdivide, triangulate, flipNormals
	const subdiv = MeshModelerCore.subdivideFaces(box, [0]);
	assert.equal(subdiv.faces.length, 9);
	const tris = MeshModelerCore.triangulate(box);
	assert.equal(tris.faces.length, 12);
	const flipped = MeshModelerCore.flipNormals(tris);
	assert.deepEqual(flipped.faces[0].indices, [...tris.faces[0].indices].reverse());
});

test("CsgBooleanEngine performs union, subtract, intersect, and xor and produces valid manifolds", () => {
	const boxA = MeshModelerCore.createPrimitive({ kind: "box", size: [1, 1, 1], pos: [0, 0, 0] });
	const boxB = MeshModelerCore.createPrimitive({ kind: "box", size: [1, 1, 1], pos: [0.5, 0, 0] });

	const unionMesh = CsgBooleanEngine.performBoolean(boxA, boxB, "union", "u_box");
	const uBounds = computeBounds(unionMesh.vertices);
	assert.ok(Math.abs(uBounds.min[0] - -0.5) < 1e-4 && Math.abs(uBounds.max[0] - 1.0) < 1e-4);
	assert.ok(unionMesh.faces.length >= 12);

	const subMesh = CsgBooleanEngine.performBoolean(boxA, boxB, "subtract", "sub_box");
	const sBounds = computeBounds(subMesh.vertices);
	assert.ok(Math.abs(sBounds.min[0] - -0.5) < 1e-4 && Math.abs(sBounds.max[0] - 0.0) < 1e-4);

	const interMesh = CsgBooleanEngine.performBoolean(boxA, boxB, "intersect", "int_box");
	const iBounds = computeBounds(interMesh.vertices);
	assert.ok(Math.abs(iBounds.min[0] - 0.0) < 1e-4 && Math.abs(iBounds.max[0] - 0.5) < 1e-4);

	const xorSame = CsgBooleanEngine.performBoolean(boxA, boxA, "xor", "xor_empty");
	assert.equal(xorSame.faces.length, 0);

	const xorDiff = CsgBooleanEngine.performBoolean(boxA, boxB, "xor", "xor_diff");
	assert.ok(xorDiff.faces.length >= 12);
});

test("ObjCodec round-trips meshes and MeshBakeCache prebakes prop CSG models cleanly", () => {
	const boxA = MeshModelerCore.createPrimitive({ kind: "box", size: [0.5, 0.5, 0.5] });
	const cutter = MeshModelerCore.createPrimitive({ kind: "box", size: [0.25, 0.6, 0.25] });
	const carved = CsgBooleanEngine.performBoolean(boxA, cutter, "subtract", "carved_lantern");

	const objText = ObjCodec.serializeToObj(carved, "carved_lantern");
	assert.ok(objText.includes("o carved_lantern"));
	const parsed = ObjCodec.parseFromObj(objText, "carved_lantern");
	assert.equal(parsed.vertices.length, carved.vertices.length);
	assert.equal(parsed.faces.length, carved.faces.length);

	const arrays = ObjCodec.buildNormalizedMeshArrays(parsed);
	assert.ok(arrays.triangleCount > 0);
	assert.equal(arrays.positions.length, arrays.triangleCount * 9);
	assert.equal(arrays.normals.length, arrays.triangleCount * 9);
	assert.equal(arrays.uvs.length, arrays.triangleCount * 6);

	MeshBakeCache.clear();
	const stats = MeshBakeCache.prebakeAllParts(ElectricalCatalog.PART_REGISTRY.propGeometries);
	assert.ok(stats.some((s) => s.partId === "street_light" && s.bakedElementCount >= 2 && s.triangleCount > 20));
	assert.ok(stats.some((s) => s.partId === "utility_meter_box" && s.bakedElementCount >= 1));
	assert.ok(stats.some((s) => s.partId === "mailbox_post" && s.bakedElementCount >= 2));
});

test("ZipArchiveCodec exports and re-imports parts, baked .obj meshes, houses, missions, and routines", () => {
	const sampleObj = ObjCodec.serializeToObj(
		MeshModelerCore.createPrimitive({ kind: "wedge", size: [0.4, 0.4, 0.4] }),
		"wedge_part",
	);
	const sourceBundle: DeveloperContentStoreTypes.StoredCustomBundle = {
		version: 1,
		parts: {
			zip_test_prop: {
				meta: {
					id: "zip_test_prop",
					kind: "prop",
					name: "ZIP Test Wedge",
					description: "Exported via ZipArchiveCodec",
					price: 30,
					geometryFile: "zip_test_prop_geometry.json",
				},
				geometry: {
					hitboxSize: [0.5, 0.5, 0.5],
					terminalPostMode: "none",
					elements: [
						{
							id: "wedge_mesh",
							role: "base",
							shape: "baked_obj",
							material: "brassPolished",
							objData: sampleObj,
						},
					],
				},
			},
		},
		houses: {},
		missions: {
			zip_mission: {
				missionId: "zip_mission",
				title: "ZIP Mission",
				subtitle: "Verify mission serialization",
				startingCash: 100,
				tasks: [],
			},
		},
		routines: {
			zip_routine: {
				id: "zip_routine",
				name: "ZIP Routine",
				description: "Test zip export",
				steps: [{ type: "set_signal", signal: "zip_ok", value: true }],
			},
		},
		bakedObjs: {
			"zip_test_prop__el_0.obj": sampleObj,
		},
	};

	const bytes = ZipArchiveCodec.exportBundleToZipBytes(sourceBundle);
	assert.ok(bytes.byteLength > 100);

	const imported = ZipArchiveCodec.importBundleFromZipBytes(bytes);
	assert.equal(imported.ok, true);
	assert.equal(imported.importedParts, 1);
	assert.equal(imported.importedMissions, 1);
	assert.equal(imported.importedRoutines, 1);
	assert.equal(imported.importedBakedObjs, 1);
	assert.equal(imported.bundle.parts.zip_test_prop.meta.name, "ZIP Test Wedge");
	assert.ok(imported.bundle.bakedObjs?.["zip_test_prop__el_0.obj"]?.includes("o wedge_part"));
});
