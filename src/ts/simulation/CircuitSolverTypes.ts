import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";

export namespace CircuitSolverTypes {
	export interface LampRuntimeState {
		fixtureId: string;
		terminalVoltageDiffV: number;
		currentA: number;
		powerW: number;
		brightness: number;
		lit: boolean;
		chassisVoltageV: number;
		shockHazard: boolean;
		exposedLiveHazard: boolean;
	}

	export interface SwitchRuntimeState {
		fixtureId: string;
		livePresent: boolean;
		chassisVoltageV: number;
		exposedLiveHazard: boolean;
	}

	export interface OutletRuntimeState {
		fixtureId: string;
		terminalVoltageDiffV: number;
		energized: boolean;
		peProperlyGrounded: boolean;
		chassisVoltageV: number;
		shockHazard: boolean;
		exposedLiveHazard: boolean;
	}

	export interface ApplianceRuntimeState {
		fixtureId: string;
		terminalVoltageDiffV: number;
		currentA: number;
		powerW: number;
		heatingActive: boolean;
		peProperlyGrounded: boolean;
		chassisVoltageV: number;
		shockHazard: boolean;
		exposedLiveHazard: boolean;
	}

	export interface HazardEvent {
		kind: "short_circuit" | "wire_melt" | "bulb_overload" | "shock_hazard";
		fixtureId?: string;
		cableId?: string;
		message: string;
		severity: "warning" | "critical";
	}

	export interface CircuitSimulationResult {
		breakerTripped: boolean;
		totalLoadWatts: number;
		totalCurrentA: number;
		nodeVoltages: Record<string, number>;
		lamps: Record<string, LampRuntimeState>;
		switches: Record<string, SwitchRuntimeState>;
		outlets: Record<string, OutletRuntimeState>;
		appliances: Record<string, ApplianceRuntimeState>;
		hazards: HazardEvent[];
		shortCircuitDetected: boolean;
	}

	export interface TaskCompletionStatus {
		taskId: string;
		completed: boolean;
		reason: string;
	}
}

