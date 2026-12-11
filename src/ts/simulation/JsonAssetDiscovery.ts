function collectViteJsonModules(): Record<string, unknown> | null {
	try {
		const mods = import.meta.glob<{ default: unknown }>("../../json/**/*.json", { eager: true });
		const out: Record<string, unknown> = {};
		for (const [key, val] of Object.entries(mods)) {
			const marker = "/json/";
			const idx = key.indexOf(marker);
			const rel = idx >= 0 ? key.slice(idx + marker.length) : key.replace(/^\.\.\/\.\.\/json\//, "");
			out[rel] = (val && typeof val === "object" && "default" in val) ? val.default : val;
		}
		return out;
	} catch {
		return null;
	}
}

function readNodeJsonFile(relativeFromSrcJson: string): unknown {
	try {
		if (typeof process === "undefined") {
			return null;
		}
		const getBuiltin = (
			process as unknown as { getBuiltinModule?: (name: string) => unknown }
		).getBuiltinModule;
		const fsMod = getBuiltin?.("node:fs") as typeof import("node:fs") | undefined;
		const pathMod = getBuiltin?.("node:path") as typeof import("node:path") | undefined;
		if (!fsMod || !pathMod) {
			return null;
		}
		const fullPath = pathMod.resolve(process.cwd(), "src/json", relativeFromSrcJson);
		if (!fsMod.existsSync(fullPath)) {
			return null;
		}
		return JSON.parse(fsMod.readFileSync(fullPath, "utf-8"));
	} catch {
		return null;
	}
}

let cachedViteJsonMap: Record<string, unknown> | null | undefined;

export const JsonAssetDiscovery = {
	readJson<T = unknown>(relativeFromSrcJson: string): T | null {
		if (cachedViteJsonMap === undefined) {
			cachedViteJsonMap = collectViteJsonModules();
		}
		if (cachedViteJsonMap) {
			const clean = relativeFromSrcJson.replace(/^\/+/, "");
			if (clean in cachedViteJsonMap) {
				return cachedViteJsonMap[clean] as T;
			}
		}
		return readNodeJsonFile(relativeFromSrcJson) as T | null;
	},
};
