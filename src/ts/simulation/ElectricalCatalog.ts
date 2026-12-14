import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { PartCatalogLoader } from "./PartCatalogLoader";
import { PartCatalogLoaderTypes } from "./PartCatalogLoaderTypes";
import { WireColorConventions } from "./WireColorConventions";
import { MeshBakeCache } from "../modeling/MeshBakeCache";
import { MeshModelerTypes } from "../modeling/MeshModelerTypes";

let LOADED_PARTS = PartCatalogLoader.loadFromPartList();

function collectAllFixtureGeometries(
	reg: PartCatalogLoaderTypes.LoadedPartRegistry,
): Record<string, PartCatalogLoaderTypes.FixtureGeometryDefinition> {
	const map: Record<string, PartCatalogLoaderTypes.FixtureGeometryDefinition> = {};
	if (reg.breakerMeta && reg.breakerGeometry) {
		map[reg.breakerMeta.id] = reg.breakerGeometry;
	}
	Object.assign(
		map,
		reg.switchGeometries,
		reg.lampBaseGeometries,
		reg.outletGeometries,
		reg.applianceGeometries,
		reg.propGeometries,
	);
	return map;
}

let LAST_BAKE_STATS: MeshModelerTypes.MeshBakeStats[] = MeshBakeCache.prebakeAllParts(
	collectAllFixtureGeometries(LOADED_PARTS),
);

