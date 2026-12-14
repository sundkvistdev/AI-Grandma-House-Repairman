import { DeveloperContentStoreTypes } from "../simulation/DeveloperContentStoreTypes";

export namespace ZipArchiveCodecTypes {
	export interface BundleZipManifest {
		format: "ghr_studio_bundle_v1";
		exportedAtIso: string;
		parts: number;
		houses: number;
		missions: number;
		routines: number;
		bakedObjs: number;
	}

	export interface ZipImportResult {
		ok: boolean;
		bundle: DeveloperContentStoreTypes.StoredCustomBundle;
		importedParts: number;
		importedHouses: number;
		importedMissions: number;
		importedRoutines: number;
		importedBakedObjs: number;
		warnings: string[];
	}
}
