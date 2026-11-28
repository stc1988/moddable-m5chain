import M5Chain from "m5chain";
import Timer from "timer";
import { ReadableStream, WritableStream } from "web/streams";

export const nextTurn = () => new Promise((resolve) => Timer.set(resolve, 0));

export function packet(id, command, data = []) {
	const length = data.length + 3;
	const bytes = Uint8Array.of(0xaa, 0x55, length & 0xff, length >> 8, id, command, ...data, 0, 0x55, 0xaa);
	bytes[bytes.length - 3] = (id + command + data.reduce((sum, byte) => sum + byte, 0)) & 0xff;
	return bytes;
}

export function concat(...chunks) {
	const bytes = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.length;
	}
	return bytes;
}

export function fixture(deviceClasses = []) {
	let controller;
	const writes = [];
	const lifecycle = [];
	const transport = {
		readable: new ReadableStream({
			start(value) {
				controller = value;
			},
			cancel(reason) {
				lifecycle.push(["cancel", reason]);
			},
		}),
		writable: new WritableStream({
			write(bytes) {
				writes.push(bytes.slice());
				return control.onWrite?.(bytes);
			},
			abort(reason) {
				lifecycle.push(["abort", reason]);
			},
		}),
		close() {
			lifecycle.push(["close"]);
		},
	};
	const chain = new M5Chain({ deviceClasses, transport, connectionCheckInterval: 0 });
	const errors = [];
	chain.onError = (error, context) => errors.push({ error, context });
	const control = {
		chain,
		transport,
		writes,
		lifecycle,
		errors,
		onWrite: undefined,
		receive: (bytes) => controller.enqueue(bytes),
		fail: (error) => controller.error(error),
		end: () => controller.close(),
	};
	return control;
}
