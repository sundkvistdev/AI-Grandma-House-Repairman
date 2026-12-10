import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";

export namespace PartCatalogLoaderTypes {
	export type GeometryElementRole = "base" | "cover" | "leftRocker" | "rightRocker";

	export type GeometryShapeKind =
		| "box"
		| "cylinder"
		| "lathe"
		| "torus"
		| "dome"
		| "helix"
		| "chain";

	export interface PartGeometryElement {
		role: GeometryElementRole;
		shape: GeometryShapeKind;
		material: string;
		roughness?: number;
		pos?: [number, number, number];
		rot?: [number, number, number];
		size?: [number, number, number];
		radiusTop?: number;
		radiusBottom?: number;
		height?: number;
		segments?: number;
		points?: Array<[number, number]>;
		radius?: number;
		tube?: number;
		radialSegments?: number;
		tubularSegments?: number;
		widthSegments?: number;
		heightSegments?: number;
		thetaLength?: number;
		tubeRadius?: number;
		turns?: number;
		startZ?: number;
		lengthZ?: number;
		links?: number;
		stepZ?: number;
		renderOrder?: number;
	}

	export interface FixtureGeometryDefinition {
		hitboxSize: [number, number, number];
		terminalPostMode: "busbar" | "ring" | "linear";
		socketZ?: number;
		bulbOffsetZ?: number;
		lightOffsetZ?: number;
		elements: PartGeometryElement[];
	}

	export interface BulbGeometryDefinition {
		bulbShape: "globe" | "led_dome" | "spiral";
		collarRadius: number;
		globeRadius: number;
		globeOffsetZ: number;
	}

	export interface PartMetadataFile {
		id: string;
		kind: "breaker" | "switch" | "lamp_base" | "bulb";
		name: string;
		codeName?: string;
		description: string;
		price: number;
		lidName?: string;
		hasRightRocker?: boolean;
		isConductiveChassis?: boolean;
		mountSurface?: "ceiling" | "wall_or_ceiling";
		terminals?: ElectricalCatalogTypes.TerminalDef[];
		category?: "fragile" | "durable" | "hazardous";
		watts?: number;
		colorHex?: string;
		warmupSeconds?: number;
		maxOvervoltageRatio?: number;
		geometryFile: string;
	}

	export interface LoadedPartRegistry {
		partPathsScanned: string[];
		breakerMeta: PartMetadataFile | null;
		breakerGeometry: FixtureGeometryDefinition | null;
		switches: Record<string, ElectricalCatalogTypes.SwitchCatalogItem>;
		switchGeometries: Record<string, FixtureGeometryDefinition>;
		lampBases: Record<string, ElectricalCatalogTypes.LampBaseCatalogItem>;
		lampBaseGeometries: Record<string, FixtureGeometryDefinition>;
		bulbs: Record<string, ElectricalCatalogTypes.BulbCatalogItem>;
		bulbGeometries: Record<string, BulbGeometryDefinition>;
	}
}
