import { PartCatalogLoaderTypes } from "./PartCatalogLoaderTypes";

export interface LightSourceLoadSpec {
	subpartId: string;
	lightType: PartCatalogLoaderTypes.LightEmitterKind;
	watts: number;
	ratedVoltage: number;
	dimThresholdV: number;
	useInstalledBulb: boolean;
	signalBindingIn: string;
}

function walkSubparts(
	nodes: PartCatalogLoaderTypes.PartSubpartNode[] | undefined,
	visitor: (node: PartCatalogLoaderTypes.PartSubpartNode) => void,
): void {
	if (!nodes) return;
	for (const node of nodes) {
		visitor(node);
		if (node.children && node.children.length > 0) {
			walkSubparts(node.children, visitor);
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
