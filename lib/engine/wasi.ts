/**
 * Just enough WASI preview1 to run the engine, a command-line program, in a page: stdin, stdout,
 * stderr, a clock and random bytes. There is no file system and no network.
 */

const ESUCCESS = 0;
const EBADF = 8;
const ENOSYS = 52;

class Exit {
  constructor(readonly code: number) {}
}

export interface Run {
  code: number;
  stdout: Uint8Array;
  stderr: string;
  /** Milliseconds between the program's start and its exit. */
  ms: number;
}

const utf8 = new TextEncoder();

/** Runs a WASI command module once, start to exit, with `stdin` as its input. */
export async function run(module: WebAssembly.Module, stdin: string): Promise<Run> {
  const input = utf8.encode(stdin);
  let at = 0;
  const out: Uint8Array[] = [];
  const err: Uint8Array[] = [];
  // Set once the module is instantiated, before its program starts calling these imports.
  const mem: { memory?: WebAssembly.Memory } = {};
  const view = () => new DataView(mem.memory!.buffer);
  const bytes = () => new Uint8Array(mem.memory!.buffer);
  const ALL_RIGHTS = BigInt(0xffffffff);

  const argv0 = utf8.encode("am-engine\0");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- WASI imports take numbers and bigints
  const wasi: Record<string, (...a: any[]) => number> = {
    args_sizes_get(countPtr: number, sizePtr: number) {
      view().setUint32(countPtr, 1, true);
      view().setUint32(sizePtr, argv0.length, true);
      return ESUCCESS;
    },
    args_get(argvPtr: number, bufPtr: number) {
      view().setUint32(argvPtr, bufPtr, true);
      bytes().set(argv0, bufPtr);
      return ESUCCESS;
    },
    environ_sizes_get(countPtr: number, sizePtr: number) {
      view().setUint32(countPtr, 0, true);
      view().setUint32(sizePtr, 0, true);
      return ESUCCESS;
    },
    environ_get() {
      return ESUCCESS;
    },
    fd_write(fd: number, iovs: number, iovsLen: number, writtenPtr: number) {
      let written = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = view().getUint32(iovs + i * 8, true);
        const len = view().getUint32(iovs + i * 8 + 4, true);
        const chunk = bytes().slice(ptr, ptr + len);
        if (fd === 1) out.push(chunk);
        else if (fd === 2) err.push(chunk);
        else return EBADF;
        written += len;
      }
      view().setUint32(writtenPtr, written, true);
      return ESUCCESS;
    },
    fd_read(fd: number, iovs: number, iovsLen: number, readPtr: number) {
      if (fd !== 0) return EBADF;
      let read = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = view().getUint32(iovs + i * 8, true);
        const len = view().getUint32(iovs + i * 8 + 4, true);
        const chunk = input.subarray(at, at + len);
        bytes().set(chunk, ptr);
        at += chunk.length;
        read += chunk.length;
        if (chunk.length < len) break;
      }
      view().setUint32(readPtr, read, true);
      return ESUCCESS;
    },
    fd_close() {
      return ESUCCESS;
    },
    fd_fdstat_get(fd: number, ptr: number) {
      if (fd > 2) return EBADF;
      const v = view();
      v.setUint8(ptr, 2);
      v.setUint16(ptr + 2, 0, true);
      v.setBigUint64(ptr + 8, ALL_RIGHTS, true);
      v.setBigUint64(ptr + 16, ALL_RIGHTS, true);
      return ESUCCESS;
    },
    fd_prestat_get() {
      return EBADF;
    },
    fd_prestat_dir_name() {
      return EBADF;
    },
    proc_exit(code: number) {
      throw new Exit(code);
    },
    random_get(ptr: number, len: number) {
      crypto.getRandomValues(bytes().subarray(ptr, ptr + len));
      return ESUCCESS;
    },
    clock_time_get(_id: number, _precision: bigint, ptr: number) {
      view().setBigUint64(ptr, BigInt(Math.round((performance.timeOrigin + performance.now()) * 1e6)), true);
      return ESUCCESS;
    },
    sched_yield() {
      return ESUCCESS;
    },
  };
  const imports = {
    wasi_snapshot_preview1: new Proxy(wasi, {
      get: (target, name: string) => target[name] ?? (() => ENOSYS),
    }),
  };
  const instance = await WebAssembly.instantiate(module, imports);
  mem.memory = instance.exports.memory as WebAssembly.Memory;
  const t0 = performance.now();
  let code = 0;
  try {
    (instance.exports._start as () => void)();
  } catch (e) {
    if (e instanceof Exit) code = e.code;
    // A Rust panic aborts the module, which reaches here as a trap; its message is on stderr.
    else code = 101;
  }
  const ms = performance.now() - t0;
  const join = (parts: Uint8Array[]) => {
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let pos = 0;
    for (const p of parts) {
      all.set(p, pos);
      pos += p.length;
    }
    return all;
  };
  return { code, stdout: join(out), stderr: new TextDecoder().decode(join(err)), ms };
}
