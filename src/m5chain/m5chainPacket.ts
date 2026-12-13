import { readPacketUint16LE } from "m5chainDevice";

export const PACKET_OVERHEAD = 9;
export const MAX_PAYLOAD_SIZE = 256 - PACKET_OVERHEAD;
const MAX_RECEIVE_SIZE = 300;

export function assertPayloadSize(data: Uint8Array, size: number) {
	if (!Number.isInteger(size) || size < 0 || size > MAX_PAYLOAD_SIZE) {
		throw new RangeError(`packet data size must be between 0 and ${MAX_PAYLOAD_SIZE} bytes.`);
	}
	if (data.length < size) {
		throw new RangeError(`packet data contains ${data.length} bytes, but ${size} bytes were requested.`);
	}
}

// The wire checksum is the low byte of the sum of id, command and payload.
export function packetChecksum(frame: Uint8Array) {
	let sum = 0;
	for (const byte of frame.subarray(4, frame.length - 3)) sum += byte;
	return sum & 0xff;
}

export function encodePacket(id: number, cmd: number, data: Uint8Array, size: number) {
	const frame = new Uint8Array(size + PACKET_OVERHEAD);
	const length = size + 3;
	frame[0] = 0xaa;
	frame[1] = 0x55;
	frame[2] = length & 0xff;
	frame[3] = length >> 8;
	frame[4] = id;
	frame[5] = cmd;
	frame.set(data.subarray(0, size), 6);
	frame[frame.length - 3] = packetChecksum(frame);
	frame[frame.length - 2] = 0x55;
	frame[frame.length - 1] = 0xaa;
	return frame;
}

// Called with at least PACKET_OVERHEAD bytes. Zero means incomplete, -1 means skip a byte.
export function packetSizeAt(buffer: Uint8Array, offset: number, end: number): number {
	if (buffer[offset] !== 0xaa || buffer[offset + 1] !== 0x55) return -1;
	const size = readPacketUint16LE(buffer, offset + 2, "packet length") + 6;
	if (size < PACKET_OVERHEAD || size > MAX_RECEIVE_SIZE) return -1;
	const next = offset + size;
	if (next > end) return 0;
	if (buffer[next - 2] !== 0x55 || buffer[next - 1] !== 0xaa) return -1;
	return size;
}
