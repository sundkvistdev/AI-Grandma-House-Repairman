export namespace RotationDegreesUtilsTypes {
	export type Vec3Tuple = [number, number, number];
}

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export const RotationDegreesUtils = {
	degToRad(deg: number): number {
		return Number.isFinite(deg) ? deg * DEG_TO_RAD : 0;
	},

	radToDeg(rad: number): number {
		return Number.isFinite(rad) ? rad * RAD_TO_DEG : 0;
	},

	roundDeg(deg: number): number {
		return Number.isFinite(deg) ? Number(deg.toFixed(2)) : 0;
	},

	roundRad(rad: number): number {
		return Number.isFinite(rad) ? Number(rad.toFixed(5)) : 0;
	},

	degTupleToRadTuple(
		deg: RotationDegreesUtilsTypes.Vec3Tuple,
	): RotationDegreesUtilsTypes.Vec3Tuple {
		return [
			RotationDegreesUtils.roundRad(RotationDegreesUtils.degToRad(deg[0])),
			RotationDegreesUtils.roundRad(RotationDegreesUtils.degToRad(deg[1])),
			RotationDegreesUtils.roundRad(RotationDegreesUtils.degToRad(deg[2])),
		];
	},

	radTupleToDegTuple(
		rad: RotationDegreesUtilsTypes.Vec3Tuple,
	): RotationDegreesUtilsTypes.Vec3Tuple {
		return [
			RotationDegreesUtils.roundDeg(RotationDegreesUtils.radToDeg(rad[0])),
			RotationDegreesUtils.roundDeg(RotationDegreesUtils.radToDeg(rad[1])),
			RotationDegreesUtils.roundDeg(RotationDegreesUtils.radToDeg(rad[2])),
		];
	},

	resolveEulerRadians(
		rotDeg?: RotationDegreesUtilsTypes.Vec3Tuple,
		rotRad?: RotationDegreesUtilsTypes.Vec3Tuple,
		rotYRad?: number,
	): RotationDegreesUtilsTypes.Vec3Tuple {
		if (rotDeg && rotDeg.length === 3) {
			return [
				RotationDegreesUtils.degToRad(rotDeg[0]),
				RotationDegreesUtils.degToRad(rotDeg[1]),
				RotationDegreesUtils.degToRad(rotDeg[2]),
			];
		}
		if (rotRad && rotRad.length === 3) {
			return [rotRad[0] || 0, rotRad[1] || 0, rotRad[2] || 0];
		}
		return [0, rotYRad ?? 0, 0];
	},

	resolveEulerDegrees(
		rotDeg?: RotationDegreesUtilsTypes.Vec3Tuple,
		rotRad?: RotationDegreesUtilsTypes.Vec3Tuple,
		rotYRad?: number,
	): RotationDegreesUtilsTypes.Vec3Tuple {
		if (rotDeg && rotDeg.length === 3) {
			return [
				RotationDegreesUtils.roundDeg(rotDeg[0]),
				RotationDegreesUtils.roundDeg(rotDeg[1]),
				RotationDegreesUtils.roundDeg(rotDeg[2]),
			];
		}
		if (rotRad && rotRad.length === 3) {
			return RotationDegreesUtils.radTupleToDegTuple(rotRad);
		}
		return [0, RotationDegreesUtils.roundDeg(RotationDegreesUtils.radToDeg(rotYRad ?? 0)), 0];
	},
};
