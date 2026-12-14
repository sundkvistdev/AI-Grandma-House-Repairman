import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { PartCatalogLoaderTypes } from "./PartCatalogLoaderTypes";
import { JsonAssetDiscovery } from "./JsonAssetDiscovery";
import { DeveloperContentStore } from "./DeveloperContentStore";

interface PartListManifest {
	parts: string[];
}

function resolveRelativePartFile(partPath: string, relativeFile: string): string {
	const slashIdx = partPath.lastIndexOf("/");
	const dir = slashIdx >= 0 ? partPath.slice(0, slashIdx) : "";
	return dir ? `${dir}/${relativeFile}` : relativeFile;
}

function registerPartIntoRegistry(
	registry: PartCatalogLoaderTypes.LoadedPartRegistry,
	meta: PartCatalogLoaderTypes.PartMetadataFile,
	rawGeo: unknown,
): void {
	if (!registry.partMetas) {
		registry.partMetas = {};
	}
	registry.partMetas[meta.id] = meta;
	if (meta.kind === "breaker") {
		registry.breakerMeta = meta;
		registry.breakerGeometry = (rawGeo as PartCatalogLoaderTypes.FixtureGeometryDefinition) ?? null;
	} else if (meta.kind === "switch") {
		registry.switches[meta.id] = {
			id: meta.id as ElectricalCatalogTypes.SwitchTypeId,
			name: meta.name,
			codeName: meta.codeName ?? meta.name,
			description: meta.description,
			price: meta.price,
			lidName: meta.lidName ?? "Switch Lid",
			terminals: meta.terminals ?? [],
			hasRightRocker: Boolean(meta.hasRightRocker),
		};
		if (rawGeo) {
			registry.switchGeometries[meta.id] = rawGeo as PartCatalogLoaderTypes.FixtureGeometryDefinition;
		}
	} else if (meta.kind === "lamp_base") {
		registry.lampBases[meta.id] = {
			id: meta.id as ElectricalCatalogTypes.LampBaseTypeId,
			name: meta.name,
			description: meta.description,
			price: meta.price,
			lidName: meta.lidName ?? "Lamp Cover",
			isConductiveChassis: Boolean(meta.isConductiveChassis),
			terminals: meta.terminals ?? [],
			mountSurface: meta.mountSurface ?? "wall_or_ceiling",
		};
		if (rawGeo) {
			registry.lampBaseGeometries[meta.id] = rawGeo as PartCatalogLoaderTypes.FixtureGeometryDefinition;
		}
	} else if (meta.kind === "outlet") {
		registry.outlets[meta.id] = {
			id: meta.id as ElectricalCatalogTypes.OutletTypeId,
			name: meta.name,
			codeName: meta.codeName ?? meta.name,
			description: meta.description,
			price: meta.price,
			lidName: meta.lidName ?? "Outlet Faceplate",
			ratedAmps: meta.ratedAmps ?? 16,
			isConductiveChassis: Boolean(meta.isConductiveChassis),
			terminals: meta.terminals ?? [],
		};
		if (rawGeo) {
			registry.outletGeometries[meta.id] = rawGeo as PartCatalogLoaderTypes.FixtureGeometryDefinition;
		}
	} else if (meta.kind === "appliance") {
		registry.appliances[meta.id] = {
			id: meta.id as ElectricalCatalogTypes.ApplianceTypeId,
			name: meta.name,
			codeName: meta.codeName ?? meta.name,
			description: meta.description,
			price: meta.price,
			lidName: meta.lidName ?? "Terminal Cover",
			watts: meta.watts ?? 2000,
			ratedAmps: meta.ratedAmps ?? 16,
			isConductiveChassis: meta.isConductiveChassis ?? true,
			hasRockerSwitch: meta.hasRockerSwitch ?? true,
			terminals: meta.terminals ?? [],
		};
		if (rawGeo) {
			registry.applianceGeometries[meta.id] = rawGeo as PartCatalogLoaderTypes.FixtureGeometryDefinition;
		}
	} else if (meta.kind === "bulb") {
		registry.bulbs[meta.id] = {
			id: meta.id as ElectricalCatalogTypes.BulbTypeId,
			name: meta.name,
			category: (meta.category as "fragile" | "durable" | "hazardous") ?? "fragile",
			description: meta.description,
			watts: meta.watts ?? 60,
			price: meta.price,
			colorHex: meta.colorHex ?? "#ffbe6b",
			warmupSeconds: meta.warmupSeconds ?? 0.2,
			maxOvervoltageRatio: meta.maxOvervoltageRatio ?? 1.25,
		};
		if (rawGeo) {
			registry.bulbGeometries[meta.id] = rawGeo as PartCatalogLoaderTypes.BulbGeometryDefinition;
		}
	} else if (meta.kind === "prop") {
		registry.props[meta.id] = {
			id: meta.id,
			name: meta.name,
			codeName: meta.codeName ?? meta.name,
			description: meta.description,
			price: meta.price,
			category:
				meta.category === "exterior" ||
				meta.category === "interior" ||
				meta.category === "utility" ||
				meta.category === "foliage"
					? meta.category
					: "exterior",
			interactable: meta.interactable,
		};
		if (rawGeo) {
			registry.propGeometries[meta.id] = rawGeo as PartCatalogLoaderTypes.FixtureGeometryDefinition;
		}
	}
}

export const PartCatalogLoader = {
	loadFromPartList(
		partPaths?: string[],
		includeCustom = true,
	): PartCatalogLoaderTypes.LoadedPartRegistry {
		const manifest = JsonAssetDiscovery.readJson<PartListManifest>("parts/partlist.json");
		const scanList = partPaths ?? manifest?.parts ?? [];

		const registry: PartCatalogLoaderTypes.LoadedPartRegistry = {
			partPathsScanned: [],
			partMetas: {},
			breakerMeta: null,
			breakerGeometry: null,
			switches: {},
			switchGeometries: {},
			lampBases: {},
			lampBaseGeometries: {},
			outlets: {},
			outletGeometries: {},
			appliances: {},
			applianceGeometries: {},
			bulbs: {},
			bulbGeometries: {},
			props: {},
			propGeometries: {},
		};

		for (const partRelPath of scanList) {
			if (!partRelPath.endsWith(".part.json")) {
				continue;
			}
			const meta = JsonAssetDiscovery.readJson<PartCatalogLoaderTypes.PartMetadataFile>(
				`parts/${partRelPath}`,
			);
			if (!meta) {
				continue;
			}
			registry.partPathsScanned.push(partRelPath);
			const geoPath = resolveRelativePartFile(partRelPath, meta.geometryFile);
			const rawGeo = JsonAssetDiscovery.readJson(`parts/${geoPath}`);
			registerPartIntoRegistry(registry, meta, rawGeo);
		}

		if (includeCustom && !partPaths) {
			const customBundle = DeveloperContentStore.loadBundle();
			for (const custom of Object.values(customBundle.parts)) {
				registerPartIntoRegistry(registry, custom.meta, custom.geometry);
			}
		}

		return registry;
	},
};
