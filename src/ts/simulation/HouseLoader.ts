import { HouseLoaderTypes } from "./HouseLoaderTypes";

import houselistJson from "../../json/houses/houselist.json";
import house0Meta from "../../json/houses/house0.house.json";
import house0Geometry from "../../json/houses/house0_geometry.json";

const HOUSE_META_FILES: Record<string, HouseLoaderTypes.HouseMetaDefinition> = {
	"house0.house.json": house0Meta as HouseLoaderTypes.HouseMetaDefinition,
};

const HOUSE_GEOMETRY_FILES: Record<string, HouseLoaderTypes.HouseGeometryDefinition> = {
	"house0_geometry.json": house0Geometry as HouseLoaderTypes.HouseGeometryDefinition,
};

export const HouseLoader = {
	listHouseIds(): string[] {
		const ids: string[] = [];
		for (const houseFile of houselistJson.houses) {
			if (!houseFile.endsWith(".house.json")) continue;
			const meta = HOUSE_META_FILES[houseFile];
			if (meta) {
				ids.push(meta.id);
			}
		}
		return ids;
	},

	loadHouse(houseId: string = houselistJson.defaultHouse): HouseLoaderTypes.LoadedHouseBundle {
		for (const houseFile of houselistJson.houses) {
			if (!houseFile.endsWith(".house.json")) continue;
			const meta = HOUSE_META_FILES[houseFile];
			if (!meta) continue;
			if (meta.id === houseId) {
				const geometry = HOUSE_GEOMETRY_FILES[meta.geometryFile];
				if (!geometry) {
					throw new Error(`Missing geometry file ${meta.geometryFile} for house ${houseId}`);
				}
				return { meta, geometry };
			}
		}
		throw new Error(`House "${houseId}" not listed in houselist.json`);
	},
};
