import * as THREE from "three";
import { PartCatalogLoaderTypes } from "../simulation/PartCatalogLoaderTypes";

export namespace PartSubpartEngineTypes {
	export interface FixtureSignalBus {
		voltage: number;
		normalized_voltage: number;
		current: number;
		is_energized: boolean;
		heating_active: boolean;
		left_rocker: boolean;
		right_rocker: boolean;
		is_on: boolean;
		cover_closed: boolean;
		bulb_brightness: number;
		bulb_color: string;
		bulb_watts: number;
		[key: string]: number | boolean | string;
	}

	export interface RockerSubpartHandle {
		kind: "rocker_switch";
		pivot: THREE.Object3D;
		rockerIndex: 0 | 1;
		flipAxis: "x" | "y" | "z";
		maxAngleRad: number;
		signalBindingOut: string;
	}

	export interface IndicatorSubpartHandle {
		kind: "indicator_bulb";
		lensMat: THREE.MeshStandardMaterial;
		offColor: THREE.Color;
		onColor: THREE.Color;
		emissiveIntensity: number;
		thresholdV: number;
		signalBindingIn: string;
	}

	export interface LightSourceSubpartHandle {
		kind: "light_source";
		lightType: PartCatalogLoaderTypes.LightEmitterKind;
		light: THREE.PointLight | THREE.SpotLight | THREE.DirectionalLight;
		flareSprite: THREE.Sprite | null;
		baseColor: THREE.Color;
		useInstalledBulb: boolean;
		ratedVoltage: number;
		dimThresholdV: number;
		baseIntensity: number;
		watts: number;
		castShadowRequested: boolean;
		flareEnabledRequested: boolean;
		flareSize: number;
		signalBindingIn: string;
		worldPosition: THREE.Vector3;
	}

	export type SubpartRuntimeHandle =
		| RockerSubpartHandle
		| IndicatorSubpartHandle
		| LightSourceSubpartHandle;
}
