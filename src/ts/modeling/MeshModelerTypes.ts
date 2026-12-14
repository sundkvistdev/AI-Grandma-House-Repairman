export namespace MeshModelerTypes {
	export type MeshEditSelectionMode = "object" | "vertex" | "edge" | "face";

	export type PrimitivePresetKind = "box" | "cylinder" | "cone" | "sphere" | "wedge" | "triangle";

	export type CsgBooleanOp = "union" | "subtract" | "intersect" | "xor";

	export type Vec3Tuple = [number, number, number];
	export type Vec2Tuple = [number, number];

	export interface MeshFace {
		/** Ordered vertex indices (>= 3 vertices, convex fan triangulable) */
		indices: number[];
		materialIndex?: number;
		groupName?: string;
	}

	export interface EditableMeshData {
		name: string;
		vertices: Vec3Tuple[];
		uvs?: Vec2Tuple[];
		faces: MeshFace[];
	}

	export interface PrimitiveBuildParams {
		kind: PrimitivePresetKind;
		pos?: Vec3Tuple;
		rotDeg?: Vec3Tuple;
		scale?: Vec3Tuple;
		size?: Vec3Tuple;
		radiusTop?: number;
		radiusBottom?: number;
		height?: number;
		segments?: number;
		/** Optional explicit 3 points when kind === "triangle" */
		triPoints?: [Vec3Tuple, Vec3Tuple, Vec3Tuple];
	}

	export interface CsgRecipeStep {
		op: CsgBooleanOp;
		/** Either another element id/index or inline primitive definition */
		operand: PrimitiveBuildParams | { objData: string; pos?: Vec3Tuple; rotDeg?: Vec3Tuple; scale?: Vec3Tuple };
	}

	export interface MeshBakeStats {
		partId: string;
		elementCount: number;
		bakedElementCount: number;
		triangleCount: number;
		vertexCount: number;
	}
}
