import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "../App";
import "../index.css";

export async function main(_args: string[] = []): Promise<void> {
	const rootEl = document.getElementById("root");
	if (rootEl) {
		createRoot(rootEl).render(React.createElement(App));
	}
}

void main([]);
