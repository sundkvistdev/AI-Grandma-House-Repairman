export namespace IndexedDbContentStoreTypes {
	export interface IndexedDbStatus {
		supported: boolean;
		hydrated: boolean;
		lastSavedAt: number | null;
		storageBytesApprox: number;
		errorMessage?: string;
	}
}
