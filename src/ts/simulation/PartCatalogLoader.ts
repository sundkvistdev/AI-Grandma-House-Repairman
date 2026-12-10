import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { PartCatalogLoaderTypes } from "./PartCatalogLoaderTypes";

import partlistJson from "../../json/parts/partlist.json";

import breakerMeta from "../../json/parts/breaker_main/breaker_main.part.json";
import breakerGeo from "../../json/parts/breaker_main/breaker_main_geometry.json";

import type1Meta from "../../json/parts/type1/type1.part.json";
import type1Geo from "../../json/parts/type1/type1_geometry.json";
import type5Meta from "../../json/parts/type5/type5.part.json";
import type5Geo from "../../json/parts/type5/type5_geometry.json";
import type6Meta from "../../json/parts/type6/type6.part.json";
import type6Geo from "../../json/parts/type6/type6_geometry.json";
import type7Meta from "../../json/parts/type7/type7.part.json";
import type7Geo from "../../json/parts/type7/type7_geometry.json";

import fixedPlasticMeta from "../../json/parts/fixed_plastic/fixed_plastic.part.json";
import fixedPlasticGeo from "../../json/parts/fixed_plastic/fixed_plastic_geometry.json";
import fixedBrassMeta from "../../json/parts/fixed_brass/fixed_brass.part.json";
import fixedBrassGeo from "../../json/parts/fixed_brass/fixed_brass_geometry.json";
import fixedGoldMeta from "../../json/parts/fixed_gold/fixed_gold.part.json";
import fixedGoldGeo from "../../json/parts/fixed_gold/fixed_gold_geometry.json";
import coiledCordMeta from "../../json/parts/coiled_cord/coiled_cord.part.json";
import coiledCordGeo from "../../json/parts/coiled_cord/coiled_cord_geometry.json";
import basicCordMeta from "../../json/parts/basic_cord/basic_cord.part.json";
import basicCordGeo from "../../json/parts/basic_cord/basic_cord_geometry.json";
import chainRusticMeta from "../../json/parts/chain_rustic/chain_rustic.part.json";
import chainRusticGeo from "../../json/parts/chain_rustic/chain_rustic_geometry.json";

import inc60Meta from "../../json/parts/incandescent_60/incandescent_60.part.json";
import inc60Geo from "../../json/parts/incandescent_60/incandescent_60_geometry.json";
import inc100Meta from "../../json/parts/incandescent_100/incandescent_100.part.json";
import inc100Geo from "../../json/parts/incandescent_100/incandescent_100_geometry.json";
import inc200Meta from "../../json/parts/incandescent_200/incandescent_200.part.json";
import inc200Geo from "../../json/parts/incandescent_200/incandescent_200_geometry.json";
import led9Meta from "../../json/parts/led_9/led_9.part.json";
import led9Geo from "../../json/parts/led_9/led_9_geometry.json";
import mercury23Meta from "../../json/parts/mercury_23/mercury_23.part.json";
import mercury23Geo from "../../json/parts/mercury_23/mercury_23_geometry.json";

