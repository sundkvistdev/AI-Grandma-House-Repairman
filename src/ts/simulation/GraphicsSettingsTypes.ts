export namespace GraphicsSettingsTypes {
	export type QualityPreset = "low" | "medium" | "high";

	export interface GraphicsSettings {
		preset: QualityPreset;
		bloomEnabled: boolean;
		bloomStrength: number;
		bloomRadius: number;
		bloomThreshold: number;
		flaresEnabled: boolean;
		flareIntensity: number;
		shadowsEnabled: boolean;
		shadowMapSize: 512 | 1024 | 2048;
		pixelRatioScale: 0.75 | 1.0 | 1.5 | 2.0;
		maxActiveLights: number;
	}
}
