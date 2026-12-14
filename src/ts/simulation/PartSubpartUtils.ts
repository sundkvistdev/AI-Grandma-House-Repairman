import { HouseLoaderTypes } from "./HouseLoaderTypes";
import { PartCatalogLoaderTypes } from "./PartCatalogLoaderTypes";
import { RotationDegreesUtils } from "./RotationDegreesUtils";

export interface LightSourceLoadSpec {
	subpartId: string;
	lightType: PartCatalogLoaderTypes.LightEmitterKind;
	watts: number;
	ratedVoltage: number;
	dimThresholdV: number;
	useInstalledBulb: boolean;
	signalBindingIn: string;
}

export interface PartResolvedCollider {
	id: string;
	pos: [number, number, number];
	size: [number, number, number];
	rotDeg: [number, number, number];
}

function walkSubparts(
	nodes: PartCatalogLoaderTypes.PartSubpartNode[] | undefined,
	visitor: (node: PartCatalogLoaderTypes.PartSubpartNode, offset: [number, number, number]) => void,
	parentOffset: [number, number, number] = [0, 0, 0],
): void {
	if (!nodes) return;
	for (const node of nodes) {
		const ox = parentOffset[0] + (node.pos?.[0] ?? 0);
		const oy = parentOffset[1] + (node.pos?.[1] ?? 0);
		const oz = parentOffset[2] + (node.pos?.[2] ?? 0);
		const curOffset: [number, number, number] = [ox, oy, oz];
		visitor(node, curOffset);
		if (node.children && node.children.length > 0) {
			walkSubparts(node.children, visitor, curOffset);
		}
	}
}

