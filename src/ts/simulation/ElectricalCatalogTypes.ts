export namespace ElectricalCatalogTypes {
	export type ToolMode = "hand" | "screwdriver" | "hammer" | "wire" | "multimeter" | "tagger";

	export type TimeOfDayMode = "night" | "day";

	export type SwitchTypeId = "type1" | "type5" | "type6" | "type7" | (string & {});
	export type LampBaseTypeId =
		| "fixed_plastic"
		| "fixed_brass"
		| "fixed_gold"
		| "coiled_cord"
		| "basic_cord"
		| "chain_rustic"
		| (string & {});

	export type BulbTypeId =
		| "incandescent_60"
		| "incandescent_100"
		| "incandescent_200"
		| "led_9"
		| "mercury_23"
		| (string & {});

	export type OutletTypeId = "outlet_single" | "outlet_double" | (string & {});

	export type ApplianceTypeId = "radiator_electric" | "boiler_water" | (string & {});

	export type ConductorMaterialId = "copper" | "aluminum" | "tinned_alloy";

	export type RoomId =
		| "vestibule"
		| "lobby"
		| "kitchen"
		| "bathroom"
		| "basement"
		| "stairwell"
		| "landing"
		| "bedroom"
		| "exterior"
		| (string & {});

	export type CoreRole = "L1" | "L2" | "L3" | "N" | "E";

	export type WireColorConventionId =
		| "eu_iec"
		| "us_industrial"
		| "alt_purple"
		| "dark_orange";

	export interface InternalConnection {
		from: string;
		to: string;
	}

	export interface CableSpec {
		id: string;
		name: string;
		coreCount: 2 | 3 | 4 | 5;
		insulationThicknessMm: number;
		crossSectionMm2: number;
		material: ConductorMaterialId;
		resistivityOhmMm2PerM: number;
		pricePerMeter: number;
		maxSafeCurrentA: number;
	}

	export interface TerminalDef {
		id: string;
		label: string;
		roleHint: "live" | "neutral" | "earth" | "switched" | "traveler";
		uiX: number;
		uiY: number;
	}

	export interface SwitchCatalogItem {
		id: SwitchTypeId;
		name: string;
		codeName: string;
		description: string;
		price: number;
		lidName: string;
		terminals: TerminalDef[];
		hasRightRocker: boolean;
	}

	export interface LampBaseCatalogItem {
		id: LampBaseTypeId;
		name: string;
		description: string;
		price: number;
		lidName: string;
		isConductiveChassis: boolean;
		terminals: TerminalDef[];
		mountSurface: "ceiling" | "wall_or_ceiling";
	}

	export interface BulbCatalogItem {
		id: BulbTypeId;
		name: string;
		category: "fragile" | "durable" | "hazardous";
		description: string;
		watts: number;
		price: number;
		colorHex: string;
		warmupSeconds: number;
		maxOvervoltageRatio: number;
	}

	export interface OutletCatalogItem {
		id: OutletTypeId;
		name: string;
		codeName: string;
		description: string;
		price: number;
		lidName: string;
		ratedAmps: number;
		isConductiveChassis: boolean;
		terminals: TerminalDef[];
	}

	export interface ApplianceCatalogItem {
		id: ApplianceTypeId;
		name: string;
		codeName: string;
		description: string;
		price: number;
		lidName: string;
		watts: number;
		ratedAmps: number;
		isConductiveChassis: boolean;
		hasRockerSwitch: boolean;
		terminals: TerminalDef[];
	}

	export interface InventoryItem {
		uid: string;
		kind: "switch" | "lamp_base" | "outlet" | "appliance" | "bulb" | "cable" | "lid";
		itemId: string;
		label: string;
		quantity: number;
		wear: number;
		cableSpec?: CableSpec;
		lidFixtureId?: string;
	}

	export interface Vec3 {
		x: number;
		y: number;
		z: number;
	}

	export interface CoreRuntimeState {
		coreIndex: number;
		role: CoreRole;
		colorHex: string;
		resistanceOhm: number;
		voltageV: number;
		currentA: number;
		powerLossW: number;
		overloaded: boolean;
	}

	export interface CableEndpoint {
		fixtureId: string;
		terminalId?: string;
	}

	export interface PlacedCable {
		id: string;
		tag?: string;
		spec: CableSpec;
		points: Vec3[];
		lengthMeters: number;
		resistancePerCoreOhm: number;
		start: CableEndpoint;
		end: CableEndpoint;
		/** Legacy direct mapping from `${fixtureId}:${coreIndex}` to terminalId */
		coreConnections: Record<string, string>;
		cores: CoreRuntimeState[];
		melted: boolean;
	}

	export interface PlacedFixture {
		id: string;
		kind: "breaker" | "switch" | "lamp" | "outlet" | "appliance";
		subType: string;
		room: RoomId;
		position: Vec3;
		normal: Vec3;
		coverRemoved: boolean;
		leftRockerOn: boolean;
		rightRockerOn: boolean;
		installedBulb: {
			bulbType: BulbTypeId;
			wear: number;
			burnedOut: boolean;
			warmupProgress: number;
		} | null;
		exploded: boolean;
		charred: boolean;
		slotId?: string;
		/**
		 * Arbitrary node-to-node links inside this fixture:
		 * nodes may be `term:<terminalId>` or `core:<cableId>:<coreIndex>`
		 */
		internalConnections?: InternalConnection[];
	}

	export interface MissionTaskDefinition {
		id: string;
		room: RoomId;
		title: string;
		description: string;
		requiredSwitchTypes?: SwitchTypeId[];
		requiredSwitchCount?: number;
		requiredLampTypes?: LampBaseTypeId[];
		requiredBulbCategory?: BulbTypeId[];
		requiredOutletTypes?: OutletTypeId[];
		requiredOutletCount?: number;
		requireGroundedOutlet?: boolean;
		requiredApplianceTypes?: ApplianceTypeId[];
		requiredApplianceCount?: number;
		requireActiveAppliance?: boolean;
		requireIndependentControl?: boolean;
		requireTwoWayToggle?: boolean;
		requireClosedCover?: boolean;
		isGrandmaInspection?: boolean;
	}
}