const PART_META_FILES: Record<string, PartCatalogLoaderTypes.PartMetadataFile> = {
	"breaker_main/breaker_main.part.json": breakerMeta as PartCatalogLoaderTypes.PartMetadataFile,
	"type1/type1.part.json": type1Meta as PartCatalogLoaderTypes.PartMetadataFile,
	"type5/type5.part.json": type5Meta as PartCatalogLoaderTypes.PartMetadataFile,
	"type6/type6.part.json": type6Meta as PartCatalogLoaderTypes.PartMetadataFile,
	"type7/type7.part.json": type7Meta as PartCatalogLoaderTypes.PartMetadataFile,
	"fixed_plastic/fixed_plastic.part.json": fixedPlasticMeta as PartCatalogLoaderTypes.PartMetadataFile,
	"fixed_brass/fixed_brass.part.json": fixedBrassMeta as PartCatalogLoaderTypes.PartMetadataFile,
	"fixed_gold/fixed_gold.part.json": fixedGoldMeta as PartCatalogLoaderTypes.PartMetadataFile,
	"coiled_cord/coiled_cord.part.json": coiledCordMeta as PartCatalogLoaderTypes.PartMetadataFile,
	"basic_cord/basic_cord.part.json": basicCordMeta as PartCatalogLoaderTypes.PartMetadataFile,
	"chain_rustic/chain_rustic.part.json": chainRusticMeta as PartCatalogLoaderTypes.PartMetadataFile,
	"incandescent_60/incandescent_60.part.json": inc60Meta as PartCatalogLoaderTypes.PartMetadataFile,
	"incandescent_100/incandescent_100.part.json": inc100Meta as PartCatalogLoaderTypes.PartMetadataFile,
	"incandescent_200/incandescent_200.part.json": inc200Meta as PartCatalogLoaderTypes.PartMetadataFile,
	"led_9/led_9.part.json": led9Meta as PartCatalogLoaderTypes.PartMetadataFile,
	"mercury_23/mercury_23.part.json": mercury23Meta as PartCatalogLoaderTypes.PartMetadataFile,
};

const GEOMETRY_FILES: Record<string, unknown> = {
	"breaker_main/breaker_main_geometry.json": breakerGeo,
	"type1/type1_geometry.json": type1Geo,
	"type5/type5_geometry.json": type5Geo,
	"type6/type6_geometry.json": type6Geo,
	"type7/type7_geometry.json": type7Geo,
	"fixed_plastic/fixed_plastic_geometry.json": fixedPlasticGeo,
	"fixed_brass/fixed_brass_geometry.json": fixedBrassGeo,
	"fixed_gold/fixed_gold_geometry.json": fixedGoldGeo,
	"coiled_cord/coiled_cord_geometry.json": coiledCordGeo,
	"basic_cord/basic_cord_geometry.json": basicCordGeo,
	"chain_rustic/chain_rustic_geometry.json": chainRusticGeo,
	"incandescent_60/incandescent_60_geometry.json": inc60Geo,
	"incandescent_100/incandescent_100_geometry.json": inc100Geo,
	"incandescent_200/incandescent_200_geometry.json": inc200Geo,
	"led_9/led_9_geometry.json": led9Geo,
	"mercury_23/mercury_23_geometry.json": mercury23Geo,
};

function resolveRelativePartFile(partPath: string, relativeFile: string): string {
	const slashIdx = partPath.lastIndexOf("/");
	const dir = slashIdx >= 0 ? partPath.slice(0, slashIdx) : "";
	return dir ? `${dir}/${relativeFile}` : relativeFile;
}

export const PartCatalogLoader = {
	loadFromPartList(partPaths: string[] = partlistJson.parts): PartCatalogLoaderTypes.LoadedPartRegistry {
		const registry: PartCatalogLoaderTypes.LoadedPartRegistry = {
			partPathsScanned: [],
			breakerMeta: null,
			breakerGeometry: null,
			switches: {},
			switchGeometries: {},
			lampBases: {},
			lampBaseGeometries: {},
			bulbs: {},
			bulbGeometries: {},
		};

		for (const partRelPath of partPaths) {
			if (!partRelPath.endsWith(".part.json")) {
				continue;
			}
			const meta = PART_META_FILES[partRelPath];
			if (!meta) {
				continue;
			}
			registry.partPathsScanned.push(partRelPath);
			const geoPath = resolveRelativePartFile(partRelPath, meta.geometryFile);
			const rawGeo = GEOMETRY_FILES[geoPath];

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
			} else if (meta.kind === "bulb") {
				registry.bulbs[meta.id] = {
					id: meta.id as ElectricalCatalogTypes.BulbTypeId,
					name: meta.name,
					category: meta.category ?? "fragile",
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
			}
		}

		return registry;
	},
};
