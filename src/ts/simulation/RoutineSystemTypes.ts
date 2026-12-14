export namespace RoutineSystemTypes {
	export type RoutineSignalValue = number | boolean | string;

	export type RoutineCompareOperator = "==" | "!=" | ">" | ">=" | "<" | "<=" | "contains";

	export type SolverQueryKind =
		| "mains_on"
		| "total_watts"
		| "total_amps"
		| "short_circuit"
		| "hazard_count"
		| "fixture_voltage"
		| "fixture_current"
		| "fixture_lit"
		| "fixture_switch_on"
		| "fixture_cover_removed"
		| "room_name"
		| "player_cash"
		| "tasks_completed"
		| "time_of_day";

	export type MathOperationKind = "add" | "sub" | "mul" | "div" | "mod" | "round" | "abs" | "clamp";

	export type RoutineContextMode = "global" | "part_local";

	export type RoutineSignalScope = "auto" | "local" | "global";

	export interface RoutineExecutionContext {
		scopeId?: string;
		partInstanceId?: string;
		partAssetId?: string;
		fixtureId?: string;
		subpartId?: string;
		subpartPath?: string;
		room?: string;
	}

	export interface RotateObjectStep {
		type: "rotate_object";
		targetId: string;
		rotDeg: [number, number, number];
		mode?: "set" | "add";
	}

	export interface MoveObjectStep {
		type: "move_object";
		targetId: string;
		pos: [number, number, number];
		mode?: "set" | "add";
	}

	export interface SetObjectVisibleStep {
		type: "set_object_visible";
		targetId: string;
		visible: boolean;
	}

	export interface SetSignalStep {
		type: "set_signal";
		signal: string;
		value: RoutineSignalValue;
		scope?: RoutineSignalScope;
	}

	export interface ToggleSignalStep {
		type: "toggle_signal";
		signal: string;
		scope?: RoutineSignalScope;
	}

	export interface MathOpStep {
		type: "math_op";
		signal: string;
		op: MathOperationKind;
		value?: number;
		min?: number;
		max?: number;
		scope?: RoutineSignalScope;
	}

	export interface RandomStep {
		type: "random";
		signal: string;
		min: number;
		max: number;
		integer?: boolean;
		scope?: RoutineSignalScope;
	}

	export interface ReadSolverStep {
		type: "read_solver";
		query: SolverQueryKind;
		targetId?: string;
		storeSignal: string;
		scope?: RoutineSignalScope;
	}

	export interface RepeatStep {
		type: "repeat";
		count: number;
		routineId?: string;
		steps?: RoutineStep[];
	}

	export interface WaitStep {
		type: "wait";
		durationSec: number;
		thenRoutine?: string;
		thenSteps?: RoutineStep[];
	}

	export interface ToggleFixtureSwitchStep {
		type: "toggle_fixture_switch";
		fixtureId: string;
		rocker?: "left" | "right" | "both";
		state?: boolean;
	}

	export interface SetBreakerStep {
		type: "set_breaker";
		on: boolean;
	}

	export interface SetSubpartSignalStep {
		type: "set_subpart_signal";
		targetId: string;
		signal: string;
		value: RoutineSignalValue;
		scope?: RoutineSignalScope;
	}

	export interface PlaySoundStep {
		type: "play_sound";
		soundId: string;
	}

	export interface SpawnFxStep {
		type: "spawn_fx";
		fxKind: "sparks" | "smoke" | "flash";
		targetId?: string;
		pos?: [number, number, number];
	}

	export interface SetTimeOfDayStep {
		type: "set_time_of_day";
		mode: "day" | "night" | "toggle";
	}

	export interface GiveCashStep {
		type: "give_cash";
		amount: number;
		reason?: string;
	}

	export interface GiveItemStep {
		type: "give_item";
		kind: "bulb" | "switch" | "lamp_base" | "outlet" | "appliance";
		itemId: string;
		quantity?: number;
	}

	export interface OpenUiStep {
		type: "open_ui";
		screen: "shop" | "settings" | "missions" | "developer" | "none";
	}

	export interface StartGrandmaInspectionStep {
		type: "start_grandma_inspection";
	}

	export interface TeleportPlayerStep {
		type: "teleport_player";
		pos: [number, number, number];
	}

	export interface IfStep {
		type: "if";
		signal: string;
		operator: RoutineCompareOperator;
		operand: RoutineSignalValue;
		scope?: RoutineSignalScope;
		thenRoutine?: string;
		elseRoutine?: string;
		thenSteps?: RoutineStep[];
		elseSteps?: RoutineStep[];
	}

	export interface CallSubroutineStep {
		type: "call_subroutine";
		routineId: string;
	}

	export interface ContextMessageStep {
		type: "context_message";
		title?: string;
		message: string;
		buttonLabel?: string;
	}

	export interface HintStep {
		type: "hint";
		message: string;
		timeoutSec?: number;
	}

	export type RoutineStep =
		| RotateObjectStep
		| MoveObjectStep
		| SetObjectVisibleStep
		| SetSignalStep
		| ToggleSignalStep
		| MathOpStep
		| RandomStep
		| ReadSolverStep
		| RepeatStep
		| WaitStep
		| ToggleFixtureSwitchStep
		| SetBreakerStep
		| SetSubpartSignalStep
		| PlaySoundStep
		| SpawnFxStep
		| SetTimeOfDayStep
		| GiveCashStep
		| GiveItemStep
		| OpenUiStep
		| StartGrandmaInspectionStep
		| TeleportPlayerStep
		| IfStep
		| CallSubroutineStep
		| ContextMessageStep
		| HintStep;

	export interface SubroutineDefinition {
		id: string;
		name: string;
		description?: string;
		contextMode?: RoutineContextMode;
		contextPartId?: string;
		defaultSignals?: Record<string, RoutineSignalValue>;
		steps: RoutineStep[];
		isCustom?: boolean;
	}

	export interface SubroutineListFile {
		subroutines: string[];
	}

	export interface ActiveContextMessage {
		id: string;
		title: string;
		message: string;
		buttonLabel: string;
	}

	export interface ActiveHintMessage {
		id: string;
		message: string;
		timeoutSec: number;
		expiresAtMs: number;
	}

	export interface RoutineExecutionHandlers {
		rotateObject?: (
			targetId: string,
			rotDeg: [number, number, number],
			mode: "set" | "add",
			context?: RoutineExecutionContext,
		) => void;
		moveObject?: (
			targetId: string,
			pos: [number, number, number],
			mode: "set" | "add",
			context?: RoutineExecutionContext,
		) => void;
		setObjectVisible?: (
			targetId: string,
			visible: boolean,
			context?: RoutineExecutionContext,
		) => void;
		querySolver?: (
			query: SolverQueryKind,
			targetId?: string,
			context?: RoutineExecutionContext,
		) => RoutineSignalValue;
		toggleFixtureSwitch?: (
			fixtureId: string,
			rocker: "left" | "right" | "both",
			state?: boolean,
			context?: RoutineExecutionContext,
		) => void;
		setBreaker?: (on: boolean) => void;
		setSubpartSignal?: (
			targetId: string,
			signal: string,
			value: RoutineSignalValue,
			context?: RoutineExecutionContext,
		) => void;
		playSound?: (soundId: string) => void;
		spawnFx?: (
			fxKind: "sparks" | "smoke" | "flash",
			targetId?: string,
			pos?: [number, number, number],
			context?: RoutineExecutionContext,
		) => void;
		setTimeOfDay?: (mode: "day" | "night" | "toggle") => void;
		giveCash?: (amount: number, reason?: string) => void;
		giveItem?: (
			kind: "bulb" | "switch" | "lamp_base" | "outlet" | "appliance",
			itemId: string,
			quantity: number,
		) => void;
		openUi?: (screen: "shop" | "settings" | "missions" | "developer" | "none") => void;
		startGrandmaInspection?: () => void;
		teleportPlayer?: (pos: [number, number, number]) => void;
		onContextMessage?: (msg: ActiveContextMessage) => void;
		onHint?: (hint: ActiveHintMessage) => void;
		onSignalChange?: (
			signal: string,
			value: RoutineSignalValue,
			scopeId?: string,
			context?: RoutineExecutionContext,
		) => void;
	}
}