export const PartSubpartUtils = {
	collectLightSources(
		geo: PartCatalogLoaderTypes.FixtureGeometryDefinition | null | undefined,
	): LightSourceLoadSpec[] {
		if (!geo?.subparts) return [];
		const list: LightSourceLoadSpec[] = [];
		let idx = 0;
		walkSubparts(geo.subparts, (node) => {
			if (node.template !== "light_source") return;
			const args = node.templateArgs ?? {};
			list.push({
				subpartId: node.id ?? `light_${idx++}`,
				lightType: (args.lightType as PartCatalogLoaderTypes.LightEmitterKind) ?? "point",
				watts: typeof args.watts === "number" ? args.watts : 40,
				ratedVoltage: typeof args.ratedVoltage === "number" ? args.ratedVoltage : 230,
				dimThresholdV: typeof args.dimThresholdV === "number" ? args.dimThresholdV : 25,
				useInstalledBulb: Boolean(args.useInstalledBulb),
				signalBindingIn: node.signalBindingIn ?? "voltage",
			});
		});
		return list;
	},

	collectPartColliderComponents(
		geo: PartCatalogLoaderTypes.FixtureGeometryDefinition | null | undefined,
	): PartResolvedCollider[] {
		if (!geo) return [];
		const out: PartResolvedCollider[] = [];

		(geo.colliders ?? []).forEach((c, idx) => {
			if (c.enabled === false) return;
			out.push({
				id: c.id ?? `part_col_${idx}`,
				pos: c.pos ? [c.pos[0], c.pos[1], c.pos[2]] : [0, 0, 0],
				size: [
					Math.max(0.02, c.size[0]),
					Math.max(0.02, c.size[1]),
					Math.max(0.02, c.size[2]),
				],
				rotDeg: c.rotDeg ? [c.rotDeg[0], c.rotDeg[1], c.rotDeg[2]] : [0, 0, 0],
			});
		});

		let subColIdx = 0;
		walkSubparts(geo.subparts, (node, offset) => {
			if (node.template !== "collider") return;
			const args = node.templateArgs ?? {};
			if (args.colliderEnabled === false) return;
			const size = args.size ?? [0.24, 0.24, 0.16];
			const rotDeg = RotationDegreesUtils.resolveEulerDegrees(node.rotDeg, node.rot);
			out.push({
				id: node.id ?? `sub_col_${subColIdx++}`,
				pos: offset,
				size: [
					Math.max(0.02, size[0]),
					Math.max(0.02, size[1]),
					Math.max(0.02, size[2]),
				],
				rotDeg,
			});
		});

		return out;
	},

	collectPropColliders(
		geo: PartCatalogLoaderTypes.FixtureGeometryDefinition | null | undefined,
		prop: HouseLoaderTypes.HousePropPlacementDef,
	): Array<{
		id: string;
		label: string;
		minX: number;
		maxX: number;
		minY: number;
		maxY: number;
		minZ: number;
		maxZ: number;
		rotDeg: [number, number, number];
		rotY: number;
		sourceElementId: string;
	}> {
		if (!geo || prop.colliderEnabled === false) return [];
		const partCols = PartSubpartUtils.collectPartColliderComponents(geo);
		if (partCols.length === 0) return [];

		const sx = prop.scale?.[0] ?? 1;
		const sy = prop.scale?.[1] ?? 1;
		const sz = prop.scale?.[2] ?? 1;
		const propRotDeg = RotationDegreesUtils.resolveEulerDegrees(prop.rotDeg);
		const yawRad = RotationDegreesUtils.degToRad(propRotDeg[1]);
		const cosY = Math.cos(yawRad);
		const sinY = Math.sin(yawRad);

		return partCols.map((pc) => {
			const lx = pc.pos[0] * sx;
			const ly = pc.pos[1] * sy;
			const lz = pc.pos[2] * sz;
			const wx = prop.pos[0] + (lx * cosY + lz * sinY);
			const wy = prop.pos[1] + ly;
			const wz = prop.pos[2] + (-lx * sinY + lz * cosY);
			const hx = Math.max(0.04, pc.size[0] * sx * 0.5);
			const hy = Math.max(0.04, pc.size[1] * sy * 0.5);
			const hz = Math.max(0.04, pc.size[2] * sz * 0.5);
			const combinedRotDeg: [number, number, number] = [
				propRotDeg[0] + pc.rotDeg[0],
				propRotDeg[1] + pc.rotDeg[1],
				propRotDeg[2] + pc.rotDeg[2],
			];
			return {
				id: `prop_col_${prop.id}_${pc.id}`,
				label: prop.label ?? prop.partId,
				minX: Number((wx - hx).toFixed(3)),
				maxX: Number((wx + hx).toFixed(3)),
				minY: Number((wy - hy).toFixed(3)),
				maxY: Number((wy + hy).toFixed(3)),
				minZ: Number((wz - hz).toFixed(3)),
				maxZ: Number((wz + hz).toFixed(3)),
				rotDeg: combinedRotDeg,
				rotY: RotationDegreesUtils.degToRad(combinedRotDeg[1]),
				sourceElementId: prop.id,
			};
		});
	},

	extractPartInteractableInfo(
		meta: PartCatalogLoaderTypes.PartMetadataFile | null | undefined,
		geo: PartCatalogLoaderTypes.FixtureGeometryDefinition | null | undefined,
	): PartCatalogLoaderTypes.PartInteractableConfig | null {
		if (meta?.interactable?.enabled) {
			return meta.interactable;
		}
		let found: PartCatalogLoaderTypes.PartInteractableConfig | null = null;
		walkSubparts(geo?.subparts, (node) => {
			if (found) return;
			if (node.interactable?.enabled) {
				found = node.interactable;
				return;
			}
			if (node.template === "interactable") {
				const args = node.templateArgs ?? {};
				found = {
					enabled: true,
					label: typeof args.interactLabel === "string" ? args.interactLabel : node.label,
					outlineColor: typeof args.outlineColor === "string" ? args.outlineColor : "#ffffff",
					routineId: typeof args.routineId === "string" ? args.routineId : undefined,
				};
			}
		});
		return found;
	},

	computeStandaloneLightLoadWatts(
		geo: PartCatalogLoaderTypes.FixtureGeometryDefinition | null | undefined,
	): number {
		const specs = PartSubpartUtils.collectLightSources(geo);
		let watts = 0;
		for (const s of specs) {
			if (!s.useInstalledBulb && s.watts > 0) {
				watts += s.watts;
			}
		}
		return watts;
	},

	computeSignalDimFactor(
		signalVal: number | boolean | string | undefined,
		ratedVoltage = 230,
		dimThresholdV = 25,
	): number {
		if (typeof signalVal === "boolean") {
			return signalVal ? 1 : 0;
		}
		if (typeof signalVal === "number") {
			if (signalVal < dimThresholdV) return 0;
			const span = Math.max(1, ratedVoltage - dimThresholdV);
			const norm = Math.max(0, Math.min(1.4, (signalVal - dimThresholdV) / span));
			return Math.pow(norm, 1.35);
		}
		return 0;
	},
};
