export namespace RoutineSystemTypes {
	export type RoutineSignalValue = number | boolean | string;

	export type RoutineCompareOperator = "==" | "!=" | ">" | ">=" | "<" | "<=";

	export interface RotateObjectStep {
		type: "rotate_object";
		targetId: string;
		rotDeg: [number, number, number];
		mode?: "set" | "add";
	}

	export interface SetSignalStep {
		type: "set_signal";
		signal: string;
		value: RoutineSignalValue;
	}

	export interface IfStep {
		type: "if";
		signal: string;
		operator: RoutineCompareOperator;
		operand: RoutineSignalValue;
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
		| SetSignalStep
		| IfStep
		| CallSubroutineStep
		| ContextMessageStep
		| HintStep;

	export interface SubroutineDefinition {
		id: string;
		name: string;
		description?: string;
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
		) => void;
		onContextMessage?: (msg: ActiveContextMessage) => void;
		onHint?: (hint: ActiveHintMessage) => void;
		onSignalChange?: (signal: string, value: RoutineSignalValue) => void;
	}
}
