/**
 * Built-in os module implementation.
 *
 * Provides basic OS information for the browser environment.
 */

/**
 * Create an os module instance.
 */
export function createOsModule(): typeof import('os') {
  const platform = 'browser';
  const arch = 'javascript';
  const type = 'BrowserFS';
  const hostname = 'localhost';
  const homedir = '/home';
  const tmpdir = '/tmp';
  const EOL = '\n';

  return {
    platform: () => platform,
    arch: () => arch,
    type: () => type,
    hostname: () => hostname,
    homedir: () => homedir,
    tmpdir: () => tmpdir,
    EOL,

    // CPU info - not available in browser
    cpus: () => [
      {
        model: 'Browser CPU',
        speed: 0,
        times: { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 },
      },
    ],

    // Memory info - not available in browser
    totalmem: () => 0,
    freemem: () => 0,

    // Network interfaces - not available in browser
    networkInterfaces: () => ({}),

    // User info - not available in browser
    userInfo: (options?: { encoding?: string }) => ({
      username: 'browser',
      uid: 0,
      gid: 0,
      shell: '/bin/sh',
      homedir: homedir,
    }),

    // Load average - not available in browser
    loadavg: () => [0, 0, 0],

    // Uptime - approximate from performance.now()
    uptime: () => {
      if (typeof performance !== 'undefined') {
        return Math.floor(performance.now() / 1000);
      }
      return 0;
    },

    // Endianness
    endianness: () => {
      const buffer = new ArrayBuffer(2);
      const view = new Uint16Array(buffer);
      view[0] = 0x0102;
      if (new Uint8Array(buffer)[0] === 0x02) {
        return 'LE';
      }
      return 'BE';
    },

    // Priority - not available in browser
    getPriority: () => 0,
    setPriority: () => {},

    // Constants
    constants: {
      UV_UDP_REUSEADDR_UNAVAILABLE: 0,
      SIGRTMIN: 0,
      SIGRTMAX: 0,
      dlopen: {
        RTLD_LAZY: 1,
        RTLD_NOW: 2,
        RTLD_GLOBAL: 256,
        RTLD_LOCAL: 0,
      },
      errno: {
        E2BIG: 7,
        EACCES: 13,
        EADDRINUSE: 98,
        EADDRNOTAVAIL: 99,
        EAFNOSUPPORT: 97,
        EAGAIN: 11,
        EALREADY: 114,
        EBADF: 9,
        EBADMSG: 74,
        EBUSY: 16,
        ECANCELED: 125,
        ECHILD: 10,
        ECONNABORTED: 103,
        ECONNREFUSED: 111,
        ECONNRESET: 104,
        EDEADLK: 35,
        EDESTADDRREQ: 89,
        EDOM: 33,
        EEXIST: 17,
        EFAULT: 14,
        EFBIG: 27,
        EHOSTUNREACH: 113,
        EIDRM: 43,
        EILSEQ: 84,
        EINPROGRESS: 115,
        EINTR: 4,
        EINVAL: 22,
        EIO: 5,
        EISCONN: 106,
        EISDIR: 21,
        ELOOP: 40,
        EMFILE: 24,
        EMLINK: 31,
        EMSGSIZE: 90,
        ENAMETOOLONG: 36,
        ENETDOWN: 100,
        ENETRESET: 102,
        ENETUNREACH: 101,
        ENFILE: 23,
        ENOBUFS: 105,
        ENODATA: 61,
        ENODEV: 19,
        ENOENT: 2,
        ENOEXEC: 8,
        ENOLCK: 37,
        ENOLINK: 67,
        ENOMEM: 12,
        ENOMSG: 42,
        ENOPROTOOPT: 92,
        ENOSPC: 28,
        ENOSR: 63,
        ENOSTR: 60,
        ENOSYS: 38,
        ENOTCONN: 107,
        ENOTDIR: 20,
        ENOTEMPTY: 39,
        ENOTSOCK: 88,
        ENOTSUP: 95,
        ENOTTY: 25,
        ENXIO: 6,
        EOPNOTSUPP: 95,
        EOVERFLOW: 75,
        EPERM: 1,
        EPIPE: 32,
        EPROTO: 71,
        EPROTONOSUPPORT: 93,
        EPROTOTYPE: 91,
        ERANGE: 34,
        EROFS: 30,
        ESPIPE: 29,
        ESRCH: 3,
        ETIME: 62,
        ETIMEDOUT: 110,
        ETXTBSY: 26,
        EWOULDBLOCK: 11,
        EXDEV: 18,
      },
      signals: {
        SIGHUP: 1,
        SIGINT: 2,
        SIGQUIT: 3,
        SIGILL: 4,
        SIGTRAP: 5,
        SIGABRT: 6,
        SIGIOT: 6,
        SIGBUS: 7,
        SIGFPE: 8,
        SIGKILL: 9,
        SIGUSR1: 10,
        SIGSEGV: 11,
        SIGUSR2: 12,
        SIGPIPE: 13,
        SIGALRM: 14,
        SIGTERM: 15,
        SIGCHLD: 17,
        SIGCONT: 18,
        SIGSTOP: 19,
        SIGTSTP: 20,
        SIGTTIN: 21,
        SIGTTOU: 22,
        SIGURG: 23,
        SIGXCPU: 24,
        SIGXFSZ: 25,
        SIGVTALRM: 26,
        SIGPROF: 27,
        SIGWINCH: 28,
        SIGIO: 29,
        SIGPOLL: 29,
        SIGPWR: 30,
        SIGSYS: 31,
      },
      priority: {
        PRIORITY_LOW: 19,
        PRIORITY_BELOW_NORMAL: 10,
        PRIORITY_NORMAL: 0,
        PRIORITY_ABOVE_NORMAL: -7,
        PRIORITY_HIGH: -14,
        PRIORITY_HIGHEST: -20,
      },
    },
  } as any;
}
