import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { DeveloperContentStoreTypes } from "../simulation/DeveloperContentStoreTypes";
import { HouseLoaderTypes } from "../simulation/HouseLoaderTypes";
import { MissionCatalogTypes } from "../simulation/MissionCatalogTypes";
import { PartCatalogLoaderTypes } from "../simulation/PartCatalogLoaderTypes";
import { RoutineSystemTypes } from "../simulation/RoutineSystemTypes";
import { ZipArchiveCodecTypes } from "./ZipArchiveCodecTypes";

export const ZipArchiveCodec = {
	exportBundleToZipBytes(
		bundle: DeveloperContentStoreTypes.StoredCustomBundle,
		extraBakedObjs: Record<string, string> = {},
	): Uint8Array {
		const entries: Record<string, Uint8Array> = {};
		const allBakedObjs: Record<string, string> = {
			...(bundle.bakedObjs ?? {}),
			...extraBakedObjs,
		};

		const manifest: ZipArchiveCodecTypes.BundleZipManifest = {
			format: "ghr_studio_bundle_v1",
			exportedAtIso: new Date().toISOString(),
			parts: Object.keys(bundle.parts ?? {}).length,
			houses: Object.keys(bundle.houses ?? {}).length,
			missions: Object.keys(bundle.missions ?? {}).length,
			routines: Object.keys(bundle.routines ?? {}).length,
			bakedObjs: Object.keys(allBakedObjs).length,
		};
		entries["manifest.json"] = strToU8(JSON.stringify(manifest, null, "\t") + "\n");

		for (const [partId, entry] of Object.entries(bundle.parts ?? {})) {
			entries[`parts/${partId}.part.json`] = strToU8(JSON.stringify(entry.meta, null, "\t") + "\n");
			entries[`parts/${partId}_geometry.json`] = strToU8(JSON.stringify(entry.geometry, null, "\t") + "\n");
		}

		for (const [houseId, houseBundle] of Object.entries(bundle.houses ?? {})) {
			entries[`houses/${houseId}.house.json`] = strToU8(JSON.stringify(houseBundle.meta, null, "\t") + "\n");
			entries[`houses/${houseId}_geometry.json`] = strToU8(JSON.stringify(houseBundle.geometry, null, "\t") + "\n");
		}

		for (const [missionId, mission] of Object.entries(bundle.missions ?? {})) {
			entries[`missions/${missionId}.mission.json`] = strToU8(JSON.stringify(mission, null, "\t") + "\n");
		}

		for (const [routineId, routine] of Object.entries(bundle.routines ?? {})) {
			entries[`subroutines/${routineId}.routine.json`] = strToU8(JSON.stringify(routine, null, "\t") + "\n");
		}

		for (const [objName, objText] of Object.entries(allBakedObjs)) {
			const cleanName = objName.endsWith(".obj") ? objName : `${objName}.obj`;
			entries[`meshes/${cleanName}`] = strToU8(objText);
		}

		return zipSync(entries, { level: 6 });
	},

	importBundleFromZipBytes(
		zipBytes: Uint8Array,
		baseBundle?: DeveloperContentStoreTypes.StoredCustomBundle,
	): ZipArchiveCodecTypes.ZipImportResult {
		const warnings: string[] = [];
		const out: DeveloperContentStoreTypes.StoredCustomBundle = baseBundle
			? structuredClone(baseBundle)
			: {
					version: 1,
					parts: {},
					houses: {},
					missions: {},
					routines: {},
					bakedObjs: {},
			  };
		if (!out.routines) out.routines = {};
		if (!out.bakedObjs) out.bakedObjs = {};

		let importedParts = 0;
		let importedHouses = 0;
		let importedMissions = 0;
		let importedRoutines = 0;
		let importedBakedObjs = 0;

		try {
			const unpacked = unzipSync(zipBytes);
			const partMetas = new Map<string, PartCatalogLoaderTypes.PartMetadataFile>();
			const partGeos = new Map<
				string,
				PartCatalogLoaderTypes.FixtureGeometryDefinition | PartCatalogLoaderTypes.BulbGeometryDefinition
			>();
			const houseMetas = new Map<string, HouseLoaderTypes.HouseMetaDefinition>();
			const houseGeos = new Map<string, HouseLoaderTypes.HouseGeometryDefinition>();

			for (const [path, bytes] of Object.entries(unpacked)) {
				const cleanPath = path.replace(/^\/+/, "");
				if (!cleanPath || cleanPath.endsWith("/")) continue;

				if (cleanPath.startsWith("meshes/") && cleanPath.endsWith(".obj")) {
					const meshKey = cleanPath.slice("meshes/".length);
					out.bakedObjs[meshKey] = strFromU8(bytes);
					importedBakedObjs++;
					continue;
				}

				if (!cleanPath.endsWith(".json")) continue;
				const text = strFromU8(bytes);
				let parsed: unknown;
				try {
					parsed = JSON.parse(text);
				} catch {
					warnings.push(`Skipped invalid JSON: ${cleanPath}`);
					continue;
				}

				if (cleanPath.startsWith("parts/") && cleanPath.endsWith(".part.json")) {
					const meta = parsed as PartCatalogLoaderTypes.PartMetadataFile;
					if (meta?.id) {
						partMetas.set(meta.id, meta);
					}
				} else if (cleanPath.startsWith("parts/") && cleanPath.endsWith("_geometry.json")) {
					const base = cleanPath.slice("parts/".length, -"_geometry.json".length);
					partGeos.set(
						base,
						parsed as
							| PartCatalogLoaderTypes.FixtureGeometryDefinition
							| PartCatalogLoaderTypes.BulbGeometryDefinition,
					);
				} else if (cleanPath.startsWith("houses/") && cleanPath.endsWith(".house.json")) {
					const meta = parsed as HouseLoaderTypes.HouseMetaDefinition;
					if (meta?.id) {
						houseMetas.set(meta.id, meta);
					}
				} else if (cleanPath.startsWith("houses/") && cleanPath.endsWith("_geometry.json")) {
					const base = cleanPath.slice("houses/".length, -"_geometry.json".length);
					houseGeos.set(base, parsed as HouseLoaderTypes.HouseGeometryDefinition);
				} else if (cleanPath.startsWith("missions/")) {
					const mission = parsed as MissionCatalogTypes.MissionDefinition;
					if (mission?.missionId) {
						out.missions[mission.missionId] = { ...mission, isCustom: true };
						importedMissions++;
					}
				} else if (cleanPath.startsWith("subroutines/") || cleanPath.startsWith("routines/")) {
					const routine = parsed as RoutineSystemTypes.SubroutineDefinition;
					if (routine?.id && Array.isArray(routine.steps)) {
						out.routines[routine.id] = { ...routine, isCustom: true };
						importedRoutines++;
					}
				}
			}

			for (const [id, meta] of partMetas) {
				const geoKey = meta.geometryFile?.replace(/_geometry\.json$/, "");
				const geo =
					partGeos.get(id) ??
					(geoKey ? partGeos.get(geoKey) : undefined) ?? {
						hitboxSize: [0.3, 0.3, 0.3],
						terminalPostMode: "linear",
						elements: [],
					};
				out.parts[id] = {
					meta: { ...meta, isCustom: true },
					geometry: geo,
				};
				importedParts++;
			}

			for (const [id, meta] of houseMetas) {
				const geoKey = meta.geometryFile?.replace(/_geometry\.json$/, "");
				const geo = houseGeos.get(id) ?? (geoKey ? houseGeos.get(geoKey) : undefined);
				if (!geo) {
					warnings.push(`House "${id}" missing matching geometry JSON.`);
					continue;
				}
				out.houses[id] = {
					meta: { ...meta, isCustom: true },
					geometry: geo,
				};
				importedHouses++;
			}

			return {
				ok: true,
				bundle: out,
				importedParts,
				importedHouses,
				importedMissions,
				importedRoutines,
				importedBakedObjs,
				warnings,
			};
		} catch (err) {
			warnings.push(err instanceof Error ? err.message : "Failed to unpack ZIP archive");
			return {
				ok: false,
				bundle: out,
				importedParts,
				importedHouses,
				importedMissions,
				importedRoutines,
				importedBakedObjs,
				warnings,
			};
		}
	},
};