export const ElectricalCatalog = {
	PART_REGISTRY: LOADED_PARTS,
	CORE_ROLE_ORDER: ["L1", "N", "E", "L2", "L3"] as ElectricalCatalogTypes.CoreRole[],
	CORE_COLOR_MAP: {
		L1: "#8c4a1e",
		L2: "#1f2329",
		L3: "#7b8494",
		N: "#2563eb",
		E: "#22c55e",
	} as Record<ElectricalCatalogTypes.CoreRole, string>,

	MATERIALS: {
		copper: {
			id: "copper" as const,
			name: "Electrolytic Copper (Cu)",
			resistivityOhmMm2PerM: 0.0172,
			ampacityFactor: 1.0,
			priceMultiplier: 1.0,
		},
		aluminum: {
			id: "aluminum" as const,
			name: "Utility Aluminum (Al)",
			resistivityOhmMm2PerM: 0.0282,
			ampacityFactor: 0.78,
			priceMultiplier: 0.65,
		},
		tinned_alloy: {
			id: "tinned_alloy" as const,
			name: "Bargain Steel-Clad Alloy",
			resistivityOhmMm2PerM: 0.068,
			ampacityFactor: 0.45,
			priceMultiplier: 0.35,
		},
	},

	SWITCHES: LOADED_PARTS.switches as Record<
		ElectricalCatalogTypes.SwitchTypeId,
		ElectricalCatalogTypes.SwitchCatalogItem
	>,

	LAMP_BASES: LOADED_PARTS.lampBases as Record<
		ElectricalCatalogTypes.LampBaseTypeId,
		ElectricalCatalogTypes.LampBaseCatalogItem
	>,

	OUTLETS: LOADED_PARTS.outlets as Record<
		ElectricalCatalogTypes.OutletTypeId,
		ElectricalCatalogTypes.OutletCatalogItem
	>,

	APPLIANCES: LOADED_PARTS.appliances as Record<
		ElectricalCatalogTypes.ApplianceTypeId,
		ElectricalCatalogTypes.ApplianceCatalogItem
	>,

	BULBS: LOADED_PARTS.bulbs as Record<
		ElectricalCatalogTypes.BulbTypeId,
		ElectricalCatalogTypes.BulbCatalogItem
	>,

	PROPS: LOADED_PARTS.props as Record<string, PartCatalogLoaderTypes.PropCatalogItem>,

	BREAKER_TERMINALS: (LOADED_PARTS.breakerMeta?.terminals ?? [
		{ id: "L_MAIN", label: "L (230V AC)", roleHint: "live", uiX: 95, uiY: 115 },
		{ id: "N_MAIN", label: "N (Neutral)", roleHint: "neutral", uiX: 180, uiY: 115 },
		{ id: "PE_MAIN", label: "PE (Earth)", roleHint: "earth", uiX: 265, uiY: 115 },
	]) as ElectricalCatalogTypes.TerminalDef[],

	reloadRegistry(): void {
		LOADED_PARTS = PartCatalogLoader.loadFromPartList();
		ElectricalCatalog.PART_REGISTRY = LOADED_PARTS;
		ElectricalCatalog.SWITCHES = LOADED_PARTS.switches as Record<
			ElectricalCatalogTypes.SwitchTypeId,
			ElectricalCatalogTypes.SwitchCatalogItem
		>;
		ElectricalCatalog.LAMP_BASES = LOADED_PARTS.lampBases as Record<
			ElectricalCatalogTypes.LampBaseTypeId,
			ElectricalCatalogTypes.LampBaseCatalogItem
		>;
		ElectricalCatalog.OUTLETS = LOADED_PARTS.outlets as Record<
			ElectricalCatalogTypes.OutletTypeId,
			ElectricalCatalogTypes.OutletCatalogItem
		>;
		ElectricalCatalog.APPLIANCES = LOADED_PARTS.appliances as Record<
			ElectricalCatalogTypes.ApplianceTypeId,
			ElectricalCatalogTypes.ApplianceCatalogItem
		>;
		ElectricalCatalog.BULBS = LOADED_PARTS.bulbs as Record<
			ElectricalCatalogTypes.BulbTypeId,
			ElectricalCatalogTypes.BulbCatalogItem
		>;
		ElectricalCatalog.PROPS = LOADED_PARTS.props as Record<
			string,
			PartCatalogLoaderTypes.PropCatalogItem
		>;
		if (LOADED_PARTS.breakerMeta?.terminals) {
			ElectricalCatalog.BREAKER_TERMINALS = LOADED_PARTS.breakerMeta.terminals;
		}
		LAST_BAKE_STATS = MeshBakeCache.prebakeAllParts(collectAllFixtureGeometries(LOADED_PARTS));
	},

	getStartupBakeStats(): MeshModelerTypes.MeshBakeStats[] {
		return LAST_BAKE_STATS;
	},

	exportAllBakedObjs(): Record<string, string> {
		return MeshBakeCache.exportBakedObjCollection(collectAllFixtureGeometries(LOADED_PARTS));
	},

	getGeometryForFixture(
		fixture: ElectricalCatalogTypes.PlacedFixture,
	): PartCatalogLoaderTypes.FixtureGeometryDefinition | null {
		if (fixture.kind === "breaker") {
			return LOADED_PARTS.breakerGeometry;
		}
		if (fixture.kind === "switch") {
			return LOADED_PARTS.switchGeometries[fixture.subType] ?? null;
		}
		if (fixture.kind === "outlet") {
			return LOADED_PARTS.outletGeometries[fixture.subType] ?? null;
		}
		if (fixture.kind === "appliance") {
			return LOADED_PARTS.applianceGeometries[fixture.subType] ?? null;
		}
		return LOADED_PARTS.lampBaseGeometries[fixture.subType] ?? null;
	},

	getMetaForFixture(
		fixture: ElectricalCatalogTypes.PlacedFixture,
	): PartCatalogLoaderTypes.PartMetadataFile | null {
		if (fixture.kind === "breaker") {
			return LOADED_PARTS.breakerMeta;
		}
		return LOADED_PARTS.partMetas?.[fixture.subType] ?? null;
	},

	getGeometryForProp(partId: string): PartCatalogLoaderTypes.FixtureGeometryDefinition | null {
		return LOADED_PARTS.propGeometries[partId] ?? null;
	},

	getMetaForProp(partId: string): PartCatalogLoaderTypes.PartMetadataFile | null {
		return LOADED_PARTS.partMetas?.[partId] ?? null;
	},

	getGeometryForBulb(
		bulbType: ElectricalCatalogTypes.BulbTypeId,
	): PartCatalogLoaderTypes.BulbGeometryDefinition | null {
		return LOADED_PARTS.bulbGeometries[bulbType] ?? null;
	},

	getCoreSwatch(
		coreCount: 2 | 3 | 4 | 5,
		coreIndex: number,
		conventionId: ElectricalCatalogTypes.WireColorConventionId = "eu_iec",
	) {
		return WireColorConventions.getCoreSwatch(conventionId, coreCount, coreIndex);
	},

	buildCableSpec(params: {
		coreCount: 2 | 3 | 4 | 5;
		insulationThicknessMm: number;
		crossSectionMm2: number;
		material: ElectricalCatalogTypes.ConductorMaterialId;
	}): ElectricalCatalogTypes.CableSpec {
		const mat = ElectricalCatalog.MATERIALS[params.material];
		const baseAmpacity =
			params.crossSectionMm2 * 10.5 * mat.ampacityFactor * (0.75 + params.insulationThicknessMm * 0.25);
		const pricePerMeter = Number(
			(
				(1.2 + params.coreCount * 0.55) *
				(0.65 + params.crossSectionMm2 * 0.65) *
				mat.priceMultiplier *
				(0.85 + params.insulationThicknessMm * 0.25)
			).toFixed(2),
		);
		const matShort = params.material === "copper" ? "Cu" : params.material === "aluminum" ? "Al" : "Alloy";
		return {
			id: `cable_${params.coreCount}x${params.crossSectionMm2}_${params.material}_${params.insulationThicknessMm}`,
			name: `${params.coreCount}x${params.crossSectionMm2}mm² ${matShort} (${params.insulationThicknessMm}mm ins.)`,
			coreCount: params.coreCount,
			insulationThicknessMm: params.insulationThicknessMm,
			crossSectionMm2: params.crossSectionMm2,
			material: params.material,
			resistivityOhmMm2PerM: mat.resistivityOhmMm2PerM,
			pricePerMeter,
			maxSafeCurrentA: Number(baseAmpacity.toFixed(1)),
		};
	},

	getPresetCables(): ElectricalCatalogTypes.CableSpec[] {
		return [
			ElectricalCatalog.buildCableSpec({
				coreCount: 2,
				insulationThicknessMm: 0.4,
				crossSectionMm2: 0.5,
				material: "tinned_alloy",
			}),
			ElectricalCatalog.buildCableSpec({
				coreCount: 3,
				insulationThicknessMm: 0.8,
				crossSectionMm2: 1.5,
				material: "copper",
			}),
			ElectricalCatalog.buildCableSpec({
				coreCount: 4,
				insulationThicknessMm: 0.8,
				crossSectionMm2: 1.5,
				material: "copper",
			}),
			ElectricalCatalog.buildCableSpec({
				coreCount: 3,
				insulationThicknessMm: 1.2,
				crossSectionMm2: 2.5,
				material: "copper",
			}),
			ElectricalCatalog.buildCableSpec({
				coreCount: 5,
				insulationThicknessMm: 1.0,
				crossSectionMm2: 1.5,
				material: "aluminum",
			}),
		];
	},

	getTerminalsForFixture(fixture: ElectricalCatalogTypes.PlacedFixture): ElectricalCatalogTypes.TerminalDef[] {
		if (fixture.kind === "breaker") {
			return ElectricalCatalog.BREAKER_TERMINALS;
		}
		if (fixture.kind === "switch") {
			return ElectricalCatalog.SWITCHES[fixture.subType as ElectricalCatalogTypes.SwitchTypeId]?.terminals ?? [];
		}
		if (fixture.kind === "outlet") {
			return ElectricalCatalog.OUTLETS[fixture.subType as ElectricalCatalogTypes.OutletTypeId]?.terminals ?? [];
		}
		if (fixture.kind === "appliance") {
			return ElectricalCatalog.APPLIANCES[fixture.subType as ElectricalCatalogTypes.ApplianceTypeId]?.terminals ?? [];
		}
		return ElectricalCatalog.LAMP_BASES[fixture.subType as ElectricalCatalogTypes.LampBaseTypeId]?.terminals ?? [];
	},

	computeCableLengthMeters(points: ElectricalCatalogTypes.Vec3[]): number {
		if (points.length < 2) {
			return 0.5;
		}
		let total = 0;
		for (let i = 1; i < points.length; i++) {
			const dx = points[i].x - points[i - 1].x;
			const dy = points[i].y - points[i - 1].y;
			const dz = points[i].z - points[i - 1].z;
			total += Math.sqrt(dx * dx + dy * dy + dz * dz);
		}
		return Math.max(0.5, Number(total.toFixed(2)));
	},

	computeCoreResistanceOhm(spec: ElectricalCatalogTypes.CableSpec, lengthMeters: number): number {
		return (spec.resistivityOhmMm2PerM * lengthMeters) / spec.crossSectionMm2;
	},

	snapCableRoutePoint(
		prevPoint: ElectricalCatalogTypes.Vec3,
		rawSurfacePoint: ElectricalCatalogTypes.Vec3,
		surfaceNormal: ElectricalCatalogTypes.Vec3,
	): { point: ElectricalCatalogTypes.Vec3; snapMode: "LEVEL" | "PLUMB" | "FREE"; segmentLength: number } {
		const offset = 0.022;
		const pt: ElectricalCatalogTypes.Vec3 = {
			x: rawSurfacePoint.x + surfaceNormal.x * offset,
			y: rawSurfacePoint.y + surfaceNormal.y * offset,
			z: rawSurfacePoint.z + surfaceNormal.z * offset,
		};
		let snapMode: "LEVEL" | "PLUMB" | "FREE" = "FREE";
		const threshold = 0.28;

		if (Math.abs(surfaceNormal.y) < 0.7) {
			if (Math.abs(pt.y - prevPoint.y) <= threshold) {
				pt.y = prevPoint.y;
				snapMode = "LEVEL";
			} else if (Math.hypot(pt.x - prevPoint.x, pt.z - prevPoint.z) <= threshold) {
				pt.x = prevPoint.x;
				pt.z = prevPoint.z;
				snapMode = "PLUMB";
			}
		} else {
			const dx = Math.abs(pt.x - prevPoint.x);
			const dz = Math.abs(pt.z - prevPoint.z);
			if (dx <= threshold && dz > threshold) {
				pt.x = prevPoint.x;
				snapMode = "LEVEL";
			} else if (dz <= threshold && dx > threshold) {
				pt.z = prevPoint.z;
				snapMode = "LEVEL";
			}
		}

		const rounded: ElectricalCatalogTypes.Vec3 = {
			x: Number(pt.x.toFixed(3)),
			y: Number(pt.y.toFixed(3)),
			z: Number(pt.z.toFixed(3)),
		};
		const segmentLength = Number(
			Math.hypot(
				rounded.x - prevPoint.x,
				rounded.y - prevPoint.y,
				rounded.z - prevPoint.z,
			).toFixed(2),
		);
		return { point: rounded, snapMode, segmentLength };
	},
};
