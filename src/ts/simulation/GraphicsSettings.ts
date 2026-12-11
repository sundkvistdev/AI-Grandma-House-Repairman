import { GraphicsSettingsTypes } from "./GraphicsSettingsTypes";

const STORAGE_KEY = "ghr_graphics_settings_v1";

export const GraphicsSettings = {
	getDefault(): GraphicsSettingsTypes.GraphicsSettings {
		return {
			preset: "high",
			bloomEnabled: true,
			bloomStrength: 0.18,
			bloomRadius: 0.35,
			bloomThreshold: 0.72,
			flaresEnabled: true,
			flareIntensity: 0.38,
			shadowsEnabled: true,
			shadowMapSize: 1024,
			pixelRatioScale: 1.5,
			maxActiveLights: 8,
		};
	},

	fromPreset(preset: GraphicsSettingsTypes.QualityPreset): GraphicsSettingsTypes.GraphicsSettings {
		if (preset === "low") {
			return {
				preset: "low",
				bloomEnabled: false,
				bloomStrength: 0.12,
				bloomRadius: 0.25,
				bloomThreshold: 0.78,
				flaresEnabled: false,
				flareIntensity: 0.25,
				shadowsEnabled: false,
				shadowMapSize: 512,
				pixelRatioScale: 0.75,
				maxActiveLights: 3,
			};
		}
		if (preset === "medium") {
			return {
				preset: "medium",
				bloomEnabled: true,
				bloomStrength: 0.15,
				bloomRadius: 0.32,
				bloomThreshold: 0.75,
				flaresEnabled: true,
				flareIntensity: 0.32,
				shadowsEnabled: true,
				shadowMapSize: 512,
				pixelRatioScale: 1.0,
				maxActiveLights: 5,
			};
		}
		return GraphicsSettings.getDefault();
	},

	load(): GraphicsSettingsTypes.GraphicsSettings {
		const defaults = GraphicsSettings.getDefault();
		try {
			if (typeof window === "undefined" || !window.localStorage) {
				return defaults;
			}
			const raw = window.localStorage.getItem(STORAGE_KEY);
			if (!raw) return defaults;
			const parsed = JSON.parse(raw) as Partial<GraphicsSettingsTypes.GraphicsSettings>;
			return {
				preset:
					parsed.preset === "low" || parsed.preset === "medium" || parsed.preset === "high"
						? parsed.preset
						: defaults.preset,
				bloomEnabled: typeof parsed.bloomEnabled === "boolean" ? parsed.bloomEnabled : defaults.bloomEnabled,
				bloomStrength:
					typeof parsed.bloomStrength === "number"
						? Math.max(0, Math.min(0.8, parsed.bloomStrength))
						: defaults.bloomStrength,
				bloomRadius:
					typeof parsed.bloomRadius === "number"
						? Math.max(0, Math.min(1.0, parsed.bloomRadius))
						: defaults.bloomRadius,
				bloomThreshold:
					typeof parsed.bloomThreshold === "number"
						? Math.max(0.2, Math.min(1.2, parsed.bloomThreshold))
						: defaults.bloomThreshold,
				flaresEnabled:
					typeof parsed.flaresEnabled === "boolean" ? parsed.flaresEnabled : defaults.flaresEnabled,
				flareIntensity:
					typeof parsed.flareIntensity === "number"
						? Math.max(0, Math.min(1.0, parsed.flareIntensity))
						: defaults.flareIntensity,
				shadowsEnabled:
					typeof parsed.shadowsEnabled === "boolean" ? parsed.shadowsEnabled : defaults.shadowsEnabled,
				shadowMapSize:
					parsed.shadowMapSize === 512 || parsed.shadowMapSize === 1024 || parsed.shadowMapSize === 2048
						? parsed.shadowMapSize
						: defaults.shadowMapSize,
				pixelRatioScale:
					parsed.pixelRatioScale === 0.75 ||
					parsed.pixelRatioScale === 1.0 ||
					parsed.pixelRatioScale === 1.5 ||
					parsed.pixelRatioScale === 2.0
						? parsed.pixelRatioScale
						: defaults.pixelRatioScale,
				maxActiveLights:
					typeof parsed.maxActiveLights === "number"
						? Math.max(1, Math.min(16, Math.round(parsed.maxActiveLights)))
						: defaults.maxActiveLights,
			};
		} catch {
			return defaults;
		}
	},

	save(settings: GraphicsSettingsTypes.GraphicsSettings): void {
		try {
			if (typeof window !== "undefined" && window.localStorage) {
				window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
			}
		} catch {
			// Ignore quota errors
		}
	},
};
