declare module 'ws' {
  import type { IncomingMessage } from 'node:http'
  import type { Duplex } from 'node:stream'
  import type { EventEmitter } from 'node:events'

  export type RawData = Buffer | ArrayBuffer | Buffer[]

  export class WebSocket extends EventEmitter {
    static readonly OPEN: number
    static readonly CLOSING: number
    static readonly CLOSED: number
    readonly readyState: number
    send(data: string | Buffer, cb?: (err?: Error) => void): void
    close(code?: number, data?: string): void
    terminate(): void
  }

  export class WebSocketServer extends EventEmitter {
    constructor(options?: { noServer?: boolean; maxPayload?: number })
    handleUpgrade(
      request: IncomingMessage,
      socket: Duplex,
      head: Buffer,
      callback: (client: WebSocket, request: IncomingMessage) => void,
    ): void
    close(cb?: (err?: Error) => void): void
  }
}
